import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { SUPPORTED_UNITS } from '../shared/config.ts';
import { formatInr, formatStockQty } from '../shared/kitchenEngine.ts';
import { Ingredient, MenuItem, RecipeIngredient, Unit } from '../shared/types.ts';

interface InventoryViewProps {
  ingredients: Ingredient[];
  menuItems: MenuItem[];
  onUpdateIngredient: (ing: Ingredient) => Promise<void>;
  onAddIngredient: (payload: Omit<Ingredient, 'id' | 'isSampleData' | 'updatedAt'>) => Promise<Ingredient>;
  onUpdateMenuRecipe: (menuItemId: string, recipe: RecipeIngredient[]) => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  ingredients,
  menuItems,
  onUpdateIngredient,
  onAddIngredient,
  onUpdateMenuRecipe,
}) => {
  const [subTab, setSubTab] = useState<'stock' | 'recipes'>('stock');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Ingredient | null>(null);

  // Add new ingredient form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState<Unit>('g');
  const [newStock, setNewStock] = useState('1000');
  const [newThreshold, setNewThreshold] = useState('500');
  const [newPack, setNewPack] = useState('1000');

  // Recipe add state
  const [selectedMenuId, setSelectedMenuId] = useState<string>(menuItems[0]?.id ?? '');
  const [recipeIngId, setRecipeIngId] = useState<string>(ingredients[0]?.id ?? '');
  const [recipeQty, setRecipeQty] = useState('100');

  const filteredIngredients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ingredients;
    return ingredients.filter((i) => i.name.toLowerCase().includes(q));
  }, [ingredients, search]);

  const startEdit = (ing: Ingredient) => {
    setEditingId(ing.id);
    setEditDraft({ ...ing });
  };

  const saveEdit = async () => {
    if (!editDraft) return;
    await onUpdateIngredient(editDraft);
    setEditingId(null);
    setEditDraft(null);
  };

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await onAddIngredient({
      name: newName.trim(),
      unit: newUnit,
      currentStock: Math.max(0, Number(newStock) || 0),
      reorderThreshold: Math.max(0, Number(newThreshold) || 0),
      preferredPackSize: Math.max(1, Number(newPack) || 1),
      lastUnitPriceInr: null,
    });
    setNewName('');
    setShowAddForm(false);
  };

  const activeMenu = menuItems.find((m) => m.id === selectedMenuId) ?? menuItems[0] ?? null;

  const handleAddRecipeIngredient = async () => {
    if (!activeMenu) return;
    const ing = ingredients.find((i) => i.id === recipeIngId);
    const qty = Number(recipeQty);
    if (!ing || !qty || qty <= 0) return;
    const filtered = activeMenu.recipe.filter((r) => r.ingredientId !== ing.id);
    await onUpdateMenuRecipe(activeMenu.id, [
      ...filtered,
      { ingredientId: ing.id, ingredientName: ing.name, quantityPerServing: qty, unit: ing.unit },
    ]);
  };

  const handleRemoveRecipeIngredient = async (menuId: string, ingId: string) => {
    const target = menuItems.find((m) => m.id === menuId);
    if (!target) return;
    await onUpdateMenuRecipe(
      menuId,
      target.recipe.filter((r) => r.ingredientId !== ingId)
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex p-1 bg-stone-200/70 rounded-xl w-fit" role="tablist" aria-label="Inventory sections">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'stock'}
            onClick={() => setSubTab('stock')}
            className={`min-h-[38px] px-4 py-1.5 text-sm font-medium rounded-lg transition-colors ${
              subTab === 'stock' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Ingredient Stock ({ingredients.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'recipes'}
            onClick={() => setSubTab('recipes')}
            className={`min-h-[38px] px-4 py-1.5 text-sm font-medium rounded-lg transition-colors ${
              subTab === 'recipes' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Menu Recipes ({menuItems.length})
          </button>
        </div>

        {subTab === 'stock' && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ingredients…"
                aria-label="Search ingredients"
                className="w-full min-h-[40px] pl-9 pr-3 text-sm bg-white border border-stone-300 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[40px] px-3.5 py-2 bg-amber-700 text-white text-xs font-medium rounded-xl hover:bg-amber-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Ingredient
            </button>
          </div>
        )}
      </div>

      {subTab === 'stock' && (
        <div className="space-y-4">
          {showAddForm && (
            <form
              onSubmit={handleCreateIngredient}
              className="bg-white border border-stone-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-xs text-zinc-500 mb-1">Ingredient Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Cooking Oil"
                  className="w-full min-h-[40px] px-3 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-500 mb-1">Unit</label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value as Unit)}
                  className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  {SUPPORTED_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-500 mb-1">On Hand</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-500 mb-1">Reorder At</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={newThreshold}
                  onChange={(e) => setNewThreshold(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] px-3 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[40px] px-3 text-xs text-zinc-600 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-100">
            {filteredIngredients.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500 text-center">No matching ingredients found.</p>
            ) : (
              filteredIngredients.map((ing) => {
                const isEditing = editingId === ing.id && editDraft;
                const pct = Math.min(100, Math.round((ing.currentStock / Math.max(1, ing.reorderThreshold * 2)) * 100));
                const statusLabel =
                  ing.currentStock <= ing.reorderThreshold * 0.5
                    ? 'Critical'
                    : ing.currentStock <= ing.reorderThreshold
                      ? 'Low'
                      : 'Healthy';
                const statusTextColor =
                  statusLabel === 'Critical'
                    ? 'text-red-700'
                    : statusLabel === 'Low'
                      ? 'text-amber-700'
                      : 'text-emerald-700';
                const barColor =
                  statusLabel === 'Critical'
                    ? 'bg-red-600'
                    : statusLabel === 'Low'
                      ? 'bg-amber-600'
                      : 'bg-emerald-600';

                return (
                  <div key={ing.id} className="p-4">
                    {isEditing ? (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-4">
                          <label className="block text-xs text-zinc-500 mb-1">Name</label>
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                            className="w-full min-h-[38px] px-2.5 text-sm border border-stone-300 rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-xs text-zinc-500 mb-1">On Hand ({editDraft.unit})</label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={editDraft.currentStock}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, currentStock: Number(e.target.value) || 0 })
                            }
                            className="w-full min-h-[38px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-xs text-zinc-500 mb-1">Threshold ({editDraft.unit})</label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={editDraft.reorderThreshold}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, reorderThreshold: Number(e.target.value) || 0 })
                            }
                            className="w-full min-h-[38px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-2 flex gap-2">
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="flex-1 min-h-[38px] px-3 bg-amber-700 text-white text-xs font-medium rounded-lg"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[38px] px-2.5 text-xs text-zinc-600 border border-stone-300 rounded-lg"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-zinc-900">{ing.name}</span>
                            <span className="text-xs text-zinc-400" aria-hidden="true">·</span>
                            <span className={`text-xs font-semibold ${statusTextColor}`}>{statusLabel}</span>
                            {ing.isSampleData && (
                              <>
                                <span className="text-xs text-zinc-400" aria-hidden="true">·</span>
                                <span className="text-xs text-zinc-500">Sample</span>
                              </>
                            )}
                          </div>
                          <div className="w-full max-w-xs h-1.5 bg-stone-100 rounded-full overflow-hidden">
                            <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-5">
                          <div className="text-left sm:text-right">
                            <p className="text-sm font-semibold text-zinc-900 font-mono-num">
                              {formatStockQty(ing.currentStock, ing.unit)}
                            </p>
                            <p className="text-xs text-zinc-500 font-mono-num">
                              Reorder ≤ {formatStockQty(ing.reorderThreshold, ing.unit)}
                              {ing.lastUnitPriceInr !== null ? ` · ${formatInr(ing.lastUnitPriceInr)}/${ing.unit}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => startEdit(ing)}
                            aria-label={`Edit ${ing.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-stone-50"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === 'recipes' && (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Menu Item → Ingredient Recipes</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                TadkaTrack only deducts stock and calculates prep limits for items with an explicit recipe below.
              </p>
            </div>

            {activeMenu && (
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs text-zinc-500 mb-1">Menu Item</label>
                  <select
                    value={activeMenu.id}
                    onChange={(e) => setSelectedMenuId(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                  >
                    {menuItems.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs text-zinc-500 mb-1">Ingredient per Serving</label>
                  <select
                    value={recipeIngId}
                    onChange={(e) => setRecipeIngId(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                  >
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-zinc-500 mb-1">Qty / Serving</label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={recipeQty}
                    onChange={(e) => setRecipeQty(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddRecipeIngredient}
                    className="w-full min-h-[40px] px-3 bg-amber-700 text-white text-xs font-medium rounded-lg hover:bg-amber-800"
                  >
                    Add to Recipe
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl">
              {menuItems.map((menu) => (
                <div key={menu.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-zinc-900">
                      {menu.name}
                      <span className="text-xs font-normal text-zinc-500 ml-2 font-mono-num">
                        {formatInr(menu.defaultPriceInr)}
                      </span>
                    </p>
                    <span className="text-xs text-zinc-500">
                      {menu.recipe.length} ingredient(s) mapped
                    </span>
                  </div>
                  {menu.recipe.length === 0 ? (
                    <p className="text-xs text-amber-800">No ingredients mapped yet.</p>
                  ) : (
                    <div className="space-y-1">
                      {menu.recipe.map((r) => (
                        <div key={r.ingredientId} className="flex items-center justify-between text-xs text-zinc-700 py-1">
                          <span className="font-mono-num">
                            {r.ingredientName}: {r.quantityPerServing} {r.unit} / serving
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveRecipeIngredient(menu.id, r.ingredientId)}
                            aria-label={`Remove ${r.ingredientName} from ${menu.name}`}
                            className="text-zinc-400 hover:text-red-700 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
