import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAccountLedger, customerSummaryPosition } from '../src/lib/accountLedger.js';

const entry = (id, date, type, amount, cashAmount = 0, extra = {}) => ({id, date, type, amount, cashAmount, currency:'AFN', ...extra});
const balance = (ledger,id) => ledger.rows.find(row=>row.id===id).ledgerBalance;
const freeze = value => { if(value && typeof value==='object') {Object.values(value).forEach(freeze); Object.freeze(value);} return value; };

test('customer backdated payment recalculates every later balance and preserves every original field', () => {
 const party = freeze({balanceOwed:12000, creditBalance:0,totalPurchasedAmount:15000,totalPaid:3000,transactions:[
  entry('ct-1797000000000','2026-11-12','payment',0,3000,{remainingAmount:12000}),
  entry('ct-1795000000000','2026-11-15','sale',5000,0,{accountBalanceAfter:15000}),
  entry('ct-1794000000000','2026-11-10','sale',10000,0,{accountBalanceAfter:10000}),
 ]});
 const original=JSON.stringify(party);
 const result=buildAccountLedger(party,'customer');
 assert.deepEqual(result.rows.map(row=>row.date),['2026-11-15','2026-11-12','2026-11-10']);
 assert.deepEqual(result.rows.map(row=>row.ledgerBalance),[12000,7000,10000]);
 assert.equal(result.difference.AFN,0);
 assert.equal(JSON.stringify(party),original);
 assert.equal(result.rows[0].accountBalanceAfter,15000);
});

test('supplier backdated payment and purchase follow their business dates', () => {
 const result=buildAccountLedger({balanceOwed:15000,totalPurchasedAmount:22000,totalPaid:7000,transactions:[
  entry('st-3','2026-11-12','payment',0,5000),entry('st-1','2026-11-10','purchase',12000,2000),entry('st-2','2026-11-15','purchase',10000,0),
 ]},'supplier');
 assert.equal(result.difference.AFN,0);
 assert.equal(balance(result,'st-1'),10000);
 assert.equal(balance(result,'st-3'),5000);
 assert.equal(balance(result,'st-2'),15000);
});

test('backdated sale changes following rows even if entered after them', () => {
 const result=buildAccountLedger({totalPurchasedAmount:14000,totalPaid:3000,transactions:[
  entry('ct-new','2026-11-11','sale',4000),entry('ct-old','2026-11-10','sale',10000),entry('ct-pay','2026-11-12','payment',0,3000),
 ]},'customer');
 assert.equal(balance(result,'ct-new'),14000);
 assert.equal(balance(result,'ct-pay'),11000);
});

test('AFN and USD never mix and overpayments remain credit until later sales consume them', () => {
 const result=buildAccountLedger({totalPurchasedAmount:100,totalPaid:150,totalPurchasedAmountUsd:20,totalPaidUsd:5,transactions:[
  entry('pay','2026-11-10','payment',0,150),entry('usd','2026-11-11','sale',20,5,{currency:'USD'}),entry('sale','2026-11-12','sale',100),
 ]},'customer');
 assert.equal(balance(result,'pay'),-150);
 assert.equal(balance(result,'usd'),15);
 assert.equal(balance(result,'sale'),-50);
 assert.deepEqual(result.closing,{AFN:-50,USD:15});
});

test('supplier over-settlement carries a receivable instead of losing it at zero', () => {
 const result=buildAccountLedger({totalPurchasedAmount:100,totalPaid:0,goodsSettledAmount:150,transactions:[entry('p','2026-11-10','purchase',100),entry('g','2026-11-11','goods_settlement',150)]},'supplier');
 assert.equal(balance(result,'g'),-50);
});

test('customer raw settlement subtracts its full value; account charges add debt', () => {
 const result=buildAccountLedger({totalPurchasedAmount:1000,totalPaid:100,rawSettledAmount:300,accountCharges:75,transactions:[
  entry('sale','2026-11-10','sale',1000,100),entry('raw','2026-11-11','raw_goods_settlement',300),entry('cash','2026-11-12','cash_given',50),entry('fee','2026-11-13','transport_fee',25),
 ]},'customer');
 assert.equal(result.difference.AFN,0);
 assert.deepEqual(result.rows.map(row=>row.ledgerBalance),[675,650,600,900]);
});

test('cashAmount zero prevents advance credit applied to an invoice from being subtracted twice', () => {
 const result=buildAccountLedger({totalPurchasedAmount:100,totalPaid:100,transactions:[
  entry('pay','2026-11-10','payment',0,100),entry('sale','2026-11-11','sale',100,0,{paidAmount:100}),
 ]},'customer');
 assert.equal(balance(result,'pay'),-100);
 assert.equal(balance(result,'sale'),0);
 assert.equal(result.difference.AFN,0);
});

