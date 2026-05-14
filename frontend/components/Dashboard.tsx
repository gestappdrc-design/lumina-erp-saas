import React, { useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { StatCard, PartnerType, WorkflowStatus } from '../types';
import { DollarSign, ShoppingCart, Users, AlertTriangle, ArrowUpRight, ArrowDownRight, Bell, FileText, Eye, Wallet } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, Legend } from 'recharts';
import { useData } from '../DataContext';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { useLanguage } from '../i18n/LanguageContext';

// Formateur pour les grands nombres sur l'axe Y (ex: 1500000 -> 1.5M)
const formatYAxisNumber = (value: number): string => {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(0)}K`;
  }
  return value.toString();
};

const StatWidget = ({ title, value, change, trend, icon: Icon, color, vsLabel }: any) => (
  <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
    <div className="flex justify-between items-start">
      <div>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
        <h3 className="text-2xl font-bold mt-2 text-gray-900 dark:text-white">{value}</h3>
      </div>
      <div className={`p-3 rounded-lg ${color}`}>
        <Icon size={24} className="text-white" />
      </div>
    </div>
    <div className="mt-4 flex items-center text-sm">
      <span className={`flex items-center font-medium ${trend === 'up' ? 'text-emerald-500' : 'text-rose-500'}`}>
        {trend === 'up' ? <ArrowUpRight size={16} className="mr-1" /> : <ArrowDownRight size={16} className="mr-1" />}
        {change}
      </span>
      <span className="ml-2 text-gray-400">{vsLabel}</span>
    </div>
  </div>
);

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
  const { invoices, partners, products, getFilteredApprovalNotifications, getFilteredInvoices, getFilteredPartners, getFilteredProducts, getFilteredExpenses } = useData();
  const { currentUser } = useTenantAuth();

  // Determine if we're in tenant context
  const isTenantContext = location.pathname.startsWith('/tenant');
  
  // 🔒 Get tenant-filtered data
  const tenantInvoices = getFilteredInvoices();
  const tenantPartners = getFilteredPartners();
  const tenantProducts = getFilteredProducts();
  const tenantExpenses = getFilteredExpenses();
  
  // ✅ Get tenant-filtered notifications first, then filter by assigned user
  const tenantNotifications = getFilteredApprovalNotifications();
  
  const myNotifications = useMemo(() => {
    if (!currentUser) return [];
    
    return tenantNotifications.filter(notif => {
      // If assignedToUserId is defined, check if it matches current user
      if (notif.assignedToUserId) {
        return notif.assignedToUserId === currentUser.id;
      }
      
      // If assignedToRole is defined, check if user has that role
      if (notif.assignedToRole) {
        return currentUser.role === notif.assignedToRole;
      }
      
      // If no assignment specified, show to everyone (backwards compatibility)
      return true;
    });
  }, [tenantNotifications, currentUser]);

  console.log('[Dashboard] 🔒 Tenant-isolated approval notifications:', {
    tenantTotal: tenantNotifications.length,
    assignedToMe: myNotifications.length,
    userId: currentUser?.id,
    userRole: currentUser?.role
  });

  // Compute Real Stats on tenant-filtered data - grouped by currency
  // ⚠️ IMPORTANT: Only INVOICE/PROFORMA/QUOTE are revenue (sales)
  // ORDER type = Purchase Orders = expenses (not revenue)
  const totalRevenueByCurrency = tenantInvoices
    .filter(i => 
      i.type !== 'ORDER' && // Exclude Purchase Orders - they are expenses, not revenue!
      (i.status === WorkflowStatus.PAID || i.status === WorkflowStatus.VALIDATED)
    )
    .reduce((acc, curr) => {
      acc[curr.currency] = (acc[curr.currency] || 0) + curr.total;
      return acc;
    }, {} as Record<string, number>);

  const pendingOrdersCount = tenantInvoices.filter(i => i.status === WorkflowStatus.PENDING_APPROVAL).length;

  const activeClientsCount = tenantPartners.filter(p => p.type === PartnerType.CLIENT).length;
  const activeSuppliersCount = tenantPartners.filter(p => p.type === PartnerType.SUPPLIER).length;

  const lowStockCount = tenantProducts.filter(p => p.stockLevel < p.minStock).length;

  // 📊 Calculate Revenue vs Expenses by Month and Currency (last 7 months) for charts
  const chartData = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    // Get last 7 months
    const last7Months = [];
    for (let i = 6; i >= 0; i--) {
      const monthIndex = (currentMonth - i + 12) % 12;
      const year = currentMonth - i < 0 ? currentYear - 1 : currentYear;
      last7Months.push({ name: `${months[monthIndex]} ${year}`, month: monthIndex, year });
    }
    
    // Calculate revenue and expenses for each month, grouped by currency
    return last7Months.map(({ name, month, year }) => {
      const monthData: any = { name };
      
      // Revenue by currency: Sum of PAID and VALIDATED SALES invoices (NOT Purchase Orders)
      const revenuesByCurrency: Record<string, number> = {};
      tenantInvoices
        .filter(inv => {
          const invDate = new Date(inv.date);
          return (
            inv.type !== 'ORDER' && // Exclude Purchase Orders - they are expenses!
            (inv.status === WorkflowStatus.PAID || inv.status === WorkflowStatus.VALIDATED) &&
            invDate.getMonth() === month &&
            invDate.getFullYear() === year
          );
        })
        .forEach(inv => {
          const key = `revenue_${inv.currency}`;
          revenuesByCurrency[key] = (revenuesByCurrency[key] || 0) + inv.total;
        });
      
      // Expenses by currency: Sum of APPROVED expenses + PAID/VALIDATED Purchase Orders
      const expensesByCurrency: Record<string, number> = {};
      
      // Add regular expenses
      tenantExpenses
        .filter(exp => {
          const expDate = new Date(exp.date);
          return (
            exp.status === 'APPROVED' && // Only count approved expenses
            expDate.getMonth() === month &&
            expDate.getFullYear() === year
          );
        })
        .forEach(exp => {
          const key = `expense_${exp.currency}`;
          expensesByCurrency[key] = (expensesByCurrency[key] || 0) + (parseFloat(exp.amount as any) || 0);
        });
      
      // Add Purchase Orders (ORDER type) to expenses - they are supplier orders = money going out
      tenantInvoices
        .filter(inv => {
          const invDate = new Date(inv.date);
          return (
            inv.type === 'ORDER' && // Only Purchase Orders
            (inv.status === WorkflowStatus.PAID || inv.status === WorkflowStatus.VALIDATED) &&
            invDate.getMonth() === month &&
            invDate.getFullYear() === year
          );
        })
        .forEach(inv => {
          const key = `expense_${inv.currency}`;
          expensesByCurrency[key] = (expensesByCurrency[key] || 0) + inv.total;
        });
      
      // Merge revenues and expenses into monthData
      Object.entries(revenuesByCurrency).forEach(([key, value]) => {
        monthData[key] = Math.round(value);
      });
      Object.entries(expensesByCurrency).forEach(([key, value]) => {
        monthData[key] = Math.round(value);
      });
      
      return monthData;
    });
  }, [tenantInvoices, tenantExpenses]);

  // Get all unique currencies from data
  const currencies = useMemo(() => {
    const currencySet = new Set<string>();
    chartData.forEach(month => {
      Object.keys(month).forEach(key => {
        if (key.startsWith('revenue_') || key.startsWith('expense_')) {
          const currency = key.split('_')[1];
          currencySet.add(currency);
        }
      });
    });
    return Array.from(currencySet);
  }, [chartData]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('dashboard.title')}</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Total Revenue by Currency */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-indigo-500 rounded-xl flex items-center justify-center">
                <DollarSign size={24} className="text-white" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{t('dashboard.totalRevenue')}</p>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            {Object.entries(totalRevenueByCurrency).map(([currency, amount]) => (
              <div key={currency} className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{currency}</span>
                <span className="text-xl font-bold text-gray-900 dark:text-white">
                  {amount.toLocaleString()}
                </span>
              </div>
            ))}
            {Object.keys(totalRevenueByCurrency).length === 0 && (
              <p className="text-2xl font-bold text-gray-900 dark:text-white">0</p>
            )}
          </div>
        </div>
        
        <StatWidget 
            title={t('dashboard.pendingOrders')} 
            value={pendingOrdersCount.toString()} 
            change="-2.3%" 
            trend="down" 
            icon={ShoppingCart} 
            color="bg-blue-500" 
            vsLabel={t('common.vsLastMonth')}
        />
        
        {/* Partners (Clients & Suppliers) */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-emerald-500 rounded-xl flex items-center justify-center">
                <Users size={24} className="text-white" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{t('dashboard.partners')}</p>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{t('dashboard.clients')}</span>
              <span className="text-xl font-bold text-gray-900 dark:text-white">
                {activeClientsCount}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{t('dashboard.suppliers')}</span>
              <span className="text-xl font-bold text-gray-900 dark:text-white">
                {activeSuppliersCount}
              </span>
            </div>
          </div>
        </div>
        
        <StatWidget 
            title={t('dashboard.lowStock')} 
            value={lowStockCount.toString()} 
            change={lowStockCount > 0 ? `+${lowStockCount}` : "0"}
            trend={lowStockCount > 0 ? "down" : "up"}
            icon={AlertTriangle} 
            color={lowStockCount > 0 ? "bg-rose-500" : "bg-emerald-500"}
            vsLabel={t('common.vsLastMonth')}
        />
      </div>

      {/* APPROVAL NOTIFICATIONS SECTION */}
      {myNotifications.length > 0 && (
        <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 rounded-xl border-2 border-amber-200 dark:border-amber-800 overflow-hidden">
          <div className="bg-amber-100 dark:bg-amber-900/40 px-6 py-4 border-b border-amber-200 dark:border-amber-800 flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-500 rounded-full flex items-center justify-center animate-pulse">
              <Bell size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-amber-900 dark:text-amber-100">
                {t('dashboard.pendingApprovals')}
              </h2>
              <p className="text-sm text-amber-700 dark:text-amber-300">
                {myNotifications.length} {t('dashboard.documentsWaiting')}
              </p>
            </div>
          </div>
          
          <div className="p-6 space-y-4">
            {myNotifications.map((notification) => {
              const isExpense = notification.entityType === 'EXPENSE' || !!notification.expenseId;
              const invoice = !isExpense ? tenantInvoices.find(inv => inv.id === notification.invoiceId) : null;
              
              const handleViewDocument = () => {
                if (isExpense) {
                  const targetPath = isTenantContext ? '/tenant/expenses' : '/expenses';
                  navigate(targetPath, { state: { openExpenseId: notification.expenseId } });
                  console.log('[Dashboard] ✅ Navigation to Expenses:', { openExpenseId: notification.expenseId });
                } else {
                  const targetPath = isTenantContext ? '/tenant/invoices' : '/invoices';
                  navigate(targetPath, { state: { openInvoiceId: notification.invoiceId } });
                  console.log('[Dashboard] ✅ Navigation to Invoices:', { openInvoiceId: notification.invoiceId });
                }
              };
              
              return (
                <div 
                  key={notification.id} 
                  className={`bg-white dark:bg-gray-800 rounded-lg p-4 md:p-6 shadow-sm border hover:shadow-md transition-shadow ${
                    isExpense 
                      ? 'border-red-200 dark:border-red-800/50' 
                      : 'border-amber-200 dark:border-gray-700'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <div className={`w-10 h-10 md:w-12 md:h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          isExpense
                            ? 'bg-red-100 dark:bg-red-900/30'
                            : 'bg-primary-100 dark:bg-primary-900/30'
                        }`}>
                          {isExpense 
                            ? <Wallet size={20} className="text-red-600" />
                            : <FileText size={20} className="text-primary-600" />
                          }
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-base md:text-lg text-gray-900 dark:text-white truncate">
                            {isExpense ? notification.expenseReference : notification.invoiceReference}
                          </h3>
                          <p className="text-sm text-gray-600 dark:text-gray-400 truncate">
                            {isExpense 
                              ? t('dashboard.expense') 
                              : `${notification.invoiceType} • ${notification.partnerName}`
                            }
                          </p>
                        </div>
                      </div>
                      
                      <div className="space-y-2 ml-0 md:ml-13">
                        <p className="text-sm md:text-base text-gray-700 dark:text-gray-300">
                          <span className="font-medium">{t('dashboard.amount')}</span> {notification.currency} {notification.amount?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                        <p className="text-xs md:text-sm text-gray-600 dark:text-gray-400">
                          <span className="font-medium">{t('dashboard.submittedBy')}</span> {notification.submittedBy}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-500">
                          {new Date(notification.submittedAt).toLocaleString()}
                        </p>
                      </div>
                      
                      {notification.message && (
                        <div className="ml-0 md:ml-13 mt-3 p-3 bg-gray-50 dark:bg-gray-900/50 rounded-lg">
                          <p className="text-xs md:text-sm text-gray-700 dark:text-gray-300 italic break-words">
                            "{notification.message}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Trend Chart */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-semibold mb-6 text-gray-900 dark:text-white">{t('dashboard.revenueTrend')}</h2>
          <div className="h-80" style={{ minHeight: '320px', minWidth: '200px' }}>
            <ResponsiveContainer width="100%" height="100%" minHeight={320} minWidth={200}>
              <AreaChart data={chartData}>
                <defs>
                  {currencies.map((currency, index) => {
                    const colors = ['#3b82f6', '#10b981', '#ef4444'];
                    const color = colors[index % colors.length];
                    return (
                      <linearGradient key={`colorRevenue_${currency}`} id={`colorRevenue_${currency}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
                        <stop offset="95%" stopColor={color} stopOpacity={0}/>
                      </linearGradient>
                    );
                  })}
                </defs>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#9ca3af'}} />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#9ca3af', fontSize: 12}} 
                  width={70} 
                  tickFormatter={formatYAxisNumber}
                />
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend 
                  wrapperStyle={{ paddingTop: '20px' }}
                  iconType="line"
                />
                {currencies.map((currency, index) => {
                  const colors = ['#3b82f6', '#10b981', '#ef4444'];
                  return (
                    <Area 
                      key={`revenue_${currency}`}
                      type="monotone" 
                      dataKey={`revenue_${currency}`} 
                      name={`Revenue (${currency})`}
                      stroke={colors[index % colors.length]} 
                      strokeWidth={3} 
                      fillOpacity={1} 
                      fill={`url(#colorRevenue_${currency})`} 
                    />
                  );
                })}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expenses Trend Chart */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-semibold mb-6 text-gray-900 dark:text-white">{t('dashboard.expensesTrend')}</h2>
          <div className="h-80" style={{ minHeight: '320px', minWidth: '200px' }}>
            <ResponsiveContainer width="100%" height="100%" minHeight={320} minWidth={200}>
              <AreaChart data={chartData}>
                <defs>
                  {currencies.map((currency, index) => {
                    const colors = ['#3b82f6', '#10b981', '#ef4444'];
                    const color = colors[index % colors.length];
                    return (
                      <linearGradient key={`colorExpense_${currency}`} id={`colorExpense_${currency}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
                        <stop offset="95%" stopColor={color} stopOpacity={0}/>
                      </linearGradient>
                    );
                  })}
                </defs>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#9ca3af'}} />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#9ca3af', fontSize: 12}} 
                  width={70} 
                  tickFormatter={formatYAxisNumber}
                />
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend 
                  wrapperStyle={{ paddingTop: '20px' }}
                  iconType="line"
                />
                {currencies.map((currency, index) => {
                  const colors = ['#3b82f6', '#10b981', '#ef4444'];
                  return (
                    <Area 
                      key={`expense_${currency}`}
                      type="monotone" 
                      dataKey={`expense_${currency}`} 
                      name={`Expenses (${currency})`}
                      stroke={colors[index % colors.length]} 
                      strokeWidth={3} 
                      fillOpacity={1} 
                      fill={`url(#colorExpense_${currency})`} 
                    />
                  );
                })}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-semibold mb-6 text-gray-900 dark:text-white">{t('dashboard.cashFlowTrend')}</h2>
          <div className="h-80" style={{ minHeight: '320px', minWidth: '200px' }}>
            <ResponsiveContainer width="100%" height="100%" minHeight={320} minWidth={200}>
              <AreaChart data={chartData}>
                <defs>
                  {currencies.map((currency, index) => {
                    const colors = ['#3b82f6', '#10b981', '#ef4444'];
                    const color = colors[index % colors.length];
                    return (
                      <linearGradient key={`colorRevenue_${currency}`} id={`colorRevenue_${currency}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
                        <stop offset="95%" stopColor={color} stopOpacity={0}/>
                      </linearGradient>
                    );
                  })}
                </defs>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#9ca3af'}} />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#9ca3af', fontSize: 12}} 
                  width={70} 
                  tickFormatter={formatYAxisNumber}
                />
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <Tooltip 
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend 
                  wrapperStyle={{ paddingTop: '20px' }}
                  iconType="line"
                />
                {currencies.map((currency, index) => {
                  const colors = ['#3b82f6', '#10b981', '#ef4444'];
                  return (
                    <Area 
                      key={`revenue_${currency}`}
                      type="monotone" 
                      dataKey={`revenue_${currency}`} 
                      name={`Revenue (${currency})`}
                      stroke={colors[index % colors.length]} 
                      strokeWidth={3} 
                      fillOpacity={1} 
                      fill={`url(#colorRevenue_${currency})`} 
                    />
                  );
                })}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
