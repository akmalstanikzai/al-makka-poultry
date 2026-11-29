const nonNegativeNumber = (value, label) => {
    const number = Number(value ?? 0);
    if (!Number.isFinite(number) || number < 0) throw new RangeError(`Invalid ${label}`);
    return number;
};

// Quantities and costs stay unrounded until display or database serialization.
// A fractional 50 kg bag receives the same proportional production charge.
export const calculateProductionCost = (materialCosts, weightKg, expensePerBag = 0, currency = 'AFN') => {
    const kg = nonNegativeNumber(weightKg, 'batch weight');
    const rate = nonNegativeNumber(expensePerBag, 'production expense per bag');
    if (!['AFN', 'USD'].includes(currency)) throw new RangeError('Invalid expense currency');
    const bags = kg / 50;
    const expenseTotal = nonNegativeNumber(bags * rate, 'total production expense');
    const totalCost = {
        AFN: nonNegativeNumber(materialCosts?.AFN, 'AFN material cost'),
        USD: nonNegativeNumber(materialCosts?.USD, 'USD material cost'),
    };
    totalCost[currency] = nonNegativeNumber(totalCost[currency] + expenseTotal, 'total batch cost');
    const costPerKg = { AFN: kg > 0 ? totalCost.AFN / kg : 0, USD: kg > 0 ? totalCost.USD / kg : 0 };
    return {
        bags, expenseTotal, totalCost, costPerKg,
        costPerBag: { AFN: costPerKg.AFN * 50, USD: costPerKg.USD * 50 },
        costPerTon: { AFN: costPerKg.AFN * 1000, USD: costPerKg.USD * 1000 },
    };
};
