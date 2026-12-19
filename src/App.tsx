import React, { useState } from 'react';
import { Camera, ChefHat, ClipboardCheck, LogIn, LogOut, Mic, Package } from 'lucide-react';
import { BillScanView } from './components/BillScanView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { SalesEntryView } from './components/SalesEntryView.tsx';
import { useKitchenStore } from './lib/kitchenStore.ts';

type ActiveTab = 'brief' | 'sales' | 'bill' | 'inventory';

function TadkaTrackShell() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('brief');
  const [authError, setAuthError] = useState<string | null>(null);
  const store = useKitchenStore();

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await store.signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  };

  const navItems: { id: ActiveTab; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    { id: 'brief', label: 'Daily Brief', mobileLabel: 'Brief', icon: <ClipboardCheck className="w-5 h-5" /> },
    { id: 'sales', label: 'Log Sale', mobileLabel: 'Log Sale', icon: <Mic className="w-5 h-5" /> },
    { id: 'bill', label: 'Scan Bill', mobileLabel: 'Scan Bill', icon: <Camera className="w-5 h-5" /> },
    { id: 'inventory', label: 'Inventory', mobileLabel: 'Stock', icon: <Package className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-zinc-900 pb-20 md:pb-10">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('brief')}
            className="text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            <ChefHat className="w-5 h-5 text-amber-700" />
            TadkaTrack
          </button>

          {/* Zone 2: Concise single-line desktop nav links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === item.id
                    ? 'text-amber-800 border-amber-700 font-semibold'
                    : 'text-zinc-600 border-transparent hover:text-zinc-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary auth action */}
          <div className="flex items-center shrink-0">
            {store.user ? (
              <button
                type="button"
                onClick={() => store.signOutUser()}
                className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-zinc-700 border border-stone-300 rounded-lg hover:bg-stone-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out ({store.user.displayName?.split(' ')[0] || 'Owner'})
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sync with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-5">
        {(authError || store.syncError) && (
          <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
            {authError || store.syncError}
          </div>
        )}

        {store.loadingCloud ? (
          <div className="bg-white border border-stone-200 rounded-xl p-8 text-center text-sm text-zinc-500">
            Loading your Cloud Firestore kitchen ledger…
          </div>
        ) : (
          <>
            {activeTab === 'brief' && (
              <DashboardView
                brief={store.brief}
                ingredients={store.ingredients}
                salesLogs={store.salesLogs}
                billPurchases={store.billPurchases}
                onNavigate={setActiveTab}
                onClearSampleData={store.clearSampleData}
                onRestoreSampleData={store.restoreSampleData}
                onDeleteSale={store.deleteSaleLog}
              />
            )}

            {activeTab === 'sales' && (
              <SalesEntryView
                menuItems={store.menuItems}
                ingredients={store.ingredients}
                onConfirmSale={store.confirmAndSaveSale}
                onSuccessDone={() => setActiveTab('brief')}
              />
            )}

            {activeTab === 'bill' && (
              <BillScanView
                ingredients={store.ingredients}
                onConfirmBill={store.confirmAndSaveBill}
                onSuccessDone={() => setActiveTab('brief')}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryView
                ingredients={store.ingredients}
                menuItems={store.menuItems}
                onUpdateIngredient={store.updateIngredient}
                onAddIngredient={store.addIngredient}
                onUpdateMenuRecipe={store.updateMenuRecipe}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Navigation (<15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-stone-200 grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                active ? 'text-amber-800 font-semibold' : 'text-zinc-500'
              }`}
            >
              {item.icon}
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TadkaTrackShell />
    </ErrorBoundary>
  );
}
