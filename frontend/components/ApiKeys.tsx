import React, { useState, useEffect } from 'react';
import { 
  Search, Plus, Key, Trash2, Eye, EyeOff, Save, 
  Server, Globe, Mail, Cloud, Database, Shield, X, Check,
  Landmark, Edit2, Loader2, Wifi, CheckCircle2, AlertCircle, RefreshCw
} from 'lucide-react';
import { useData } from '../DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { apiCredentialsAPI } from '../services/api';

// --- TYPES ---

type FieldType = 'text' | 'password' | 'number' | 'select';

interface ServiceFieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  options?: string[]; // For select type
  description?: string;
  optional?: boolean; // New flag to mark fields as optional
}

interface ServiceDefinition {
  id: string;
  name: string;
  category: 'AI' | 'Payment' | 'Infrastructure' | 'Communication' | 'Data' | 'Compliance';
  icon: React.ElementType; // Using Lucide icons as proxies for logos
  color: string;
  fields: ServiceFieldDefinition[];
}

interface ApiCredential {
  id: string;
  serviceId: string;
  name: string; // User defined name
  data: Record<string, string>;
  createdAt: string;
  status: 'CONNECTED' | 'ERROR' | 'PENDING';
  lastChecked?: string;
}

// Helper icons
function SparklesIcon(props: any) { return <Server {...props} /> } // Placeholder
function CreditCardIcon(props: any) { return <Shield {...props} /> } // Placeholder

// --- CONFIGURATION CATALOG (N8N Style) ---

