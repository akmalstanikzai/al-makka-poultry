import React, { useState } from 'react';
import { experienceCopy } from '../lib/experienceCopy';
import { localDateValue } from '../lib/recordDate';

const currencies = ['AFN', 'USD'];

export function OpeningBalanceDetails({ party, role, lang, t }) {
    const copy = (experienceCopy[lang] || experienceCopy.en).openingBalance;
    const entries = currencies.filter(currency => party.openingBalances?.[currency]);
    if (!entries.length) return null;
    return <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
        <strong>{copy.title}</strong>
        {entries.map(currency => {
            const { date, amount, source } = party.openingBalances[currency];
            const direction = role === 'supplier'
                ? (amount > 0 ? t.statementWeOweSupplier : t.theyOweUs)
                : (amount > 0 ? t.statementTheyOweUs : t.weOweThem);
            return <p key={currency}><bdi dir="ltr">{date}</bdi> · {direction} · <bdi dir="ltr">{Math.abs(amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}</bdi> · <bdi>{source}</bdi></p>;
        })}
    </div>;
}

export function OpeningBalanceEditor({ party, role, lang, t, save }) {
    const copy = (experienceCopy[lang] || experienceCopy.en).openingBalance;
    const [editing, setEditing] = useState(false);
    const [currency, setCurrency] = useState('AFN');
    const [draft, setDraft] = useState({});
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const select = code => {
        setCurrency(code);
        const entry = party.openingBalances?.[code];
        setDraft({ date: entry?.date || '', amount: Math.abs(entry?.amount || 0) || '',
            negative: entry?.amount < 0, source: entry?.source || '' });
        setFailed(false);
    };
    const submit = async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setFailed(false);
        try {
            const ok = await save(role, party.id, currency, {
                date: draft.date, amount: Number(draft.amount) * (draft.negative ? -1 : 1), source: draft.source,
            });
            if (ok) setEditing(false);
            else setFailed(true);
        } catch {
            setFailed(true);
        } finally {
            setBusy(false);
        }
    };
    return <div className="border-b border-slate-200 px-3 py-2 text-xs">
        <OpeningBalanceDetails party={party} role={role} lang={lang} t={t}/>
        {!editing ? <button type="button" onClick={() => { select('AFN'); setEditing(true); }}
            className="mt-1 rounded border border-slate-300 px-2 py-1 font-semibold">{copy.edit}</button>
            : <form onSubmit={submit} className="mt-2 space-y-2">
                <p>{copy.note}</p>
                <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="grid gap-1">{t.currency}<select value={currency} onChange={event => select(event.target.value)}>
                        {currencies.map(code => <option key={code}>{code}</option>)}
                    </select></label>
                    <label className="grid gap-1">{copy.date}<input type="date" required max={localDateValue()} value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })}/></label>
                    <label className="grid gap-1">{copy.direction}<select value={draft.negative ? 'credit' : 'debt'} onChange={event => setDraft({ ...draft, negative: event.target.value === 'credit' })}>
                        <option value="debt">{role === 'supplier' ? t.statementWeOweSupplier : t.statementTheyOweUs}</option>
                        <option value="credit">{role === 'supplier' ? t.theyOweUs : t.weOweThem}</option>
                    </select></label>
                    <label className="grid gap-1">{copy.amount}<input type="number" required step="0.01" min="0.01" max="9999999999999" value={draft.amount} onChange={event => setDraft({ ...draft, amount: event.target.value })}/></label>
                    <label className="grid gap-1 sm:col-span-2 lg:col-span-4">{copy.source}<input required maxLength={500} value={draft.source} onChange={event => setDraft({ ...draft, source: event.target.value })}/></label>
                </fieldset>
                {failed && <p role="alert" className="text-rose-700">{copy.failed}</p>}
                <div className="flex gap-2">
                    <button type="submit" disabled={busy} className="rounded bg-slate-800 px-3 py-1 text-white">{copy.save}</button>
                    <button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded border border-slate-300 px-3 py-1">{t.cancel}</button>
                </div>
            </form>}
    </div>;
}
