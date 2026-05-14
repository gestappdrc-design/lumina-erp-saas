import React, { useState, useMemo } from 'react';
import { DeliveryNote } from '../types';
import { useData } from '../DataContext';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { useLanguage } from '../i18n/LanguageContext';
import { deliveryNotesAPI } from '../services/api';
import { ExcelIcon } from './icons/ExcelIcon';
// xlsx is lazy-loaded on demand to keep it out of the initial bundle.
const loadXLSX = () => import('xlsx');
import { 
  Plus, Eye, Truck, Search, Filter, Calendar, Package, 
  Phone, User, Car, CheckCircle, Clock, ArrowLeft, Download, Edit, Trash2
} from 'lucide-react';
import { generateDeliveryNotePDF } from './PdfGeneratorDeliveryNote';

/**
 * Format delivery address from JSON string or plain text to readable format
 * @param address - Address as JSON string or plain text
 * @returns Formatted address string
 */
const formatDeliveryAddress = (address: string | undefined): string => {
  if (!address) return '';
  
  // Try to parse as JSON
  try {
    const parsed = JSON.parse(address);
    if (typeof parsed === 'object' && parsed !== null) {
      const parts = [];
      if (parsed.street) parts.push(parsed.street);
      if (parsed.city) parts.push(parsed.city);
      if (parsed.country) parts.push(parsed.country);
      if (parsed.zip) parts.push(parsed.zip);
      return parts.join(', ');
    }
  } catch (e) {
    // Not JSON, return as is
    return address;
  }
  
  return address;
};

