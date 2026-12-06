// A read-only statement projection. Never persist these derived rows back to
// Supabase: the original transactions and their recorded snapshots are evidence.
const cents = value => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round((number + Math.sign(number) * Number.EPSILON) * 100) : 0;
};
// Display the position supported by the customer account components while
// retaining the stored row for statement reconciliation.
export const customerSummaryPosition = (customer, currency) => {
    const suffix = currency === 'USD' ? 'Usd' : '';
    const net = cents(customer['totalPurchasedAmount' + suffix])
        + cents(customer['accountCharges' + suffix])
        - cents(customer['totalPaid' + suffix])
        - cents(customer['rawSettledAmount' + suffix]);
    return { debt: Math.max(0, net) / 100, credit: Math.max(0, -net) / 100 };
};

export const supplierSummaryPosition = (supplier, currency) => {
    const suffix = currency === 'USD' ? 'Usd' : '';
    const net = cents(supplier['totalPurchasedAmount' + suffix])
        - cents(supplier['totalPaid' + suffix]) - cents(supplier['goodsSettledAmount' + suffix]);
    return { debt: Math.max(0, net) / 100, receivable: Math.max(0, -net) / 100 };
};

const active = row => (row.status || 'active') === 'active';
const code = row => row.currency === 'USD' ? 'USD' : 'AFN';
const creationOrder = row => {
    const stamp = String(row.id || '').match(/\d{13}/)?.[0];
    return stamp ? Number(stamp) : 0;
};

export const accountEntryEffectCents = (row, role) => {
    if (!active(row)) return 0;
    const cash = cents(row.cashAmount ?? row.paidAmount);
    if (row.type === (role === 'customer' ? 'sale' : 'purchase')) return cents(row.amount) - cash;
    if (row.type === 'payment') return -cash;
    if (row.type === (role === 'customer' ? 'raw_goods_settlement' : 'goods_settlement')) return -cents(row.amount);
    if (role === 'customer' && ['cash_given', 'transport_fee'].includes(row.type)) return cents(row.amount);
    return 0;
};

export const buildAccountLedger = (party, role) => {
    const originalRows = party.transactions || [];
    const byId = new Map(originalRows.map(row => [row.id, row]));
    // A corrected replacement keeps its original same-day position. Its selected
    // business date still takes precedence, and audit edit times never reorder it.
    const root = row => {
        const seen = new Set();
        while (row.reversalOf && byId.has(row.reversalOf) && !seen.has(row.id)) {
            seen.add(row.id);
            row = byId.get(row.reversalOf);
        }
        return row;
    };
    const ascending = [...originalRows].sort((a, b) => {
        const dateOrder = String(a.date || '').localeCompare(String(b.date || ''));
        if (dateOrder) return dateOrder;
        const aRoot = root(a);
        const bRoot = root(b);
        return creationOrder(aRoot) - creationOrder(bRoot)
            || String(aRoot.id).localeCompare(String(bRoot.id))
            || Number(active(a)) - Number(active(b))
            || String(a.id).localeCompare(String(b.id));
    });
    const totals = { AFN: 0, USD: 0 };
    const openingBalances = party.openingBalances || {};
    ascending.forEach(row => { totals[code(row)] += accountEntryEffectCents(row, role); });
    const closing = {};
    const difference = {};
    const summaryMismatch = {};
    for (const currency of ['AFN', 'USD']) {
        const suffix = currency === 'USD' ? 'Usd' : '';
        const summary = cents(party[`totalPurchasedAmount${suffix}`])
            + (role === 'customer' ? cents(party[`accountCharges${suffix}`]) : 0)
            - cents(party[`totalPaid${suffix}`])
            - cents(party[`${role === 'customer' ? 'rawSettledAmount' : 'goodsSettledAmount'}${suffix}`]);
        const debt = party[`balanceOwed${suffix}`];
        const credit = party[`${role === 'customer' ? 'creditBalance' : 'receivableBalance'}${suffix}`];
        // Preserve an existing saved account position, including imported or
        // manually adjusted totals. An unexplained difference is surfaced, not
        // silently discarded or presented as a verified opening transaction.
        const saved = debt != null || credit != null ? cents(debt) - cents(credit) : summary;
        const closingCents = totals[currency] + cents(openingBalances[currency]?.amount);
        closing[currency] = closingCents / 100;
        difference[currency] = (saved - closingCents) / 100;
        summaryMismatch[currency] = (saved - summary) / 100;
    }
    const running = { AFN: 0, USD: 0 };
    const firstDifference = {};
    const rows = ascending.map(transaction => {
        const currency = code(transaction);
        running[currency] += accountEntryEffectCents(transaction, role);
        const opening = openingBalances[currency];
        const datedBalance = running[currency] + (opening?.date <= transaction.date ? cents(opening.amount) : 0);
        if (active(transaction) && !firstDifference[currency]) {
            // A legacy invoice remainder can describe just that invoice.
            const snapshot = transaction.accountBalanceAfter ?? (transaction.type === 'payment' ? transaction.remainingAmount : null);
            if (snapshot != null) {
                const saved = cents(snapshot) - cents(transaction.receivableAfter);
                if (saved !== datedBalance && (saved !== 0 || datedBalance >= 0 || transaction.receivableAfter != null)) {
                    firstDifference[currency] = { date: transaction.date, id: transaction.id, difference: (saved - datedBalance) / 100 };
                }
            }
        }
        return {
            ...transaction,
            // Inactive audit entries stay visible but have no effect or balance.
            ledgerBalance: active(transaction) ? datedBalance / 100 : null,
        };
    }).reverse();
    return { rows, difference, closing, summaryMismatch, firstDifference, openingBalances };
};
