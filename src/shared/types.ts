import type { SUPPORTED_UNITS } from './config.ts';

export type Unit = (typeof SUPPORTED_UNITS)[number];

export interface Ingredient {
  id: string;
  name: string;
  unit: Unit;
  currentStock: number;
  reorderThreshold: number;
  preferredPackSize: number;
  lastUnitPriceInr: number | null;
  isSampleData: boolean;
  updatedAt: string;
}

export interface RecipeIngredient {
  ingredientId: string;
  ingredientName: string;
  quantityPerServing: number;
  unit: Unit;
}

export interface MenuItem {
  id: string;
  name: string;
  aliases: string[];
  defaultPriceInr: number;
  recipe: RecipeIngredient[];
  isSampleData: boolean;
  updatedAt: string;
}

export interface SalesLineItem {
  menuItemId: string | null;
  itemName: string;
  quantity: number;
  unit: string;
  unitPriceInr: number | null;
  totalInr: number | null;
  recipeMatched: boolean;
  unclearReason?: string | null;
}

export interface SalesLog {
  id: string;
  date: string; // YYYY-MM-DD
  rawInput: string;
  sourceType: 'voice' | 'text' | 'seed';
  items: SalesLineItem[];
  totalInr: number;
  confirmedByOwner: true;
  isSampleData: boolean;
  createdAt: string;
}

export interface SalesDraft {
  transcript: string;
  date: string;
  items: SalesLineItem[];
  needsClarification: boolean;
  clarificationReasons: string[];
}

export interface BillLineItem {
  ingredientId: string | null;
  itemName: string;
  quantity: number;
  unit: Unit;
  unitPriceInr: number | null;
  lineTotalInr: number | null;
  unclearReason?: string | null;
}

export interface BillPurchase {
  id: string;
  billDate: string; // YYYY-MM-DD
  vendorName: string;
  items: BillLineItem[];
  totalBillInr: number;
  confirmedByOwner: true;
  isSampleData: boolean;
  createdAt: string;
}

export interface BillDraft {
  vendorName: string;
  billDate: string;
  items: BillLineItem[];
  totalBillInr: number | null;
  needsClarification: boolean;
  clarificationReasons: string[];
}

export interface PrepSuggestion {
  menuItemId: string;
  menuItemName: string;
  avgDailySold: number;
  todaySold: number;
  suggestedPrepQty: number;
  maxMakeableFromStock: number | null;
  limitingIngredient: string | null;
  hasRecipe: boolean;
  explanation: string;
  formulaSteps: string[];
}

export interface RestockAlert {
  ingredientId: string;
  ingredientName: string;
  unit: Unit;
  currentStock: number;
  reorderThreshold: number;
  status: 'critical' | 'low';
  shortfall: number;
  suggestedOrderQty: number;
  estimatedCostInr: number | null;
  explanation: string;
  formulaSteps: string[];
}

export interface DailyBrief {
  date: string;
  todayRevenueInr: number;
  todayUnitsSold: number;
  lowStockCount: number;
  criticalStockCount: number;
  prepSuggestions: PrepSuggestion[];
  restockAlerts: RestockAlert[];
  unmappedSalesWarnings: {
    itemName: string;
    totalQuantity: number;
    reason: string;
  }[];
  dataMix: {
    hasSampleData: boolean;
    sampleSalesCount: number;
    realSalesCount: number;
  };
}
