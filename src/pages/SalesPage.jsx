import { FormSection } from '../components/FormSection';
import { CurrencyAmounts } from '../components/CurrencyAmounts';
import { recordTone } from '../lib/recordAppearance';
import { TransactionDateField } from '../components/TransactionDateField';
import { localDateValue } from '../lib/recordDate';
import React, { useRef, useState } from 'react';
import { useDatabase } from '../context/DatabaseContext';
import { ReceiptActions } from '../components';
import { billNumberExists, cleanBillNumber } from '../lib/billNumber';
import { getSaleLineItems, saleUnitLabel } from '../lib/saleLineItems';
import { TrendingUp, Plus, Search, Printer, Receipt, Eye, EyeOff, X, AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';

const newSaleItem = productId => ({
    key: `line-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    productId: productId || '',
    unitType: 'bag',
    unitQuantity: '',
    salePricePerUnit: '',
});

export const SalesPage = () => {
    const { db, t, recordSale } = useDatabase();
    const [saleDate, setSaleDate] = useState(() => localDateValue());
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedPaymentFilter, setSelectedPaymentFilter] = useState('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [showCostRate, setShowCostRate] = useState(true);
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    // Form State
    const [saleItems, setSaleItems] = useState(() => [newSaleItem(db.processedStock[0]?.id)]);
    const [customerId, setCustomerId] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [currency, setCurrency] = useState('AFN');
    const [paidAmount, setPaidAmount] = useState('');
    const [notes, setNotes] = useState('');
    const [billNumber, setBillNumber] = useState('');
    const [saveStatus, setSaveStatus] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const saleSaveLock = useRef(false);
    // Quantity in kg calculation
    const getKg = (unit, qty) => {
        if (unit === 'bag')
            return qty * 50;
        if (unit === 'ton')
            return qty * 1000;
        return qty;
    };
    const calculatedItems = saleItems.map(item => {
        const product = db.processedStock.find(stock => stock.id === item.productId);
        const unitQuantity = Number(item.unitQuantity) || 0;
        const salePricePerUnit = Number(item.salePricePerUnit) || 0;
        return {
            ...item,
            product,
            productName: product?.name || '',
            unitQuantity,
            salePricePerUnit,
            quantityKg: getKg(item.unitType, unitQuantity),
            totalAmount: unitQuantity * salePricePerUnit,
        };
    });
    const totalQuantityKg = calculatedItems.reduce((sum, item) => sum + item.quantityKg, 0);
    const totalInvoiceAmount = calculatedItems.reduce((sum, item) => sum + item.totalAmount, 0);
    const paidNumber = paidAmount === '' ? 0 : Math.max(0, Number(paidAmount) || 0);
    const remainingDebt = Math.max(0, totalInvoiceAmount - paidNumber);
    const isDuplicateBillNumber = billNumberExists([...(db.sales || []), ...(db.counterSales || [])], billNumber);
    // Handle selecting existing customer
    const handleCustomerNameChange = (name) => {
        setCustomerName(name);
        const normalizedName = name.trim().toLowerCase();
        const existing = db.customers.find(customer => customer.name.trim().toLowerCase() === normalizedName);
        setCustomerId(existing?.id || '');
        if (existing)
            setCustomerPhone(existing.phone || '');
    };
    const handleOpenNewSale = () => {
        setSaleItems([newSaleItem(db.processedStock[0]?.id)]);
        setCustomerId('');
        setCustomerName('');
        setCustomerPhone('');
        setPaidAmount('');
        setNotes('');
        setBillNumber('');
        setSaleDate(localDateValue());
        setSaveStatus(null);
        setIsModalOpen(true);
    };
    const updateSaleItem = (key, updates) => {
        setSaleItems(items => items.map(item => item.key === key ? { ...item, ...updates } : item));
        setSaveStatus(null);
    };
    const addSaleItem = () => {
        setSaleItems(items => [...items, newSaleItem(db.processedStock[0]?.id)]);
        setSaveStatus(null);
    };
    const removeSaleItem = key => {
        setSaleItems(items => items.length > 1 ? items.filter(item => item.key !== key) : items);
        setSaveStatus(null);
    };
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saleSaveLock.current) return;
        setSaveStatus(null);
        if (!cleanBillNumber(billNumber)) {
            setSaveStatus({ type: 'error', text: t.billNumberRequired });
            return;
        }
        if (isDuplicateBillNumber) {
            setSaveStatus({ type: 'error', text: t.duplicateBillNumber });
            return;
        }
        if (!calculatedItems.length || calculatedItems.some(item => !item.product || item.unitQuantity <= 0 || item.salePricePerUnit <= 0)) {
            setSaveStatus({ type: 'error', text: t.saleItemsRequired || 'Select a product and enter a positive quantity and unit price for every item.' });
            return;
        }
        if (!customerName.trim()) {
            setSaveStatus({ type: 'error', text: t.invalidCredentials || 'Please enter customer name' });
            return;
        }
        if (customerPhone.trim() && !/^\d{10}$/.test(customerPhone.trim())) {
            setSaveStatus({ type: 'error', text: t.phoneMustBe10Digits });
            return;
        }
        if (paidNumber > totalInvoiceAmount) {
            setSaveStatus({ type: 'error', text: t.paidAmountExceedsTotal });
            return;
        }
        const requestedByProduct = calculatedItems.reduce((totals, item) => {
            totals.set(item.product.id, (totals.get(item.product.id) || 0) + item.quantityKg);
            return totals;
        }, new Map());
        for (const [requestedProductId, requestedKg] of requestedByProduct) {
            const product = db.processedStock.find(item => item.id === requestedProductId);
            if (!product || product.stockKg < requestedKg) {
                setSaveStatus({ type: 'error', text: `${t.insufficientStockOfItem} "${product?.name || ''}"! ${t.currentStockLabel}: ${Number(product?.stockKg || 0).toLocaleString()} ${t.kilo}, ${t.requestedAmount} ${requestedKg.toLocaleString()} ${t.kilo}.` });
                return;
            }
        }
        saleSaveLock.current = true;
        setIsSaving(true);
        try {
            const result = await recordSale({
                billNumber: cleanBillNumber(billNumber),
                date: saleDate,
                items: calculatedItems.map(item => ({
                    productId: item.product.id,
                    productName: item.product.name,
                    unitType: item.unitType,
                    unitQuantity: item.unitQuantity,
                    salePricePerUnit: item.salePricePerUnit,
                })),
                customerId: customerId || undefined,
                customerName: customerName.trim(),
                customerPhone: customerPhone.trim() || undefined,
                currency,
                paidAmount: paidNumber,
                notes: notes.trim() || undefined,
            });
            if (result.success) setIsModalOpen(false);
            else setSaveStatus({ type: 'error', text: result.error || 'The sale was not saved to the database.' });
        }
        finally {
            saleSaveLock.current = false;
            setIsSaving(false);
        }
    };
    // Filter sales - search by customer name, phone number, and invoice number (id)
    const term = searchTerm.trim().toLowerCase();
    const filteredSales = db.sales.filter(s => {
        const matchesSearch = !term || (s.customerName.toLowerCase().includes(term) ||
            (s.customerPhone && s.customerPhone.toLowerCase().includes(term)) ||
            s.id.toLowerCase().includes(term) ||
            (s.billNumber && s.billNumber.toLowerCase().includes(term)));
        let matchesPayment = true;
        if (selectedPaymentFilter === 'paid')
            matchesPayment = s.remainingAmount === 0;
        if (selectedPaymentFilter === 'unpaid')
            matchesPayment = s.remainingAmount > 0;
        return matchesSearch && matchesPayment;
    });
    const totalSalesRevenue = db.sales.reduce((acc, s) => { acc[s.currency === 'USD' ? 'USD' : 'AFN'] += s.totalAmount; return acc; }, { AFN: 0, USD: 0 });
    const totalSalesProfit = db.sales.reduce((acc, s) => { acc[s.currency === 'USD' ? 'USD' : 'AFN'] += s.profit; return acc; }, { AFN: 0, USD: 0 });
    const totalReceivables = db.sales.reduce((acc, s) => { acc[s.currency === 'USD' ? 'USD' : 'AFN'] += s.remainingAmount; return acc; }, { AFN: 0, USD: 0 });
    const totalVolumeKg = db.sales.reduce((acc, s) => acc + s.quantityKg, 0);
    return (<div className="workspace-page workspace-redesign sales-page space-y-6">
      {/* Header */}
      <div className="page-toolbar">

        <div className="flex items-center gap-3">
          {/* Cost rate visibility toggle */}
          <button type="button" onClick={() => setShowCostRate(!showCostRate)} className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer" title={t.costRateVisibilityToggle}>
            {showCostRate ? <EyeOff className="w-4 h-4 text-slate-500"/> : <Eye className="w-4 h-4 text-slate-500"/>}
            <span className="hidden sm:inline">{t.costRateNotice.replace(':', '')}</span>
          </button>

          <button type="button" onClick={handleOpenNewSale} className="flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-amber-600/25 transition-all cursor-pointer active:scale-95">
            <Plus className="w-4 h-4"/>
            <span>{t.recordNewSale}</span>
          </button>
        </div>
      </div>

      {/* Financial Summary Banners */}
      <div className="stats-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">{t.totalSaleAmount}</span>
          <div className="text-xl font-bold font-mono text-slate-900 mt-1">
            <CurrencyAmounts afn={totalSalesRevenue.AFN.toLocaleString()} usd={totalSalesRevenue.USD.toLocaleString()}/>
          </div>
          <span className="text-xs text-amber-700 font-medium">
            {totalVolumeKg.toLocaleString()} {t.kilo} ({(totalVolumeKg / 50).toLocaleString(undefined, { maximumFractionDigits: 2 })} {t.bag})
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">{t.netProfit}</span>
          <div className="text-xl font-bold font-mono text-emerald-700 mt-1">
            <CurrencyAmounts afn={totalSalesProfit.AFN.toLocaleString()} usd={totalSalesProfit.USD.toLocaleString()}/>
          </div>
          <span className="text-xs text-emerald-600 font-medium">{t.operationalGrossProfit}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">{t.receivableCustomersCard}</span>
          <div className="text-xl font-bold font-mono text-rose-700 mt-1">
            <CurrencyAmounts afn={totalReceivables.AFN.toLocaleString()} usd={totalReceivables.USD.toLocaleString()}/>
          </div>
          <span className="text-xs text-rose-600 font-medium">{t.remainingCustomerDebt}</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500">{t.records}</span>
          <div className="text-xl font-bold font-mono text-blue-700 mt-1">
            {db.sales.length} {t.invoicesCount}
          </div>
          <span className="text-xs text-slate-500">{t.activeFactory}</span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-96">
          <div className="absolute inset-y-0 start-0 flex items-center ps-3.5 pointer-events-none text-slate-400">
            <Search className="w-4 h-4"/>
          </div>
          <input type="text" placeholder={t.searchPlaceholderSales} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full ps-10 pe-4 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-600 focus:ring-1 focus:ring-amber-600 shadow-2xs"/>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Payment Status Filter */}
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 p-1 rounded-xl text-xs">
            <button type="button" onClick={() => setSelectedPaymentFilter('all')} className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${selectedPaymentFilter === 'all' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
              {t.all}
            </button>
            <button type="button" onClick={() => setSelectedPaymentFilter('paid')} className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${selectedPaymentFilter === 'paid' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
              {t.statusPaid}
            </button>
            <button type="button" onClick={() => setSelectedPaymentFilter('unpaid')} className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${selectedPaymentFilter === 'unpaid' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
              {t.statusUnpaid}
            </button>
          </div>
        </div>
      </div>

      {/* Sales Invoices List */}
      <div className="content-panel bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="panel-heading p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-amber-600"/>
            <span>{t.salesTitle} ({filteredSales.length})</span>
          </h3>
          <span className="text-xs text-slate-500">{t.activeFactory}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="ui-data-table mobile-card-table sales-list-table w-full text-start text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4 text-start">{t.invoiceNumber}</th>
                <th className="py-3 px-4 text-start">{t.customerName}</th>
                <th className="py-3 px-4 text-start">{t.productName}</th>
                <th className="py-3 px-4 text-start">{t.quantity}</th>
                <th className="py-3 px-4 text-start">{t.totalAmount}</th>
                <th className="py-3 px-4 text-start">{t.paidAmount}</th>
                {showCostRate && <th className="py-3 px-4 text-start">{t.netProfit}</th>}
                <th className="py-3 px-4 text-center">{t.action}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSales.map((sale) => {
            const isPaidInFull = sale.remainingAmount === 0;
            const itemLines = getSaleLineItems(sale);
            return (<tr key={sale.id} data-record-tone={recordTone(sale.id)} className="sale-record hover:bg-slate-50/80 transition-colors">
                    <td data-label={t.invoiceNumber} className="py-3.5 px-4 font-mono font-bold text-amber-700">
                      #{sale.billNumber || sale.id.slice(-6).toUpperCase()}
                      <span className="block text-[10px] text-slate-400 font-normal">{sale.date}</span>
                    </td>
                    <td data-label={t.customerName} className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{sale.customerName}</div>
                      {sale.customerPhone && (<div className="text-[11px] text-slate-500 font-mono" dir="ltr">{sale.customerPhone}</div>)}
                    </td>
                    <td data-label={t.productName} className="py-3.5 px-4 font-medium text-slate-800">
                      <div className="space-y-1">{itemLines.map((item, index) => <div key={`${sale.id}-name-${index}`} className="font-bold text-slate-900">{item.productName}</div>)}</div>
                    </td>
                    <td data-label={t.quantity} className="py-3.5 px-4 font-mono">
                      <div className="space-y-1">{itemLines.map((item, index) => <div key={`${sale.id}-qty-${index}`}><strong>{item.unitQuantity.toLocaleString()}</strong> {saleUnitLabel(item.unitType, t)}</div>)}</div>
                      <span className="block text-[10px] text-slate-500">{sale.quantityKg.toLocaleString()} {t.kilo}</span>
                    </td>
                    <td data-label={t.totalAmount} className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {sale.totalAmount.toLocaleString()} {sale.currency || 'AFN'}
                    </td>
                    <td data-label={t.paidAmount} className="py-3.5 px-4">
                      <div className="font-mono text-emerald-700 font-semibold">{sale.paidAmount.toLocaleString()} {sale.currency || 'AFN'}</div>
                      {!isPaidInFull ? (<span className="inline-block mt-0.5 text-[10px] px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                          {t.remainingDebt}: {sale.remainingAmount.toLocaleString()} {sale.currency || 'AFN'}
                        </span>) : (<span className="inline-block mt-0.5 text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">
                          {t.statusPaid}
                        </span>)}
                    </td>
                    {showCostRate && (<td data-label={t.netProfit} className="py-3.5 px-4 font-mono text-emerald-700 font-bold">
                        <CurrencyAmounts afn={<>+{(sale.profit || 0).toLocaleString()}</>} usd={(sale.profitUsd || 0).toLocaleString()}/>
                      </td>)}
                    <td data-label={t.action} className="py-3.5 px-4 text-center">
                      <button type="button" onClick={() => setSelectedInvoice(sale)} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 mx-auto transition-colors cursor-pointer">
                        <Printer className="w-3.5 h-3.5"/>
                        <span>{t.printInvoice}</span>
                      </button>
                    </td>
                  </tr>);
        })}

              {filteredSales.length === 0 && (<tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {t.showingResults} 0 {t.records}
                  </td>
                </tr>)}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record New Sale Modal */}
      {isModalOpen && (<div className="ui-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 sm:p-6 relative max-h-[92vh] overflow-y-auto overscroll-contain text-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700">
                  <TrendingUp className="w-6 h-6"/>
                </div>
                <div>
                  <h3 className="font-bold text-lg text-slate-900">{t.recordNewSale}</h3>
                  <p className="text-xs text-slate-500">{t.salesDesc}</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5"/>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <FormSection title={t.reporting.salesDetails} tone="blue">
              <TransactionDateField value={saleDate} onChange={setSaleDate} t={t}/>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">{t.invoiceNumber} *</label>
                <input type="text" required value={billNumber} onChange={event=>{setBillNumber(event.target.value);setSaveStatus(null);}} placeholder={t.billNumberPlaceholder} className={`w-full rounded-xl border bg-slate-50 px-3 py-2.5 font-mono text-sm text-slate-900 shadow-2xs focus:outline-none ${isDuplicateBillNumber?'border-rose-500 focus:border-rose-600':'border-slate-300 focus:border-amber-600'}`}/>
                {isDuplicateBillNumber&&<p className="mt-1 text-xs font-semibold text-rose-700" role="alert">{t.duplicateBillNumber}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.currencyLabel} *</label>
                <select aria-label={t.currencyLabel} value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold"><option value="AFN">AFN</option><option value="USD">USD</option></select>
              </div>

              </FormSection>
              <FormSection title={t.contactAndAddress} tone="purple">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.customerName} *
                  </label>
                  <input type="text" required list="sales-customers" value={customerName} onChange={(e) => handleCustomerNameChange(e.target.value)} placeholder={t.customerNamePlaceholder} className="w-full min-w-0 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-amber-600 shadow-2xs"/>
                  <datalist id="sales-customers">
                    {db.customers.map(customer => <option key={customer.id} value={customer.name}/>) }
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.customerPhoneLabel}
                  </label>
                  <input type="tel" inputMode="numeric" pattern="[0-9]{10}" minLength={10} maxLength={10} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="0700000000" title={t.phoneMustBe10Digits} className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 font-mono focus:outline-none focus:border-amber-600 shadow-2xs"/>
                </div>

              </div>

              </FormSection>
              <section className="sale-items-section rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h4 className="text-sm font-bold text-slate-900">{t.saleItems}</h4><p className="text-[10px] text-slate-500">{t.saleItemsHelp}</p></div>
                  <button type="button" onClick={addSaleItem} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-200"><Plus className="h-3.5 w-3.5"/>{t.addAnotherItem}</button>
                </div>
                {saleItems.map((item, index) => {
                  const calculatedItem = calculatedItems[index];
                  return <div key={item.key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
                    <div className="mb-2 flex items-center justify-between"><strong className="text-xs text-slate-700">{t.productName} {index + 1}</strong>{saleItems.length > 1 && <button type="button" onClick={()=>removeSaleItem(item.key)} title={t.removeItem} aria-label={t.removeItem} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4"/></button>}</div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="sm:col-span-2"><span className="mb-1 block text-xs font-semibold text-slate-700">{t.productName} *</span><select required value={item.productId} onChange={event=>updateSaleItem(item.key,{productId:event.target.value})} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-amber-600 focus:outline-none"><option value="">{t.selectProduct}</option>{db.processedStock.map(product=><option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
                      <label><span className="mb-1 block text-xs font-semibold text-slate-700">{t.saleUnit}</span><select value={item.unitType} onChange={event=>updateSaleItem(item.key,{unitType:event.target.value,unitQuantity:'',salePricePerUnit:''})} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold"><option value="bag">{t.statementBag || t.bag}</option><option value="kg">{t.statementKilo || t.kilo}</option><option value="ton">{t.statementTon || t.ton}</option></select></label>
                      <label><span className="mb-1 block text-xs font-semibold text-slate-700">{t.quantity} *</span><input type="number" min="0.001" step="any" required value={item.unitQuantity} onChange={event=>updateSaleItem(item.key,{unitQuantity:event.target.value})} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono focus:border-amber-600 focus:outline-none"/></label>
                      <label className="sm:col-span-2"><span className="mb-1 block text-xs font-semibold text-slate-700">{t.unitSellingPrice} — {saleUnitLabel(item.unitType, t)} ({currency}) *</span><input type="number" min="0.01" step="any" required value={item.salePricePerUnit} onChange={event=>updateSaleItem(item.key,{salePricePerUnit:event.target.value})} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono focus:border-amber-600 focus:outline-none"/></label>
                    </div>
                    <div className="mt-2 flex flex-wrap justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[10px] text-slate-600"><span>{t.totalSaleWeight}: <strong className="font-mono text-slate-900">{calculatedItem.quantityKg.toLocaleString()} {t.kilo}</strong></span><span>{t.lineTotal}: <strong className="font-mono text-amber-800">{calculatedItem.totalAmount.toLocaleString()} {currency}</strong></span></div>
                  </div>;
                })}
              </section>

              <FormSection title={t.totalInvoiceAmount} tone="teal">
              <div className="sale-total-summary p-4 bg-amber-50/70 rounded-xl border-2 border-amber-300 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">{t.totalSaleWeight}</span>
                  <strong className="font-mono text-slate-900">{totalQuantityKg.toLocaleString()} {t.kilo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t.totalInvoiceAmount}</span>
                  <span className="text-end"><strong className="font-mono text-amber-800 text-sm block">{totalInvoiceAmount.toLocaleString()} {currency}</strong><span className="text-[10px] text-slate-500">{saleItems.length.toLocaleString()} {t.itemsCountLabel}</span></span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t.paidCashAmount} ({currency})</label>
                  <input type="number" min="0" max={totalInvoiceAmount || undefined} step="any" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} placeholder={t.defaultFullPayment} className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:border-amber-600"/>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2">
                  <span className="text-xs text-rose-700 block">{t.remainingDebtAmount}</span>
                  <strong className="font-mono text-rose-700">{remainingDebt.toLocaleString()} {currency}</strong>
                </div>
              </div>

              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t.invoiceNotesPlaceholder} className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-amber-600"/>
              </FormSection>

              <div className="pt-4 border-t border-slate-100 flex flex-col items-end gap-2">
                <div className="flex items-center justify-end gap-3">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
                    {t.cancel}
                  </button>
                  <button type="submit" disabled={isSaving || saveStatus?.type === 'success'} className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 disabled:cursor-wait text-white text-xs font-bold shadow-md shadow-amber-600/25 cursor-pointer">
                    {isSaving ? 'Saving...' : t.saveAndIssueInvoice}
                  </button>
                </div>
                {saveStatus && (<div className={`text-xs font-semibold flex items-center gap-1.5 ${saveStatus.type === 'success' ? 'text-emerald-700' : 'text-rose-700'}`} role="status">
                    {saveStatus.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0"/> : <AlertCircle className="w-4 h-4 shrink-0"/>}
                    <span>{saveStatus.text}</span>
                  </div>)}
              </div>
            </form>
          </div>
        </div>)}

      {/* Printable Invoice Modal */}
      {selectedInvoice && (<div className="ui-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs print:p-0 print:bg-white print:inset-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 relative max-h-[95vh] overflow-y-auto text-slate-900 print:shadow-none print:border-none print:w-full print:max-w-none print:text-black">
            {/* Close Button / Print Action */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 print:hidden">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-600"/>
                <span className="font-bold text-base text-slate-900">{t.officialInvoicePreview}</span>
              </div>
              <div className="flex items-center gap-2">
                <ReceiptActions elementId="sales-receipt" filename={`sales-invoice-${selectedInvoice.id}`} title={`${t.officialSaleInvoiceBadge} ${selectedInvoice.billNumber || selectedInvoice.id}`} printLabel={t.printInvoice} downloadLabel="PDF"/>
                <button type="button" onClick={() => setSelectedInvoice(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer">
                  <X className="w-5 h-5"/>
                </button>
              </div>
            </div>

            {/* Official Invoice Document Content */}
            <div className="receipt-document mt-4 space-y-4 bg-white p-2 print:mt-0" id="sales-receipt">
              <div className="text-center pb-4 border-b-2 border-slate-900 print:border-black">
                <h1 className="text-xl font-black tracking-tight text-slate-900 print:text-black">
                  {t.companyName}
                </h1>
                <p className="text-xs text-slate-600 font-medium mt-0.5">
                  {t.companySubtitle} • {t.activeFactory}
                </p>
                <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-center gap-3">
                  <span>{t.orderPhone} <strong className="font-mono text-slate-800" dir="ltr">{t.companyPhone}</strong></span>
                  <span>•</span>
                  <span className="font-mono">{t.officialSaleInvoiceBadge}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200 print:bg-stone-50 print:border-stone-300">
                <div>
                  <span className="text-slate-500 block">{t.invoiceNumber}:</span>
                  <strong className="font-mono text-amber-800 text-sm">#{selectedInvoice.billNumber || selectedInvoice.id.slice(-6).toUpperCase()}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t.issueDate}:</span>
                  <strong className="font-mono">{selectedInvoice.date}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t.customerNameLabel}:</span>
                  <strong className="text-slate-900 text-sm">{selectedInvoice.customerName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t.phone}:</span>
                  <strong className="font-mono">{selectedInvoice.customerPhone || '---'}</strong>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden print:border-stone-400">
                <table className="w-full text-start text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 print:bg-stone-200 print:text-black">
                    <tr>
                      <th className="py-2 px-3 text-start">{t.itemDescription}</th>
                      <th className="py-2 px-3 text-start">{t.quantityCol}</th>
                      <th className="py-2 px-3 text-start">{t.unitPriceCol}</th>
                      <th className="py-2 px-3 text-end">{t.totalCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 print:divide-stone-300">
                    {getSaleLineItems(selectedInvoice).map((item, index) => <tr key={`${selectedInvoice.id}-invoice-item-${index}`}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{item.productName}</td>
                      <td className="py-2.5 px-3 font-mono">{item.unitQuantity.toLocaleString()} {saleUnitLabel(item.unitType, t)}</td>
                      <td className="py-2.5 px-3 font-mono">{item.salePricePerUnit.toLocaleString()} {selectedInvoice.currency || 'AFN'}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-end">{item.totalAmount.toLocaleString()}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>

              {/* Totals Breakdown */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5 text-xs print:bg-stone-50 print:border-stone-300">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">{t.totalInvoiceAmount}</span>
                  <strong className="font-mono text-sm text-slate-900">{selectedInvoice.totalAmount.toLocaleString()} {selectedInvoice.currency || 'AFN'}</strong>
                </div>
                <div className="flex justify-between py-1 text-emerald-700 font-semibold">
                  <span>{t.receivedCashReceipt}</span>
                  <span className="font-mono">{selectedInvoice.paidAmount.toLocaleString()} {selectedInvoice.currency || 'AFN'}</span>
                </div>
                <div className="flex justify-between py-1 text-rose-700 font-bold">
                  <span>{t.remainingDebtAmount}</span>
                  <span className="font-mono">{selectedInvoice.remainingAmount.toLocaleString()} {selectedInvoice.currency || 'AFN'}</span>
                </div>
              </div>

              {selectedInvoice.notes && (<div className="pt-2 text-xs text-slate-600 italic">
                  {t.invoiceNoteLabel} {selectedInvoice.notes}
                </div>)}

              {/* Signatures */}
              <div className="mt-8 pt-6 border-t border-slate-200 print:border-black flex justify-between text-center text-xs text-slate-600 print:text-black">
                <div>
                  <div className="h-10"></div>
                  <span>{t.salesManagerSignature}</span>
                </div>
                <div className="text-center">
                  <div className="h-10 flex items-center justify-center">
                    <span className="text-[11px] font-mono text-slate-500" dir="ltr">{t.companyPhone}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">{t.customerOrderService}</span>
                </div>
                <div>
                  <div className="h-10"></div>
                  <span>{t.recipientSignature}</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 text-center text-[11px] text-slate-500 flex items-center justify-center gap-2">
                <span>{t.companyName}</span>
                <span>•</span>
                <span>{t.companyPhoneLabel}</span>
                <strong className="font-mono text-amber-700 font-bold" dir="ltr">{t.companyPhone}</strong>
              </div>

              <div className="mt-2 text-center text-[10px] font-mono text-slate-400 print:text-black">
                Developed by: rayan-tech-solution.tech
              </div>
            </div>
          </div>
        </div>)}
    </div>);
};