test('legacy records fall back to paidAmount only if cashAmount is absent', () => {
 const result=buildAccountLedger({totalPurchasedAmount:100,totalPaid:25,transactions:[{id:'legacy',type:'sale',date:'2026-11-10',amount:100,paidAmount:25}]},'customer');
 assert.equal(balance(result,'legacy'),75);
 assert.equal(result.difference.AFN,0);
});

test('voided and corrected originals stay visible but do not affect balances; replacement retains same-day position', () => {
 const result=buildAccountLedger({totalPurchasedAmount:80,totalPaid:10,transactions:[
  entry('ct-1700000000000','2026-11-10','sale',100,0,{status:'corrected',correctedAt:'2026-12-01'}),
  entry('ct-1800000000000','2026-11-10','sale',80,0,{reversalOf:'ct-1700000000000'}),
  entry('ct-1750000000000','2026-11-10','payment',0,10),
  entry('void','2026-11-09','sale',999,0,{status:'voided'}),
 ]},'customer');
 assert.equal(result.rows.length,4);
 assert.equal(balance(result,'ct-1800000000000'),80);
 assert.equal(balance(result,'ct-1750000000000'),70);
 assert.equal(balance(result,'ct-1700000000000'),null);
 assert.equal(balance(result,'void'),null);
});

test('saved manual/imported balances are preserved with an explicit carried difference and summary discrepancy', () => {
 const result=buildAccountLedger({balanceOwed:500,creditBalance:0,totalPurchasedAmount:100,totalPaid:0,transactions:[entry('sale','2026-11-10','sale',100)]},'customer');
 assert.equal(result.difference.AFN,400);
 assert.equal(result.summaryMismatch.AFN,400);
 assert.equal(balance(result,'sale'),100);
});

test('money rounds at currency precision and repeated rebuilding is stable', () => {
 const party={transactions:[entry('a','2026-11-10','sale',0.1),entry('b','2026-11-11','sale',0.2)],totalPurchasedAmount:0.3};
 const result=buildAccountLedger(party,'customer');
 assert.equal(balance(result,'b'),0.3);
 assert.deepEqual(buildAccountLedger(party,'customer'),result);
 assert.deepEqual(buildAccountLedger({...party,transactions:[...party.transactions].reverse()},'customer'),result);
});

test('customer summary includes charges when the stored debt omits them', () => {
 const customer = freeze({totalPurchasedAmount:3306510, totalPaid:1305428, rawSettledAmount:1332073.21, accountCharges:390200, balanceOwed:669008.79});
 assert.deepEqual(customerSummaryPosition(customer, 'AFN'), {debt:1059208.79,credit:0});
 assert.deepEqual(customerSummaryPosition(customer, 'USD'), {debt:0,credit:0});
 const ledger = buildAccountLedger(customer, 'customer');
 assert.equal(ledger.summaryMismatch.AFN, -390200);
 assert.equal(ledger.closing.AFN, 0);
});

test('first difference uses dated account snapshots and skips a legacy invoice remainder', () => {
 const party = {transactions:[
  {id:'later', date:'2026-11-10', type:'sale', amount:80, accountBalanceAfter:200},
  {id:'first', date:'2026-11-01', type:'sale', amount:50, remainingAmount:20},
  {id:'backdated', date:'2026-11-04', type:'payment', cashAmount:30, remainingAmount:35},
 ]};
 assert.deepEqual(buildAccountLedger(party,'customer').firstDifference.AFN,{id:'backdated',date:'2026-11-04',difference:15});
});

test('documented opening balance enters the dated ledger once without changing the saved summary', () => {
 const supplier = {
  totalPurchasedAmount:200, totalPaid:25, balanceOwed:175,
  openingBalances:{AFN:{date:'2026-11-02',amount:100,source:'Previous ledger'},USD:{date:'2026-11-01',amount:-15,source:'Previous ledger'}},
  transactions:[
   {id:'purchase',date:'2026-11-01',type:'purchase',amount:100,currency:'AFN'},
   {id:'payment',date:'2026-11-03',type:'payment',cashAmount:25,currency:'AFN'},
  ],
 };
 const before=JSON.stringify(supplier);
 const ledger=buildAccountLedger(supplier,'supplier');
 assert.deepEqual(ledger.rows.map(row=>row.ledgerBalance),[175,100]);
 assert.deepEqual(ledger.closing,{AFN:175,USD:-15});
 assert.deepEqual(ledger.difference,{AFN:0,USD:15});
 assert.equal(JSON.stringify(supplier),before);
});
