
import React, { useState, useRef, useEffect } from 'react';
import { Product } from '../types';
import { useData } from '../DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { ExcelIcon } from './icons/ExcelIcon';
import { productsAPI, inventoryMovementsAPI } from '../services/api';
// xlsx is lazy-loaded on demand to keep it out of the initial bundle.
const loadXLSX = () => import('xlsx');
import { 
  Package, AlertTriangle, TrendingUp, Plus, Search, 
  Edit2, Trash2, X, Save, AlertCircle, CheckCircle2,
  Download, Upload, FileSpreadsheet, History, ArrowUpCircle, ArrowDownCircle, Settings
} from 'lucide-react';

export const InventoryModule: React.FC = () => {
    const { t } = useLanguage();
    const { products, setProducts, getFilteredProducts, activeTenantId, loadProductsFromAPI, invoices } = useData();
    
    // 🔒 Get tenant-filtered products
    const tenantProducts = getFilteredProducts();
    
    const [searchTerm, setSearchTerm] = useState('');
    const [filter, setFilter] = useState<'ALL' | 'LOW_STOCK'>('ALL');
    const [activeTab, setActiveTab] = useState<'PRODUCTS' | 'MOVEMENTS'>('PRODUCTS');
    
    // Inventory Movements State
    const [movementsStats, setMovementsStats] = useState<any[]>([]);
    const [allMovements, setAllMovements] = useState<any[]>([]);
    const [selectedProductMovements, setSelectedProductMovements] = useState<any[]>([]);
    const [showMovementsModal, setShowMovementsModal] = useState(false);
    const [showAdjustModal, setShowAdjustModal] = useState(false);
    const [selectedProductForAction, setSelectedProductForAction] = useState<Product | null>(null);
    
    // Adjustment Form State
    const [adjustmentForm, setAdjustmentForm] = useState({
        type: 'IN' as 'IN' | 'OUT' | 'ADJUSTMENT',
        quantity: 0,
        reason: '',
        unitCost: 0
    });
    
    // File Input Ref
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [currentId, setCurrentId] = useState<string | null>(null);

    // Form State
    const initialFormState = {
        name: '',
        sku: '',
        stockLevel: 0,
        minStock: 5,
        cost: 0,
        selling: 0,
        unit: 'pcs'
    };
    const [formData, setFormData] = useState(initialFormState);

    // Toast State
    const [showToast, setShowToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);

    // 🔄 Load products from API on mount
    useEffect(() => {
        loadProductsFromAPI();
        loadMovementsStats();
        loadAllMovements();
    }, []);
    
    // Load movements statistics
    const loadMovementsStats = async () => {
        try {
            const stats = await inventoryMovementsAPI.getAllStats();
            setMovementsStats(stats);
        } catch (error) {
            console.error('Error loading movements stats:', error);
        }
    };
    
    // Load all movements
    const loadAllMovements = async () => {
        try {
            const movements = await inventoryMovementsAPI.list({ limit: 500 });
            setAllMovements(movements);
        } catch (error) {
            console.error('Error loading movements:', error);
        }
    };
    
    // Get stats for specific product
    const getProductStats = (productId: string) => {
        return movementsStats.find(s => s.product_id === productId) || {
            total_in: 0,
            total_out: 0,
            net_quantity: 0,
            total_movements: 0
        };
    };

    // Computed Stats on tenant-filtered data
    const totalUnits = tenantProducts.reduce((acc, p) => acc + p.stockLevel, 0);
    
    // Calculate reserved/used quantities from invoices
    const getProductReservedQuantity = (productId: string): number => {
        let reserved = 0;
        
        // Get all NON-VALIDATED sales invoices (DRAFT or PENDING) for this tenant
        // These are reserved but not yet deducted from stock
        const tenantInvoices = invoices.filter(inv => 
            inv.tenantId === activeTenantId && 
            inv.type === 'INVOICE' && 
            (inv.status === 'DRAFT' || inv.status === 'PENDING_APPROVAL')
        );
        
        // Sum up quantities for this product across pending invoices
        tenantInvoices.forEach(invoice => {
            invoice.items?.forEach(item => {
                if (item.productId === productId) {
                    reserved += item.quantity || 0;
                }
            });
        });
        
        return reserved;
    };
    
    // Calculate available quantity (current stock - reserved in pending invoices)
    const getProductAvailableQuantity = (productId: string, stockLevel: number): number => {
        const reserved = getProductReservedQuantity(productId);
        return Math.max(0, stockLevel - reserved);
    };
    const lowStockCount = tenantProducts.filter(p => p.stockLevel < p.minStock).length;
    const inventoryValue = tenantProducts.reduce((acc, p) => acc + (p.stockLevel * (p.priceDetails?.cost || 0)), 0);

    // Apply search and filter on tenant-filtered data
    const filteredProducts = tenantProducts.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              p.sku.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = filter === 'ALL' || (filter === 'LOW_STOCK' && p.stockLevel < p.minStock);
        return matchesSearch && matchesFilter;
    });

    // --- IMPORT / EXPORT HANDLERS ---

    const downloadCSV = (content: string, filename: string) => {
        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleDownloadTemplate = () => {
        const headers = ['Name,SKU,Stock,MinStock,CostPrice,SellingPrice,Unit'];
        const exampleRow = ['Example Product,EX-001,100,10,50.00,85.00,pcs'];
        const csvContent = headers.concat(exampleRow).join('\n');
        downloadCSV(csvContent, 'inventory_import_template.csv');
        showNotification('Template downloaded successfully', 'success');
    };

    const handleExportData = () => {
        const headers = ['Name,SKU,TotalStock,TotalIN,TotalOUT,Reserved,Available,MinStock,CostPrice,SellingPrice,Unit,Status'];
        const rows = tenantProducts.map(p => {
            const stats = getProductStats(p.id);
            const reserved = getProductReservedQuantity(p.id);
            const available = getProductAvailableQuantity(p.id, p.stockLevel);
            const status = p.stockLevel < p.minStock ? 'Low' : 'OK';
            return `"${p.name}","${p.sku}",${p.stockLevel},${stats.total_in || 0},${stats.total_out || 0},${reserved},${available},${p.minStock},${p.priceDetails?.cost || 0},${p.priceDetails?.selling || 0},"${p.unit}","${status}"`;
        });
        const csvContent = headers.concat(rows).join('\n');
        downloadCSV(csvContent, `inventory_products_${new Date().toISOString().split('T')[0]}.csv`);
        showNotification('Products exported successfully', 'success');
    };

    const handleExportMovements = () => {
        const headers = ['Date,Product,SKU,Type,Quantity,Created By,Reason,Reference'];
        const rows = allMovements.map(m => {
            const date = new Date(m.created_at).toLocaleString();
            const type = m.type;
            const createdBy = m.created_by_name || 'System';
            const reason = (m.reason || '-').replace(/"/g, '""');
            const reference = (m.reference || '-').replace(/"/g, '""');
            return `"${date}","${m.product_name}","${m.sku}","${type}",${m.quantity},"${createdBy}","${reason}","${reference}"`;
        });
        const csvContent = headers.concat(rows).join('\n');
        downloadCSV(csvContent, `inventory_movements_${new Date().toISOString().split('T')[0]}.csv`);
        showNotification('Movements exported successfully', 'success');
    };

    const handleImportClick = () => {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const fileExtension = file.name.split('.').pop()?.toLowerCase();
        
        // Handle Excel files (.xlsx, .xls)
        if (fileExtension === 'xlsx' || fileExtension === 'xls') {
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const XLSX = await loadXLSX();
                    const data = new Uint8Array(e.target?.result as ArrayBuffer);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const sheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[sheetName];
                    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
                    
                    console.log('📊 Excel Data Read:', jsonData);
                    
                    // Remove header row
                    const dataRows = jsonData.slice(1).filter(row => row.length > 0 && row[0]);
                    
                    console.log('📋 Data Rows (without header):', dataRows);
                    
                    if (dataRows.length === 0) {
                        showNotification('File is empty or invalid', 'error');
                        return;
                    }

                    const newProducts: Product[] = [];
                    
                    dataRows.forEach((row, index) => {
                        // Template columns: Name,SKU,Stock,MinStock,CostPrice,SellingPrice,Unit
                        console.log(`Row ${index}:`, row);
                        if (row.length >= 7 || (row.length >= 2 && row[0] && row[1])) {
                            const product = {
                                id: Math.random().toString(36).substr(2, 9),
                                name: String(row[0] || ''),
                                sku: String(row[1] || ''),
                                stockQuantity: parseInt(String(row[2] || 0)) || 0,
                                minStockLevel: parseInt(String(row[3] || 0)) || 0,
                                costPrice: parseFloat(String(row[4] || 0)) || 0,
                                unitPrice: parseFloat(String(row[5] || 0)) || 0,
                                unit: String(row[6] || 'pcs'),
                                tenantId: activeTenantId
                            };
                            console.log(`Product parsed:`, product);
                            newProducts.push(product);
                        }
                    });
                    
                    console.log('✅ Total products to import:', newProducts.length);

                    // Save to backend
                    Promise.all(newProducts.map(product => productsAPI.create(product)))
                        .then(() => {
                            loadProductsFromAPI();
                            showNotification(`Successfully imported ${newProducts.length} products from Excel`, 'success');
                        })
                        .catch(error => {
                            console.error('Error importing products:', error);
                            showNotification('Error saving imported products', 'error');
                        });
                } catch (err) {
                    console.error('Error parsing Excel file:', err);
                    showNotification('Error parsing Excel file', 'error');
                }
                if (fileInputRef.current) fileInputRef.current.value = '';
            };
            reader.readAsArrayBuffer(file);
        } 
        // Handle CSV files
        else if (fileExtension === 'csv') {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const text = e.target?.result as string;
                    const lines = text.split('\n');
                    
                    // Remove header
                    const dataLines = lines.slice(1).filter(line => line.trim() !== '');
                    
                    if (dataLines.length === 0) {
                        showNotification('File is empty or invalid', 'error');
                        return;
                    }

                    const newProducts: Product[] = [];

                    dataLines.forEach(line => {
                        // Simple CSV parsing (handles quotes roughly)
                        const cols = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(val => val.trim().replace(/^"|"$/g, ''));
                        
                        // Template columns: Name,SKU,Stock,MinStock,CostPrice,SellingPrice,Unit
                        if (cols.length >= 7) {
                            newProducts.push({
                                id: Math.random().toString(36).substr(2, 9),
                                name: cols[0],
                                sku: cols[1],
                                stockQuantity: parseInt(cols[2]) || 0,
                                minStockLevel: parseInt(cols[3]) || 0,
                                costPrice: parseFloat(cols[4]) || 0,
                                unitPrice: parseFloat(cols[5]) || 0,
                                unit: cols[6] || 'pcs',
                                tenantId: activeTenantId
                            });
                        }
                    });

                    // Save to backend
                    Promise.all(newProducts.map(product => productsAPI.create(product)))
                        .then(() => {
                            loadProductsFromAPI();
                            showNotification(`Successfully imported ${newProducts.length} products from CSV`, 'success');
                        })
                        .catch(error => {
                            console.error('Error importing products:', error);
                            showNotification('Error saving imported products', 'error');
                        });
                } catch (err) {
                    console.error('Error parsing CSV file:', err);
                    showNotification('Error parsing CSV file', 'error');
                }
                if (fileInputRef.current) fileInputRef.current.value = '';
            };
            reader.readAsText(file);
        } else {
            showNotification('Please select a valid Excel (.xlsx, .xls) or CSV file', 'error');
        }
    };

    // --- EXISTING HANDLERS ---
    
    // Open movements history modal
    const handleOpenMovementsHistory = async (product: Product) => {
        setSelectedProductForAction(product);
        try {
            const movements = await inventoryMovementsAPI.list({ productId: product.id });
            setSelectedProductMovements(movements);
            setShowMovementsModal(true);
        } catch (error) {
            console.error('Error loading product movements:', error);
            showNotification('Error loading movements history', 'error');
        }
    };
    
    // Open stock adjustment modal
    const handleOpenAdjustStock = (product: Product) => {
        setSelectedProductForAction(product);
        setAdjustmentForm({
            type: 'IN',
            quantity: 0,
            reason: '',
            unitCost: product.priceDetails?.cost || 0
        });
        setShowAdjustModal(true);
    };
    
    // Submit stock adjustment
    const handleSubmitAdjustment = async () => {
        if (!selectedProductForAction || adjustmentForm.quantity <= 0) {
            showNotification('Please enter a valid quantity', 'error');
            return;
        }
        
        try {
            await inventoryMovementsAPI.create({
                productId: selectedProductForAction.id,
                type: adjustmentForm.type,
                quantity: adjustmentForm.quantity,
                reason: adjustmentForm.reason || undefined,
                unitCost: adjustmentForm.unitCost || undefined
            });
            
            showNotification('Stock adjusted successfully', 'success');
            setShowAdjustModal(false);
            
            // Reload data
            await loadProductsFromAPI();
            await loadMovementsStats();
            await loadAllMovements();
        } catch (error) {
            console.error('Error adjusting stock:', error);
            showNotification('Error adjusting stock', 'error');
        }
    };

    const handleOpenCreate = () => {
        setFormData(initialFormState);
        setIsEditing(false);
        setIsModalOpen(true);
    };

    const handleOpenEdit = (product: Product) => {
        setFormData({
            name: product.name,
            sku: product.sku,
            stockLevel: product.stockLevel,
            minStock: product.minStock,
            cost: product.priceDetails?.cost || 0,
            selling: product.priceDetails?.selling || 0,
            unit: product.unit
        });
        setCurrentId(product.id);
        setIsEditing(true);
        setIsModalOpen(true);
    };

    const handleDelete = async (id: string) => {
        if(!confirm('Are you sure you want to delete this product?')) return;
        
        try {
            await productsAPI.delete(id);
            // Reload products from API after deletion
            await loadProductsFromAPI();
            console.log('✅ Product deleted successfully');
            showNotification('Product deleted successfully', 'success');
        } catch (error) {
            console.error('❌ Failed to delete product:', error);
            showNotification('Failed to delete product. Please try again.', 'error');
        }
    };

    const handleSave = async () => {
        // Validation
        if(!formData.name || !formData.sku) {
            showNotification('Name and SKU are required', 'error');
            return;
        }

        try {
            // Prepare data with correct field names for backend API
            const productData = {
                name: formData.name,
                sku: formData.sku,
                stockQuantity: Number(formData.stockLevel) || 0,
                minStockLevel: Number(formData.minStock) || 0,
                unitPrice: Number(formData.selling) || 0,
                costPrice: Number(formData.cost) || 0,
                category: 'General', // Default category
                currency: 'USD',
                isActive: true
            };
            
            console.log('🔍 DEBUG STOCK LEVEL:');
            console.log('  formData.stockLevel:', formData.stockLevel, 'type:', typeof formData.stockLevel);
            console.log('  productData.stockQuantity:', productData.stockQuantity);

            if(isEditing && currentId) {
                // Update via API
                await productsAPI.update(currentId, productData);
                console.log('✅ Product updated successfully');
                showNotification('Product updated successfully', 'success');
            } else {
                // Create via API
                await productsAPI.create(productData);
                console.log('✅ Product created successfully');
                showNotification('Product created successfully', 'success');
            }
            
            // Reload products from API after save
            await loadProductsFromAPI();
            setIsModalOpen(false);
        } catch (error) {
            console.error('❌ Failed to save product:', error);
            showNotification('Failed to save product. Please try again.', 'error');
        }
    };

    const showNotification = (message: string, type: 'success' | 'error') => {
        setShowToast({ message, type });
        setTimeout(() => setShowToast(null), 3000);
    };

    return (
        <div className="space-y-6 relative">
             {/* Toast Notification */}
             {showToast && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full shadow-lg flex items-center gap-2 animate-in slide-in-from-top-4 fade-in transition-all ${
                    showToast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}>
                    {showToast.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                    <span className="font-medium">{showToast.message}</span>
                </div>
            )}
            
            {/* Hidden File Input */}
            <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept=".csv,.xlsx,.xls" 
                onChange={handleFileChange}
            />

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('inventory.title')}</h1>
                    <p className="text-sm text-gray-500">{t('inventory.subtitle', 'Track stock levels and product pricing')}</p>
                </div>
                
                <div className="flex flex-wrap gap-2">
                    <button 
                        onClick={handleDownloadTemplate}
                        className="flex items-center gap-2 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-sm text-sm font-medium"
                        title="Download Template"
                    >
                        <ExcelIcon size={16} />
                        <span className="hidden sm:inline">Template</span>
                    </button>
                    
                    <button 
                        onClick={handleImportClick}
                        className="flex items-center gap-2 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-sm text-sm font-medium"
                        title="Import Excel/CSV"
                    >
                        <ExcelIcon size={16} />
                        <span className="hidden sm:inline">Import</span>
                    </button>

                    <button 
                        onClick={handleExportData}
                        className="flex items-center gap-2 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-sm text-sm font-medium"
                        title="Export Products"
                    >
                        <ExcelIcon size={16} />
                        <span className="hidden sm:inline">Export Products</span>
                    </button>

                    <button 
                        onClick={handleExportMovements}
                        className="flex items-center gap-2 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-sm text-sm font-medium"
                        title="Export Movements"
                    >
                        <ExcelIcon size={16} />
                        <span className="hidden sm:inline">Export Movements</span>
                    </button>

                    <button 
                        onClick={handleOpenCreate}
                        className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm font-medium text-sm"
                    >
                        <Plus size={18} />
                        {t('inventory.addProduct', 'Add Product')}
                    </button>
                </div>
            </div>
            
            {/* Tabs */}
            <div className="flex border-b border-gray-200 dark:border-gray-700">
                <button
                    onClick={() => setActiveTab('PRODUCTS')}
                    className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
                        activeTab === 'PRODUCTS'
                            ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                            : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        <Package size={16} />
                        {t('inventory.products', 'Products')}
                    </div>
                </button>
                <button
                    onClick={() => setActiveTab('MOVEMENTS')}
                    className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
                        activeTab === 'MOVEMENTS'
                            ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                            : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        <History size={16} />
                        {t('inventory.movements', 'Movements')}
                    </div>
                </button>
            </div>
            
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 flex items-center gap-4">
                    <div className="p-3 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full"><Package size={24} /></div>
                    <div>
                        <div className="text-2xl font-bold text-gray-900 dark:text-white">{totalUnits}</div>
                        <div className="text-sm text-gray-500">Total Units</div>
                    </div>
                </div>
                 <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 flex items-center gap-4">
                    <div className="p-3 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full"><AlertTriangle size={24} /></div>
                    <div>
                        <div className="text-2xl font-bold text-gray-900 dark:text-white">{lowStockCount}</div>
                        <div className="text-sm text-gray-500">Low Stock Alerts</div>
                    </div>
                </div>
                 <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 flex items-center gap-4">
                    <div className="p-3 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-full"><TrendingUp size={24} /></div>
                    <div>
                        <div className="text-2xl font-bold text-gray-900 dark:text-white">${inventoryValue.toLocaleString()}</div>
                        <div className="text-sm text-gray-500">Inventory Value (Cost)</div>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
                
                {activeTab === 'PRODUCTS' ? (
                    <>
                {/* Toolbar */}
                <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex flex-col md:flex-row gap-4 justify-between">
                   <div className="flex gap-2">
                        <button 
                            onClick={() => setFilter('ALL')}
                            className={`px-3 py-1.5 text-sm font-medium rounded-lg border transition-colors ${filter === 'ALL' ? 'bg-gray-100 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white' : 'border-transparent text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                        >
                            All Items
                        </button>
                        <button 
                            onClick={() => setFilter('LOW_STOCK')}
                            className={`px-3 py-1.5 text-sm font-medium rounded-lg border transition-colors flex items-center gap-2 ${filter === 'LOW_STOCK' ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400' : 'border-transparent text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                        >
                            <AlertTriangle size={14} /> Low Stock
                        </button>
                   </div>
                   
                   <div className="relative flex-1 max-w-md">
                     <input 
                       type="text" 
                       value={searchTerm}
                       onChange={(e) => setSearchTerm(e.target.value)}
                       placeholder="Search by name or SKU..." 
                       className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                     />
                     <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
                   </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs uppercase font-semibold text-gray-500 dark:text-gray-400">
                            <tr>
                                <th className="px-6 py-4">Product Name</th>
                                <th className="px-6 py-4">SKU</th>
                                <th className="px-6 py-4" title="Current physical stock after all validated transactions">Total Stock</th>
                                <th className="px-6 py-4" title="Total quantity received from validated purchase orders">Total IN</th>
                                <th className="px-6 py-4" title="Total quantity sold from validated sales invoices">Total OUT</th>
                                <th className="px-6 py-4" title="Quantity reserved in draft/pending invoices (not yet deducted)">Reserved</th>
                                <th className="px-6 py-4" title="Actually available for new sales (Total Stock - Reserved)">Available</th>
                                <th className="px-6 py-4">Cost</th>
                                <th className="px-6 py-4">Selling Price</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                            {filteredProducts.map((prod) => {
                                const reserved = getProductReservedQuantity(prod.id);
                                const available = getProductAvailableQuantity(prod.id, prod.stockLevel);
                                const stats = getProductStats(prod.id);
                                
                                return (
                                <tr key={prod.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{prod.name}</td>
                                    <td className="px-6 py-4 font-mono text-xs text-gray-500">{prod.sku}</td>
                                    
                                    {/* Total Stock */}
                                    <td className="px-6 py-4 dark:text-gray-300">
                                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5 w-24 mb-1.5 overflow-hidden">
                                            <div 
                                                className={`h-full rounded-full transition-all duration-500 ${prod.stockLevel < prod.minStock ? 'bg-red-500' : 'bg-emerald-500'}`} 
                                                style={{ width: `${Math.min(100, (prod.stockLevel / (prod.minStock * 3 || 100)) * 100)}%` }}
                                            ></div>
                                        </div>
                                        <span className="text-xs font-medium">{prod.stockLevel} {prod.unit}</span>
                                    </td>
                                    
                                    {/* Total IN */}
                                    <td className="px-6 py-4">
                                        <span className="text-xs font-medium text-green-600 dark:text-green-400 flex items-center gap-1">
                                            <ArrowUpCircle size={14} />
                                            {stats.total_in || 0}
                                        </span>
                                    </td>
                                    
                                    {/* Total OUT */}
                                    <td className="px-6 py-4">
                                        <span className="text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1">
                                            <ArrowDownCircle size={14} />
                                            {stats.total_out || 0}
                                        </span>
                                    </td>
                                    
                                    {/* Reserved Quantity */}
                                    <td className="px-6 py-4">
                                        <span className={`text-xs font-medium ${reserved > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-gray-500 dark:text-gray-400'}`}>
                                            {reserved} {prod.unit}
                                        </span>
                                    </td>
                                    
                                    {/* Available Quantity */}
                                    <td className="px-6 py-4">
                                        <span className={`text-xs font-bold ${available === 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                            {available} {prod.unit}
                                        </span>
                                    </td>
                                    
                                    <td className="px-6 py-4 text-gray-600 dark:text-gray-400">${prod.priceDetails?.cost || 0}</td>
                                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">${prod.priceDetails?.selling || 0}</td>
                                    <td className="px-6 py-4">
                                        {prod.stockLevel < prod.minStock ? (
                                            <span className="text-red-600 dark:text-red-400 text-[10px] font-semibold border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                                                <AlertTriangle size={9} /> Low
                                            </span>
                                        ) : (
                                            <span className="text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-900/20 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                                                <CheckCircle2 size={9} /> OK
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button 
                                                onClick={() => handleOpenMovementsHistory(prod)}
                                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                                                title="View Movements History"
                                            >
                                                <History size={16} />
                                            </button>
                                            <button 
                                                onClick={() => handleOpenAdjustStock(prod)}
                                                className="p-1.5 text-gray-500 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/30 rounded transition-colors"
                                                title="Adjust Stock"
                                            >
                                                <Settings size={16} />
                                            </button>
                                            <button 
                                                onClick={() => handleOpenEdit(prod)}
                                                className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded transition-colors"
                                            >
                                                <Edit2 size={16} />
                                            </button>
                                            <button 
                                                onClick={() => handleDelete(prod.id)}
                                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                                );
                            })}
                            {filteredProducts.length === 0 && (
                                <tr>
                                    <td colSpan={11} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                                        No products found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                </>
                ) : (
                    /* Movements Tab */
                    <div className="p-6">
                        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">All Inventory Movements</h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-gray-50 dark:bg-gray-900/50 text-xs uppercase font-semibold text-gray-500 dark:text-gray-400">
                                    <tr>
                                        <th className="px-4 py-3">Date</th>
                                        <th className="px-4 py-3">Product</th>
                                        <th className="px-4 py-3">Type</th>
                                        <th className="px-4 py-3">Quantity</th>
                                        <th className="px-4 py-3">Created By</th>
                                        <th className="px-4 py-3">Reason</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {allMovements.map((movement) => (
                                        <tr key={movement.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                            <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                                                {new Date(movement.created_at).toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                                                {movement.product_name}
                                                <span className="block text-xs text-gray-500">{movement.sku}</span>
                                            </td>
                                            <td className="px-4 py-3">
                                                {movement.type === 'IN' ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                                                        <ArrowUpCircle size={12} /> IN
                                                    </span>
                                                ) : movement.type === 'OUT' ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                                                        <ArrowDownCircle size={12} /> OUT
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                                                        <Settings size={12} /> ADJUST
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                                                {movement.quantity}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                                                {movement.created_by_name || 'System'}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                                                {movement.reason || '-'}
                                            </td>
                                        </tr>
                                    ))}
                                    {allMovements.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-12 text-center text-gray-500 dark:text-gray-400">
                                                No movements recorded yet.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl animate-in fade-in zoom-in duration-200 overflow-hidden">
                        <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/50">
                            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                                {isEditing ? 'Edit Product' : 'Add New Product'}
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                                <X size={24} />
                            </button>
                        </div>
                        
                        <div className="p-6 space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="md:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Product Name <span className="text-red-500">*</span></label>
                                    <input 
                                        type="text" 
                                        value={formData.name}
                                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                                        className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                        placeholder="e.g. Wireless Mouse"
                                    />
                                </div>
                                
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SKU <span className="text-red-500">*</span></label>
                                    <input 
                                        type="text" 
                                        value={formData.sku}
                                        onChange={(e) => setFormData({...formData, sku: e.target.value})}
                                        className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                        placeholder="e.g. MOU-001"
                                    />
                                </div>
                                
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Unit / Unité</label>
                                    <select 
                                        value={formData.unit}
                                        onChange={(e) => setFormData({...formData, unit: e.target.value})}
                                        className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white"
                                    >
                                        <optgroup label="Général">
                                            <option value="pcs">pcs (Pièces)</option>
                                            <option value="unité">unité</option>
                                            <option value="service">service</option>
                                            <option value="paire">paire</option>
                                            <option value="lot">lot</option>
                                        </optgroup>
                                        <optgroup label="Poids">
                                            <option value="kg">kg (Kilogramme)</option>
                                            <option value="g">g (Gramme)</option>
                                            <option value="t">t (Tonne)</option>
                                        </optgroup>
                                        <optgroup label="Volume">
                                            <option value="L">L (Litre)</option>
                                            <option value="ml">ml (Millilitre)</option>
                                        </optgroup>
                                        <optgroup label="Longueur / Surface">
                                            <option value="m">m (Mètre)</option>
                                            <option value="cm">cm (Centimètre)</option>
                                            <option value="m²">m² (Mètre carré)</option>
                                            <option value="m³">m³ (Mètre cube)</option>
                                        </optgroup>
                                        <optgroup label="Temps">
                                            <option value="hr">hr (Heure)</option>
                                            <option value="jour">jour</option>
                                            <option value="mois">mois</option>
                                            <option value="an">an</option>
                                        </optgroup>
                                        <optgroup label="Conditionnement">
                                            <option value="boîte">boîte</option>
                                            <option value="carton">carton</option>
                                            <option value="pack">pack</option>
                                            <option value="sac">sac</option>
                                            <option value="bidon">bidon</option>
                                            <option value="rouleau">rouleau</option>
                                            <option value="feuille">feuille</option>
                                        </optgroup>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Stock Level</label>
                                    <input 
                                        type="number" 
                                        value={formData.stockLevel}
                                        onChange={(e) => setFormData({...formData, stockLevel: parseInt(e.target.value) || 0})}
                                        className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Min. Stock Alert</label>
                                    <input 
                                        type="number" 
                                        value={formData.minStock}
                                        onChange={(e) => setFormData({...formData, minStock: parseInt(e.target.value) || 0})}
                                        className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                    />
                                </div>
                                
                                <div className="md:col-span-2 border-t border-gray-100 dark:border-gray-700 pt-4">
                                    <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4">Pricing Details</h3>
                                    <div className="grid grid-cols-2 gap-6">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Cost Price ($)</label>
                                            <input 
                                                type="number" 
                                                value={formData.cost}
                                                onChange={(e) => setFormData({...formData, cost: parseFloat(e.target.value) || 0})}
                                                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                                placeholder="0.00"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Selling Price ($)</label>
                                            <input 
                                                type="number" 
                                                value={formData.selling}
                                                onChange={(e) => setFormData({...formData, selling: parseFloat(e.target.value) || 0})}
                                                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end gap-3">
                            <button 
                                onClick={() => setIsModalOpen(false)}
                                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleSave}
                                className="px-6 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm flex items-center gap-2"
                            >
                                <Save size={16} />
                                {isEditing ? 'Update Product' : 'Create Product'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            
            {/* Movements History Modal */}
            {showMovementsModal && selectedProductForAction && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                        <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                            <div>
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Movement History</h2>
                                <p className="text-sm text-gray-500 mt-1">{selectedProductForAction.name} ({selectedProductForAction.sku})</p>
                            </div>
                            <button 
                                onClick={() => setShowMovementsModal(false)}
                                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                            >
                                <X size={20} className="text-gray-500" />
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-6">
                            {selectedProductMovements.length > 0 ? (
                                <div className="space-y-3">
                                    {selectedProductMovements.map((movement) => (
                                        <div key={movement.id} className="p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-200 dark:border-gray-700">
                                            <div className="flex justify-between items-start">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        {movement.type === 'IN' ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                                                                <ArrowUpCircle size={12} /> IN
                                                            </span>
                                                        ) : movement.type === 'OUT' ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                                                                <ArrowDownCircle size={12} /> OUT
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                                                                <Settings size={12} /> ADJUST
                                                            </span>
                                                        )}
                                                        <span className="text-lg font-bold text-gray-900 dark:text-white">{movement.quantity} units</span>
                                                    </div>
                                                    {movement.reason && (
                                                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                                                            <span className="font-medium">Reason:</span> {movement.reason}
                                                        </p>
                                                    )}
                                                    {movement.reference && (
                                                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                                                            <span className="font-medium">Reference:</span> {movement.reference}
                                                        </p>
                                                    )}
                                                    <p className="text-xs text-gray-500">
                                                        {new Date(movement.created_at).toLocaleString()} • by {movement.created_by_name || 'System'}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                                    No movements recorded for this product.
                                </div>
                            )}
                        </div>
                        
                        <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end">
                            <button 
                                onClick={() => setShowMovementsModal(false)}
                                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
            
            {/* Adjust Stock Modal */}
            {showAdjustModal && selectedProductForAction && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md">
                        <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                            <div>
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Adjust Stock</h2>
                                <p className="text-sm text-gray-500 mt-1">{selectedProductForAction.name} ({selectedProductForAction.sku})</p>
                                <p className="text-xs text-gray-500 mt-1">Current Stock: {selectedProductForAction.stockLevel} units</p>
                            </div>
                            <button 
                                onClick={() => setShowAdjustModal(false)}
                                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                            >
                                <X size={20} className="text-gray-500" />
                            </button>
                        </div>
                        
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Movement Type
                                </label>
                                <select
                                    value={adjustmentForm.type}
                                    onChange={(e) => setAdjustmentForm({...adjustmentForm, type: e.target.value as 'IN' | 'OUT' | 'ADJUSTMENT'})}
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white"
                                >
                                    <option value="IN">Stock IN (Increase)</option>
                                    <option value="OUT">Stock OUT (Decrease)</option>
                                    <option value="ADJUSTMENT">Adjustment</option>
                                </select>
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Quantity
                                </label>
                                <input
                                    type="number"
                                    value={adjustmentForm.quantity}
                                    onChange={(e) => setAdjustmentForm({...adjustmentForm, quantity: parseInt(e.target.value) || 0})}
                                    min="0"
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white"
                                    placeholder="Enter quantity"
                                />
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Reason (Optional)
                                </label>
                                <textarea
                                    value={adjustmentForm.reason}
                                    onChange={(e) => setAdjustmentForm({...adjustmentForm, reason: e.target.value})}
                                    rows={3}
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white"
                                    placeholder="e.g., Damaged goods, Inventory count correction..."
                                />
                            </div>
                            
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                    Unit Cost (Optional)
                                </label>
                                <input
                                    type="number"
                                    value={adjustmentForm.unitCost}
                                    onChange={(e) => setAdjustmentForm({...adjustmentForm, unitCost: parseFloat(e.target.value) || 0})}
                                    min="0"
                                    step="0.01"
                                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white"
                                    placeholder="0.00"
                                />
                            </div>
                            
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                                <p className="text-sm text-blue-700 dark:text-blue-400">
                                    {adjustmentForm.type === 'IN' 
                                        ? `New stock level: ${selectedProductForAction.stockLevel + adjustmentForm.quantity}`
                                        : `New stock level: ${Math.max(0, selectedProductForAction.stockLevel - adjustmentForm.quantity)}`
                                    }
                                </p>
                            </div>
                        </div>
                        
                        <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end gap-3">
                            <button 
                                onClick={() => setShowAdjustModal(false)}
                                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                            >
                                Cancel
                            </button>
                            <button 
                                onClick={handleSubmitAdjustment}
                                className="px-6 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm flex items-center gap-2"
                            >
                                <Save size={16} />
                                Apply Adjustment
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
