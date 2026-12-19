import type { BillPurchase, Ingredient, MenuItem, SalesLog } from './types.ts';

function isoDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates deterministic, realistic Indian café sample data.
 * Every record is tagged with `isSampleData: true` so the UI clearly separates sample vs. owner-entered records.
 */
export function createSampleKitchenData(): {
  ingredients: Ingredient[];
  menuItems: MenuItem[];
  salesLogs: SalesLog[];
  billPurchases: BillPurchase[];
} {
  const now = new Date().toISOString();
  const today = isoDaysAgo(0);
  const yesterday = isoDaysAgo(1);
  const twoDaysAgo = isoDaysAgo(2);

  const ingredients: Ingredient[] = [
    {
      id: 'ing-paneer',
      name: 'Fresh Paneer',
      unit: 'g',
      currentStock: 650,
      reorderThreshold: 1200,
      preferredPackSize: 1000,
      lastUnitPriceInr: 0.42, // ₹420/kg
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'ing-tomatoes',
      name: 'Tomatoes',
      unit: 'g',
      currentStock: 900,
      reorderThreshold: 1500,
      preferredPackSize: 2000,
      lastUnitPriceInr: 0.045, // ₹45/kg
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'ing-atta',
      name: 'Whole Wheat Atta (Flour)',
      unit: 'g',
      currentStock: 4200,
      reorderThreshold: 2000,
      preferredPackSize: 5000,
      lastUnitPriceInr: 0.044, // ₹44/kg
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'ing-milk',
      name: 'Full Cream Milk',
      unit: 'ml',
      currentStock: 1800,
      reorderThreshold: 3000,
      preferredPackSize: 2000,
      lastUnitPriceInr: 0.068, // ₹68/L
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'ing-tea',
      name: 'Assam Chai Patti',
      unit: 'g',
      currentStock: 480,
      reorderThreshold: 250,
      preferredPackSize: 500,
      lastUnitPriceInr: 0.48, // ₹480/kg
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'ing-rice',
      name: 'Basmati Rice',
      unit: 'g',
      currentStock: 5600,
      reorderThreshold: 2500,
      preferredPackSize: 5000,
      lastUnitPriceInr: 0.11, // ₹110/kg
      isSampleData: true,
      updatedAt: now,
    },
  ];

  const menuItems: MenuItem[] = [
    {
      id: 'menu-thali',
      name: 'Veg Thali',
      aliases: ['thali', 'veg thali', 'lunch thali', 'ghar ki thali'],
      defaultPriceInr: 120,
      recipe: [
        { ingredientId: 'ing-atta', ingredientName: 'Whole Wheat Atta (Flour)', quantityPerServing: 90, unit: 'g' },
        { ingredientId: 'ing-rice', ingredientName: 'Basmati Rice', quantityPerServing: 120, unit: 'g' },
        { ingredientId: 'ing-tomatoes', ingredientName: 'Tomatoes', quantityPerServing: 60, unit: 'g' },
      ],
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'menu-chai',
      name: 'Masala Chai',
      aliases: ['chai', 'masala chai', 'cutting chai', 'tea'],
      defaultPriceInr: 20,
      recipe: [
        { ingredientId: 'ing-milk', ingredientName: 'Full Cream Milk', quantityPerServing: 110, unit: 'ml' },
        { ingredientId: 'ing-tea', ingredientName: 'Assam Chai Patti', quantityPerServing: 4, unit: 'g' },
      ],
      isSampleData: true,
      updatedAt: now,
    },
    {
      id: 'menu-paneer-roll',
      name: 'Paneer Roll',
      aliases: ['paneer roll', 'paneer kathi roll', 'roll', 'paneer wrap'],
      defaultPriceInr: 110,
      recipe: [
        { ingredientId: 'ing-paneer', ingredientName: 'Fresh Paneer', quantityPerServing: 100, unit: 'g' },
        { ingredientId: 'ing-atta', ingredientName: 'Whole Wheat Atta (Flour)', quantityPerServing: 70, unit: 'g' },
        { ingredientId: 'ing-tomatoes', ingredientName: 'Tomatoes', quantityPerServing: 40, unit: 'g' },
      ],
      isSampleData: true,
      updatedAt: now,
    },
  ];

  const salesLogs: SalesLog[] = [
    {
      id: 'sale-sample-1',
      date: today,
      rawInput: 'Morning rush: 14 veg thali, 22 masala chai, 8 paneer roll',
      sourceType: 'seed',
      items: [
        { menuItemId: 'menu-thali', itemName: 'Veg Thali', quantity: 14, unit: 'plates', unitPriceInr: 120, totalInr: 1680, recipeMatched: true },
        { menuItemId: 'menu-chai', itemName: 'Masala Chai', quantity: 22, unit: 'cups', unitPriceInr: 20, totalInr: 440, recipeMatched: true },
        { menuItemId: 'menu-paneer-roll', itemName: 'Paneer Roll', quantity: 8, unit: 'pcs', unitPriceInr: 110, totalInr: 880, recipeMatched: true },
      ],
      totalInr: 3000,
      confirmedByOwner: true,
      isSampleData: true,
      createdAt: now,
    },
    {
      id: 'sale-sample-2',
      date: yesterday,
      rawInput: 'Kal 16 thali, 28 chai aur 10 paneer roll biki',
      sourceType: 'seed',
      items: [
        { menuItemId: 'menu-thali', itemName: 'Veg Thali', quantity: 16, unit: 'plates', unitPriceInr: 120, totalInr: 1920, recipeMatched: true },
        { menuItemId: 'menu-chai', itemName: 'Masala Chai', quantity: 28, unit: 'cups', unitPriceInr: 20, totalInr: 560, recipeMatched: true },
        { menuItemId: 'menu-paneer-roll', itemName: 'Paneer Roll', quantity: 10, unit: 'pcs', unitPriceInr: 110, totalInr: 1100, recipeMatched: true },
      ],
      totalInr: 3580,
      confirmedByOwner: true,
      isSampleData: true,
      createdAt: now,
    },
    {
      id: 'sale-sample-3',
      date: twoDaysAgo,
      rawInput: '15 veg thali, 24 masala chai, 9 paneer roll',
      sourceType: 'seed',
      items: [
        { menuItemId: 'menu-thali', itemName: 'Veg Thali', quantity: 15, unit: 'plates', unitPriceInr: 120, totalInr: 1800, recipeMatched: true },
        { menuItemId: 'menu-chai', itemName: 'Masala Chai', quantity: 24, unit: 'cups', unitPriceInr: 20, totalInr: 480, recipeMatched: true },
        { menuItemId: 'menu-paneer-roll', itemName: 'Paneer Roll', quantity: 9, unit: 'pcs', unitPriceInr: 110, totalInr: 990, recipeMatched: true },
      ],
      totalInr: 3270,
      confirmedByOwner: true,
      isSampleData: true,
      createdAt: now,
    },
  ];

  const billPurchases: BillPurchase[] = [
    {
      id: 'bill-sample-1',
      billDate: yesterday,
      vendorName: 'Sharma Dairy & Paneer Bhandar',
      items: [
        { ingredientId: 'ing-paneer', itemName: 'Fresh Paneer', quantity: 2, unit: 'kg', unitPriceInr: 420, lineTotalInr: 840 },
        { ingredientId: 'ing-milk', itemName: 'Full Cream Milk', quantity: 4, unit: 'L', unitPriceInr: 68, lineTotalInr: 272 },
      ],
      totalBillInr: 1112,
      confirmedByOwner: true,
      isSampleData: true,
      createdAt: now,
    },
    {
      id: 'bill-sample-2',
      billDate: twoDaysAgo,
      vendorName: 'Gupta Sabzi Mandi',
      items: [
        { ingredientId: 'ing-tomatoes', itemName: 'Tomatoes', quantity: 3, unit: 'kg', unitPriceInr: 45, lineTotalInr: 135 },
      ],
      totalBillInr: 135,
      confirmedByOwner: true,
      isSampleData: true,
      createdAt: now,
    },
  ];

  return { ingredients, menuItems, salesLogs, billPurchases };
}
