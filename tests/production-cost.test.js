import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProductionCost } from '../src/lib/productionCost.js';
import { buildReport } from '../src/lib/reportData.js';
import { translations } from '../src/translations/index.js';

test('one ton charges 20 bags and includes the total production expense once', () => {
    const result = calculateProductionCost({ AFN: 30000, USD: 10 }, 1000, 100, 'AFN');
    assert.equal(result.bags, 20);
    assert.equal(result.expenseTotal, 2000);
    assert.deepEqual(result.totalCost, { AFN: 32000, USD: 10 });
    assert.deepEqual(result.costPerKg, { AFN: 32, USD: 0.01 });
    assert.deepEqual(result.costPerBag, { AFN: 1600, USD: 0.5 });
    assert.deepEqual(result.costPerTon, { AFN: 32000, USD: 10 });
});

test('USD expenses stay in their own currency pool and scale with batch size', () => {
    const result = calculateProductionCost({ AFN: 60000, USD: 20 }, 2000, 1.25, 'USD');
    assert.equal(result.bags, 40);
    assert.equal(result.expenseTotal, 50);
    assert.deepEqual(result.totalCost, { AFN: 60000, USD: 70 });
    assert.deepEqual(result.costPerKg, { AFN: 30, USD: 0.035 });
    assert.ok(Math.abs(result.costPerBag.USD - 1.75) < 1e-12);
    assert.equal(result.costPerTon.USD, 35);
});

test('partial bags are charged proportionately without rounding the bag count', () => {
    const result = calculateProductionCost({ AFN: 1125, USD: 0 }, 112.5, 4, 'AFN');
    assert.equal(result.bags, 2.25);
    assert.equal(result.expenseTotal, 9);
    assert.equal(result.totalCost.AFN, 1134);
    const small = calculateProductionCost({ AFN: 0, USD: 0 }, 1.2345, 100, 'AFN');
    assert.ok(Math.abs(small.expenseTotal - 2.469) < 1e-12);
});

test('empty batch and zero expense have no production charge', () => {
    assert.equal(calculateProductionCost({}, 0, 100).expenseTotal, 0);
    assert.deepEqual(calculateProductionCost({}, 0, 100).costPerKg, { AFN: 0, USD: 0 });
    assert.deepEqual(calculateProductionCost({ AFN: 1000, USD: 1 }, 100, 0).totalCost, { AFN: 1000, USD: 1 });
});

test('invalid rates, weights, currencies and overflowing totals are rejected', () => {
    for (const rate of [-1, Infinity, NaN, 'invalid']) assert.throws(() => calculateProductionCost({}, 1000, rate), RangeError);
    for (const weight of [-50, Infinity, NaN]) assert.throws(() => calculateProductionCost({}, weight, 100), RangeError);
    assert.throws(() => calculateProductionCost({}, 1000, 10, 'EUR'), RangeError);
    assert.throws(() => calculateProductionCost({}, 1e300, 1e300), RangeError);
});

test('saved production cost and subsequent sales/report COGS use the complete batch cost', () => {
    const costs = calculateProductionCost({ AFN: 30000, USD: 10 }, 1000, 100);
    // Sell 2 bags from this production batch, using its expense-inclusive kg rate.
    const soldKg = 100;
    const date = '2026-11-29';
    const report = buildReport({
        productionBatches: [{ id: 'b1', date, totalWeightKg: 1000, totalCost: costs.totalCost.AFN, totalCostUsd: costs.totalCost.USD }],
        sales: [{ id: 's1', date, quantityKg: soldKg, totalAmount: 4000, currency: 'AFN', totalCostOfGoods: soldKg * costs.costPerKg.AFN, totalCostOfGoodsUsd: soldKg * costs.costPerKg.USD }],
        expenses: [{ id: 'e1', date, amount: costs.expenseTotal, currency: 'AFN' }],
    }, { start: date, end: date, valid: true });
    assert.deepEqual(report.productionCost, { AFN: 32000, USD: 10 });
    assert.deepEqual(report.cogs, { AFN: 3200, USD: 1 });
    assert.equal(report.expenseTotal.AFN, 2000);
    assert.equal(report.moneyOut.AFN, 2000);
});

test('per-bag production labels are available in all project languages', () => {
    for (const lang of ['en', 'fa', 'ps']) for (const key of ['productionExpensePerBag', 'productionExpensePerBagHelp', 'productionExpensesForBatch', 'totalProductionCost', 'invalidProductionExpense']) {
        assert.ok(translations[lang][key], `${lang}.${key}`);
    }
});
