import React from 'react';
import { experienceCopy } from '../lib/experienceCopy';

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
