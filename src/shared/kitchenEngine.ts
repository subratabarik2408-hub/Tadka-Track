import { APP_LIMITS } from './config.ts';
import type {
  BillLineItem,
  DailyBrief,
  Ingredient,
  MenuItem,
  PrepSuggestion,
  RestockAlert,
  SalesLineItem,
  SalesLog,
  Unit,
} from './types.ts';

/**
 * Formats a number in Indian Rupee (₹) notation with en-IN grouping.
 */
export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '₹—';
  }
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Formats quantity and unit cleanly for human scanning (e.g., 1,500 g -> 1.5 kg option or raw).
 */
export function formatStockQty(qty: number, unit: Unit): string {
  const rounded = Math.round(qty * 100) / 100;
  return `${new Intl.NumberFormat('en-IN').format(rounded)} ${unit}`;
}

/**
 * Converts compatible metric units (kg<->g, L<->ml). Returns null if incompatible.
 */
export function convertUnitQuantity(qty: number, fromUnit: Unit, toUnit: Unit): number | null {
  if (fromUnit === toUnit) return qty;
  if (fromUnit === 'kg' && toUnit === 'g') return qty * 1000;
  if (fromUnit === 'g' && toUnit === 'kg') return qty / 1000;
  if (fromUnit === 'L' && toUnit === 'ml') return qty * 1000;
  if (fromUnit === 'ml' && toUnit === 'L') return qty / 1000;
  return null;
}

/**
 * Normalizes bill unit price into the ingredient's stored unit price.
 */
export function convertUnitPrice(unitPrice: number | null, fromUnit: Unit, toUnit: Unit): number | null {
  if (unitPrice === null || Number.isNaN(unitPrice)) return null;
  if (fromUnit === toUnit) return unitPrice;
  const factor = convertUnitQuantity(1, fromUnit, toUnit);
  if (!factor) return null;
  return Math.round((unitPrice / factor) * 10000) / 10000;
}

/**
 * Sanitizes untrusted user text before forwarding to Gemini or storing.
 */
