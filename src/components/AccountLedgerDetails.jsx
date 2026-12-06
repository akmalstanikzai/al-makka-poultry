import React from 'react';
import { experienceCopy } from '../lib/experienceCopy';
import { supplierSummaryPosition } from '../lib/accountLedger';

const money = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });

export const AccountLedgerBalance = ({ transaction, role, t }) => {
    const balance = transaction.ledgerBalance;
    if (balance == null) return <span>—</span>;
    return <span className="inline-flex max-w-full flex-col">
        <bdi dir="ltr">{money(Math.abs(balance))} {transaction.currency || 'AFN'}</bdi>
        {balance < 0 && <small className="font-sans text-[10px] text-amber-800">{role === 'customer' ? t.weOweThem : t.theyOweUs}</small>}
    </span>;
};

export const AccountLedgerNote = ({ ledger, lang }) => {
    const copy = experienceCopy[lang] || experienceCopy.en;
    const difference = ['AFN', 'USD'].filter(currency => ledger.difference[currency] !== 0);
    const mismatch = ['AFN', 'USD'].filter(currency => ledger.summaryMismatch[currency] !== 0);
    return <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-[10px] leading-5 text-slate-600">
        <p>{copy.ledgerDateNote}</p>
        {Object.entries(ledger.firstDifference).map(([currency, entry]) => <p key={currency}><strong>{copy.firstLedgerDifference} </strong><bdi>{entry.date}</bdi> · <bdi>{entry.id}</bdi> · <bdi dir="ltr">{money(entry.difference)} {currency}</bdi></p>)}
        {difference.length > 0 && <p className="text-amber-900"><strong>{copy.ledgerCarry}: </strong>{difference.map(currency => <bdi key={currency} dir="ltr" className="me-3 inline-block">{money(ledger.difference[currency])} {currency}</bdi>)}<span className="block">{copy.ledgerCarryNote}</span></p>}
        {mismatch.length > 0 && <p className="text-rose-800"><strong>{copy.ledgerMismatch}: </strong>{mismatch.map(currency => <bdi key={currency} dir="ltr" className="me-3 inline-block">{money(ledger.summaryMismatch[currency])} {currency}</bdi>)}</p>}
    </div>;
};

export const SupplierBalanceSummary = ({ supplier, ledger, lang, t }) => {
    const strings = experienceCopy[lang] || experienceCopy.en;
    const copy = strings.supplierBalanceSummary;
    const recordedLabel = Object.keys(ledger.openingBalances).length ? strings.openingBalance.withOpening : copy.recorded;
    const currencies = ['AFN', 'USD'];
    const balances = currencies.map(currency => {
        const { debt, receivable } = supplierSummaryPosition(supplier, currency);
        return { currency, current: debt - receivable, recorded: ledger.closing[currency] };
    });
    const hasDifference = balances.some(({ current, recorded }) => current !== recorded);
    const hasSavedMismatch = currencies.some(currency => ledger.summaryMismatch[currency] !== 0);
    return <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <table className="w-full text-start">
            <thead><tr><td/><th scope="col" className="px-2 text-end">AFN</th><th scope="col" className="px-2 text-end">USD</th></tr></thead>
            <tbody>
                {[[copy.current, 'current'], [recordedLabel, 'recorded']].map(([label, field]) =>
                    <tr key={field}>
                        <th scope="row" className="py-1 text-start font-semibold">{label}</th>
                        {balances.map(balance => <td key={balance.currency} className="px-2 py-1 text-end">
                            <bdi dir="ltr" className="font-mono font-bold">{money(Math.abs(balance[field]))}</bdi>
                            {balance[field] < 0 && <small className="block">{t.theyOweUs}</small>}
                        </td>)}
                    </tr>
                )}
                {hasDifference && <tr className="border-t border-slate-200 text-amber-900">
                    <th scope="row" className="py-1 text-start font-semibold">{copy.difference}</th>
                    {balances.map(({ currency, current, recorded }) => <td key={currency} className="px-2 py-1 text-end">
                        <bdi dir="ltr" className="font-mono">{money(current - recorded)}</bdi>
                    </td>)}
                </tr>}
            </tbody>
        </table>
        <p className="mt-1">{copy.historyNote}</p>
        {hasDifference && <p className="mt-1 text-amber-900">{copy.differenceNote}</p>}
        {hasSavedMismatch && <p className="mt-1 text-rose-800">{copy.savedMismatch}</p>}
    </div>;
};
