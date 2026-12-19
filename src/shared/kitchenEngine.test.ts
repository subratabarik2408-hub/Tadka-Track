import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyConfirmedBillAdditions,
  applyConfirmedSaleDeductions,
  convertUnitPrice,
  convertUnitQuantity,
  formatInr,
  generateExplainableBrief,
  sanitizePromptInput,
} from './kitchenEngine';
import { createSampleKitchenData } from './sampleData';

test('formatInr formats Indian Rupees with en-IN grouping', () => {
  assert.equal(formatInr(1240), '₹1,240');
  assert.equal(formatInr(100000), '₹1,00,000');
  assert.equal(formatInr(null), '₹—');
  assert.equal(formatInr(undefined), '₹—');
  assert.equal(formatInr(Number.NaN), '₹—');
});

test('convertUnitQuantity handles metric conversions and rejects incompatible units', () => {
  assert.equal(convertUnitQuantity(2, 'kg', 'g'), 2000);
  assert.equal(convertUnitQuantity(500, 'ml', 'L'), 0.5);
  assert.equal(convertUnitQuantity(3, 'pcs', 'g'), null);
  assert.equal(convertUnitPrice(420, 'kg', 'g'), 0.42);
  assert.equal(convertUnitPrice(null, 'kg', 'g'), null);
});

test('applyConfirmedSaleDeductions deducts mapped recipes only and never guesses unmapped items', () => {
  const sample = createSampleKitchenData();
  const paneerBefore = sample.ingredients.find((i) => i.id === 'ing-paneer')!.currentStock;
  const attaBefore = sample.ingredients.find((i) => i.id === 'ing-atta')!.currentStock;

  const res = applyConfirmedSaleDeductions(sample.ingredients, sample.menuItems, [
    {
      menuItemId: 'menu-paneer-roll',
      itemName: 'Paneer Roll',
      quantity: 3,
      unit: 'pcs',
      unitPriceInr: 110,
      totalInr: 330,
      recipeMatched: true,
    },
    {
      menuItemId: null,
      itemName: 'Samosa Plate',
      quantity: 5,
      unit: 'plates',
      unitPriceInr: 40,
      totalInr: 200,
      recipeMatched: false,
    },
  ]);

  const paneerAfter = res.updatedIngredients.find((i) => i.id === 'ing-paneer')!.currentStock;
  const attaAfter = res.updatedIngredients.find((i) => i.id === 'ing-atta')!.currentStock;

  assert.equal(paneerAfter, paneerBefore - 300);
  assert.equal(attaAfter, attaBefore - 210);
  assert.deepEqual(res.unmappedItems, ['Samosa Plate']);
});

test('applyConfirmedSaleDeductions clamps stock at 0 and ignores zero/negative quantities', () => {
  const sample = createSampleKitchenData();
  const res = applyConfirmedSaleDeductions(sample.ingredients, sample.menuItems, [
    {
      menuItemId: 'menu-paneer-roll',
      itemName: 'Paneer Roll',
      quantity: 100, // needs 10,000g paneer, only 650g on hand
      unit: 'pcs',
      unitPriceInr: 110,
      totalInr: 11000,
      recipeMatched: true,
    },
    {
      menuItemId: 'menu-chai',
      itemName: 'Masala Chai',
      quantity: 0,
      unit: 'cups',
      unitPriceInr: 20,
      totalInr: 0,
      recipeMatched: true,
    },
  ]);

  const paneerAfter = res.updatedIngredients.find((i) => i.id === 'ing-paneer')!.currentStock;
  const milkBefore = sample.ingredients.find((i) => i.id === 'ing-milk')!.currentStock;
  const milkAfter = res.updatedIngredients.find((i) => i.id === 'ing-milk')!.currentStock;

  assert.equal(paneerAfter, 0);
  assert.equal(milkAfter, milkBefore);
});

test('applyConfirmedBillAdditions converts units, ignores zero qty, and creates new unlinked ingredients', () => {
  const sample = createSampleKitchenData();
  const paneerBefore = sample.ingredients.find((i) => i.id === 'ing-paneer')!.currentStock;

  const res = applyConfirmedBillAdditions(sample.ingredients, [
    {
      ingredientId: 'ing-paneer',
      itemName: 'Fresh Paneer',
      quantity: 2,
      unit: 'kg',
      unitPriceInr: 400,
      lineTotalInr: 800,
    },
    {
      ingredientId: null,
      itemName: 'Fresh Coriander',
      quantity: 500,
      unit: 'g',
      unitPriceInr: 0.12,
      lineTotalInr: 60,
    },
    {
      ingredientId: null,
      itemName: 'Invalid Zero Item',
      quantity: 0,
      unit: 'g',
      unitPriceInr: 10,
      lineTotalInr: 0,
    },
  ]);

  const paneerAfter = res.updatedIngredients.find((i) => i.id === 'ing-paneer')!.currentStock;
  assert.equal(paneerAfter, paneerBefore + 2000);
  assert.equal(res.addedIngredients.length, 1);
  assert.equal(res.addedIngredients[0].name, 'Fresh Coriander');
  assert.equal(res.addedIngredients[0].isSampleData, false);
});

test('generateExplainableBrief handles empty kitchen state cleanly', () => {
  const brief = generateExplainableBrief([], [], [], '2026-12-18');
  assert.equal(brief.todayRevenueInr, 0);
  assert.equal(brief.todayUnitsSold, 0);
  assert.equal(brief.restockAlerts.length, 0);
  assert.equal(brief.prepSuggestions.length, 0);
  assert.equal(brief.dataMix.hasSampleData, false);
});

test('generateExplainableBrief classifies critical vs low stock and flags unmapped items', () => {
  const sample = createSampleKitchenData();
  // Force Paneer to critical (<= 50% of 1200 threshold)
  sample.ingredients = sample.ingredients.map((i) =>
    i.id === 'ing-paneer' ? { ...i, currentStock: 400 } : i
  );
  const today = new Date().toISOString().slice(0, 10);
  sample.salesLogs.push({
    id: 'real-1',
    date: today,
    rawInput: '5 samosa',
    sourceType: 'text',
    items: [
      {
        menuItemId: null,
        itemName: 'Samosa',
        quantity: 5,
        unit: 'pcs',
        unitPriceInr: 20,
        totalInr: 100,
        recipeMatched: false,
      },
    ],
    totalInr: 100,
    confirmedByOwner: true,
    isSampleData: false,
    createdAt: new Date().toISOString(),
  });

  const brief = generateExplainableBrief(sample.ingredients, sample.menuItems, sample.salesLogs, today);
  assert.equal(brief.dataMix.hasSampleData, true);
  assert.equal(brief.dataMix.realSalesCount, 1);
  assert.ok(brief.criticalStockCount >= 1);
  assert.equal(brief.restockAlerts[0].status, 'critical');
  assert.ok(brief.restockAlerts[0].formulaSteps.length >= 4);
  assert.equal(brief.unmappedSalesWarnings[0].itemName, 'Samosa');
});

test('sanitizePromptInput strips control characters and enforces length limit', () => {
  const dirty = 'Aaj 10\u0000\u0007   thali\nbiki';
  assert.equal(sanitizePromptInput(dirty, 15), 'Aaj 10 thali bi');
});
