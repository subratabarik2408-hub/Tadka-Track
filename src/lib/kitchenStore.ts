import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase.ts';
import {
  applyConfirmedBillAdditions,
  applyConfirmedSaleDeductions,
  generateExplainableBrief,
} from '../shared/kitchenEngine.ts';
import { createSampleKitchenData } from '../shared/sampleData.ts';
import {
  BillLineItem,
  BillPurchase,
  Ingredient,
  MenuItem,
  RecipeIngredient,
  SalesLineItem,
  SalesLog,
  Unit,
} from '../shared/types.ts';

const LOCAL_STORAGE_KEY = 'tadkatrack_kitchen_v1';

interface LocalState {
  ingredients: Ingredient[];
  menuItems: MenuItem[];
  salesLogs: SalesLog[];
  billPurchases: BillPurchase[];
}

function loadLocalState(): LocalState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalState;
      if (
        Array.isArray(parsed.ingredients) &&
        Array.isArray(parsed.menuItems) &&
        Array.isArray(parsed.salesLogs) &&
        Array.isArray(parsed.billPurchases)
      ) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh deterministic sample dataset
  }
  return createSampleKitchenData();
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
  return clean || `id-${Date.now().toString(36)}`;
}

/**
 * Dual-mode kitchen state hook:
 * - Instant local kitchen workspace preloaded with clearly labeled sample data (persisted in localStorage).
 * - Automatic Cloud Firestore sync when owner signs in with Google.
 */
