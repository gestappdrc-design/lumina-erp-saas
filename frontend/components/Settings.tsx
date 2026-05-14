import React, { useState, useRef, useEffect } from 'react';
import { 
  Building, FileText, GitPullRequest, Save, Upload, 
  Check, Info, Plus, Trash2, Globe, CreditCard,
  Sparkles, FileUp, Loader2, LayoutTemplate, FileType,
  UserCheck, ChevronDown, CheckCircle, Lock, Award, Wallet
} from 'lucide-react';
import { useData } from '../DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { CompanySettings, DocumentSettings } from '../types';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { tenantsAPI, usersAPI, settingsAPI, workflowAPI } from '../services/api';
import { mapCompanySettingsToDB, mapDocumentSettingsToDB } from '../utils/dataTransformers';

interface WorkflowRule {
  id: string;
  role: string; // Step Name / Role Label
  approverId: string; // Assigned User ID
  threshold: number;
}

export const SettingsModule: React.FC = () => {
  const { t } = useLanguage();
  const { 
    companySettings, 
    docSettings, 
    workflowSettings, 
    activeTenantId,
    allCompanySettings,
    setAllCompanySettings,
    allDocSettings,
    setAllDocSettings,
    allWorkflowSettings,
    setAllWorkflowSettings,
    loadWorkflowSettingsFromAPI
  } = useData();
  const { currentUser, hasPermission } = useTenantAuth();
  const [activeTab, setActiveTab] = useState<'COMPANY' | 'DOCUMENTS' | 'WORKFLOW' | 'LICENSE'>('COMPANY');
  const [tenantInfo, setTenantInfo] = useState<any>(null);
  const [loadingTenantInfo, setLoadingTenantInfo] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  
  // 🔒 Get tenant users for workflow assignment (ISOLATION)
  const [tenantUsers, setTenantUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  
  // Save Success Modal State
  const [showSaveModal, setShowSaveModal] = useState(false);
  
  // Toast Notification State
  const [showToast, setShowToast] = useState<{message: string, type: 'success' | 'error' | 'warning'} | null>(null);
  
  // Workflow Context State
  const [workflowContext, setWorkflowContext] = useState<'INVOICE' | 'ORDER' | 'EXPENSE'>('INVOICE');

  // 🔑 Check if user is ROOT_ADMIN (absolute access)
  const isRootAdmin = React.useMemo(() => {
    try {
      const adminSession = localStorage.getItem('lumina_admin_session');
      if (adminSession) {
        const session = JSON.parse(adminSession);
        return session.role === 'ROOT_ADMIN';
      }
    } catch (e) {
      console.error('Error checking ROOT_ADMIN status:', e);
    }
    return false;
  }, []);

  // 🔒 Permission checks (ROOT_ADMIN bypasses all checks)
  const canViewCompany = isRootAdmin || hasPermission('settings.company.view');
  const canEditCompany = isRootAdmin || hasPermission('settings.company.edit');
  const canViewDocuments = isRootAdmin || hasPermission('settings.documents.view');
  const canEditDocuments = isRootAdmin || hasPermission('settings.documents.edit');
  const canViewWorkflow = isRootAdmin || hasPermission('settings.workflow.view');
  const canEditWorkflow = isRootAdmin || hasPermission('settings.workflow.edit');

  // 🔍 Load tenant information
  useEffect(() => {
    const loadTenantInfo = async () => {
      if (!currentUser || isRootAdmin || !activeTenantId) return;
      
      setLoadingTenantInfo(true);
      try {
        const response = await tenantsAPI.getMyTenant();
        if (response.success) {
          setTenantInfo(response.data);
        }
      } catch (error) {
        console.error('❌ Error loading tenant info:', error);
      } finally {
        setLoadingTenantInfo(false);
      }
    };

    loadTenantInfo();
  }, [currentUser, isRootAdmin, activeTenantId]);

  // 🔍 Load tenant users for workflow assignment
  useEffect(() => {
    const loadTenantUsers = async () => {
      console.log('🔄 [loadTenantUsers] Starting...');
      console.log('   activeTenantId:', activeTenantId);
      console.log('   isRootAdmin:', isRootAdmin);
      console.log('   currentUser:', currentUser);
      
      if (!activeTenantId || isRootAdmin) {
        console.log('⚠️ Skipping tenant users load - no tenantId or ROOT_ADMIN');
        return;
      }
      
      setLoadingUsers(true);
      try {
        console.log(`🔍 Calling usersAPI.list()...`);
        const response = await usersAPI.list();
        console.log('📦 Raw API response type:', typeof response);
        console.log('📦 Raw API response:', response);
        console.log('📦 Is Array?:', Array.isArray(response));
        console.log('📦 Has success property?:', 'success' in (response || {}));
        
        let usersToSet = [];
        
        // L'intercepteur axios retourne directement les données
        if (response && typeof response === 'object' && 'success' in response && response.success && response.data) {
          // Format: { success: true, data: [...] }
          console.log('✅ Format 1: { success: true, data: [...] }');
          usersToSet = response.data.filter(user => user.is_active !== false && user.is_active !== 0);
        } else if (Array.isArray(response)) {
          // Format direct: [...]
          console.log('✅ Format 2: Array direct');
          usersToSet = response.filter(user => user.is_active !== false && user.is_active !== 0);
        } else {
          console.warn('⚠️ Unexpected response format:', response);
        }
        
        console.log(`✅ Setting ${usersToSet.length} users`);
        setTenantUsers(usersToSet);
        
        usersToSet.forEach((user, idx) => {
          console.log(`  ${idx + 1}. 👤 ${user.name} (${user.email}) - Role: ${user.role_name || 'None'} - Active: ${user.is_active}`);
        });
      } catch (error) {
        console.error('❌ Error loading tenant users:', error);
        console.error('   Error message:', error.message);
        console.error('   Error stack:', error.stack);
        setTenantUsers([]);
      } finally {
        setLoadingUsers(false);
        console.log('🏁 [loadTenantUsers] Finished');
      }
    };

    loadTenantUsers();
  }, [activeTenantId, isRootAdmin]);

  // 🔍 Debug permissions and tenant users
  useEffect(() => {
    console.log(`⚙️ Settings.tsx mounted - User: ${currentUser?.name || 'ROOT_ADMIN'}, Role: ${currentUser?.role || 'ROOT_ADMIN'}, TenantId: ${activeTenantId}, isRootAdmin: ${isRootAdmin}`);
    console.log(`⚙️ Settings permissions:`, {
      isRootAdmin,
      canViewCompany,
      canEditCompany,
      canViewDocuments,
      canEditDocuments,
      canViewWorkflow,
      canEditWorkflow
    });
    console.log(`🔒 Tenant Users for Workflow (${activeTenantId}):`, tenantUsers.length, 'users');
    tenantUsers.forEach(user => {
      console.log(`  👤 ${user.name} (${user.email}) - ${user.role_name || 'No role'}`);
    });
  }, [currentUser, activeTenantId, isRootAdmin, canViewCompany, canEditCompany, canViewDocuments, canEditDocuments, canViewWorkflow, canEditWorkflow, tenantUsers]);

  // 🔒 Helper functions to update settings for current tenant
  const updateCompanySettings = (newSettings: CompanySettings) => {
    if (!activeTenantId) return;
    
    const existingIndex = allCompanySettings.findIndex(s => s.tenantId === activeTenantId);
    if (existingIndex >= 0) {
      const updated = [...allCompanySettings];
      updated[existingIndex] = newSettings;
      setAllCompanySettings(updated);
    } else {
      setAllCompanySettings([...allCompanySettings, newSettings]);
    }
  };

  const updateDocSettings = (newSettings: DocumentSettings) => {
    if (!activeTenantId) return;
    
    const existingIndex = allDocSettings.findIndex(s => s.tenantId === activeTenantId);
    if (existingIndex >= 0) {
      const updated = [...allDocSettings];
      updated[existingIndex] = newSettings;
      setAllDocSettings(updated);
    } else {
      setAllDocSettings([...allDocSettings, newSettings]);
    }
  };

  const updateWorkflowSettings = (newSettings: any) => {
    if (!activeTenantId) return;
    
    const existingIndex = allWorkflowSettings.findIndex(s => s.tenantId === activeTenantId);
    if (existingIndex >= 0) {
      const updated = [...allWorkflowSettings];
      updated[existingIndex] = newSettings;
      setAllWorkflowSettings(updated);
    } else {
      setAllWorkflowSettings([...allWorkflowSettings, newSettings]);
    }
  };

  // Local state for form inputs
  const [localCompanySettings, setLocalCompanySettings] = useState<CompanySettings>(companySettings);
  const [localDocSettings, setLocalDocSettings] = useState<DocumentSettings>(docSettings);
  
  // Track previous values to detect actual changes (not just re-renders)
  const prevCompanySettingsRef = useRef<string>('');
  const prevDocSettingsRef = useRef<string>('');
  const prevTenantIdRef = useRef<string | null>(null);

  // Update local state when data loads from API or when tenant changes
  useEffect(() => {
    const companySettingsJson = JSON.stringify(companySettings);
    const docSettingsJson = JSON.stringify(docSettings);
    const tenantChanged = prevTenantIdRef.current !== activeTenantId;
    const companyDataChanged = prevCompanySettingsRef.current !== companySettingsJson;
    const docDataChanged = prevDocSettingsRef.current !== docSettingsJson;
    
    // Update if data actually changed OR tenant changed
    if (tenantChanged || companyDataChanged || docDataChanged) {
      console.log('📥 Updating Settings state from context:', { 
        tenantChanged, 
        companyDataChanged,
        docDataChanged
      });
      console.log('   📋 Company Settings:', JSON.stringify(companySettings, null, 2));
      console.log('   📋 Document Settings:', JSON.stringify(docSettings, null, 2));
      setLocalCompanySettings(companySettings);
      setLocalDocSettings(docSettings);
      prevCompanySettingsRef.current = companySettingsJson;
      prevDocSettingsRef.current = docSettingsJson;
      prevTenantIdRef.current = activeTenantId;
    }
  }, [companySettings, docSettings, activeTenantId]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setLocalCompanySettings({
          ...localCompanySettings,
          logoUrl: base64String
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const showNotification = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setShowToast({ message, type });
    setTimeout(() => setShowToast(null), 4000);
  };

  const handleSaveCompany = async () => {
    try {
      // 💾 Transform camelCase to snake_case and save to database via API
      const dataForDB = mapCompanySettingsToDB(localCompanySettings);
      console.log('📤 Sending company settings to API:', dataForDB);
      
      await settingsAPI.updateCompany(dataForDB);
      
      // ✅ Update local state after successful save
      updateCompanySettings(localCompanySettings);
      setShowSaveModal(true);
      setTimeout(() => setShowSaveModal(false), 2000);
    } catch (error) {
      console.error('❌ Error saving company settings:', error);
      alert('Erreur lors de la sauvegarde des paramètres entreprise');
    }
  };

  const handleSaveDocuments = async () => {
    try {
      // 💾 Transform camelCase to snake_case and save to database via API
      const dataForDB = mapDocumentSettingsToDB(localDocSettings);
      console.log('📤 Sending document settings to API:', dataForDB);
      
      await settingsAPI.updateDocuments(dataForDB);
      
      // ✅ Update local state after successful save
      updateDocSettings(localDocSettings);
      setShowSaveModal(true);
      setTimeout(() => setShowSaveModal(false), 2000);
    } catch (error) {
      console.error('❌ Error saving document settings:', error);
      alert('Erreur lors de la sauvegarde des paramètres documents');
    }
  };

  const handleSaveWorkflow = async () => {
    try {
      console.log('💾 Saving workflow rules to database...');
      const context = workflowContext === 'INVOICE' ? 'sales' : workflowContext === 'EXPENSE' ? 'expense' : 'purchase';
      const rules = context === 'sales' ? workflowSettings.rules : context === 'expense' ? workflowSettings.expenseRules : workflowSettings.purchaseRules;
      
      // Pour chaque règle, créer ou mettre à jour dans la base de données
      for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        const ruleData = {
          tenantId: activeTenantId,
          entityType: workflowContext, // 'INVOICE', 'ORDER' or 'EXPENSE'
          role: rule.role,
          approvers: [rule.approverId], // Format array for backend
          condition: {
            threshold: rule.threshold
          },
          priority: i + 1, // Level = position in array (1-based)
          isActive: true
        };
        
        // Si l'ID commence par 'rule_', c'est une nouvelle règle à créer
        if (rule.id.startsWith('rule_')) {
          console.log('📤 Creating new rule:', ruleData);
          await workflowAPI.createRule(ruleData);
        } else {
          // Tenter de mettre à jour la règle existante
          try {
            console.log('📤 Updating rule:', rule.id, ruleData);
            await workflowAPI.updateRule(rule.id, ruleData);
          } catch (updateError: any) {
            // Si la règle n'existe pas (404), la créer à la place
            if (updateError.message && updateError.message.includes('not found')) {
              console.warn('⚠️ Règle introuvable, création d\'une nouvelle règle à la place');
              await workflowAPI.createRule(ruleData);
            } else {
              // Autre erreur - la propager
              throw updateError;
            }
          }
        }
      }
      
      console.log('✅ Workflow rules saved successfully');
      
      // Recharger les règles depuis l'API pour synchroniser l'état
      await loadWorkflowSettingsFromAPI();
      
      setShowSaveModal(true);
      setTimeout(() => setShowSaveModal(false), 2000);
    } catch (error) {
      console.error('❌ Error saving workflow rules:', error);
      showNotification('Erreur lors de la sauvegarde des règles de workflow', 'error');
    }
  };

  // Workflow management
  const addWorkflowRule = () => {
    const context = workflowContext === 'INVOICE' ? 'sales' : workflowContext === 'EXPENSE' ? 'expense' : 'purchase';
    const currentRulesList = context === 'sales' ? workflowSettings.rules : context === 'expense' ? workflowSettings.expenseRules : workflowSettings.purchaseRules;
    const nextLevel = currentRulesList.length + 1;
    const newRule: WorkflowRule = {
      id: `rule_${Date.now()}`,
      role: '',
      approverId: '',
      threshold: 0,
      level: nextLevel
    };
    
    // Update the appropriate rules array based on context
    if (context === 'sales') {
      const updatedSettings = {
        ...workflowSettings,
        rules: [...workflowSettings.rules, newRule],
        tenantId: activeTenantId || ''
      };
      updateWorkflowSettings(updatedSettings);
    } else if (context === 'expense') {
      const updatedSettings = {
        ...workflowSettings,
        expenseRules: [...workflowSettings.expenseRules, newRule],
        tenantId: activeTenantId || ''
      };
      updateWorkflowSettings(updatedSettings);
    } else {
      const updatedSettings = {
        ...workflowSettings,
        purchaseRules: [...workflowSettings.purchaseRules, newRule],
        tenantId: activeTenantId || ''
      };
      updateWorkflowSettings(updatedSettings);
    }
  };

  const removeWorkflowRule = async (ruleId: string) => {
    const context = workflowContext === 'INVOICE' ? 'sales' : workflowContext === 'EXPENSE' ? 'expense' : 'purchase';
    
    try {
      // Si l'ID commence par 'rule_', c'est une règle locale non encore sauvegardée
      // On la supprime juste de l'état local sans appeler l'API
      if (!ruleId.startsWith('rule_')) {
        try {
          // Règle existante en base de données - supprimer via API
          await workflowAPI.deleteRule(ruleId);
        } catch (apiError: any) {
          // Si la règle n'existe plus en base (404), on la supprime quand même de l'état local
          if (apiError.message && apiError.message.includes('not found')) {
            console.warn('⚠️ Règle introuvable en base, suppression de l\'état local uniquement');
          } else {
            // Autre erreur - on la propage
            throw apiError;
          }
        }
      }
      
      showNotification('Règle supprimée avec succès', 'success');
      
      // Update local state
      if (context === 'sales') {
        const updatedSettings = {
          ...workflowSettings,
          rules: workflowSettings.rules.filter(r => r.id !== ruleId),
          tenantId: activeTenantId || ''
        };
        updateWorkflowSettings(updatedSettings);
      } else if (context === 'expense') {
        const updatedSettings = {
          ...workflowSettings,
          expenseRules: workflowSettings.expenseRules.filter(r => r.id !== ruleId),
          tenantId: activeTenantId || ''
        };
        updateWorkflowSettings(updatedSettings);
      } else {
        const updatedSettings = {
          ...workflowSettings,
          purchaseRules: workflowSettings.purchaseRules.filter(r => r.id !== ruleId),
          tenantId: activeTenantId || ''
        };
        updateWorkflowSettings(updatedSettings);
      }
    } catch (error) {
      console.error('Failed to delete workflow rule:', error);
      showNotification('Erreur lors de la suppression de la règle', 'error');
    }
  };

  const updateWorkflowRule = (ruleId: string, field: keyof WorkflowRule, value: any) => {
    const context = workflowContext === 'INVOICE' ? 'sales' : workflowContext === 'EXPENSE' ? 'expense' : 'purchase';
    
    if (context === 'sales') {
      const updatedSettings = {
        ...workflowSettings,
        rules: workflowSettings.rules.map(r =>
          r.id === ruleId ? { ...r, [field]: value } : r
        ),
        tenantId: activeTenantId || ''
      };
      updateWorkflowSettings(updatedSettings);
    } else if (context === 'expense') {
      const updatedSettings = {
        ...workflowSettings,
        expenseRules: workflowSettings.expenseRules.map(r =>
          r.id === ruleId ? { ...r, [field]: value } : r
        ),
        tenantId: activeTenantId || ''
      };
      updateWorkflowSettings(updatedSettings);
    } else {
      const updatedSettings = {
        ...workflowSettings,
        purchaseRules: workflowSettings.purchaseRules.map(r =>
          r.id === ruleId ? { ...r, [field]: value } : r
        ),
        tenantId: activeTenantId || ''
      };
      updateWorkflowSettings(updatedSettings);
    }
  };

  const toggleWorkflow = async (enabled: boolean) => {
    const context = workflowContext === 'INVOICE' ? 'sales' : workflowContext === 'EXPENSE' ? 'expense' : 'purchase';
    
    try {
      const entityType = workflowContext; // 'INVOICE', 'ORDER', or 'EXPENSE'
      const currentRules = context === 'sales' ? workflowSettings.rules : context === 'expense' ? workflowSettings.expenseRules : workflowSettings.purchaseRules;
      
      // If there are existing rules, update their is_active status in DB
      if (currentRules.length > 0) {
        await Promise.all(currentRules.map(async (rule, index) => {
          await workflowAPI.updateRule(rule.id, {
            tenantId: activeTenantId || '',
            entityType: entityType,
            condition: { threshold: rule.threshold },
            approvers: [rule.approverId],
            priority: index + 1,
            isActive: enabled
          });
        }));
        
        // Update local state - update the isActive flag on existing rules
        if (context === 'sales') {
          const updatedSettings = {
            ...workflowSettings,
            rules: workflowSettings.rules.map(rule => ({
              ...rule,
              isActive: enabled
            })),
            tenantId: activeTenantId || ''
          };
          updateWorkflowSettings(updatedSettings);
        } else if (context === 'expense') {
          const updatedSettings = {
            ...workflowSettings,
            expenseRules: workflowSettings.expenseRules.map(rule => ({
              ...rule,
              isActive: enabled
            })),
            tenantId: activeTenantId || ''
          };
          updateWorkflowSettings(updatedSettings);
        } else {
          const updatedSettings = {
            ...workflowSettings,
            purchaseRules: workflowSettings.purchaseRules.map(rule => ({
              ...rule,
              isActive: enabled
            })),
            tenantId: activeTenantId || ''
          };
          updateWorkflowSettings(updatedSettings);
        }
        
        showNotification(
          enabled ? 'Workflow activé avec succès' : 'Workflow désactivé avec succès',
          'success'
        );
      } else {
        // No rules yet - just update local state to show/hide the rules section
        if (context === 'sales') {
          const updatedSettings = {
            ...workflowSettings,
            autoApproveLimit: enabled ? 1000 : 0,
            tenantId: activeTenantId || ''
          };
          updateWorkflowSettings(updatedSettings);
        } else if (context === 'expense') {
          const updatedSettings = {
            ...workflowSettings,
            expenseAutoApproveLimit: enabled ? 1000 : 0,
            tenantId: activeTenantId || ''
          };
          updateWorkflowSettings(updatedSettings);
        } else {
          const updatedSettings = {
            ...workflowSettings,
            purchaseAutoApproveLimit: enabled ? 1000 : 0,
            tenantId: activeTenantId || ''
          };
          updateWorkflowSettings(updatedSettings);
        }
        
        if (enabled) {
          showNotification(
            `Section workflow activée. Ajoutez vos règles d'approbation.`,
            'success'
          );
        }
      }
    } catch (error) {
      console.error('Failed to toggle workflow:', error);
      showNotification('Erreur lors de la mise à jour du workflow', 'error');
    }
  };

  // 🎨 Render Company Tab
  const renderCompanyTab = () => {
    return (
      <div className="space-y-6">
        {/* Company Information */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-xl flex items-center justify-center flex-shrink-0">
              <Building className="text-blue-600 dark:text-blue-400" size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('settings.company.infoTitle')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.company.infoDesc')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Company Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.nameLabel')} *
              </label>
              <input
                type="text"
                value={localCompanySettings.name}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, name: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="GestApp"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.emailLabel')} *
              </label>
              <input
                type="email"
                value={localCompanySettings.email}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, email: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="contact@gestapp.com"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.phoneLabel')}
              </label>
              <input
                type="tel"
                value={localCompanySettings.phone}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, phone: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="+243 XX XXX XXXX"
              />
            </div>

            {/* Address */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.addressLabel')}
              </label>
              <textarea
                value={localCompanySettings.address}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, address: e.target.value })}
                disabled={!canEditCompany}
                rows={2}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                placeholder={t('settings.company.addressPlaceholder')}
              />
            </div>
          </div>
        </div>

        {/* Company Logo */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-4">
            <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
              <Upload className="text-purple-600 dark:text-purple-400" size={20} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-1">{t('settings.company.logoTitle')}</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.company.logoDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-4 items-start">
            {localCompanySettings.logoUrl && (
              <div className="w-32 h-32 border-2 border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
                <img
                  src={localCompanySettings.logoUrl}
                  alt="Company Logo"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            )}
            
            <div className="flex-1">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                disabled={!canEditCompany}
                className="hidden"
              />
              <button
                onClick={() => logoInputRef.current?.click()}
                disabled={!canEditCompany}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg transition-colors flex items-center gap-2"
              >
                <Upload size={18} />
                {localCompanySettings.logoUrl ? t('settings.company.changeLogo') : t('settings.company.uploadLogo')}
              </button>
            </div>
          </div>
        </div>

        {/* Legal Information */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
              <FileText className="text-green-600 dark:text-green-400" size={20} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-1">{t('settings.company.legalTitle')}</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.company.legalDesc')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* RCCM */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                RCCM
              </label>
              <input
                type="text"
                value={localCompanySettings.rccm}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, rccm: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="CD/KNG/RCCM/XX-X-XXXXX"
              />
            </div>

            {/* ID Nat */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.idNat')}
              </label>
              <input
                type="text"
                value={localCompanySettings.idNat}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, idNat: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="01-XXX-NXXXXXX"
              />
            </div>

            {/* NIF */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.nifLabel')}
              </label>
              <input
                type="text"
                value={localCompanySettings.nif}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, nif: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="AXXXXXXXXXX"
              />
            </div>

            {/* TVA */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.tvaNum')}
              </label>
              <input
                type="text"
                value={localCompanySettings.tvaNum}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, tvaNum: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="AXXXXXXXXXX"
              />
            </div>

            {/* Capital Social */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.capital')}
              </label>
              <input
                type="text"
                value={localCompanySettings.capitalSocial}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, capitalSocial: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="10000 USD"
              />
            </div>

            {/* Bank Reference */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.company.bankRef')}
              </label>
              <input
                type="text"
                value={localCompanySettings.bankReference}
                onChange={(e) => setLocalCompanySettings({ ...localCompanySettings, bankReference: e.target.value })}
                disabled={!canEditCompany}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder={t('settings.company.bankRefPlaceholder')}
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        {canEditCompany && (
          <div className="flex justify-end">
            <button
              onClick={handleSaveCompany}
              className="px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg hover:shadow-xl"
            >
              <Save size={18} />
              {t('settings.save')}
            </button>
          </div>
        )}
      </div>
    );
  };

  // 🎨 Render Documents Tab
  const renderDocumentsTab = () => {
    return (
      <div className="space-y-6">
        {/* Document Numbering */}
        <div className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 border border-purple-200 dark:border-purple-800 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/30 rounded-xl flex items-center justify-center flex-shrink-0">
              <FileText className="text-purple-600 dark:text-purple-400" size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('settings.docs.numberingTitle')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.docs.numberingDesc')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Invoice Prefix */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.invoicePrefix')}
              </label>
              <input
                type="text"
                value={localDocSettings.invoicePrefix}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, invoicePrefix: e.target.value })}
                disabled={!canEditDocuments}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="INV-"
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Ex: INV-2024-001
              </p>
            </div>

            {/* Quote Prefix */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.quotePrefix')}
              </label>
              <input
                type="text"
                value={localDocSettings.quotePrefix}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, quotePrefix: e.target.value })}
                disabled={!canEditDocuments}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="QT-"
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Ex: QT-2024-001
              </p>
            </div>

            {/* Order Prefix */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.orderPrefix')}
              </label>
              <input
                type="text"
                value={localDocSettings.orderPrefix}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, orderPrefix: e.target.value })}
                disabled={!canEditDocuments}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="PO-"
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Ex: PO-2024-001
              </p>
            </div>

            {/* Delivery Note Prefix */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.deliveryPrefix')}
              </label>
              <input
                type="text"
                value={localDocSettings.deliveryNotePrefix}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, deliveryNotePrefix: e.target.value })}
                disabled={!canEditDocuments}
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="DN-"
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Ex: DN-2024-001
              </p>
            </div>
          </div>
        </div>

        {/* Counter Settings */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
              <LayoutTemplate className="text-blue-600 dark:text-blue-400" size={20} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-1">{t('settings.docs.countersTitle')}</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.docs.countersDesc')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {/* Invoice Counter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.invoiceCounter')}
              </label>
              <input
                type="number"
                value={localDocSettings.invoiceCounter}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, invoiceCounter: parseInt(e.target.value) || 1 })}
                disabled={!canEditDocuments}
                min="1"
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Quote Counter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.quoteCounter')}
              </label>
              <input
                type="number"
                value={localDocSettings.quoteCounter}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, quoteCounter: parseInt(e.target.value) || 1 })}
                disabled={!canEditDocuments}
                min="1"
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Order Counter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.orderCounter')}
              </label>
              <input
                type="number"
                value={localDocSettings.orderCounter}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, orderCounter: parseInt(e.target.value) || 1 })}
                disabled={!canEditDocuments}
                min="1"
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>

            {/* Delivery Note Counter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('settings.docs.deliveryCounter')}
              </label>
              <input
                type="number"
                value={localDocSettings.deliveryNoteCounter}
                onChange={(e) => setLocalDocSettings({ ...localDocSettings, deliveryNoteCounter: parseInt(e.target.value) || 1 })}
                disabled={!canEditDocuments}
                min="1"
                className="w-full px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <div className="flex items-start gap-3">
              <Info className="text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" size={18} />
              <div className="text-sm text-yellow-800 dark:text-yellow-200">
                <p className="font-medium mb-1">⚠️ {t('settings.docs.warningTitle')}</p>
                <p>
                  {t('settings.docs.warningText')}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Primary Color Settings */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-10 h-10 bg-pink-100 dark:bg-pink-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
              <Sparkles className="text-pink-600 dark:text-pink-400" size={20} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-1">{t('settings.docs.colorTitle')}</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.docs.colorDesc')}
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {/* Color Picker */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                {t('settings.docs.selectBrandColor')}
              </label>
              
              {/* Predefined Color Palette */}
              <div className="grid grid-cols-8 md:grid-cols-10 gap-3 mb-4">
                {[
                  { name: 'Orange', value: '#EA410C' },
                  { name: 'Rouge', value: '#EF4444' },
                  { name: 'Rose', value: '#EC4899' },
                  { name: 'Violet', value: '#A855F7' },
                  { name: 'Indigo', value: '#6366F1' },
                  { name: 'Bleu', value: '#3B82F6' },
                  { name: 'Cyan', value: '#06B6D4' },
                  { name: 'Teal', value: '#14B8A6' },
                  { name: 'Vert', value: '#10B981' },
                  { name: 'Lime', value: '#84CC16' },
                  { name: 'Jaune', value: '#EAB308' },
                  { name: 'Ambre', value: '#F59E0B' },
                  { name: 'Gris', value: '#6B7280' },
                  { name: 'Ardoise', value: '#475569' },
                  { name: 'Zinc', value: '#52525B' },
                  { name: 'Noir', value: '#1F2937' }
                ].map((color) => (
                  <button
                    key={color.value}
                    type="button"
                    onClick={() => !canEditDocuments ? null : setLocalDocSettings({ 
                      ...localDocSettings, 
                      primaryColor: color.value 
                    })}
                    disabled={!canEditDocuments}
                    className={`group relative w-12 h-12 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                      localDocSettings.primaryColor === color.value
                        ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                        : 'hover:scale-105 hover:shadow-md'
                    }`}
                    style={{ backgroundColor: color.value }}
                    title={color.name}
                  >
                    {/* Selected Checkmark */}
                    {localDocSettings.primaryColor === color.value && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Check size={20} className="text-white drop-shadow-lg" strokeWidth={3} />
                      </div>
                    )}
                    
                    {/* Tooltip */}
                    <span className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                      {color.name}
                    </span>
                  </button>
                ))}
              </div>

              {/* Custom Color Picker */}
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Ou choisissez une couleur personnalisée
                  </label>
                  <div className="flex gap-3">
                    <input
                      type="color"
                      value={localDocSettings.primaryColor}
                      onChange={(e) => setLocalDocSettings({ ...localDocSettings, primaryColor: e.target.value })}
                      disabled={!canEditDocuments}
                      className="w-16 h-12 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed border-2 border-gray-300 dark:border-gray-600"
                    />
                    <input
                      type="text"
                      value={localDocSettings.primaryColor}
                      onChange={(e) => setLocalDocSettings({ ...localDocSettings, primaryColor: e.target.value })}
                      disabled={!canEditDocuments}
                      className="flex-1 px-4 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-pink-500 disabled:opacity-50 disabled:cursor-not-allowed font-mono"
                      placeholder="#EA410C"
                      pattern="^#[0-9A-Fa-f]{6}$"
                    />
                  </div>
                </div>
                
                {/* Color Preview */}
                <div className="text-center">
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">{t('settings.docs.previewLabel')}</p>
                  <div 
                    className="w-20 h-12 rounded-lg border-2 border-gray-300 dark:border-gray-600 shadow-sm"
                    style={{ backgroundColor: localDocSettings.primaryColor }}
                  />
                </div>
              </div>
            </div>

            {/* Preview Elements */}
            <div className="p-4 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-lg">
              <p className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-3">
                {t('settings.docs.applyPreview')}
              </p>
              <div className="space-y-3">
                {/* Table Header Preview */}
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{t('settings.docs.tableHeaderPreview')}</p>
                  <div 
                    className="px-4 py-2 rounded"
                    style={{ backgroundColor: localDocSettings.primaryColor }}
                  >
                    <span className="text-white font-semibold text-sm">Description | Prix | Quantité | Total</span>
                  </div>
                </div>
                
                {/* INVOICE Text Preview */}
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{t('settings.docs.invoiceTextPreview')}</p>
                  <div className="bg-white dark:bg-gray-800 p-3 rounded border border-gray-200 dark:border-gray-700">
                    <p 
                      className="text-2xl font-bold text-right"
                      style={{ color: localDocSettings.primaryColor }}
                    >
                      INVOICE
                    </p>
                  </div>
                </div>
                
                {/* Footer Line Preview */}
                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{t('settings.docs.footerLinePreview')}</p>
                  <div className="bg-white dark:bg-gray-800 p-3 rounded border border-gray-200 dark:border-gray-700">
                    <div 
                      className="h-1 rounded-full"
                      style={{ backgroundColor: localDocSettings.primaryColor }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Template Settings - MASQUÉ: Un seul template disponible */}
        {false && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center flex-shrink-0">
              <FileType className="text-green-600 dark:text-green-400" size={20} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-1">Modèles de Factures</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Choisissez parmi 10 modèles professionnels pour vos documents PDF
              </p>
            </div>
          </div>

          {/* Template Gallery */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              { value: 'MODERN_ORANGE', name: 'Modern Orange', color: 'from-orange-500 to-orange-600', icon: '🔶' },
              { value: 'BLUE_CORPORATE', name: 'Blue Corporate', color: 'from-blue-600 to-blue-700', icon: '💼' },
              { value: 'GREEN_MINIMAL', name: 'Green Minimal', color: 'from-green-500 to-green-600', icon: '🍃' },
              { value: 'PURPLE_CREATIVE', name: 'Purple Creative', color: 'from-purple-500 to-pink-500', icon: '🎨' },
              { value: 'DARK_ELEGANT', name: 'Dark Elegant', color: 'from-gray-800 to-gray-900', icon: '✨' },
              { value: 'RED_DYNAMIC', name: 'Red Dynamic', color: 'from-red-500 to-red-600', icon: '⚡' },
              { value: 'TEAL_FRESH', name: 'Teal Fresh', color: 'from-teal-500 to-cyan-500', icon: '💎' },
              { value: 'GRADIENT_PRO', name: 'Gradient Pro', color: 'from-indigo-500 to-purple-600', icon: '🌈' },
              { value: 'CLASSIC_GRAY', name: 'Classic Gray', color: 'from-gray-600 to-gray-700', icon: '📋' },
              { value: 'LUXURY_GOLD', name: 'Luxury Gold', color: 'from-yellow-600 to-amber-600', icon: '👑' }
            ].map((template) => (
              <button
                key={template.value}
                onClick={() => !canEditDocuments ? null : setLocalDocSettings({ 
                  ...localDocSettings, 
                  templateStyle: template.value as any 
                })}
                disabled={!canEditDocuments}
                className={`relative p-4 rounded-xl border-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  localDocSettings.templateStyle === template.value
                    ? 'border-blue-500 shadow-lg scale-105'
                    : 'border-gray-200 dark:border-gray-700 hover:border-blue-300 hover:shadow-md'
                }`}
              >
                {/* Preview Card */}
                <div className="space-y-2">
                  {/* Header with gradient */}
                  <div className={`h-16 rounded-lg bg-gradient-to-br ${template.color} flex items-center justify-center text-3xl`}>
                    {template.icon}
                  </div>
                  
                  {/* Template Name */}
                  <div className="text-center">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      {template.name}
                    </p>
                  </div>
                  
                  {/* Selected Badge */}
                  {localDocSettings.templateStyle === template.value && (
                    <div className="absolute top-2 right-2 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                      <Check size={16} className="text-white" />
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>

          {/* Template Info */}
          <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
            <div className="flex gap-3">
              <Info size={20} className="text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-900 dark:text-blue-100">
                <p className="font-medium mb-1">À propos des modèles</p>
                <p className="text-blue-800 dark:text-blue-200">
                  Chaque modèle est isolé par tenant. Votre choix s'appliquera uniquement à vos factures, devis et documents.
                  Les modèles sont conçus pour être professionnels, modernes et adaptés à différents secteurs d'activité.
                </p>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Save Button */}
        {canEditDocuments && (
          <div className="flex justify-end">
            <button
              onClick={handleSaveDocuments}
              className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-lg font-medium transition-all flex items-center gap-2 shadow-lg hover:shadow-xl"
            >
              <Save size={18} />
              {t('settings.save')}
            </button>
          </div>
        )}
      </div>
    );
  };

  // 🎨 Render Workflow Tab
  const renderWorkflowTab = () => {
    const context = workflowContext === 'INVOICE' ? 'sales' : workflowContext === 'EXPENSE' ? 'expense' : 'purchase';
    // Get the appropriate rules and enabled state based on context
    const currentRules = context === 'sales' ? workflowSettings.rules : context === 'expense' ? workflowSettings.expenseRules : workflowSettings.purchaseRules;
    const currentLimit = context === 'sales' ? workflowSettings.autoApproveLimit : context === 'expense' ? workflowSettings.expenseAutoApproveLimit : workflowSettings.purchaseAutoApproveLimit;
    // Workflow is enabled if: has rules with at least one active, OR no rules but limit > 0 (to allow adding first rule)
    const isEnabled = currentRules.length > 0 
      ? currentRules.some(rule => rule.isActive !== false)
      : currentLimit > 0;

    return (
      <div className="space-y-6">
        {/* Workflow Context Selector */}
        <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-xl flex items-center justify-center flex-shrink-0">
              <GitPullRequest className="text-blue-600 dark:text-blue-400" size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('settings.workflow.title')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                {t('settings.workflow.desc')}
              </p>
              
              {/* Context Tabs */}
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setWorkflowContext('INVOICE')}
                  className={`px-4 py-2 rounded-lg font-medium transition-all ${
                    workflowContext === 'INVOICE'
                      ? 'bg-blue-600 text-white shadow-lg'
                      : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                  }`}
                >
                  <FileText size={16} className="inline mr-2" />
                  {t('settings.workflow.salesInvoices')}
                </button>
                <button
                  onClick={() => setWorkflowContext('ORDER')}
                  className={`px-4 py-2 rounded-lg font-medium transition-all ${
                    workflowContext === 'ORDER'
                      ? 'bg-purple-600 text-white shadow-lg'
                      : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                  }`}
                >
                  <CreditCard size={16} className="inline mr-2" />
                  {t('settings.workflow.purchaseOrders')}
                </button>
                <button
                  onClick={() => setWorkflowContext('EXPENSE')}
                  className={`px-4 py-2 rounded-lg font-medium transition-all ${
                    workflowContext === 'EXPENSE'
                      ? 'bg-red-600 text-white shadow-lg'
                      : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                  }`}
                >
                  <Wallet size={16} className="inline mr-2" />
                  {t('settings.workflow.expenses')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Enable/Disable Workflow */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-semibold text-gray-900 dark:text-white mb-1">
                {t('settings.workflow.enableFor').replace('{context}', workflowContext === 'INVOICE' ? t('settings.workflow.ctxInvoices') : workflowContext === 'EXPENSE' ? t('settings.workflow.ctxExpenses') : t('settings.workflow.ctxOrders'))}
              </h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('settings.workflow.enableDesc')}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => toggleWorkflow(e.target.checked)}
                disabled={!canEditWorkflow}
                className="sr-only peer"
              />
              <div className="w-14 h-7 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 dark:peer-focus:ring-blue-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:start-[4px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all dark:border-gray-600 peer-checked:bg-blue-600"></div>
            </label>
          </div>
        </div>

        {/* Workflow Rules */}
        {isEnabled && (
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h4 className="font-semibold text-gray-900 dark:text-white mb-1">{t('settings.workflow.rulesTitle')}</h4>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {t('settings.workflow.rulesDesc')}
                </p>
              </div>
              {canEditWorkflow && (
                <button
                  onClick={addWorkflowRule}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                >
                  <Plus size={18} />
                  {t('settings.workflow.addRule')}
                </button>
              )}
            </div>

            {currentRules.length === 0 ? (
              <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                <GitPullRequest size={48} className="mx-auto mb-4 opacity-50" />
                <p>{t('settings.workflow.noRules')}</p>
                <p className="text-sm mt-2">{t('settings.workflow.noRulesHint')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {currentRules.map((rule, index) => (
                  <div
                    key={rule.id}
                    className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-blue-600 dark:text-blue-400">
                        {index + 1}
                      </div>
                      
                      <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Role/Step Name */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            {t('settings.workflow.stepName')}
                          </label>
                          <input
                            type="text"
                            value={rule.role}
                            onChange={(e) => updateWorkflowRule(rule.id, 'role', e.target.value)}
                            disabled={!canEditWorkflow}
                            placeholder={t('settings.workflow.stepPlaceholder')}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-50"
                          />
                        </div>

                        {/* Approver */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            {t('settings.workflow.approver')}
                          </label>
                          <select
                            value={rule.approverId}
                            onChange={(e) => updateWorkflowRule(rule.id, 'approverId', e.target.value)}
                            disabled={!canEditWorkflow || loadingUsers}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-50"
                          >
                            <option value="">
                              {loadingUsers ? t('settings.workflow.loadingUsers') : t('settings.workflow.selectUser')}
                            </option>
                            {tenantUsers.map(user => (
                              <option key={user.id} value={user.id}>
                                {user.name} {user.role_name ? `(${user.role_name})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Threshold */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            {t('settings.workflow.threshold')}
                          </label>
                          <input
                            type="number"
                            value={rule.threshold}
                            onChange={(e) => {
                              const val = e.target.value;
                              // Permettre le champ vide temporairement pendant la saisie
                              if (val === '' || val === '-') {
                                updateWorkflowRule(rule.id, 'threshold', 0);
                              } else {
                                const parsed = parseFloat(val);
                                if (!isNaN(parsed)) {
                                  updateWorkflowRule(rule.id, 'threshold', parsed);
                                }
                              }
                            }}
                            disabled={!canEditWorkflow}
                            placeholder="0.00"
                            min="0"
                            step="100"
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:opacity-50"
                          />
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {t('settings.workflow.thresholdHint')}
                          </p>
                        </div>
                      </div>

                      {/* Delete Button */}
                      {canEditWorkflow && (
                        <button
                          onClick={() => removeWorkflowRule(rule.id)}
                          className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                          title={t('settings.workflow.deleteTitle')}
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Info Box */}
            <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
              <div className="flex gap-3">
                <Info size={20} className="text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-blue-900 dark:text-blue-100">
                  <p className="font-medium mb-1">{t('settings.workflow.howItWorks')}</p>
                  <ul className="list-disc list-inside space-y-1 text-blue-800 dark:text-blue-200">
                    <li>{t('settings.workflow.how1')}</li>
                    <li>{t('settings.workflow.how2')}</li>
                    <li>{t('settings.workflow.how3')}</li>
                    <li>{t('settings.workflow.how4')}</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Save Button */}
        {canEditWorkflow && (
          <div className="flex justify-end">
            <button
              onClick={handleSaveWorkflow}
              className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium shadow-lg transition-all"
            >
              <Save size={20} />
              {t('settings.workflow.saveConfig')}
            </button>
          </div>
        )}
      </div>
    );
  };

  // 🎨 Main Render
  return (
    <div className="space-y-6">
      {/* ROOT_ADMIN Guard - Must login to tenant first */}
      {!activeTenantId && isRootAdmin && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-8">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/50 rounded-full flex items-center justify-center flex-shrink-0">
              <Building className="text-blue-600 dark:text-blue-400" size={24} />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-blue-900 dark:text-blue-100 mb-2">
                {t('settings.rootAdmin.selectTenant')}
              </h3>
              <p className="text-sm text-blue-700 dark:text-blue-300 mb-4">
                {t('settings.rootAdmin.desc')}
              </p>
              <div className="bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-700 rounded-lg p-4 space-y-2">
                <p className="text-sm font-medium text-gray-900 dark:text-white">{t('settings.rootAdmin.options')}</p>
                <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1 ml-4 list-disc">
                  <li>{t('settings.rootAdmin.adminOption')}</li>
                  <li>{t('settings.rootAdmin.loginOption')}</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Regular user without tenant */}
      {!activeTenantId && !isRootAdmin && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl p-6 flex items-start gap-4">
          <Info className="text-yellow-600 dark:text-yellow-400 mt-0.5" size={24} />
          <div>
            <h3 className="font-semibold text-yellow-900 dark:text-yellow-100 mb-1">{t('settings.noActiveTenant')}</h3>
            <p className="text-sm text-yellow-700 dark:text-yellow-300">
              {t('settings.noActiveTenantDesc')}
            </p>
          </div>
        </div>
      )}

      {/* Permission Check */}
      {activeTenantId && !canViewCompany && !canViewDocuments && !canViewWorkflow && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6 flex items-start gap-4">
          <Lock className="text-red-600 dark:text-red-400 mt-0.5" size={24} />
          <div>
            <h3 className="font-semibold text-red-900 dark:text-red-100 mb-1">{t('settings.accessDenied')}</h3>
            <p className="text-sm text-red-700 dark:text-red-300">
              {t('settings.accessDeniedDesc')}
            </p>
          </div>
        </div>
      )}

      {activeTenantId && (canViewCompany || canViewDocuments || canViewWorkflow) && (
        <>
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('settings.title')}</h1>
              <p className="text-gray-600 dark:text-gray-400 mt-1">
                {t('settings.subtitle', 'Configuration de votre entreprise et des modules')}
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-gray-200 dark:border-gray-700">
            <nav className="-mb-px flex gap-6">
              {canViewCompany && (
                <button
                  onClick={() => setActiveTab('COMPANY')}
                  className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'COMPANY'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                  }`}
                >
                  <Building size={18} className="inline mr-2" />
                  {t('settings.tab.company')}
                </button>
              )}
              {canViewDocuments && (
                <button
                  onClick={() => setActiveTab('DOCUMENTS')}
                  className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'DOCUMENTS'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                  }`}
                >
                  <FileText size={18} className="inline mr-2" />
                  {t('settings.tab.documents')}
                </button>
              )}
              {canViewWorkflow && (
                <button
                  onClick={() => setActiveTab('WORKFLOW')}
                  className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'WORKFLOW'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                  }`}
                >
                  <GitPullRequest size={18} className="inline mr-2" />
                  {t('settings.tab.workflow')}
                </button>
              )}
              {!isRootAdmin && (
                <button
                  onClick={() => setActiveTab('LICENSE')}
                  className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === 'LICENSE'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                  }`}
                >
                  <Award size={18} className="inline mr-2" />
                  {t('settings.tab.license')}
                </button>
              )}
            </nav>
          </div>

          {/* Tab Content */}
          {activeTab === 'COMPANY' && canViewCompany && renderCompanyTab()}
          {activeTab === 'DOCUMENTS' && canViewDocuments && renderDocumentsTab()}
          {activeTab === 'WORKFLOW' && canViewWorkflow && renderWorkflowTab()}
          {activeTab === 'LICENSE' && !isRootAdmin && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-6">
                {t('settings.license.title')}
              </h2>
              
              {loadingTenantInfo ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="animate-spin text-blue-600" size={32} />
                </div>
              ) : tenantInfo ? (
                <div className="space-y-6">
                  {/* Carte principale de la licence */}
                  <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-lg p-6 border border-blue-200 dark:border-blue-800">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-blue-600 rounded-lg">
                        <Award className="text-white" size={24} />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                          {tenantInfo.license_tier || 'TRIAL'}
                        </h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          {t('settings.license.currentPlan')}
                        </p>
                      </div>
                    </div>
                    
                    {/* Clé de licence */}
                    {tenantInfo.license_key && (
                      <div className="mb-4 p-3 bg-white/50 dark:bg-gray-800/50 rounded-lg">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          {t('settings.license.licenseKey')}
                        </p>
                        <p className="text-sm font-mono font-semibold text-gray-900 dark:text-white">
                          {tenantInfo.license_key}
                        </p>
                      </div>
                    )}
                    
                    <div className="grid grid-cols-2 gap-4 mt-4">
                      <div>
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          {t('settings.license.assignedDate')}
                        </p>
                        <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1">
                          {tenantInfo.license_assigned_at 
                            ? new Date(tenantInfo.license_assigned_at).toLocaleDateString('fr-FR')
                            : t('settings.license.notSet')
                          }
                        </p>
                      </div>

                      <div>
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          {t('settings.license.expiryDate')}
                        </p>
                        <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1">
                          {tenantInfo.license_expires_at 
                            ? new Date(tenantInfo.license_expires_at).toLocaleDateString('fr-FR')
                            : t('settings.license.notSet')
                          }
                        </p>
                      </div>

                      <div>
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          {t('settings.license.duration')}
                        </p>
                        <p className="text-lg font-semibold text-gray-900 dark:text-white mt-1">
                          {tenantInfo.license_duration_months 
                            ? `${tenantInfo.license_duration_months} ${t('settings.license.months')}`
                            : t('settings.license.na')
                          }
                        </p>
                      </div>
                      
                      <div>
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          {t('settings.license.daysRemaining')}
                        </p>
                        <p className="text-lg font-semibold mt-1">
                          {tenantInfo.license_days_remaining !== null && tenantInfo.license_days_remaining !== undefined ? (() => {
                            const daysRemaining = tenantInfo.license_days_remaining;
                            
                            if (daysRemaining < 0) {
                              return <span className="text-red-600 dark:text-red-400 flex items-center gap-1">
                                <Lock size={16} />
                                {t('settings.license.expiredSince').replace('{days}', String(Math.abs(daysRemaining)))}
                              </span>;
                            } else if (daysRemaining === 0) {
                              return <span className="text-orange-600 dark:text-orange-400">{t('settings.license.expiresToday')}</span>;
                            } else if (daysRemaining <= 7) {
                              return <span className="text-orange-600 dark:text-orange-400">{daysRemaining} {daysRemaining > 1 ? t('settings.license.days') : t('settings.license.day')}</span>;
                            } else if (daysRemaining <= 30) {
                              return <span className="text-yellow-600 dark:text-yellow-400">{daysRemaining} {t('settings.license.days')}</span>;
                            } else {
                              return <span className="text-green-600 dark:text-green-400">{daysRemaining} {t('settings.license.days')}</span>;
                            }
                          })() : <span className="text-gray-500">{t('settings.license.na')}</span>}
                        </p>
                      </div>
                    </div>
                    
                    {/* Barre de progression */}
                    {tenantInfo.license_expires_at && tenantInfo.license_assigned_at && (() => {
                      const expiryDate = new Date(tenantInfo.license_expires_at);
                      const assignedDate = new Date(tenantInfo.license_assigned_at);
                      const today = new Date();
                      
                      const totalDays = Math.ceil((expiryDate.getTime() - assignedDate.getTime()) / (1000 * 60 * 60 * 24));
                      const remainingDays = tenantInfo.license_days_remaining;
                      const percentageUsed = Math.max(0, Math.min(100, ((totalDays - remainingDays) / totalDays) * 100));
                      
                      let barColor = 'bg-green-500';
                      if (remainingDays <= 0) barColor = 'bg-red-500';
                      else if (remainingDays <= 7) barColor = 'bg-orange-500';
                      else if (remainingDays <= 30) barColor = 'bg-yellow-500';
                      
                      return (
                        <div className="mt-4">
                          <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400 mb-1">
                            <span>{t('settings.license.validityPeriod')}</span>
                            <span>{t('settings.license.used').replace('{pct}', String(Math.round(percentageUsed)))}</span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                            <div 
                              className={`h-full ${barColor} transition-all duration-300`}
                              style={{ width: `${percentageUsed}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}
                    
                    <div className="mt-4 pt-4 border-t border-blue-200 dark:border-blue-800">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          {t('settings.license.status')}
                        </p>
                        <p className="text-sm font-semibold">
                          {tenantInfo.license_status === 'ASSIGNED' ? (
                            <span className="text-green-600 dark:text-green-400">✓ {t('settings.license.statusActive')}</span>
                          ) : tenantInfo.license_status === 'EXPIRED' ? (
                            <span className="text-red-600 dark:text-red-400">✗ {t('settings.license.statusExpired')}</span>
                          ) : tenantInfo.license_status === 'REVOKED' ? (
                            <span className="text-red-600 dark:text-red-400">✗ {t('settings.license.statusRevoked')}</span>
                          ) : (
                            <span className="text-gray-500">{t('settings.license.statusUnassigned')}</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Informations supplémentaires */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('settings.license.tenantName')}
                      </p>
                      <p className="text-base font-semibold text-gray-900 dark:text-white">
                        {tenantInfo.name}
                      </p>
                    </div>

                    <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('settings.license.slug')}
                      </p>
                      <p className="text-base font-semibold text-gray-900 dark:text-white">
                        {tenantInfo.slug}
                      </p>
                    </div>

                    {tenantInfo.email && (
                      <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          {t('common.email')}
                        </p>
                        <p className="text-base font-semibold text-gray-900 dark:text-white">
                          {tenantInfo.email}
                        </p>
                      </div>
                    )}

                    {tenantInfo.phone && (
                      <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          {t('common.phone')}
                        </p>
                        <p className="text-base font-semibold text-gray-900 dark:text-white">
                          {tenantInfo.phone}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Note de contact */}
                  <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
                    <p className="text-sm text-amber-800 dark:text-amber-200">
                      <Info size={16} className="inline mr-2" />
                      {t('settings.license.contactNote')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  {t('settings.license.noInfo')}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Success Modal */}
      {/* Toast Notification */}
      {showToast && (
        <div className="fixed bottom-4 right-4 z-50 animate-slide-up">
          <div className={`rounded-lg px-6 py-4 shadow-lg flex items-center gap-3 ${
            showToast.type === 'success' ? 'bg-emerald-600 text-white' : 
            showToast.type === 'error' ? 'bg-red-600 text-white' :
            'bg-amber-600 text-white'
          }`}>
            {showToast.type === 'success' && <CheckCircle size={20} />}
            {showToast.type === 'error' && <span className="text-xl">⚠️</span>}
            {showToast.type === 'warning' && <span className="text-xl">⚠️</span>}
            <span className="font-medium">{showToast.message}</span>
          </div>
        </div>
      )}

      {showSaveModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-2xl animate-bounce">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
                <CheckCircle className="text-green-600 dark:text-green-400" size={24} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white">{t('settings.savedToast')}</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">{t('settings.savedToastDesc')}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
