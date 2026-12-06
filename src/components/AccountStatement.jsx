import { OpeningBalanceDetails } from './OpeningBalance';
import { experienceCopy } from '../lib/experienceCopy';
import { CurrencyAmounts } from './CurrencyAmounts';
import React from 'react';
import { buildAccountLedger } from '../lib/accountLedger';
import { AccountLedgerBalance, AccountLedgerNote, SupplierBalanceSummary } from './AccountLedgerDetails';
import { findRelatedSale, getTransactionEntryDetails } from '../lib/transactionDetails';
import { getSaleLineItems, saleUnitLabel } from '../lib/saleLineItems';

const amount = value => Number(value || 0);
const money = (value, currency) => `${amount(value).toLocaleString('en-US')} ${currency || 'AFN'}`;

const getStatementRow = (transaction, party, role, sales, t) => {
    const relatedSale = (transaction.type === 'sale' || transaction.type === 'goods_settlement')
        ? findRelatedSale(transaction, party, role, sales)
        : null;
    const unitType = transaction.unitType || relatedSale?.unitType || (transaction.quantityKg != null ? 'kg' : '');
    const unitQuantity = transaction.unitQuantity ?? relatedSale?.unitQuantity ?? transaction.quantityKg;
    const pricePerUnit = transaction.unitPricePerUnit ?? relatedSale?.salePricePerUnit ?? transaction.unitPrice;
    const itemName = transaction.itemName || relatedSale?.productName
        || (transaction.type === 'payment' ? t.statementCashPayment
            : transaction.type === 'cash_given' ? t.cashGivenToCustomer
                : transaction.type === 'transport_fee' ? t.transportFeeEntry : '-');
    const lineItems = ['sale', 'goods_settlement'].includes(transaction.type)
        ? getSaleLineItems(transaction.lineItems?.length ? transaction : relatedSale || transaction)
        : [];
    return {
        ...transaction,
        itemName,
        unitType,
        unitQuantity,
        pricePerUnit,
        billNumber: transaction.billNumber || relatedSale?.billNumber || '',
        notes: getTransactionEntryDetails(transaction, party, role, sales, t),
        lineItems,
    };
};

const unitText = (row, t) => {
    if (row.unitQuantity == null || !row.unitType) return '-';
    const labels = { bag: t.statementBag, kg: t.statementKilo, ton: t.statementTon };
    return `${amount(row.unitQuantity).toLocaleString('en-US')} ${labels[row.unitType] || row.unitType}`;
};

const quantityTotals = (rows, t, role) => {
    const primaryTransactionType = role === 'customer' ? 'sale' : 'purchase';
    const totals = rows.reduce((result, row) => {
        if (row.type !== primaryTransactionType) return result;
        if (row.lineItems?.length) {
            row.lineItems.forEach(item => { result[item.unitType] = (result[item.unitType] || 0) + amount(item.unitQuantity); });
        }
        else if (row.unitType && row.unitQuantity != null) result[row.unitType] = (result[row.unitType] || 0) + amount(row.unitQuantity);
        return result;
    }, {});
    return ['bag', 'kg', 'ton']
        .filter(unit => totals[unit] > 0)
        .map(unit => `${totals[unit].toLocaleString('en-US')} ${{ bag: t.statementBag, kg: t.statementKilo, ton: t.statementTon }[unit]}`)
        .join(' · ') || '-';
};

const MoneyPair = ({ afn, usd, tone = 'text-slate-900' }) => (
    <strong dir="ltr" className={`inline-block font-mono ${tone}`}><CurrencyAmounts afn={amount(afn).toLocaleString('en-US')} usd={amount(usd).toLocaleString('en-US')}/></strong>
);

