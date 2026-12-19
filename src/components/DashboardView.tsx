import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  IndianRupee,
  Package,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { formatInr, formatStockQty } from '../shared/kitchenEngine.ts';
import { BillPurchase, DailyBrief, Ingredient, SalesLog } from '../shared/types.ts';

interface DashboardViewProps {
  brief: DailyBrief;
  ingredients: Ingredient[];
  salesLogs: SalesLog[];
  billPurchases: BillPurchase[];
  onNavigate: (tab: 'brief' | 'sales' | 'bill' | 'inventory') => void;
  onClearSampleData: () => Promise<void>;
  onRestoreSampleData: () => Promise<void>;
  onDeleteSale: (saleId: string) => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  brief,
  ingredients,
  salesLogs,
  billPurchases,
  onNavigate,
  onClearSampleData,
  onRestoreSampleData,
  onDeleteSale,
}) => {
  const [expandedProofs, setExpandedProofs] = useState<Record<string, boolean>>({});
  const [summaryLang, setSummaryLang] = useState<'english' | 'hinglish'>('english');
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const toggleProof = (key: string) => {
    setExpandedProofs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleGenerateSummary = async () => {
    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const res = await fetch('/api/brief/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief, language: summaryLang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI summary.');
      }
      setAiSummary(data.summary);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Could not summarize brief.');
    } finally {
      setLoadingSummary(false);
    }
  };

  const recentSales = salesLogs.slice(0, 6);
  const recentBills = billPurchases.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Sample vs Real Data Transparency Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 bg-white border border-stone-200 rounded-xl">
        <div className="text-sm text-zinc-700">
          {brief.dataMix.hasSampleData ? (
            <span>
              <strong className="font-semibold text-zinc-900">Sample Café Data Active</strong>
              <span className="text-zinc-400 mx-2" aria-hidden="true">·</span>
              <span>
                {brief.dataMix.sampleSalesCount} sample &amp; {brief.dataMix.realSalesCount} owner-confirmed sales
              </span>
            </span>
          ) : (
            <span>
              <strong className="font-semibold text-zinc-900">Live Kitchen Ledger</strong>
              <span className="text-zinc-400 mx-2" aria-hidden="true">·</span>
              <span>{brief.dataMix.realSalesCount} owner-confirmed sales recorded</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {brief.dataMix.hasSampleData ? (
            <button
              type="button"
              onClick={onClearSampleData}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-zinc-700 border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap"
            >
              Clear sample data
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestoreSampleData}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-amber-800 border border-amber-300 bg-amber-50/50 rounded-lg hover:bg-amber-50 transition-colors whitespace-nowrap"
            >
              Load sample data
            </button>
          )}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <section aria-label="Today at a glance" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-zinc-500 font-medium">Today&apos;s Sales</p>
          <p className="mt-1.5 text-2xl font-semibold text-zinc-900 font-mono-num">
            {formatInr(brief.todayRevenueInr)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 font-mono-num">{brief.date}</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-zinc-500 font-medium">Servings Sold Today</p>
          <p className="mt-1.5 text-2xl font-semibold text-zinc-900 font-mono-num">
            {brief.todayUnitsSold}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Confirmed plates &amp; cups</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-zinc-500 font-medium">Restock Alerts</p>
          <p className="mt-1.5 text-2xl font-semibold text-zinc-900 font-mono-num">
            {brief.criticalStockCount + brief.lowStockCount}
          </p>
          <p className="mt-1 text-xs text-zinc-600">
            <span className={brief.criticalStockCount > 0 ? 'text-red-700 font-medium' : ''}>
              {brief.criticalStockCount} critical
            </span>
            <span className="text-zinc-400 mx-1.5" aria-hidden="true">·</span>
            <span className={brief.lowStockCount > 0 ? 'text-amber-700 font-medium' : ''}>
              {brief.lowStockCount} low
            </span>
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-zinc-500 font-medium">Tracked Ingredients</p>
          <p className="mt-1.5 text-2xl font-semibold text-zinc-900 font-mono-num">
            {ingredients.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500">With reorder thresholds</p>
        </div>
      </section>

      {/* Quick Action Bar */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('sales')}
          className="flex items-center justify-between p-4 min-h-[56px] bg-amber-700 text-white rounded-xl hover:bg-amber-800 transition-colors text-left"
        >
          <div>
            <p className="text-sm font-semibold">Log Voice or Text Sale</p>
            <p className="text-xs text-amber-100 mt-0.5">&ldquo;Aaj 18 thali aur 6 chai biki&rdquo; — confirm before saving</p>
          </div>
          <ArrowRight className="w-5 h-5 shrink-0 ml-3" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bill')}
          className="flex items-center justify-between p-4 min-h-[56px] bg-white border border-stone-300 text-zinc-900 rounded-xl hover:bg-stone-50 transition-colors text-left"
        >
          <div>
            <p className="text-sm font-semibold">Scan Supplier Bill Photo</p>
            <p className="text-xs text-zinc-500 mt-0.5">Verify purchased items &amp; increment stock</p>
          </div>
          <ArrowRight className="w-5 h-5 shrink-0 ml-3 text-zinc-500" />
        </button>
      </section>

      {/* Main 2-Column Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Explainable Daily Prep & Restock Brief */}
        <section className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-stone-100">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">Daily Prep &amp; Restock Brief</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Every number below is computed directly from confirmed sales, recipes, and stock on hand.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center p-0.5 bg-stone-100 rounded-lg" role="group" aria-label="Brief language">
                  <button
                    type="button"
                    onClick={() => setSummaryLang('english')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      summaryLang === 'english' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryLang('hinglish')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      summaryLang === 'hinglish' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Hinglish
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  disabled={loadingSummary}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
                  {loadingSummary ? 'Summarizing…' : 'AI Summary'}
                </button>
              </div>
            </div>

            {summaryError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {summaryError}
              </p>
            )}

            {aiSummary && (
              <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-lg text-sm text-zinc-800 whitespace-pre-line leading-relaxed">
                {aiSummary}
              </div>
            )}

            {/* Restock Alerts */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900">Restock Alerts</h3>
                <span className="text-xs text-zinc-500 font-mono-num">
                  {brief.restockAlerts.length} item(s) below threshold
                </span>
              </div>

              {brief.restockAlerts.length === 0 ? (
                <p className="text-sm text-zinc-600 py-3">
                  All tracked ingredients are currently above their reorder thresholds.
                </p>
              ) : (
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-lg">
                  {brief.restockAlerts.map((alert) => {
                    const key = `restock-${alert.ingredientId}`;
                    const open = Boolean(expandedProofs[key]);
                    return (
                      <div key={alert.ingredientId} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-zinc-900">{alert.ingredientName}</span>
                              <span className="text-xs text-zinc-400" aria-hidden="true">·</span>
                              <span
                                className={`text-xs font-semibold ${
                                  alert.status === 'critical' ? 'text-red-700' : 'text-amber-700'
                                }`}
                              >
                                {alert.status === 'critical' ? 'Critical low' : 'Low stock'}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-600 leading-relaxed">{alert.explanation}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-semibold text-zinc-900 font-mono-num">
                              Order {formatStockQty(alert.suggestedOrderQty, alert.unit)}
                            </p>
                            {alert.estimatedCostInr !== null && (
                              <p className="text-xs text-zinc-500 font-mono-num">
                                Est. {formatInr(alert.estimatedCostInr)}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleProof(key)}
                          aria-expanded={open}
                          className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:text-amber-900 py-1"
                        >
                          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          {open ? 'Hide exact figures' : 'Show exact figures'}
                        </button>

                        {open && (
                          <ul className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-1 text-xs text-zinc-700 font-mono-num">
                            {alert.formulaSteps.map((step, idx) => (
                              <li key={idx}>• {step}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Prep Suggestions */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-900">Prep Plan by Menu Item</h3>
                <span className="text-xs text-zinc-500">Recipe-verified limits</span>
              </div>

              {brief.prepSuggestions.length === 0 ? (
                <p className="text-sm text-zinc-600 py-3">
                  No menu items defined yet. Add menu items and recipes under Inventory.
                </p>
              ) : (
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-lg">
                  {brief.prepSuggestions.map((prep) => {
                    const key = `prep-${prep.menuItemId}`;
                    const open = Boolean(expandedProofs[key]);
                    return (
                      <div key={prep.menuItemId} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold text-zinc-900">{prep.menuItemName}</span>
                              <span className="text-xs text-zinc-400" aria-hidden="true">·</span>
                              <span className="text-xs text-zinc-500 font-mono-num">
                                Avg {prep.avgDailySold}/day · Today {prep.todaySold}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-600 leading-relaxed">{prep.explanation}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-semibold text-zinc-900 font-mono-num">
                              Prep {prep.suggestedPrepQty}
                            </p>
                            {prep.maxMakeableFromStock !== null && (
                              <p className="text-xs text-zinc-500 font-mono-num">
                                Stock cap: {prep.maxMakeableFromStock}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleProof(key)}
                          aria-expanded={open}
                          className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:text-amber-900 py-1"
                        >
                          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          {open ? 'Hide exact figures' : 'Show exact figures'}
                        </button>

                        {open && (
                          <ul className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-1 text-xs text-zinc-700 font-mono-num">
                            {prep.formulaSteps.map((step, idx) => (
                              <li key={idx}>• {step}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Unmapped Sales Warnings */}
            {brief.unmappedSalesWarnings.length > 0 && (
              <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  Unmapped Sales Items (No Recipe Linked)
                </div>
                {brief.unmappedSalesWarnings.map((w) => (
                  <p key={w.itemName} className="text-xs text-zinc-600">
                    <span className="font-medium text-zinc-800">{w.itemName}</span> ({w.totalQuantity} sold) — {w.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right 5 cols: Recent Confirmed Sales & Supplier Bills */}
        <section className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-zinc-600" />
                <h2 className="text-base font-semibold text-zinc-900">Recent Confirmed Sales</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="text-xs font-medium text-amber-800 hover:text-amber-900 py-1 px-2"
              >
                + Log sale
              </button>
            </div>

            {recentSales.length === 0 ? (
              <p className="text-sm text-zinc-500 py-4">No sales logged yet. Record your first update.</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {recentSales.map((sale) => (
                  <div key={sale.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-zinc-900 truncate">
                        {sale.items.map((i) => `${i.quantity} ${i.itemName}`).join(', ')}
                      </p>
                      <p className="text-xs text-zinc-500">
                        <span className="font-mono-num">{sale.date}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{sale.sourceType === 'voice' ? 'Voice' : sale.sourceType === 'text' ? 'Text' : 'Seed'}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className={sale.isSampleData ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                          {sale.isSampleData ? 'Sample data' : 'Owner confirmed'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-semibold text-zinc-900 font-mono-num">
                        {formatInr(sale.totalInr)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSale(sale.id)}
                        aria-label={`Delete sale from ${sale.date}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-zinc-400 hover:text-red-700 rounded-lg hover:bg-stone-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-zinc-600" />
                <h2 className="text-base font-semibold text-zinc-900">Supplier Bills Logged</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bill')}
                className="text-xs font-medium text-amber-800 hover:text-amber-900 py-1 px-2"
              >
                + Scan bill
              </button>
            </div>

            {recentBills.length === 0 ? (
              <p className="text-sm text-zinc-500 py-4">No supplier bills verified yet.</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {recentBills.map((bill) => (
                  <div key={bill.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium text-zinc-900 truncate">{bill.vendorName}</p>
                      <p className="text-xs text-zinc-500">
                        <span className="font-mono-num">{bill.billDate}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{bill.items.map((i) => `${i.quantity}${i.unit} ${i.itemName}`).join(', ')}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className={bill.isSampleData ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                          {bill.isSampleData ? 'Sample' : 'Verified'}
                        </span>
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-zinc-900 font-mono-num shrink-0">
                      {formatInr(bill.totalBillInr)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="w-full min-h-[42px] px-3 py-2 text-xs font-medium text-zinc-700 border border-stone-200 rounded-lg hover:bg-stone-50 inline-flex items-center justify-center gap-2"
            >
              <Package className="w-4 h-4" />
              View All {ingredients.length} Ingredients &amp; Recipes
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
