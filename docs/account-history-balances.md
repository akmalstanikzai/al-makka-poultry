# Customer and supplier history balances

The histories and printed account statements use the same read-only calculation
in `src/lib/accountLedger.js`. No database migration or backup restore is required.
Deploy the new frontend, reload it, refresh the data, and reopen the account history
or print preview. Existing printouts/PDFs must be generated again.

## Selected dates

Balances are calculated oldest to newest using each transaction's selected date,
then displayed newest first. Same-day entries use the timestamp in their original
ID, then ID, for a stable order. A corrected replacement retains its original
same-day position. Correction timestamps do not reorder the financial history.

Only active entries affect the balance. Corrected/voided originals remain available
in history and audit statements, with a dash instead of an effective balance.
Customer sales and charges increase debt; cash received and raw-material settlements
reduce it. Supplier purchases increase debt; cash paid and processed-goods settlements
reduce it. Actual invoice cash is used rather than credit allocated to an invoice.
AFN and USD are calculated independently, in currency minor units. Credit is carried
through zero and labelled as money owed in the opposite direction.

## Existing accounts and incomplete histories

Saved net balance = saved debt minus saved credit/receivable.
Unexplained difference = saved net balance minus the balance from active dated entries.
The ledger starts at zero and shows this difference separately for reconciliation.
Printed totals come from the active dated entries. Check discrepancies against original receipts and opening records.

## Record preservation

The calculation copies rows and adds a display-only `ledgerBalance`. It never changes
original amounts, dates, IDs, snapshots, statuses, inventory, cash, or Supabase rows.
The database loader preserves an absent legacy cash amount as absent so the display
can fall back to the legacy paid amount; explicit zero cash remains zero.

Regression tests cover backdated sales/payments, suppliers, settlements, charges,
credit, currencies, cents, immutable inputs, inactive audit rows, and the real printed
statement markup in English, Dari, and Pashto. Run `npm test`, `npm run build`, and
`npm run lint` before deployment.