export function useKitchenStore() {
  const [state, setState] = useState<LocalState>(() => loadLocalState());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const isCloudMode = Boolean(authReady && user);

  // Persist local state whenever not signed into cloud
  useEffect(() => {
    if (!isCloudMode) {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [state, isCloudMode]);

  const loadFromFirestore = useCallback(async (uid: string) => {
    setLoadingCloud(true);
    setSyncError(null);
    const kitchenPath = `kitchens/${uid}`;

    try {
      const kitchenRef = doc(db, 'kitchens', uid);
      const kitchenSnap = await getDoc(kitchenRef);

      if (!kitchenSnap.exists()) {
        const sample = createSampleKitchenData();
        const batch = writeBatch(db);
        batch.set(kitchenRef, {
          ownerId: uid,
          kitchenName: 'My TadkaTrack Kitchen',
          currency: 'INR',
          sampleSeeded: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const ing of sample.ingredients) {
          batch.set(doc(db, 'kitchens', uid, 'ingredients', ing.id), {
            ownerId: uid,
            name: ing.name,
            unit: ing.unit,
            currentStock: ing.currentStock,
            reorderThreshold: ing.reorderThreshold,
            preferredPackSize: ing.preferredPackSize,
            lastUnitPriceInr: ing.lastUnitPriceInr,
            isSampleData: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        for (const menu of sample.menuItems) {
          batch.set(doc(db, 'kitchens', uid, 'menuItems', menu.id), {
            ownerId: uid,
            name: menu.name,
            aliases: menu.aliases,
            defaultPriceInr: menu.defaultPriceInr,
            recipe: menu.recipe,
            isSampleData: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        for (const sale of sample.salesLogs) {
          batch.set(doc(db, 'kitchens', uid, 'salesLogs', sale.id), {
            ownerId: uid,
            date: sale.date,
            rawInput: sale.rawInput,
            sourceType: sale.sourceType,
            items: sale.items,
            totalInr: sale.totalInr,
            confirmedByOwner: true,
            isSampleData: true,
            createdAt: serverTimestamp(),
          });
        }

        for (const bill of sample.billPurchases) {
          batch.set(doc(db, 'kitchens', uid, 'billPurchases', bill.id), {
            ownerId: uid,
            billDate: bill.billDate,
            vendorName: bill.vendorName,
            items: bill.items,
            totalBillInr: bill.totalBillInr,
            confirmedByOwner: true,
            isSampleData: true,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
      }

      const [ingSnap, menuSnap, salesSnap, billSnap] = await Promise.all([
        getDocs(query(collection(db, 'kitchens', uid, 'ingredients'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'kitchens', uid, 'menuItems'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'kitchens', uid, 'salesLogs'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'kitchens', uid, 'billPurchases'), where('ownerId', '==', uid), limit(100))),
      ]);

      const ingredients: Ingredient[] = ingSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name),
          unit: data.unit as Unit,
          currentStock: Number(data.currentStock),
          reorderThreshold: Number(data.reorderThreshold),
          preferredPackSize: Number(data.preferredPackSize),
          lastUnitPriceInr: data.lastUnitPriceInr ?? null,
          isSampleData: Boolean(data.isSampleData),
          updatedAt: toIsoString(data.updatedAt),
        };
      });

      const menuItems: MenuItem[] = menuSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name),
          aliases: Array.isArray(data.aliases) ? data.aliases : [],
          defaultPriceInr: Number(data.defaultPriceInr),
          recipe: Array.isArray(data.recipe) ? data.recipe : [],
          isSampleData: Boolean(data.isSampleData),
          updatedAt: toIsoString(data.updatedAt),
        };
      });

      const salesLogs: SalesLog[] = salesSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            date: String(data.date),
            rawInput: String(data.rawInput),
            sourceType: data.sourceType as 'voice' | 'text' | 'seed',
            items: Array.isArray(data.items) ? data.items : [],
            totalInr: Number(data.totalInr),
            confirmedByOwner: true as const,
            isSampleData: Boolean(data.isSampleData),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.date.localeCompare(a.date));

      const billPurchases: BillPurchase[] = billSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            billDate: String(data.billDate),
            vendorName: String(data.vendorName),
            items: Array.isArray(data.items) ? data.items : [],
            totalBillInr: Number(data.totalBillInr),
            confirmedByOwner: true as const,
            isSampleData: Boolean(data.isSampleData),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.billDate.localeCompare(a.billDate));

      setState({ ingredients, menuItems, salesLogs, billPurchases });
    } catch (error) {
      setSyncError('Cloud sync encountered an error.');
      handleFirestoreError(error, OperationType.LIST, kitchenPath);
    } finally {
      setLoadingCloud(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        loadFromFirestore(firebaseUser.uid).catch((err) => {
          console.error(err);
        });
      }
    });
    return unsubscribe;
  }, [loadFromFirestore]);

  const signInWithGoogle = useCallback(async () => {
    setSyncError(null);
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setState(loadLocalState());
  }, []);

  const todayIso = new Date().toISOString().slice(0, 10);
  const brief = useMemo(
    () => generateExplainableBrief(state.ingredients, state.menuItems, state.salesLogs, todayIso),
    [state.ingredients, state.menuItems, state.salesLogs, todayIso]
  );

  /**
   * Commits an owner-confirmed sales update and applies recipe-mapped stock deductions.
   */
  const confirmAndSaveSale = useCallback(
    async (params: {
      date: string;
      rawInput: string;
      sourceType: 'voice' | 'text';
      items: SalesLineItem[];
    }) => {
      const nowIso = new Date().toISOString();
      const totalInr = Math.round(params.items.reduce((sum, item) => sum + (item.totalInr ?? 0), 0) * 100) / 100;
      const saleId = sanitizeId(`sale-${Date.now().toString(36)}`);
      const newSale: SalesLog = {
        id: saleId,
        date: params.date,
        rawInput: params.rawInput.slice(0, 600),
        sourceType: params.sourceType,
        items: params.items,
        totalInr,
        confirmedByOwner: true,
        isSampleData: false,
        createdAt: nowIso,
      };

      const { updatedIngredients, deductions, unmappedItems } = applyConfirmedSaleDeductions(
        state.ingredients,
        state.menuItems,
        params.items,
        nowIso
      );

      if (user) {
        const path = `kitchens/${user.uid}/salesLogs/${saleId}`;
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'kitchens', user.uid, 'salesLogs', saleId), {
            ownerId: user.uid,
            date: newSale.date,
            rawInput: newSale.rawInput,
            sourceType: newSale.sourceType,
            items: newSale.items,
            totalInr: newSale.totalInr,
            confirmedByOwner: true,
            isSampleData: false,
            createdAt: serverTimestamp(),
          });

          for (const ded of deductions) {
            const updatedIng = updatedIngredients.find((i) => i.id === ded.ingredientId);
            if (!updatedIng) continue;
            batch.update(doc(db, 'kitchens', user.uid, 'ingredients', updatedIng.id), {
              currentStock: updatedIng.currentStock,
              lastUnitPriceInr: updatedIng.lastUnitPriceInr,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      }

      setState((prev) => ({
        ...prev,
        ingredients: updatedIngredients,
        salesLogs: [newSale, ...prev.salesLogs],
      }));

      return { newSale, deductions, unmappedItems };
    },
    [state.ingredients, state.menuItems, user]
  );

  /**
   * Commits an owner-confirmed supplier bill and increments ingredient stock.
   */
  const confirmAndSaveBill = useCallback(
    async (params: {
      billDate: string;
      vendorName: string;
      items: BillLineItem[];
      totalBillInr: number | null;
    }) => {
      const nowIso = new Date().toISOString();
      const billId = sanitizeId(`bill-${Date.now().toString(36)}`);
      const computedTotal =
        params.totalBillInr ??
        Math.round(params.items.reduce((sum, item) => sum + (item.lineTotalInr ?? 0), 0) * 100) / 100;

      const { updatedIngredients, addedIngredients, stockUpdates } = applyConfirmedBillAdditions(
        state.ingredients,
        params.items,
        nowIso
      );

      // Link newly created ingredient IDs back into the bill items for auditability
      const addedByName = new Map(addedIngredients.map((a) => [a.name.toLowerCase(), a.id]));
      const finalItems = params.items.map((item) => ({
        ...item,
        ingredientId: item.ingredientId ?? addedByName.get(item.itemName.trim().toLowerCase()) ?? null,
      }));

      const newBill: BillPurchase = {
        id: billId,
        billDate: params.billDate,
        vendorName: params.vendorName.slice(0, 100),
        items: finalItems,
        totalBillInr: computedTotal,
        confirmedByOwner: true,
        isSampleData: false,
        createdAt: nowIso,
      };

      if (user) {
        const path = `kitchens/${user.uid}/billPurchases/${billId}`;
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'kitchens', user.uid, 'billPurchases', billId), {
            ownerId: user.uid,
            billDate: newBill.billDate,
            vendorName: newBill.vendorName,
            items: newBill.items,
            totalBillInr: newBill.totalBillInr,
            confirmedByOwner: true,
            isSampleData: false,
            createdAt: serverTimestamp(),
          });

          const addedIds = new Set(addedIngredients.map((a) => a.id));
          for (const upd of stockUpdates) {
            const ing = updatedIngredients.find((i) => i.id === upd.ingredientId);
            if (!ing) continue;
            const ingRef = doc(db, 'kitchens', user.uid, 'ingredients', ing.id);
            if (addedIds.has(ing.id)) {
              batch.set(ingRef, {
                ownerId: user.uid,
                name: ing.name,
                unit: ing.unit,
                currentStock: ing.currentStock,
                reorderThreshold: ing.reorderThreshold,
                preferredPackSize: ing.preferredPackSize,
                lastUnitPriceInr: ing.lastUnitPriceInr,
                isSampleData: false,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.update(ingRef, {
                currentStock: ing.currentStock,
                lastUnitPriceInr: ing.lastUnitPriceInr,
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, path);
        }
      }

      setState((prev) => ({
        ...prev,
        ingredients: updatedIngredients,
        billPurchases: [newBill, ...prev.billPurchases],
      }));

      return { newBill, stockUpdates };
    },
    [state.ingredients, user]
  );

  const updateIngredient = useCallback(
    async (ingredient: Ingredient) => {
      const updated = { ...ingredient, updatedAt: new Date().toISOString() };
      if (user) {
        const path = `kitchens/${user.uid}/ingredients/${ingredient.id}`;
        try {
          await updateDoc(doc(db, 'kitchens', user.uid, 'ingredients', ingredient.id), {
            name: updated.name,
            unit: updated.unit,
            currentStock: updated.currentStock,
            reorderThreshold: updated.reorderThreshold,
            preferredPackSize: updated.preferredPackSize,
            lastUnitPriceInr: updated.lastUnitPriceInr,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
      setState((prev) => ({
        ...prev,
        ingredients: prev.ingredients.map((i) => (i.id === updated.id ? updated : i)),
      }));
    },
    [user]
  );

  const addIngredient = useCallback(
    async (payload: Omit<Ingredient, 'id' | 'isSampleData' | 'updatedAt'>) => {
      const id = sanitizeId(`ing-${payload.name.toLowerCase()}-${Date.now().toString(36)}`);
      const created: Ingredient = {
        ...payload,
        id,
        isSampleData: false,
        updatedAt: new Date().toISOString(),
      };

      if (user) {
        const path = `kitchens/${user.uid}/ingredients/${id}`;
        try {
          await setDoc(doc(db, 'kitchens', user.uid, 'ingredients', id), {
            ownerId: user.uid,
            name: created.name,
            unit: created.unit,
            currentStock: created.currentStock,
            reorderThreshold: created.reorderThreshold,
            preferredPackSize: created.preferredPackSize,
            lastUnitPriceInr: created.lastUnitPriceInr,
            isSampleData: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }

      setState((prev) => ({ ...prev, ingredients: [created, ...prev.ingredients] }));
      return created;
    },
    [user]
  );

  const updateMenuRecipe = useCallback(
    async (menuItemId: string, recipe: RecipeIngredient[]) => {
      const target = state.menuItems.find((m) => m.id === menuItemId);
      if (!target) return;
      const updated = { ...target, recipe, updatedAt: new Date().toISOString() };

      if (user) {
        const path = `kitchens/${user.uid}/menuItems/${menuItemId}`;
        try {
          await updateDoc(doc(db, 'kitchens', user.uid, 'menuItems', menuItemId), {
            name: updated.name,
            aliases: updated.aliases,
            defaultPriceInr: updated.defaultPriceInr,
            recipe: updated.recipe,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }

      setState((prev) => ({
        ...prev,
        menuItems: prev.menuItems.map((m) => (m.id === menuItemId ? updated : m)),
      }));
    },
    [state.menuItems, user]
  );

  const clearSampleData = useCallback(async () => {
    if (user) {
      const path = `kitchens/${user.uid}`;
      try {
        const batch = writeBatch(db);
        for (const ing of state.ingredients.filter((i) => i.isSampleData)) {
          batch.delete(doc(db, 'kitchens', user.uid, 'ingredients', ing.id));
        }
        for (const menu of state.menuItems.filter((m) => m.isSampleData)) {
          batch.delete(doc(db, 'kitchens', user.uid, 'menuItems', menu.id));
        }
        for (const sale of state.salesLogs.filter((s) => s.isSampleData)) {
          batch.delete(doc(db, 'kitchens', user.uid, 'salesLogs', sale.id));
        }
        for (const bill of state.billPurchases.filter((b) => b.isSampleData)) {
          batch.delete(doc(db, 'kitchens', user.uid, 'billPurchases', bill.id));
        }
        batch.update(doc(db, 'kitchens', user.uid), {
          sampleSeeded: false,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }

    setState((prev) => ({
      ingredients: prev.ingredients.filter((i) => !i.isSampleData),
      menuItems: prev.menuItems.filter((m) => !m.isSampleData),
      salesLogs: prev.salesLogs.filter((s) => !s.isSampleData),
      billPurchases: prev.billPurchases.filter((b) => !b.isSampleData),
    }));
  }, [state, user]);

  const restoreSampleData = useCallback(async () => {
    const sample = createSampleKitchenData();
    if (user) {
      const path = `kitchens/${user.uid}`;
      try {
        const batch = writeBatch(db);
        for (const ing of sample.ingredients) {
          batch.set(doc(db, 'kitchens', user.uid, 'ingredients', ing.id), {
            ownerId: user.uid,
            name: ing.name,
            unit: ing.unit,
            currentStock: ing.currentStock,
            reorderThreshold: ing.reorderThreshold,
            preferredPackSize: ing.preferredPackSize,
            lastUnitPriceInr: ing.lastUnitPriceInr,
            isSampleData: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const menu of sample.menuItems) {
          batch.set(doc(db, 'kitchens', user.uid, 'menuItems', menu.id), {
            ownerId: user.uid,
            name: menu.name,
            aliases: menu.aliases,
            defaultPriceInr: menu.defaultPriceInr,
            recipe: menu.recipe,
            isSampleData: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const sale of sample.salesLogs) {
          batch.set(doc(db, 'kitchens', user.uid, 'salesLogs', sale.id), {
            ownerId: user.uid,
            date: sale.date,
            rawInput: sale.rawInput,
            sourceType: sale.sourceType,
            items: sale.items,
            totalInr: sale.totalInr,
            confirmedByOwner: true,
            isSampleData: true,
            createdAt: serverTimestamp(),
          });
        }
        for (const bill of sample.billPurchases) {
          batch.set(doc(db, 'kitchens', user.uid, 'billPurchases', bill.id), {
            ownerId: user.uid,
            billDate: bill.billDate,
            vendorName: bill.vendorName,
            items: bill.items,
            totalBillInr: bill.totalBillInr,
            confirmedByOwner: true,
            isSampleData: true,
            createdAt: serverTimestamp(),
          });
        }
        batch.update(doc(db, 'kitchens', user.uid), {
          sampleSeeded: true,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }

    setState((prev) => ({
      ingredients: [...sample.ingredients, ...prev.ingredients.filter((i) => !i.isSampleData)],
      menuItems: [...sample.menuItems, ...prev.menuItems.filter((m) => !m.isSampleData)],
      salesLogs: [...sample.salesLogs, ...prev.salesLogs.filter((s) => !s.isSampleData)],
      billPurchases: [...sample.billPurchases, ...prev.billPurchases.filter((b) => !b.isSampleData)],
    }));
  }, [user]);

  const deleteSaleLog = useCallback(
    async (saleId: string) => {
      if (user) {
        const path = `kitchens/${user.uid}/salesLogs/${saleId}`;
        try {
          await deleteDoc(doc(db, 'kitchens', user.uid, 'salesLogs', saleId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      }
      setState((prev) => ({
        ...prev,
        salesLogs: prev.salesLogs.filter((s) => s.id !== saleId),
      }));
    },
    [user]
  );

  return {
    ...state,
    brief,
    user,
    authReady,
    isCloudMode,
    loadingCloud,
    syncError,
    signInWithGoogle,
    signOutUser,
    confirmAndSaveSale,
    confirmAndSaveBill,
    updateIngredient,
    addIngredient,
    updateMenuRecipe,
    clearSampleData,
    restoreSampleData,
    deleteSaleLog,
  };
}