const SERVICE_CATALOG: ServiceDefinition[] = [
  { 
    id: 'dgi_rdc', 
    name: 'DGI RDC (E-Facture)', 
    category: 'Compliance', 
    icon: Landmark, 
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    fields: [
      { 
        key: 'companyName', 
        label: "Nom de l'Entreprise", 
        type: 'text', 
        placeholder: 'Votre raison sociale',
        description: "Le nom légal de votre entreprise tel qu'enregistré à la DGI."
      },
      { 
        key: 'nif', 
        label: "Identifiant du Contribuable (NIF)", 
        type: 'text', 
        placeholder: 'A000123456Z',
        description: "Votre Numéro d'Identification Fiscale utilisé pour les transactions." 
      },
      { 
        key: 'taxOffice', 
        label: "Centre des Impôts", 
        type: 'text', 
        placeholder: 'CDI de Kinshasa/Gombe',
        description: "Le centre des impôts dont vous dépendez."
      },
      { 
        key: 'baseUrl', 
        label: "URL Base de l'API", 
        type: 'text', 
        placeholder: 'https://api.dgi.gouv.cd/emcef/v1',
        description: "L'adresse racine du service web (Test ou Production)."
      },
      { 
        key: 'environment', 
        label: "Environnement Actif", 
        type: 'select', 
        options: ['Test', 'Production'],
        description: "Mode Test pour développement, Production pour factures réelles."
      },
      { 
        key: 'apiKey', 
        label: "Clé d'API", 
        type: 'password', 
        description: "La clé API fournie par la DGI pour authentifier vos requêtes." 
      },
      { 
        key: 'accessToken', 
        label: "Token d'Accès (Bearer)", 
        type: 'password', 
        description: "Le Bearer Token (JWT) fourni par la DGI." 
      },
      { 
        key: 'apiVersion', 
        label: "Version de l'API", 
        type: 'select', 
        options: ['v1', 'v2'],
        description: "La version de l'API DGI à utiliser."
      },
      { 
        key: 'timeout', 
        label: "Délai d'attente (secondes)", 
        type: 'number', 
        placeholder: '30',
        description: "Temps maximum d'attente pour une réponse de l'API.",
        optional: true
      },
      { 
        key: 'maxRetries', 
        label: "Nombre de tentatives", 
        type: 'number', 
        placeholder: '3',
        description: "Nombre de tentatives en cas d'échec de la requête.",
        optional: true
      }
    ]
  },
  { 
    id: 'openai', 
    name: 'OpenAI', 
    category: 'AI', 
    icon: SparklesIcon, 
    color: 'bg-emerald-100 text-emerald-600',
    fields: [
      { key: 'apiKey', label: 'API Key', type: 'password', placeholder: 'sk-...' }
    ]
  },
  { 
    id: 'stripe', 
    name: 'Stripe', 
    category: 'Payment', 
    icon: CreditCardIcon, 
    color: 'bg-indigo-100 text-indigo-600',
    fields: [
      { key: 'publishableKey', label: 'Publishable Key', type: 'text', placeholder: 'pk_test_...' },
      { key: 'secretKey', label: 'Secret Key', type: 'password', placeholder: 'sk_test_...' }
    ]
  },
  { 
    id: 'aws_s3', 
    name: 'AWS S3', 
    category: 'Infrastructure', 
    icon: Cloud, 
    color: 'bg-orange-100 text-orange-600',
    fields: [
      { key: 'accessKeyId', label: 'Access Key ID', type: 'text', placeholder: 'AKIA...' },
      { key: 'secretAccessKey', label: 'Secret Access Key', type: 'password' },
      { key: 'region', label: 'Region', type: 'select', options: ['us-east-1', 'us-west-1', 'eu-central-1'] }
    ]
  },
  { 
    id: 'smtp', 
    name: 'SMTP Mail Server', 
    category: 'Communication', 
    icon: Mail, 
    color: 'bg-blue-100 text-blue-600',
    fields: [
      { key: 'host', label: 'Host', type: 'text', placeholder: 'smtp.example.com' },
      { key: 'port', label: 'Port', type: 'number', placeholder: '587' },
      { key: 'user', label: 'User', type: 'text' },
      { key: 'pass', label: 'Password', type: 'password' },
      { key: 'secure', label: 'Secure', type: 'select', options: ['True', 'False'] }
    ]
  },
  { 
    id: 'google_sheets', 
    name: 'Google Sheets', 
    category: 'Data', 
    icon: Database, 
    color: 'bg-green-100 text-green-600',
    fields: [
      { key: 'serviceAccountEmail', label: 'Service Account Email', type: 'text' },
      { key: 'privateKey', label: 'Private Key', type: 'password', description: 'Include -----BEGIN PRIVATE KEY-----' }
    ]
  },
  { 
    id: 'custom_http', 
    name: 'Generic HTTP Auth', 
    category: 'Infrastructure', 
    icon: Globe, 
    color: 'bg-gray-100 text-gray-600',
    fields: [
      { key: 'baseUrl', label: 'Base URL', type: 'text', placeholder: 'https://api.example.com' },
      { key: 'authHeader', label: 'Authorization Header', type: 'text', placeholder: 'Bearer <token>' }
    ]
  }
];