const StatusBadge = ({ status }: { status: DeliveryNote['status'] }) => {
  const colors = {
    PENDING: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    IN_TRANSIT: 'bg-blue-50 text-blue-700 border-blue-200',
    DELIVERED: 'bg-green-50 text-green-700 border-green-200',
    RETURNED: 'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${colors[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
};

export const DeliveryNotesModule: React.FC = () => {
  const { t } = useLanguage();
  const { invoices, deliveryNotes, setDeliveryNotes, companySettings, docSettings, getFilteredDeliveryNotes, getFilteredInvoices, generateDocumentNumber, loadDeliveryNotesFromAPI } = useData();
  const { currentUser } = useTenantAuth();
  
  // 🔒 Get tenant-filtered data
  const tenantDeliveryNotes = getFilteredDeliveryNotes();
  const tenantInvoices = getFilteredInvoices();
  
  const [view, setView] = useState<'LIST' | 'CREATE' | 'VIEW' | 'MANAGE'>('LIST');
  const [selectedNote, setSelectedNote] = useState<DeliveryNote | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  
  // 🔄 Load delivery notes from API on mount
  React.useEffect(() => {
    loadDeliveryNotesFromAPI();
  }, []);
  
  // Delete confirmation modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<DeliveryNote | null>(null);
  
  // Form state
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [formData, setFormData] = useState<Partial<DeliveryNote>>({
    deliveryDate: new Date().toISOString().split('T')[0],
    status: 'PENDING'
  });

  // Get validated/paid invoices for delivery - tenant filtered
  const availableInvoices = useMemo(() => {
    return tenantInvoices.filter(inv => 
      inv.status === 'VALIDATED' || inv.status === 'PAID'
    );
  }, [tenantInvoices]);

  // Keyboard support for modals
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDeleteModal) {
          setShowDeleteModal(false);
          setNoteToDelete(null);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showDeleteModal]);

  // Filtered delivery notes - tenant filtered
  const filteredNotes = useMemo(() => {
    return tenantDeliveryNotes.filter(note => {
      // Search filter
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        const matchRef = note.reference.toLowerCase().includes(query);
        const matchPartner = note.partnerName.toLowerCase().includes(query);
        const matchDriver = note.driverName?.toLowerCase().includes(query);
        if (!matchRef && !matchPartner && !matchDriver) return false;
      }
      
      // Status filter
      if (statusFilter !== 'ALL' && note.status !== statusFilter) return false;
      
      // Filter by Date Range
      if (startDate) {
        if (note.deliveryDate < startDate) return false;
      }
      if (endDate) {
        if (note.deliveryDate > endDate) return false;
      }
      
      return true;
    });
  }, [tenantDeliveryNotes, searchQuery, statusFilter, startDate, endDate]);

  const createDeliveryNote = async () => {
    if (!selectedInvoiceId) {
      alert('Please select an invoice');
      return;
    }

    const invoice = tenantInvoices.find(inv => inv.id === selectedInvoiceId);
    if (!invoice) return;

    const partner = invoice.partnerName;
    
    // Generate reference first (async operation)
    const reference = await generateDocumentNumber('deliveryNotes'); // 🔢 Uses deliveryNotePrefix from settings

    const newNote: DeliveryNote = {
      id: `dn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      reference,
      invoiceId: invoice.id,
      invoiceReference: invoice.reference,
      partnerName: partner,
      deliveryDate: formData.deliveryDate || new Date().toISOString().split('T')[0],
      deliveryAddress: formData.deliveryAddress || '',
      items: invoice.items,
      notes: formData.notes,
      recipientName: formData.recipientName,
      recipientPhone: formData.recipientPhone,
      driverName: formData.driverName,
      driverPhone: formData.driverPhone,
      vehicleNumber: formData.vehicleNumber,
      status: 'PENDING',
      createdBy: currentUser?.name || 'Unknown',
      createdAt: new Date().toISOString()
    };

    setDeliveryNotes([newNote, ...deliveryNotes]);
    setView('LIST');
    resetForm();
  };

  const resetForm = () => {
    setSelectedInvoiceId('');
    setFormData({
      deliveryDate: new Date().toISOString().split('T')[0],
      status: 'PENDING'
    });
  };

  // Export to Excel (.xlsx)
  const handleExportCSV = async () => {
    const XLSX = await loadXLSX();
    const rows = filteredNotes.map(note => ({
      Reference: note.reference ?? '',
      Invoice: note.invoiceReference ?? '',
      Partner: note.partnerName ?? '',
      'Delivery Date': note.deliveryDate ?? '',
      Driver: note.driverName ?? '',
      'Driver Phone': note.driverPhone ?? '',
      Vehicle: note.vehicleNumber ?? '',
      Recipient: note.recipientName ?? '',
      Status: note.status ?? '',
      Address: note.deliveryAddress ?? '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Delivery Notes');
    XLSX.writeFile(wb, `delivery_notes_export_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const viewNote = (note: DeliveryNote) => {
    setSelectedNote(note);
    setView('VIEW');
  };

  const manageNote = (note: DeliveryNote) => {
    setSelectedNote(note);
    setFormData({
      deliveryDate: note.deliveryDate,
      deliveryAddress: note.deliveryAddress,
      recipientName: note.recipientName || '',
      recipientPhone: note.recipientPhone || '',
      driverName: note.driverName || '',
      driverPhone: note.driverPhone || '',
      vehicleNumber: note.vehicleNumber || '',
      notes: note.notes || ''
    });
    setView('MANAGE');
  };

  const saveManageChanges = async () => {
    if (!selectedNote) return;

    const updatedNote: DeliveryNote = {
      ...selectedNote,
      deliveryDate: formData.deliveryDate || selectedNote.deliveryDate,
      deliveryAddress: formData.deliveryAddress || selectedNote.deliveryAddress,
      recipientName: formData.recipientName,
      recipientPhone: formData.recipientPhone,
      driverName: formData.driverName,
      driverPhone: formData.driverPhone,
      vehicleNumber: formData.vehicleNumber,
      notes: formData.notes
    };

    try {
      // Transform data to snake_case for API
      const apiData = {
        delivery_date: updatedNote.deliveryDate,
        delivery_address: updatedNote.deliveryAddress,
        recipient_name: updatedNote.recipientName,
        recipient_phone: updatedNote.recipientPhone,
        driver_name: updatedNote.driverName,
        driver_phone: updatedNote.driverPhone,
        vehicle_number: updatedNote.vehicleNumber,
        notes: updatedNote.notes
      };

      console.log('🔄 Updating delivery note:', selectedNote.id);
      await deliveryNotesAPI.update(selectedNote.id, apiData);
      console.log('✅ Delivery note updated successfully');

      // Update local state
      setDeliveryNotes(deliveryNotes.map(dn => dn.id === selectedNote.id ? updatedNote : dn));
      setView('LIST');
      setSelectedNote(null);
      resetForm();
    } catch (error) {
      console.error('❌ Failed to update delivery note:', error);
      alert('Failed to update delivery note. Please try again.');
    }
  };

  const deleteNote = (note: DeliveryNote) => {
    console.log('Delete note clicked:', note.reference);
    setNoteToDelete(note);
    setShowDeleteModal(true);
  };

  const confirmDeleteNote = async () => {
    console.log('Confirm delete:', noteToDelete?.reference);
    if (!noteToDelete) return;

    try {
      console.log('🔄 Deleting delivery note:', noteToDelete.id);
      await deliveryNotesAPI.delete(noteToDelete.id);
      console.log('✅ Delivery note deleted successfully');

      // Update local state
      setDeliveryNotes(deliveryNotes.filter(dn => dn.id !== noteToDelete.id));
      setShowDeleteModal(false);
      setNoteToDelete(null);
    } catch (error) {
      console.error('❌ Failed to delete delivery note:', error);
      alert('Failed to delete delivery note. Please try again.');
      setShowDeleteModal(false);
      setNoteToDelete(null);
    }
  };

  const updateNoteStatus = async (status: DeliveryNote['status']) => {
    if (!selectedNote) return;

    const updatedNote = {
      ...selectedNote,
      status,
      deliveredAt: status === 'DELIVERED' ? new Date().toISOString() : selectedNote.deliveredAt,
      deliveredBy: status === 'DELIVERED' ? (currentUser?.name || 'Unknown') : selectedNote.deliveredBy
    };

    try {
      // Transform data to snake_case for API with MySQL datetime format
      const apiData = {
        status: updatedNote.status,
        delivered_at: updatedNote.deliveredAt 
          ? new Date(updatedNote.deliveredAt).toISOString().slice(0, 19).replace('T', ' ')
          : null,
        delivered_by: updatedNote.deliveredBy
      };

      console.log('🔄 Updating delivery note status:', selectedNote.id, '→', status);
      await deliveryNotesAPI.update(selectedNote.id, apiData);
      console.log('✅ Status updated successfully');

      // Update local state
      setDeliveryNotes(deliveryNotes.map(note => 
        note.id === selectedNote.id ? updatedNote : note
      ));
      setSelectedNote(updatedNote);
    } catch (error) {
      console.error('❌ Failed to update status:', error);
      alert('Failed to update status. Please try again.');
    }
  };

  // --- LIST VIEW ---
  if (view === 'LIST') {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Truck size={28} className="text-primary-600" />
              {t('deliveryNotes.title')}
            </h1>
            <p className="text-gray-500 dark:text-gray-400 mt-1">{t('deliveryNotes.subtitle', 'Manage delivery documentation and logistics')}</p>
          </div>
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg px-4 py-2">
            <p className="text-sm text-blue-700 dark:text-blue-300">
              ℹ️ Delivery notes are automatically created when invoices are validated
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 mb-6 border border-gray-200 dark:border-gray-700">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="relative">
              <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input 
                type="text"
                placeholder="Search by reference, partner, driver..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 dark:text-white"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            
            <select
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-2 bg-gray-50 dark:bg-gray-900 dark:text-white"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Status</option>
              <option value="PENDING">Pending</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="DELIVERED">Delivered</option>
              <option value="RETURNED">Returned</option>
            </select>
            
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              placeholder="Start Date"
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-2 bg-gray-50 dark:bg-gray-900 dark:text-white text-sm"
            />
            
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              placeholder="End Date"
              className="border border-gray-300 dark:border-gray-600 rounded-lg p-2 bg-gray-50 dark:bg-gray-900 dark:text-white text-sm"
            />

            <div className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2">
              <Package size={16} />
              <span>{filteredNotes.length} delivery note(s)</span>
            </div>
            
            {/* Export CSV Button */}
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              title="Export to Excel"
            >
              <ExcelIcon size={16} />
              <span className="hidden md:inline">Export Excel</span>
            </button>
          </div>
        </div>

        {/* Delivery Notes Table */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-900">
              <tr>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400">Reference</th>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400">Invoice</th>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400">Partner</th>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400">Delivery Date</th>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400">Driver</th>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400 w-32">Status</th>
                <th className="text-left p-4 text-sm font-medium text-gray-500 dark:text-gray-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredNotes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center p-12 text-gray-500 dark:text-gray-400">
                    <Package size={48} className="mx-auto mb-4 opacity-30" />
                    <p>No delivery notes found. Create your first delivery note to get started!</p>
                  </td>
                </tr>
              ) : (
                filteredNotes.map(note => (
                  <tr key={note.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="p-4">
                      <span className="font-medium text-gray-900 dark:text-white">{note.reference}</span>
                    </td>
                    <td className="p-4 text-gray-600 dark:text-gray-400">
                      {note.invoiceReference}
                    </td>
                    <td className="p-4 text-gray-600 dark:text-gray-400">
                      {note.partnerName}
                    </td>
                    <td className="p-4 text-gray-600 dark:text-gray-400">
                      {note.deliveryDate}
                    </td>
                    <td className="p-4 text-gray-600 dark:text-gray-400">
                      {note.driverName || '-'}
                    </td>
                    <td className="p-4">
                      <StatusBadge status={note.status} />
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => viewNote(note)}
                          className="text-primary-600 hover:text-primary-700 flex items-center gap-1 text-sm"
                          title="View details"
                        >
                          <Eye size={16} /> View
                        </button>
                        <button 
                          onClick={() => manageNote(note)}
                          className="text-blue-600 hover:text-blue-700 flex items-center gap-1 text-sm"
                          title="Manage delivery information"
                        >
                          <Edit size={16} /> Manage
                        </button>
                        <button 
                          onClick={() => {
                            console.log('Download PDF clicked:', note.reference);
                            generateDeliveryNotePDF({ deliveryNote: note, companySettings, docSettings });
                          }}
                          className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
                          title="Download PDF"
                        >
                          <Download size={16} />
                        </button>
                        <button 
                          onClick={() => deleteNote(note)}
                          className="text-red-600 hover:text-red-700"
                          title="Delete delivery note"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Delete Confirmation Modal */}
        {showDeleteModal && noteToDelete && (
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowDeleteModal(false);
                setNoteToDelete(null);
              }
            }}
          >
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-700">
              {/* Header */}
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg">
                  <Trash2 size={24} className="text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                    Delete Delivery Note
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    This action cannot be undone
                  </p>
                </div>
              </div>

              {/* Warning */}
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-4">
                <p className="text-sm text-red-800 dark:text-red-300 font-medium mb-2">
                  ⚠️ Warning: Permanent deletion
                </p>
                <p className="text-sm text-red-700 dark:text-red-400">
                  You are about to permanently delete this delivery note. This will not affect the associated invoice.
                </p>
              </div>

              {/* Delivery Note Details */}
              <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4 mb-6">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Reference:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{noteToDelete.reference}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Partner:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{noteToDelete.partnerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Invoice:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{noteToDelete.invoiceReference}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Status:</span>
                    <StatusBadge status={noteToDelete.status} />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowDeleteModal(false);
                    setNoteToDelete(null);
                  }}
                  className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDeleteNote}
                  className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                >
                  Yes, Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- CREATE VIEW (DISABLED - Delivery Notes are auto-generated) ---
  if (view === 'CREATE') {
    // Redirect back to LIST since manual creation is disabled
    setView('LIST');
    return null;
  }

  // --- MANAGE VIEW ---
  if (view === 'MANAGE' && selectedNote) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <button 
          onClick={() => {
            setView('LIST');
            setSelectedNote(null);
            resetForm();
          }}
          className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white mb-6"
        >
          <ArrowLeft size={20} /> Back to List
        </button>

        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
          Manage Delivery Note - {selectedNote.reference}
        </h1>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 space-y-6">
          {/* Invoice Information (Read-only) */}
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
            <h3 className="text-sm font-medium text-blue-900 dark:text-blue-300 mb-2">Invoice Information (Auto-generated)</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-blue-700 dark:text-blue-400">Invoice: </span>
                <span className="font-medium text-blue-900 dark:text-blue-200">{selectedNote.invoiceReference}</span>
              </div>
              <div>
                <span className="text-blue-700 dark:text-blue-400">Partner: </span>
                <span className="font-medium text-blue-900 dark:text-blue-200">{selectedNote.partnerName}</span>
              </div>
              <div>
                <span className="text-blue-700 dark:text-blue-400">Items: </span>
                <span className="font-medium text-blue-900 dark:text-blue-200">{selectedNote.items?.length || 0} item(s)</span>
              </div>
            </div>
          </div>

          {/* Delivery Information (Editable) */}
          <div>
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Delivery Information</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Delivery Date <span className="text-red-500">*</span>
                </label>
                <input 
                  type="date"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  value={formData.deliveryDate || ''}
                  onChange={(e) => setFormData({...formData, deliveryDate: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Recipient Name
                </label>
                <input 
                  type="text"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  placeholder="Contact person name"
                  value={formData.recipientName || ''}
                  onChange={(e) => setFormData({...formData, recipientName: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Recipient Phone
                </label>
                <input 
                  type="tel"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  placeholder="+1 234 567 890"
                  value={formData.recipientPhone || ''}
                  onChange={(e) => setFormData({...formData, recipientPhone: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Delivery Address <span className="text-red-500">*</span>
                </label>
                <input 
                  type="text"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  placeholder="Full delivery address"
                  value={formData.deliveryAddress || ''}
                  onChange={(e) => setFormData({...formData, deliveryAddress: e.target.value})}
                />
              </div>
            </div>
          </div>

          {/* Transport Information (Editable) */}
          <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <Car size={20} /> Transport Details
            </h3>
            
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Driver Name
                </label>
                <input 
                  type="text"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  placeholder="Driver full name"
                  value={formData.driverName || ''}
                  onChange={(e) => setFormData({...formData, driverName: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Driver Phone
                </label>
                <input 
                  type="tel"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  placeholder="+1 234 567 890"
                  value={formData.driverPhone || ''}
                  onChange={(e) => setFormData({...formData, driverPhone: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Vehicle Number
                </label>
                <input 
                  type="text"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                  placeholder="ABC-1234"
                  value={formData.vehicleNumber || ''}
                  onChange={(e) => setFormData({...formData, vehicleNumber: e.target.value})}
                />
              </div>
            </div>
          </div>

          {/* Delivery Notes (Editable) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Delivery Notes
            </label>
            <textarea 
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white h-24"
              placeholder="Special instructions, handling requirements..."
              value={formData.notes || ''}
              onChange={(e) => setFormData({...formData, notes: e.target.value})}
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-6 border-t border-gray-200 dark:border-gray-700">
            <button 
              onClick={() => {
                setView('LIST');
                setSelectedNote(null);
                resetForm();
              }}
              className="px-6 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 font-medium"
            >
              Cancel
            </button>
            <button 
              onClick={saveManageChanges}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- VIEW DETAILS ---
  if (view === 'VIEW' && selectedNote) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <button 
          onClick={() => setView('LIST')}
          className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white mb-6"
        >
          <ArrowLeft size={20} /> Back to List
        </button>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-8 border border-gray-200 dark:border-gray-700">
          {/* Header */}
          <div className="flex justify-between items-start mb-6 pb-6 border-b border-gray-200 dark:border-gray-700">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{selectedNote.reference}</h1>
              <p className="text-gray-500 dark:text-gray-400 mt-1">Invoice: {selectedNote.invoiceReference}</p>
            </div>
            <StatusBadge status={selectedNote.status} />
          </div>

          {/* Partner & Delivery Info */}
          <div className="grid grid-cols-2 gap-8 mb-6">
            <div>
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">DELIVER TO</h3>
              <p className="font-medium text-gray-900 dark:text-white">{selectedNote.partnerName}</p>
              {selectedNote.deliveryAddress && (
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  {formatDeliveryAddress(selectedNote.deliveryAddress)}
                </p>
              )}
              {selectedNote.recipientName && (
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">
                  <User size={14} className="inline mr-1" /> {selectedNote.recipientName}
                </p>
              )}
              {selectedNote.recipientPhone && (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  <Phone size={14} className="inline mr-1" /> {selectedNote.recipientPhone}
                </p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">DELIVERY DETAILS</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Delivery Date:</span>
                  <span className="font-medium text-gray-900 dark:text-white">{selectedNote.deliveryDate}</span>
                </div>
                {selectedNote.driverName && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Driver:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{selectedNote.driverName}</span>
                  </div>
                )}
                {selectedNote.vehicleNumber && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Vehicle:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{selectedNote.vehicleNumber}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">ITEMS TO DELIVER</h3>
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th className="text-left p-3 text-sm font-medium text-gray-500 dark:text-gray-400">Product</th>
                  <th className="text-right p-3 text-sm font-medium text-gray-500 dark:text-gray-400">Quantity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {selectedNote.items && selectedNote.items.length > 0 ? (
                  selectedNote.items.map(item => (
                    <tr key={item.id}>
                      <td className="p-3 text-gray-900 dark:text-white">{item.productName}</td>
                      <td className="p-3 text-right text-gray-600 dark:text-gray-400">{item.quantity}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={2} className="p-3 text-center text-gray-500 dark:text-gray-400">
                      No items found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Notes */}
          {selectedNote.notes && (
            <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Delivery Notes:</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">{selectedNote.notes}</p>
            </div>
          )}

          {/* Status Update Actions */}
          <div className="flex justify-between items-center pt-6 border-t border-gray-200 dark:border-gray-700">
            <div className="text-xs text-gray-500 dark:text-gray-400">
              Created by {selectedNote.createdBy || 'Unknown'} on {selectedNote.createdAt ? new Date(selectedNote.createdAt).toLocaleDateString() : 'N/A'}
            </div>
            
            <div className="flex gap-2">
              {selectedNote.status === 'PENDING' && (
                <button 
                  onClick={() => updateNoteStatus('IN_TRANSIT')}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm"
                >
                  Mark In Transit
                </button>
              )}
              {selectedNote.status === 'IN_TRANSIT' && (
                <>
                  <button 
                    onClick={() => updateNoteStatus('DELIVERED')}
                    className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-md text-sm flex items-center gap-1"
                  >
                    <CheckCircle size={14} /> Mark Delivered
                  </button>
                  <button 
                    onClick={() => updateNoteStatus('RETURNED')}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-md text-sm"
                  >
                    Mark Returned
                  </button>
                </>
              )}
              <button 
                onClick={() => generateDeliveryNotePDF({ deliveryNote: selectedNote, companySettings, docSettings })}
                className="px-3 py-1.5 bg-gray-600 hover:bg-gray-700 text-white rounded-md text-sm flex items-center gap-1"
              >
                <Download size={14} /> Download PDF
              </button>
            </div>
          </div>
        </div>

        {/* Delete Confirmation Modal */}
        {showDeleteModal && noteToDelete && (
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowDeleteModal(false);
                setNoteToDelete(null);
              }
            }}
          >
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-700">
              {/* Header */}
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg">
                  <Trash2 size={24} className="text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                    Delete Delivery Note
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    This action cannot be undone
                  </p>
                </div>
              </div>

              {/* Warning */}
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-4">
                <p className="text-sm text-red-800 dark:text-red-300 font-medium mb-2">
                  ⚠️ Warning: Permanent deletion
                </p>
                <p className="text-sm text-red-700 dark:text-red-400">
                  You are about to permanently delete this delivery note. This will not affect the associated invoice.
                </p>
              </div>

              {/* Delivery Note Details */}
              <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4 mb-6">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Reference:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{noteToDelete.reference}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Partner:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{noteToDelete.partnerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Invoice:</span>
                    <span className="font-medium text-gray-900 dark:text-white">{noteToDelete.invoiceReference}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">Status:</span>
                    <StatusBadge status={noteToDelete.status} />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowDeleteModal(false);
                    setNoteToDelete(null);
                  }}
                  className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDeleteNote}
                  className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                >
                  Yes, Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
};
