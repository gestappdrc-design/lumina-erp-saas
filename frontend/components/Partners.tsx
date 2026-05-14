
import React, { useState, useEffect } from 'react';
import { Partner, PartnerType, Address } from '../types';
import { useData } from '../DataContext';
import { partnersAPI } from '../services/api';
import { useLanguage } from '../i18n/LanguageContext';
import { ExcelIcon } from './icons/ExcelIcon';
// xlsx is lazy-loaded on demand to keep it out of the initial bundle.
const loadXLSX = () => import('xlsx');
import { 
  Plus, Search, Edit2, Trash2, Phone, Mail, MapPin, 
  ArrowLeft, Save, Building, User, Briefcase, Globe, FileText, Download 
} from 'lucide-react';
import { PartnerStatementView } from './PartnerStatement';

const PartnerTypeBadge = ({ type }: { type: PartnerType }) => {
  const { t } = useLanguage();
  return type === PartnerType.CLIENT ? (
    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200 flex items-center gap-1 w-fit">
      <User size={12} /> {t('partners.client')}
    </span>
  ) : (
    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-purple-50 text-purple-700 border-purple-200 flex items-center gap-1 w-fit">
      <Briefcase size={12} /> {t('partners.supplier')}
    </span>
  );
};

export const PartnersModule: React.FC = () => {
  const { t } = useLanguage();
  const { partners, setPartners, getFilteredPartners, activeTenantId, loadPartnersFromAPI } = useData();
  
  // 🔒 Get tenant-filtered partners
  const tenantPartners = getFilteredPartners();
  
  const [view, setView] = useState<'LIST' | 'FORM' | 'STATEMENT'>('LIST');
  const [filterType, setFilterType] = useState<'ALL' | PartnerType>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const emptyPartner: Partner = {
    id: '',
    name: '',
    type: PartnerType.CLIENT,
    email: '',
    phone: '',
    taxId: '',
    balance: 0,
    address: { street: '', city: '', country: '', zip: '' }
  };

  const [formData, setFormData] = useState<Partner>(emptyPartner);

  // 🔄 Load partners from API on mount
  useEffect(() => {
    loadPartnersFromAPI();
  }, []);

  const handleCreate = () => {
    setFormData({ ...emptyPartner, id: Math.random().toString(36).substr(2, 9) });
    setIsEditing(false);
    setView('FORM');
  };

  const handleEdit = (partner: Partner) => {
    // Parse address if it's a JSON string from backend
    let parsedPartner = { ...partner };
    if (partner.address && typeof partner.address === 'string') {
      try {
        parsedPartner.address = JSON.parse(partner.address);
      } catch (e) {
        console.error('Failed to parse address:', e);
        parsedPartner.address = { street: '', city: '', country: '', zip: '' };
      }
    } else if (!partner.address) {
      parsedPartner.address = { street: '', city: '', country: '', zip: '' };
    }
    setFormData(parsedPartner);
    setIsEditing(true);
    setView('FORM');
  };

  const handleViewStatement = (partner: Partner) => {
    setSelectedPartner(partner);
    setView('STATEMENT');
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this partner?')) return;
    
    try {
      await partnersAPI.delete(id);
      // Reload partners from API after deletion
      await loadPartnersFromAPI();
      console.log('✅ Partner deleted successfully');
    } catch (error: any) {
      console.error('❌ Failed to delete partner:', error);
      const errorMsg = error?.message || String(error);
      if (errorMsg.includes('foreign key constraint')) {
        alert('Cannot delete this partner because it is referenced in invoices or other documents. Please delete related documents first.');
      } else {
        alert('Failed to delete partner. Please try again.');
      }
    }
  };

  const handleSave = async () => {
    if (!formData.name || !formData.email) return alert('Name and Email are required');
    
    setIsSaving(true);
    try {
      if (isEditing) {
        // Update existing partner via API
        const partnerData = {
          ...formData,
          address: JSON.stringify(formData.address) // Convert address object to JSON string
        };
        await partnersAPI.update(formData.id, partnerData);
        console.log('✅ Partner updated successfully');
      } else {
        // Create new partner via API
        const partnerData = {
          name: formData.name,
          type: formData.type,
          email: formData.email,
          phone: formData.phone,
          taxId: formData.taxId,
          balance: formData.balance || 0,
          address: JSON.stringify(formData.address) // Convert address object to JSON string
        };
        await partnersAPI.create(partnerData);
        console.log('✅ Partner created successfully');
      }
      
      // Reload partners from API after save
      await loadPartnersFromAPI();
      setView('LIST');
    } catch (error) {
      console.error('❌ Failed to save partner:', error);
      alert('Failed to save partner. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Apply search and type filters on tenant-filtered data
  const filteredPartners = tenantPartners.filter(p => {
    const matchesType = filterType === 'ALL' || p.type === filterType;
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          p.email.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesType && matchesSearch;
  });

  // Export to Excel (.xlsx)
  const handleExportCSV = async () => {
    const XLSX = await loadXLSX();
    const rows = filteredPartners.map(p => {
      let address = p.address;
      if (typeof address === 'string') {
        try {
          address = JSON.parse(address);
        } catch (e) {
          address = { street: '', city: '', country: '', zip: '' };
        }
      }
      address = address || { street: '', city: '', country: '', zip: '' };

      return {
        Name: p.name ?? '',
        Type: p.type ?? '',
        Email: p.email ?? '',
        Phone: p.phone ?? '',
        'Tax ID': p.taxId ?? '',
        Street: address.street ?? '',
        City: address.city ?? '',
        Country: address.country ?? '',
        Zip: address.zip ?? '',
        Balance: Number(p.balance ?? 0),
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Partners');
    XLSX.writeFile(wb, `partners_export_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Statement View
  if (view === 'STATEMENT' && selectedPartner) {
    return (
      <PartnerStatementView 
        partner={selectedPartner} 
        onBack={() => setView('LIST')}
      />
    );
  }

  if (view === 'FORM') {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button 
            onClick={() => setView('LIST')} 
            className="flex items-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={18} className="mr-2" /> Back to List
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {isEditing ? 'Edit Partner' : 'New Partner'}
          </h1>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-8">
            {/* General Info */}
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-6 flex items-center gap-2">
              <Building className="text-primary-500" size={20} /> General Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Company / Name</label>
                <input 
                  type="text" 
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="Acme Corp"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Partner Type</label>
                <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                  <button 
                    onClick={() => setFormData({...formData, type: PartnerType.CLIENT})}
                    className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${
                      formData.type === PartnerType.CLIENT 
                        ? 'bg-white dark:bg-gray-600 text-primary-600 shadow-sm' 
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    Client
                  </button>
                  <button 
                    onClick={() => setFormData({...formData, type: PartnerType.SUPPLIER})}
                    className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${
                      formData.type === PartnerType.SUPPLIER 
                        ? 'bg-white dark:bg-gray-600 text-primary-600 shadow-sm' 
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    Supplier
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">NIF (Tax Identification Number)</label>
                <input 
                  type="text" 
                  value={formData.taxId}
                  onChange={(e) => setFormData({...formData, taxId: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="US-12345678"
                />
              </div>
            </div>

            {/* Contact Info */}
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-6 flex items-center gap-2 border-t border-gray-100 dark:border-gray-700 pt-6">
              <User className="text-primary-500" size={20} /> Contact Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email Address</label>
                <input 
                  type="email" 
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="contact@company.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phone Number</label>
                <input 
                  type="text" 
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="+1 (555) 000-0000"
                />
              </div>
            </div>

            {/* Address */}
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-6 flex items-center gap-2 border-t border-gray-100 dark:border-gray-700 pt-6">
              <Globe className="text-primary-500" size={20} /> Address
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Street Address</label>
                <input 
                  type="text" 
                  value={formData.address.street}
                  onChange={(e) => setFormData({...formData, address: {...formData.address, street: e.target.value}})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="123 Business Blvd"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">City</label>
                <input 
                  type="text" 
                  value={formData.address.city}
                  onChange={(e) => setFormData({...formData, address: {...formData.address, city: e.target.value}})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="New York"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Country</label>
                    <input 
                    type="text" 
                    value={formData.address.country}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, country: e.target.value}})}
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                    placeholder="USA"
                    />
                 </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Zip Code</label>
                    <input 
                    type="text" 
                    value={formData.address.zip}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, zip: e.target.value}})}
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                    placeholder="10001"
                    />
                 </div>
              </div>
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-700/30 p-6 flex justify-end gap-3 border-t border-gray-200 dark:border-gray-700">
             <button 
                onClick={() => setView('LIST')}
                className="px-6 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
                Cancel
            </button>
            <button 
                onClick={handleSave}
                disabled={isSaving}
                className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-lg font-medium shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
                <Save size={18} />
                {isSaving ? 'Saving...' : 'Save Partner'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('partners.title')}</h1>
          <p className="text-sm text-gray-500">{t('partners.subtitle', 'Manage your Clients and Suppliers directory')}</p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={handleExportCSV}
            className="flex items-center gap-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg transition-colors shadow-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
            title="Export Partners to Excel"
          >
            <ExcelIcon size={18} />
            <span className="hidden sm:inline">Export Excel</span>
          </button>
          <button 
            onClick={handleCreate}
            className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm font-medium"
          >
            <Plus size={18} />
            {t('partners.add')}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        {/* Filters and Search */}
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex flex-col md:flex-row gap-4 justify-between">
           <div className="flex gap-2 p-1 bg-gray-100 dark:bg-gray-900 rounded-lg w-fit">
              <button 
                onClick={() => setFilterType('ALL')}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${filterType === 'ALL' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
              >
                {t('partners.all')}
              </button>
              <button 
                onClick={() => setFilterType(PartnerType.CLIENT)}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${filterType === PartnerType.CLIENT ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
              >
                {t('partners.clients')}
              </button>
              <button 
                onClick={() => setFilterType(PartnerType.SUPPLIER)}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${filterType === PartnerType.SUPPLIER ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
              >
                {t('partners.suppliers')}
              </button>
           </div>
           
           <div className="relative flex-1 max-w-md">
             <input 
               type="text" 
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
               placeholder={t('partners.searchPlaceholder', 'Search by name or email...')} 
               className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
             />
             <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
           </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-700/50 text-gray-600 dark:text-gray-400 text-xs uppercase font-semibold tracking-wider">
                <th className="px-6 py-4">{t('common.name')} / ID</th>
                <th className="px-6 py-4">{t('common.type')}</th>
                <th className="px-6 py-4">{t('partners.contactInfo', 'Contact Info')}</th>
                <th className="px-6 py-4">{t('partners.location', 'Location')}</th>
                <th className="px-6 py-4 text-center">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredPartners.length > 0 ? (
                filteredPartners.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-lg">
                                {p.name.charAt(0)}
                            </div>
                            <div>
                                <div className="font-medium text-gray-900 dark:text-white">{p.name}</div>
                                <div className="text-xs text-gray-500 font-mono mt-0.5">{p.taxId}</div>
                            </div>
                        </div>
                    </td>
                    <td className="px-6 py-4">
                        <PartnerTypeBadge type={p.type} />
                    </td>
                    <td className="px-6 py-4 text-sm">
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300 mb-1">
                            <Mail size={14} className="text-gray-400" /> {p.email}
                        </div>
                        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                            <Phone size={14} className="text-gray-400" /> {p.phone}
                        </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-300">
                         <div className="flex items-center gap-2">
                            <MapPin size={14} className="text-gray-400" /> 
                            {(() => {
                              try {
                                if (!p.address) return 'N/A';
                                const addr = typeof p.address === 'string' ? JSON.parse(p.address) : p.address;
                                return addr.city && addr.country ? `${addr.city}, ${addr.country}` : 'N/A';
                              } catch {
                                return 'N/A';
                              }
                            })()}
                        </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                       <div className="flex justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button 
                                onClick={() => handleViewStatement(p)}
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                                title="View Statement"
                            >
                                <FileText size={16} />
                            </button>
                            <button 
                                onClick={() => handleEdit(p)}
                                className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded transition-colors"
                                title="Edit Partner"
                            >
                                <Edit2 size={16} />
                            </button>
                            <button 
                                onClick={() => handleDelete(p.id)}
                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
                                title="Delete Partner"
                            >
                                <Trash2 size={16} />
                            </button>
                       </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                        No partners found matching your criteria.
                    </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