export const ApiKeysModule: React.FC = () => {
  const { t } = useLanguage();
  const { activeTenantId } = useData();
  
  const [credentials, setCredentials] = useState<ApiCredential[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1); // 1 = Select Service, 2 = Configure
  const [selectedService, setSelectedService] = useState<ServiceDefinition | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Edit & Testing State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [showToast, setShowToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  
  // Delete Confirmation State
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{isOpen: boolean, credentialId: string | null, credentialName: string}>({isOpen: false, credentialId: null, credentialName: ''});

  // Form State
  const [formName, setFormName] = useState('');
  const [formData, setFormData] = useState<Record<string, string>>({});

  // 🔄 Load credentials from API on mount
  useEffect(() => {
    loadCredentials();
  }, [activeTenantId]);

  // 🔗 Check URL parameters to auto-open modal with specific service
  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.split('?')[1] || '');
    const serviceId = params.get('service');
    const action = params.get('action');
    
    if (action === 'create' && serviceId) {
      const service = SERVICE_CATALOG.find(s => s.id === serviceId);
      if (service) {
        handleSelectService(service);
        setIsModalOpen(true);
        // Clean URL params
        window.history.replaceState(null, '', '#/tenant/api-keys');
      }
    }
  }, []);

  const loadCredentials = async () => {
    if (!activeTenantId) return;
    
    setIsLoading(true);
    try {
      const data = await apiCredentialsAPI.list();
      console.log('✅ Loaded API credentials:', data);
      
      // Transform snake_case to camelCase
      const transformed = data.map(cred => ({
        id: cred.id,
        serviceId: cred.service_id || cred.serviceId,
        name: cred.name,
        data: cred.data,
        status: cred.status,
        createdAt: cred.created_at || cred.createdAt,
        lastChecked: cred.last_checked || cred.lastChecked
      }));
      
      setCredentials(transformed);
    } catch (error) {
      console.error('❌ Error loading API credentials:', error);
      setShowToast({ message: 'Failed to load API credentials', type: 'error' });
      setTimeout(() => setShowToast(null), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenModal = () => {
    setStep(1);
    setSelectedService(null);
    setSearchTerm('');
    setFormName('');
    setFormData({});
    setEditingId(null);
    setIsModalOpen(true);
  };

  const handleEdit = (cred: ApiCredential) => {
    const service = SERVICE_CATALOG.find(s => s.id === cred.serviceId);
    if (!service) return;

    setSelectedService(service);
    setFormName(cred.name);
    setFormData({ ...cred.data });
    setEditingId(cred.id);
    setStep(2);
    setIsModalOpen(true);
  };

  const handleSelectService = (service: ServiceDefinition) => {
    setSelectedService(service);
    setFormName(`My ${service.name} Account`);
    setStep(2);
  };

  const handleSave = async () => {
    if (!selectedService) return;

    // --- VALIDATION LOGIC ---
    if (!formName.trim()) {
        setShowToast({ message: "Please provide a name for this credential.", type: 'error' });
        setTimeout(() => setShowToast(null), 3000);
        return;
    }

    // Check for missing required fields
    const missingFields = selectedService.fields.filter(field => {
        // If field is NOT optional, it must have a value
        if (!field.optional) {
            const value = formData[field.key];
            return !value || value.trim() === '';
        }
        return false;
    });

    if (missingFields.length > 0) {
        const labels = missingFields.map(f => f.label).join(', ');
        setShowToast({ message: `Required fields missing: ${labels}`, type: 'error' });
        setTimeout(() => setShowToast(null), 4000);
        return;
    }
    // ------------------------

    setIsTesting(true);

    try {
      const credentialData = {
        serviceId: selectedService.id,
        name: formName,
        data: formData,
        status: 'PENDING'
      };

      if (editingId) {
        // Update Existing - keep status as PENDING until server validates
        const updated = await apiCredentialsAPI.update(editingId, {
          name: formName,
          data: formData,
          status: 'PENDING'
        });
        
        // Test REAL connection against remote server
        const testResult = await apiCredentialsAPI.test(editingId);
        
        // Reload credentials to reflect server-validated status
        await loadCredentials();
        
        setShowToast({ 
          message: testResult.status === 'CONNECTED' 
            ? `✅ ${selectedService.name}: Authentification acceptée par le serveur distant` 
            : `❌ ${selectedService.name}: ${testResult.message || 'Le serveur distant a rejeté l\'authentification'}`,
          type: testResult.status === 'CONNECTED' ? 'success' : 'error'
        });
      } else {
        // Create New - always saved as PENDING
        const created = await apiCredentialsAPI.create(credentialData);
        console.log('🔍 Created credential:', created);
        console.log('🔍 Created credential ID:', created?.id);
        
        // Test REAL connection against remote server
        const testResult = await apiCredentialsAPI.test(created.id);
        
        // Reload credentials to reflect server-validated status
        await loadCredentials();
        
        setShowToast({ 
          message: testResult.status === 'CONNECTED' 
            ? `✅ ${selectedService.name}: Connexion validée par le serveur distant` 
            : `⚠️ ${selectedService.name}: ${testResult.message || 'Le serveur distant n\'a pas reconnu l\'authentification. Credential sauvegardé mais non actif.'}`,
          type: testResult.status === 'CONNECTED' ? 'success' : 'error'
        });
      }

      setIsModalOpen(false);
      setEditingId(null);
      setTimeout(() => setShowToast(null), 5000);

    } catch (error) {
      console.error('❌ Error saving credential:', error);
      setShowToast({ message: 'Failed to save credential', type: 'error' });
      setTimeout(() => setShowToast(null), 3000);
    } finally {
      setIsTesting(false);
    }
  };

  const handleDeleteClick = (id: string, name: string) => {
    setDeleteConfirmModal({ isOpen: true, credentialId: id, credentialName: name });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal.credentialId) return;
    
    try {
      await apiCredentialsAPI.delete(deleteConfirmModal.credentialId);
      setDeleteConfirmModal({ isOpen: false, credentialId: null, credentialName: '' });
      await loadCredentials();
      setShowToast({ message: 'Credential deleted successfully', type: 'success' });
      setTimeout(() => setShowToast(null), 3000);
    } catch (error) {
      console.error('Error deleting credential:', error);
      setShowToast({ message: 'Failed to delete credential', type: 'error' });
      setTimeout(() => setShowToast(null), 3000);
      setDeleteConfirmModal({ isOpen: false, credentialId: null, credentialName: '' });
    }
  };

  const refreshStatus = async (id: string) => {
      // Mark as testing
      setCredentials(prev => prev.map(c => c.id === id ? { ...c, status: 'PENDING' as const, lastChecked: 'Checking...' } : c));
      
      try {
        // Real test against remote server
        const testResult = await apiCredentialsAPI.test(id);
        
        // Reload all credentials to reflect server-validated status
        await loadCredentials();
        
        const serviceName = credentials.find(c => c.id === id)?.name || 'Service';
        setShowToast({
          message: testResult.status === 'CONNECTED'
            ? `✅ ${serviceName}: Serveur distant a confirmé l'authentification`
            : `❌ ${serviceName}: ${testResult.message || 'Authentification rejetée par le serveur distant'}`,
          type: testResult.status === 'CONNECTED' ? 'success' : 'error'
        });
        setTimeout(() => setShowToast(null), 5000);
      } catch (error) {
        console.error('❌ Connection test error:', error);
        // On error, reload to get actual status from server
        await loadCredentials();
        setShowToast({ message: 'Impossible de tester la connexion au serveur distant', type: 'error' });
        setTimeout(() => setShowToast(null), 4000);
      }
  };

  // Filter services for Step 1
  const filteredServices = SERVICE_CATALOG.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 relative">
      {/* Toast Notification */}
      {showToast && (
          <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[70] px-6 py-3 rounded-full shadow-lg flex items-center gap-2 animate-in slide-in-from-top-4 fade-in ${
            showToast.type === 'error' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
          }`}>
              {showToast.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
              <span className="font-medium">{showToast.message}</span>
          </div>
      )}

      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('apiKeys.title')}</h1>
          <p className="text-sm text-gray-500">{t('apiKeys.subtitle', 'Manage connections to external services')}</p>
        </div>
        <button 
          onClick={handleOpenModal}
          className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm font-medium"
        >
          <Plus size={18} />
          {t('apiKeys.add', 'Add Credential')}
        </button>
      </div>

      {/* Grid of Existing Credentials */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {credentials.map((cred) => {
          const service = SERVICE_CATALOG.find(s => s.id === cred.serviceId);
          if (!service) return null;
          const Icon = service.icon;

          return (
            <div key={cred.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition-shadow group relative flex flex-col h-full">
               <div className="flex justify-between items-start mb-4">
                  <div className={`p-3 rounded-lg ${service.color}`}>
                    <Icon size={24} />
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                        onClick={() => handleEdit(cred)}
                        className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                        title="Edit Credential"
                    >
                        <Edit2 size={16} />
                    </button>
                    <button 
                        onClick={() => handleDeleteClick(cred.id, cred.name)}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                        title="Delete Credential"
                    >
                        <Trash2 size={16} />
                    </button>
                  </div>
               </div>
               
               <div className="flex-1">
                   <h3 className="font-bold text-gray-900 dark:text-white truncate" title={cred.name}>{cred.name}</h3>
                   <div className="flex items-center gap-2 mt-1 mb-4">
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                        {service.name}
                      </span>
                   </div>
               </div>

               <div className="pt-4 border-t border-gray-100 dark:border-gray-700">
                  <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {cred.status === 'CONNECTED' && <Wifi size={14} className="text-emerald-500" />}
                        {cred.status === 'ERROR' && <AlertCircle size={14} className="text-red-500" />}
                        {cred.status === 'PENDING' && <RefreshCw size={14} className="text-amber-500 animate-spin" />}
                        
                        <span className={`text-xs font-bold ${
                            cred.status === 'CONNECTED' ? 'text-emerald-600' :
                            cred.status === 'ERROR' ? 'text-red-600' : 'text-amber-600'
                        }`}>
                            {cred.status === 'CONNECTED' ? 'Active — Serveur validé' : cred.status === 'ERROR' ? 'Non authentifié' : 'En attente de validation...'}
                        </span>
                      </div>
                      <button onClick={() => refreshStatus(cred.id)} className="text-gray-400 hover:text-primary-600 transition-colors" title="Re-test connection">
                          <RefreshCw size={12} />
                      </button>
                  </div>
                  <div className="text-[10px] text-gray-400 flex justify-between">
                      <span>Added: {cred.createdAt}</span>
                      <span>Last check: {cred.lastChecked ? new Date(cred.lastChecked).toLocaleTimeString() : 'Never'}</span>
                  </div>
               </div>
            </div>
          );
        })}
        
        {/* Empty State Add Button */}
        <button 
            onClick={handleOpenModal}
            className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl p-6 flex flex-col items-center justify-center text-gray-400 hover:text-primary-600 hover:border-primary-300 dark:hover:border-primary-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-all min-h-[220px]"
        >
            <Plus size={32} className="mb-2" />
            <span className="font-medium">Connect new service</span>
        </button>
      </div>

      {/* --- MODAL --- */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
           <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-3xl h-[600px] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
              
              {/* Header */}
              <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/50">
                  <div>
                      <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                          {step === 1 ? 'Select Credential Type' : editingId ? `Edit ${selectedService?.name}` : `Configure ${selectedService?.name}`}
                      </h2>
                      {step === 2 && !editingId && (
                          <button onClick={() => setStep(1)} className="text-sm text-primary-600 hover:underline mt-1">
                              ← Change Service
                          </button>
                      )}
                  </div>
                  <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                      <X size={24} />
                  </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-0">
                  {step === 1 ? (
                      <div className="p-6">
                           <div className="relative mb-6">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                                <input 
                                    type="text" 
                                    className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none text-lg"
                                    placeholder="Search apps (e.g. DGI, OpenAI, Stripe)..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    autoFocus
                                />
                           </div>

                           <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                               {filteredServices.map(service => {
                                   const Icon = service.icon;
                                   return (
                                       <button 
                                            key={service.id}
                                            onClick={() => handleSelectService(service)}
                                            className="flex flex-col items-center gap-3 p-6 border border-gray-200 dark:border-gray-700 rounded-xl hover:border-primary-500 hover:ring-1 hover:ring-primary-500 dark:hover:border-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/10 transition-all text-center group"
                                       >
                                            <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-xl transition-transform group-hover:scale-110 ${service.color}`}>
                                                <Icon size={24} />
                                            </div>
                                            <div>
                                                <h4 className="font-bold text-gray-900 dark:text-white">{service.name}</h4>
                                                <span className="text-xs text-gray-500">{service.category}</span>
                                            </div>
                                       </button>
                                   )
                               })}
                               {filteredServices.length === 0 && (
                                   <div className="col-span-full text-center py-12 text-gray-400">
                                       No services found matching "{searchTerm}"
                                   </div>
                               )}
                           </div>
                      </div>
                  ) : (
                      selectedService && (
                          <div className="p-8 max-w-2xl mx-auto space-y-6">
                                {/* Name Field */}
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                                        Credential Name <span className="text-red-500">*</span>
                                    </label>
                                    <input 
                                        type="text" 
                                        value={formName}
                                        onChange={(e) => setFormName(e.target.value)}
                                        className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                        placeholder={`My ${selectedService.name} Account`}
                                    />
                                    <p className="text-xs text-gray-500 mt-1">A friendly name to identify this account in workflows.</p>
                                </div>

                                <div className="border-t border-gray-100 dark:border-gray-700 my-4"></div>

                                {/* Dynamic Fields */}
                                {selectedService.fields.map((field) => (
                                    <div key={field.key}>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                            {field.label} {!field.optional && <span className="text-red-500">*</span>}
                                        </label>
                                        
                                        {field.type === 'select' ? (
                                            <select 
                                                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white"
                                                value={formData[field.key] || ''}
                                                onChange={(e) => setFormData({...formData, [field.key]: e.target.value})}
                                            >
                                                <option value="">Select option...</option>
                                                {field.options?.map(opt => (
                                                    <option key={opt} value={opt}>{opt}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            <div className="relative">
                                                <input 
                                                    type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'}
                                                    value={formData[field.key] || ''}
                                                    onChange={(e) => setFormData({...formData, [field.key]: e.target.value})}
                                                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none pr-10"
                                                    placeholder={field.placeholder}
                                                />
                                                {field.type === 'password' && (
                                                    <div className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer">
                                                        {/* Just visual in this mock, functionality would need refs */}
                                                        <Key size={16} />
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        {field.description && (
                                            <p className="text-xs text-gray-500 mt-1">{field.description}</p>
                                        )}
                                    </div>
                                ))}

                                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg flex gap-3 text-sm text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                                    <Shield size={20} className="shrink-0" />
                                    <p>Credentials are encrypted at rest using AES-256 and never displayed in plain text after saving.</p>
                                </div>
                          </div>
                      )
                  )}
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end gap-3">
                  <button 
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                    disabled={isTesting}
                  >
                      Cancel
                  </button>
                  {step === 2 && (
                      <button 
                        onClick={handleSave}
                        disabled={isTesting}
                        className="px-6 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                          {isTesting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                          {isTesting ? 'Testing Connection...' : editingId ? 'Update & Reconnect' : 'Connect & Save'}
                      </button>
                  )}
              </div>
           </div>
        </div>
      )}

      {/* --- DELETE CONFIRMATION MODAL --- */}
      {deleteConfirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200">
            
            {/* Header with Icon */}
            <div className="p-6 bg-red-50 dark:bg-red-900/20 border-b border-red-100 dark:border-red-900/30">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-red-100 dark:bg-red-900/40">
                  <AlertCircle size={24} className="text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">Supprimer la credential</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Cette action est irréversible</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              <p className="text-gray-700 dark:text-gray-300">
                Êtes-vous sûr de vouloir supprimer cette credential ?
              </p>
              
              <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                <p className="text-sm font-medium text-gray-900 dark:text-white mb-1">
                  {deleteConfirmModal.credentialName}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  ID: {deleteConfirmModal.credentialId?.substring(0, 8)}...
                </p>
              </div>

              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 rounded-lg p-4 flex gap-3">
                <AlertCircle size={20} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-amber-800 dark:text-amber-200">
                  <p className="font-semibold mb-1">Attention !</p>
                  <p>Les applications utilisant cette credential ne pourront plus se connecter au service. Cette action est irréversible.</p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-6 bg-gray-50 dark:bg-gray-900/50 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3">
              <button 
                onClick={() => setDeleteConfirmModal({ isOpen: false, credentialId: null, credentialName: '' })}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
              >
                Annuler
              </button>
              <button 
                onClick={handleConfirmDelete}
                className="px-6 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm flex items-center gap-2 transition-colors"
              >
                <Trash2 size={16} />
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};