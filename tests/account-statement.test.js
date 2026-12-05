import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { translations } from '../src/translations/index.js';

// Render the real print component without signing in, starting an HTTP listener,
// or importing the database provider. Every record here is disposable test data.
test('printed customer and supplier statements use the same dated ledger as screen balances in all languages', async () => {
 const vite = await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'error'});
 try {
  const { AccountStatement } = await vite.ssrLoadModule('/src/components/AccountStatement.jsx');
  const { AccountLedgerBalance } = await vite.ssrLoadModule('/src/components/AccountLedgerDetails.jsx');
  const { buildAccountLedger } = await import('../src/lib/accountLedger.js');
  for (const role of ['customer','supplier']) {
   const party = {id:'sample-account',name:'Test Account',balanceOwed:12000,totalPurchasedAmount:15000,totalPaid:3000,transactions:[
    {id:'ct-1000000000000',date:'2026-11-10',type:role==='customer'?'sale':'purchase',amount:10000,cashAmount:0,currency:'AFN',accountBalanceAfter:999999},
    {id:'ct-1200000000000',date:'2026-11-15',type:role==='customer'?'sale':'purchase',amount:5000,cashAmount:0,currency:'AFN',accountBalanceAfter:888888},
    {id:'ct-1900000000000',date:'2026-11-12',type:'payment',amount:0,paidAmount:3000,cashAmount:3000,currency:'AFN',remainingAmount:777777},
   ]};
   const before=JSON.stringify(party);
   const ledger=buildAccountLedger(party,role);
   for (const lang of ['en','fa','ps']) {
    const t=translations[lang];
    const html=renderToStaticMarkup(React.createElement(AccountStatement,{party,role,t,lang}));
    const table = html.split('statement-ledger')[1];
    assert.ok(table.indexOf('2026-11-15')<table.indexOf('2026-11-12'));
    assert.ok(table.indexOf('2026-11-12')<table.indexOf('2026-11-10'));
    assert.ok(!/999,999|888,888|777,777/.test(html));
    for (const row of ledger.rows) {
     const onScreen=renderToStaticMarkup(React.createElement(AccountLedgerBalance,{transaction:row,role,t}));
     assert.ok(html.includes(onScreen),'Screen and printed balance must match');
    }
   }
   assert.equal(JSON.stringify(party),before);
   const creditParty = {id:'credit-account',name:'Credit Account',totalPurchasedAmount:0,totalPaid:125,balanceOwed:0,creditBalance:125,receivableBalance:125,transactions:[
    {id:'paid',date:'2026-11-12',type:'payment',amount:0,paidAmount:125,cashAmount:125,currency:'AFN'},
    {id:'original',date:'2026-11-11',type:role==='customer'?'sale':'purchase',amount:10000,cashAmount:0,currency:'AFN',status:'voided',accountBalanceAfter:123456},
   ]};
   const auditHtml=renderToStaticMarkup(React.createElement(AccountStatement,{party:creditParty,role,t:translations.en,lang:'en',audit:true}));
   assert.ok(auditHtml.includes(role==='customer'?translations.en.weOweThem:translations.en.theyOweUs));
   assert.ok(!auditHtml.includes('123,456'));
   assert.ok(auditHtml.includes('2026-11-11'));
   const currentHtml=renderToStaticMarkup(React.createElement(AccountStatement,{party:creditParty,role,t:translations.en,lang:'en'}));
   assert.ok(!currentHtml.includes('2026-11-11'));
   const carryHtml=renderToStaticMarkup(React.createElement(AccountStatement,{party:{...party,balanceOwed:13000},role,t:translations.en,lang:'en'}));
   if (role === 'customer') {
    assert.ok(carryHtml.includes('Unexplained difference'));
    assert.ok(carryHtml.includes('Review required'));
   } else {
    assert.ok(carryHtml.includes('Current supplier balance'));
    assert.ok(carryHtml.includes('The saved balance differs from the account totals.'));
   }
   const footer = carryHtml.split('statement-totals')[1];
   assert.ok(footer.includes('12,000'));
   assert.ok(!footer.includes('13,000'));
   if (role === 'customer') assert.ok(carryHtml.includes('1,000 AFN'));
  }
  const supplier = {
   id:'01', name:'Test Supplier', totalPurchasedAmount:12130752, totalPaid:0,
   goodsSettledAmount:788700, balanceOwed:11342052,
   transactions:[
    {id:'purchase',date:'2026-10-21',type:'purchase',amount:7542793.51,cashAmount:0,currency:'AFN'},
    {id:'payment',date:'2026-11-21',type:'payment',amount:0,cashAmount:1576450,currency:'AFN'},
    {id:'settlement',date:'2026-11-23',type:'goods_settlement',amount:788700,currency:'AFN'},
   ],
  };
  const supplierHtml = renderToStaticMarkup(React.createElement(AccountStatement,{party:supplier,role:'supplier',t:translations.en,lang:'en'}));
  const supplierFooter = supplierHtml.split('statement-totals')[1];
  assert.match(supplierFooter, /Current supplier balance[\s\S]*?11,342,052/);
  assert.match(supplierFooter, /Balance from listed transactions[\s\S]*?5,177,643.51/);
  assert.match(supplierFooter, /Difference to check[\s\S]*?6,164,408.49/);
  assert.ok(!supplierFooter.includes(translations.en.statementWeOweSupplier));
 } finally { await vite.close(); }
});