export const AccountStatement = ({ id, party, role, sales = [], t, lang, audit = false }) => {
    const isCustomer = role === 'customer';
    const ledger = buildAccountLedger(party, role);
    const rows = ledger.rows
        .filter(transaction => audit || (transaction.status || 'active') === 'active')
        .map(transaction => getStatementRow(transaction, party, role, sales, t));
    const activeRows = rows.filter(transaction => (transaction.status || 'active') === 'active');
    const sum = (currency, types, value) => activeRows.reduce((total, row) => {
        if ((row.currency || 'AFN') !== currency || !types.includes(row.type)) return total;
        return total + Math.round(amount(value(row)) * 100);
    }, 0) / 100;
    const invoice = isCustomer ? 'sale' : 'purchase';
    const settlement = isCustomer ? 'raw_goods_settlement' : 'goods_settlement';
    const bill = row => row.amount;
    const cash = row => row.cashAmount ?? row.paidAmount;
    const cashAfn = sum('AFN', [invoice, 'payment'], cash);
    const cashUsd = sum('USD', [invoice, 'payment'], cash);
    const nonCashAfn = sum('AFN', [settlement], bill);
    const nonCashUsd = sum('USD', [settlement], bill);
    const direction = lang === 'en' ? 'ltr' : 'rtl';
    return <div id={id} className="receipt-document statement-document bg-white text-slate-900 p-5" dir={direction} lang={lang}>
      <header className="statement-header border-b-2 border-slate-900 pb-4">
        <div className="text-center">
          <h1 className="text-xl font-black">{t.companyName}</h1>
          <p className="text-xs text-slate-500 mt-1">{audit ? t.auditStatement : t.currentAccountStatement}</p>
        </div>
        <div className="statement-party-info mt-4 grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs">
          <div><span className="block text-slate-500">{isCustomer ? t.customerNameLabel : t.supplier}</span><strong>{party.name}</strong></div>
          <div><span className="block text-slate-500">{t.phone}</span><strong dir="ltr">{party.phone || '-'}</strong></div>
          <div><span className="block text-slate-500">{t.address}</span><strong>{party.address || '-'}</strong></div>
          <div><span className="block text-slate-500">{t.statementAccountId}</span><strong dir="ltr" className="inline-block font-mono">#{String(party.id).slice(-6).toUpperCase()}</strong></div>
        </div>
      </header>

      <OpeningBalanceDetails party={party} role={role} lang={lang} t={t}/>
      {isCustomer && <AccountLedgerNote ledger={ledger} lang={lang}/>}
      <section className="statement-ledger mt-4 overflow-x-auto rounded-xl border border-slate-300">
        <table className="w-full min-w-[760px] border-collapse text-[10px]">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="p-2 text-start">#</th>
              <th className="p-2 text-start">{t.date}</th>
              <th className="p-2 text-start">{t.productName}</th>
              <th className="p-2 text-start">{t.statementQuantity}</th>
              <th className="p-2 text-start">{t.statementPricePerUnit}</th>
              <th className="p-2 text-start">{t.totalAmount}</th>
              <th className="p-2 text-start">{t.statementPaidSettled}</th>
              <th className="p-2 text-start">{t.statementBalance}</th>
              {audit && <th className="p-2 text-start">{t.statementStatus}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((row, index) => {
              const rowStatus = row.status || 'active';
              const inactive = rowStatus !== 'active';
              return <tr key={row.id} className={`statement-row border-t border-slate-200 odd:bg-white even:bg-slate-50 align-top ${inactive ? 'text-slate-500 line-through opacity-70' : ''}`}>
              <td className="p-2 font-mono text-slate-500">{rows.length - index}</td>
              <td dir="ltr" className="p-2 font-mono whitespace-nowrap">{row.date}</td>
              <td className="p-2 min-w-36">
                {row.lineItems?.length ? row.lineItems.map((item, itemIndex) => <strong key={`${row.id}-product-${itemIndex}`} className="block min-h-5 text-slate-900">{item.productName}</strong>) : <strong className="block text-slate-900">{row.itemName}</strong>}
                {row.billNumber && <span className="mt-0.5 block font-mono text-[9px] text-slate-500">{t.invoiceNumber}: #{row.billNumber}</span>}
                {row.notes && <span className="statement-note mt-1 block text-[9px] leading-4 text-slate-600">{row.notes}</span>}
              </td>
              <td className="p-2 font-mono whitespace-nowrap">{row.lineItems?.length ? row.lineItems.map((item, itemIndex) => <span key={`${row.id}-quantity-${itemIndex}`} className="block min-h-5">{item.unitQuantity.toLocaleString('en-US')} {saleUnitLabel(item.unitType, t)}</span>) : unitText(row, t)}</td>
              <td dir="ltr" className="p-2 font-mono whitespace-nowrap">{row.lineItems?.length ? row.lineItems.map((item, itemIndex) => <span key={`${row.id}-price-${itemIndex}`} className="block min-h-5">{money(item.salePricePerUnit, row.currency)}</span>) : row.pricePerUnit == null ? '-' : money(row.pricePerUnit, row.currency)}</td>
              <td dir="ltr" className="p-2 font-mono font-bold whitespace-nowrap">{row.type === 'payment' ? '-' : row.lineItems?.length ? <>{row.lineItems.map((item, itemIndex) => <span key={`${row.id}-total-${itemIndex}`} className="block min-h-5">{money(item.totalAmount, row.currency)}</span>)}{row.lineItems.length > 1 && <span className="mt-1 block border-t border-slate-300 pt-1">{money(row.amount, row.currency)}</span>}</> : money(row.amount, row.currency)}</td>
              <td dir="ltr" className="p-2 font-mono text-emerald-700 font-bold whitespace-nowrap">{row.type === 'cash_given' || row.type === 'transport_fee' ? '-' : money(row.paidAmount, row.currency)}</td>
              <td dir="ltr" className="p-2 font-mono text-rose-700 font-bold whitespace-nowrap"><AccountLedgerBalance transaction={row} role={role} t={t}/></td>
              {audit && <td className="p-2 min-w-24 no-underline">
                <strong className={inactive ? 'text-rose-700' : 'text-emerald-700'}>{inactive ? (rowStatus === 'voided' ? t.voided : t.corrected) : t.activeTransaction}</strong>
                {row.correctionReason && <span className="mt-1 block text-[9px] leading-4 text-slate-600">{row.correctionReason}</span>}
              </td>}
            </tr>}) : <tr><td colSpan={audit ? 9 : 8} className="p-8 text-center text-slate-500">{t.noTxRecorded}</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="statement-totals mt-5 rounded-xl border-2 border-slate-900 p-4">
        <h2 className="text-sm font-black mb-3">{(experienceCopy[lang] || experienceCopy.en).datedEntryTotals}</h2>
        <div className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs"><span className="text-slate-500">{t.statementTotalQuantity}: </span><strong>{quantityTotals(activeRows, t, role)}</strong></div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-3 text-xs">
          <div><span className="block text-slate-500">{isCustomer ? t.statementTotalSales : t.statementTotalPurchases}</span><MoneyPair afn={sum('AFN', [invoice], bill)} usd={sum('USD', [invoice], bill)}/></div>
          {isCustomer && <div><span className="block text-slate-500">{t.customerAccountCharges}</span><MoneyPair afn={sum('AFN', ['cash_given', 'transport_fee'], bill)} usd={sum('USD', ['cash_given', 'transport_fee'], bill)} tone="text-blue-700"/></div>}
          <div><span className="block text-slate-500">{isCustomer ? t.cashReceivedFromCustomer : t.cashPaidToSupplier}</span><MoneyPair afn={cashAfn} usd={cashUsd} tone="text-emerald-700"/></div>
          <div><span className="block text-slate-500">{isCustomer ? t.nonCashRawSettled : t.nonCashGoodsSettled}</span><MoneyPair afn={nonCashAfn} usd={nonCashUsd} tone="text-emerald-700"/></div>
          <div><span className="block text-slate-500">{isCustomer ? t.totalSettledByCustomer : t.totalSettledWithSupplier}</span><MoneyPair afn={cashAfn + nonCashAfn} usd={cashUsd + nonCashUsd} tone="text-emerald-700"/></div>
          {isCustomer && <>
            <div><span className="block text-slate-500">{t.statementTheyOweUs}</span><MoneyPair afn={Math.max(0, ledger.closing.AFN)} usd={Math.max(0, ledger.closing.USD)} tone="text-rose-700"/></div>
            <div><span className="block text-slate-500">{t.weOweThem}</span><MoneyPair afn={Math.max(0, -ledger.closing.AFN)} usd={Math.max(0, -ledger.closing.USD)} tone="text-amber-700"/></div>
          </>}
        </div>
        {!isCustomer && <div className="mt-3">
          <SupplierBalanceSummary supplier={party} ledger={ledger} lang={lang} t={t}/>
        </div>}
      </section>

      <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[9px] leading-4 text-slate-600">{audit ? t.auditStatementNote : t.currentStatementNote}</p>

      <footer className="mt-5 border-t border-slate-300 pt-3 text-center text-[9px] text-slate-500">{t.developedBy}</footer>
    </div>;
};