export function sanitizePromptInput(raw: string, maxLength: number = APP_LIMITS.maxRawInputLength): string {
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Applies ingredient stock deductions ONLY for sales items matched to a MenuItem with an explicit recipe.
 * Never invents ingredient consumption when no recipe exists.
 */
export function applyConfirmedSaleDeductions(
  ingredients: Ingredient[],
  menuItems: MenuItem[],
  confirmedItems: SalesLineItem[],
  timestampIso = new Date().toISOString()
): {
  updatedIngredients: Ingredient[];
  deductions: { ingredientId: string; ingredientName: string; deductedQty: number; unit: Unit }[];
  unmappedItems: string[];
} {
  const nextIngredients = ingredients.map((ing) => ({ ...ing }));
  const ingMap = new Map(nextIngredients.map((ing) => [ing.id, ing]));
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  const deductionTotals = new Map<string, { ingredientName: string; qty: number; unit: Unit }>();
  const unmappedItems: string[] = [];

  for (const line of confirmedItems) {
    if (line.quantity <= 0) continue;
    const menuItem = line.menuItemId ? menuMap.get(line.menuItemId) : undefined;
    if (!menuItem || menuItem.recipe.length === 0) {
      unmappedItems.push(line.itemName);
      continue;
    }

    for (const req of menuItem.recipe) {
      const ing = ingMap.get(req.ingredientId);
      if (!ing) continue;
      const converted = convertUnitQuantity(req.quantityPerServing * line.quantity, req.unit, ing.unit);
      if (converted === null) continue;
      ing.currentStock = Math.max(0, Math.round((ing.currentStock - converted) * 100) / 100);
      ing.updatedAt = timestampIso;

      const prev = deductionTotals.get(ing.id);
      deductionTotals.set(ing.id, {
        ingredientName: ing.name,
        qty: Math.round(((prev?.qty ?? 0) + converted) * 100) / 100,
        unit: ing.unit,
      });
    }
  }

  const deductions = Array.from(deductionTotals.entries()).map(([ingredientId, info]) => ({
    ingredientId,
    ingredientName: info.ingredientName,
    deductedQty: info.qty,
    unit: info.unit,
  }));

  return { updatedIngredients: nextIngredients, deductions, unmappedItems };
}

/**
 * Applies owner-confirmed supplier bill items to kitchen ingredient stock.
 * Increments existing matched ingredients (with metric conversion) or creates new ingredient records.
 */
export function applyConfirmedBillAdditions(
  ingredients: Ingredient[],
  billItems: BillLineItem[],
  timestampIso = new Date().toISOString()
): {
  updatedIngredients: Ingredient[];
  addedIngredients: Ingredient[];
  stockUpdates: { ingredientId: string; ingredientName: string; addedQty: number; unit: Unit }[];
} {
  const nextIngredients = ingredients.map((ing) => ({ ...ing }));
  const ingMap = new Map(nextIngredients.map((ing) => [ing.id, ing]));
  const addedIngredients: Ingredient[] = [];
  const stockUpdates: { ingredientId: string; ingredientName: string; addedQty: number; unit: Unit }[] = [];

  for (const item of billItems) {
    if (item.quantity <= 0) continue;
    const existing = item.ingredientId ? ingMap.get(item.ingredientId) : undefined;

    if (existing) {
      const converted = convertUnitQuantity(item.quantity, item.unit, existing.unit);
      const qtyToAdd = converted !== null ? converted : item.quantity;
      existing.currentStock = Math.round((existing.currentStock + qtyToAdd) * 100) / 100;
      const convertedPrice = convertUnitPrice(item.unitPriceInr, item.unit, existing.unit);
      if (convertedPrice !== null) {
        existing.lastUnitPriceInr = convertedPrice;
      }
      existing.updatedAt = timestampIso;
      stockUpdates.push({
        ingredientId: existing.id,
        ingredientName: existing.name,
        addedQty: Math.round(qtyToAdd * 100) / 100,
        unit: existing.unit,
      });
    } else {
      const slug = item.itemName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const newIng: Ingredient = {
        id: `ing-${slug || 'item'}-${Date.now().toString(36)}`,
        name: item.itemName.trim().slice(0, APP_LIMITS.maxNameLength),
        unit: item.unit,
        currentStock: Math.round(item.quantity * 100) / 100,
        reorderThreshold: Math.max(1, Math.round(item.quantity * 0.4 * 100) / 100),
        preferredPackSize: Math.max(1, Math.round(item.quantity * 100) / 100),
        lastUnitPriceInr: item.unitPriceInr,
        isSampleData: false,
        updatedAt: timestampIso,
      };
      nextIngredients.push(newIng);
      ingMap.set(newIng.id, newIng);
      addedIngredients.push(newIng);
      stockUpdates.push({
        ingredientId: newIng.id,
        ingredientName: newIng.name,
        addedQty: newIng.currentStock,
        unit: newIng.unit,
      });
    }
  }

  return { updatedIngredients: nextIngredients, addedIngredients, stockUpdates };
}

/**
 * Generates an explainable Daily Prep & Restock Brief from current stock, recipes, and recent confirmed sales.
 * Every recommendation exposes exact source figures and never fabricates consumption for unmapped items.
 */
export function generateExplainableBrief(
  ingredients: Ingredient[],
  menuItems: MenuItem[],
  salesLogs: SalesLog[],
  targetDate = new Date().toISOString().slice(0, 10)
): DailyBrief {
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const menuMap = new Map(menuItems.map((m) => [m.id, m]));

  // Aggregate sales by date & menu item
  const distinctDates = new Set<string>();
  let todayRevenueInr = 0;
  let todayUnitsSold = 0;
  let sampleSalesCount = 0;
  let realSalesCount = 0;

  const totalSoldByMenuId = new Map<string, number>();
  const todaySoldByMenuId = new Map<string, number>();
  const unmappedTotals = new Map<string, number>();

  for (const log of salesLogs) {
    distinctDates.add(log.date);
    if (log.isSampleData) sampleSalesCount += 1;
    else realSalesCount += 1;

    if (log.date === targetDate) {
      todayRevenueInr += log.totalInr;
    }

    for (const item of log.items) {
      if (log.date === targetDate) {
        todayUnitsSold += item.quantity;
      }
      if (item.menuItemId && menuMap.has(item.menuItemId)) {
        totalSoldByMenuId.set(item.menuItemId, (totalSoldByMenuId.get(item.menuItemId) ?? 0) + item.quantity);
        if (log.date === targetDate) {
          todaySoldByMenuId.set(item.menuItemId, (todaySoldByMenuId.get(item.menuItemId) ?? 0) + item.quantity);
        }
      } else {
        unmappedTotals.set(item.itemName, (unmappedTotals.get(item.itemName) ?? 0) + item.quantity);
      }
    }
  }

  const activeDayCount = Math.max(1, distinctDates.size);

  // Restock alerts derived strictly from stock vs reorder threshold
  const restockAlerts: RestockAlert[] = [];
  for (const ing of ingredients) {
    if (ing.currentStock <= ing.reorderThreshold) {
      const status: 'critical' | 'low' = ing.currentStock <= ing.reorderThreshold * 0.5 ? 'critical' : 'low';
      const shortfall = Math.max(0, Math.round((ing.reorderThreshold - ing.currentStock) * 100) / 100);
      const packsNeeded = Math.max(1, Math.ceil(Math.max(shortfall, ing.preferredPackSize * 0.5) / ing.preferredPackSize));
      const suggestedOrderQty = Math.round(packsNeeded * ing.preferredPackSize * 100) / 100;
      const estimatedCostInr =
        ing.lastUnitPriceInr !== null ? Math.round(suggestedOrderQty * ing.lastUnitPriceInr) : null;

      restockAlerts.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        unit: ing.unit,
        currentStock: ing.currentStock,
        reorderThreshold: ing.reorderThreshold,
        status,
        shortfall,
        suggestedOrderQty,
        estimatedCostInr,
        explanation: `${formatStockQty(ing.currentStock, ing.unit)} on hand (below ${formatStockQty(ing.reorderThreshold, ing.unit)} threshold). Suggest ordering ${formatStockQty(suggestedOrderQty, ing.unit)}${estimatedCostInr !== null ? ` (~${formatInr(estimatedCostInr)})` : ''}.`,
        formulaSteps: [
          `On hand: ${formatStockQty(ing.currentStock, ing.unit)}`,
          `Reorder threshold: ${formatStockQty(ing.reorderThreshold, ing.unit)}`,
          `Shortfall to threshold: ${formatStockQty(shortfall, ing.unit)}`,
          `Pack size ${formatStockQty(ing.preferredPackSize, ing.unit)} × ${packsNeeded} pack(s) = ${formatStockQty(suggestedOrderQty, ing.unit)}`,
          ...(estimatedCostInr !== null && ing.lastUnitPriceInr !== null
            ? [`Estimated cost: ${suggestedOrderQty} × ${formatInr(ing.lastUnitPriceInr)}/${ing.unit} = ${formatInr(estimatedCostInr)}`]
            : ['Estimated cost: No prior bill unit price recorded yet']),
        ],
      });
    }
  }

  restockAlerts.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'critical' ? -1 : 1;
    return a.currentStock / Math.max(1, a.reorderThreshold) - b.currentStock / Math.max(1, b.reorderThreshold);
  });

  // Prep suggestions per menu item using explicit recipe math
  const prepSuggestions: PrepSuggestion[] = [];
  for (const menu of menuItems) {
    const totalSold = totalSoldByMenuId.get(menu.id) ?? 0;
    const todaySold = todaySoldByMenuId.get(menu.id) ?? 0;
    const avgDailySold = Math.round((totalSold / activeDayCount) * 10) / 10;
    const targetPrep = Math.max(todaySold, Math.ceil(avgDailySold));

    if (menu.recipe.length === 0) {
      prepSuggestions.push({
        menuItemId: menu.id,
        menuItemName: menu.name,
        avgDailySold,
        todaySold,
        suggestedPrepQty: targetPrep,
        maxMakeableFromStock: null,
        limitingIngredient: null,
        hasRecipe: false,
        explanation: `Sold ${avgDailySold}/day avg (${totalSold} across ${activeDayCount} day(s)). No recipe mapped yet — add recipe ingredients to compute stock limits.`,
        formulaSteps: [
          `Total recorded sales: ${totalSold} across ${activeDayCount} active day(s) = ${avgDailySold}/day avg`,
          `Recipe status: No ingredient recipe mapped (consumption not guessed)`,
        ],
      });
      continue;
    }

    let maxMakeable = Infinity;
    let limitingIngredient: string | null = null;
    const ingredientChecks: string[] = [];

    for (const req of menu.recipe) {
      const ing = ingMap.get(req.ingredientId);
      if (!ing || req.quantityPerServing <= 0) continue;
      const availableInRecipeUnit = convertUnitQuantity(ing.currentStock, ing.unit, req.unit);
      if (availableInRecipeUnit === null) continue;
      const possibleServings = Math.floor(availableInRecipeUnit / req.quantityPerServing);
      const neededForTarget = Math.round(targetPrep * req.quantityPerServing * 100) / 100;
      ingredientChecks.push(
        `${ing.name}: ${formatStockQty(ing.currentStock, ing.unit)} on hand ÷ ${req.quantityPerServing} ${req.unit}/serving = ${possibleServings} max (need ${neededForTarget} ${req.unit} for ${targetPrep})`
      );
      if (possibleServings < maxMakeable) {
        maxMakeable = possibleServings;
        limitingIngredient = ing.name;
      }
    }

    const boundedMax = maxMakeable === Infinity ? null : maxMakeable;
    const feasiblePrep = boundedMax !== null ? Math.min(targetPrep, boundedMax) : targetPrep;

    const explanation =
      boundedMax !== null && boundedMax < targetPrep
        ? `Target ${targetPrep} (avg ${avgDailySold}/day), but current ${limitingIngredient} stock caps output at ${boundedMax}. Restock ${limitingIngredient} before full prep.`
        : `Prep ${feasiblePrep} servings based on ${avgDailySold}/day avg (${totalSold} sold / ${activeDayCount} days). Stock covers up to ${boundedMax ?? feasiblePrep}.`;

    prepSuggestions.push({
      menuItemId: menu.id,
      menuItemName: menu.name,
      avgDailySold,
      todaySold,
      suggestedPrepQty: feasiblePrep,
      maxMakeableFromStock: boundedMax,
      limitingIngredient,
      hasRecipe: true,
      explanation,
      formulaSteps: [
        `Demand baseline: ${totalSold} sold ÷ ${activeDayCount} day(s) = ${avgDailySold}/day avg (Today: ${todaySold}) → Target ${targetPrep}`,
        ...ingredientChecks,
      ],
    });
  }

  const unmappedSalesWarnings = Array.from(unmappedTotals.entries()).map(([itemName, totalQuantity]) => ({
    itemName,
    totalQuantity,
    reason: 'No recipe mapped to this item — ingredient stock was not automatically deducted.',
  }));

  return {
    date: targetDate,
    todayRevenueInr: Math.round(todayRevenueInr * 100) / 100,
    todayUnitsSold,
    lowStockCount: restockAlerts.filter((a) => a.status === 'low').length,
    criticalStockCount: restockAlerts.filter((a) => a.status === 'critical').length,
    prepSuggestions,
    restockAlerts,
    unmappedSalesWarnings,
    dataMix: {
      hasSampleData:
        ingredients.some((i) => i.isSampleData) ||
        menuItems.some((m) => m.isSampleData) ||
        salesLogs.some((s) => s.isSampleData),
      sampleSalesCount,
      realSalesCount,
    },
  };
}
