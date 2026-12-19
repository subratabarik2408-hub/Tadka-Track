import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, FileText, Plus, Trash2, Upload } from 'lucide-react';
import { SUPPORTED_UNITS } from '../shared/config.ts';
import { convertUnitQuantity, formatInr, formatStockQty } from '../shared/kitchenEngine.ts';
import { BillDraft, BillLineItem, Ingredient, Unit } from '../shared/types.ts';

interface BillScanViewProps {
  ingredients: Ingredient[];
  onConfirmBill: (params: {
    billDate: string;
    vendorName: string;
    items: BillLineItem[];
    totalBillInr: number | null;
  }) => Promise<{
    stockUpdates: { ingredientId: string; ingredientName: string; addedQty: number; unit: Unit }[];
  }>;
  onSuccessDone: () => void;
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      resolve({
        base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
        mimeType: file.type || 'image/jpeg',
        previewUrl: dataUrl,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Generates a realistic Indian wholesale paper supplier bill PNG image in-browser
 * so users/evaluators can test Flow 2 Gemini vision OCR immediately without scanning a physical sheet.
 */
function createSamplePaperBillDataUrl(): { base64: string; mimeType: string; previewUrl: string } {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 620;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F7F3E8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#3F3F46';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 712, 572);

    ctx.fillStyle = '#18181B';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('SHARMA DAIRY & MANDI SUPPLIES', 52, 74);

    ctx.font = '16px monospace';
    ctx.fillText('Cash Memo / Kacha Bill   Date: ' + new Date().toISOString().slice(0, 10), 48, 110);
    ctx.fillText('-------------------------------------------------------', 48, 138);
    ctx.fillText('Item                     Qty      Rate       Amount', 48, 168);
    ctx.fillText('-------------------------------------------------------', 48, 192);

    ctx.font = '18px monospace';
    ctx.fillText('1. Fresh Paneer          2 kg     410/kg     Rs. 820', 48, 234);
    ctx.fillText('2. Full Cream Milk       5 L      66/L       Rs. 330', 48, 278);
    ctx.fillText('3. Tomatoes              3 kg     40/kg      Rs. 120', 48, 322);
    ctx.fillText('4. Fresh Coriander       500 g    60         Rs. 60', 48, 366);

    ctx.font = '16px monospace';
    ctx.fillText('-------------------------------------------------------', 48, 420);
    ctx.font = 'bold 22px monospace';
    ctx.fillText('TOTAL PAID (CASH):', 48, 464);
    ctx.textAlign = 'right';
    ctx.fillText('Rs. 1330', 704, 464);
    ctx.textAlign = 'left';

    ctx.font = 'italic 15px sans-serif';
    ctx.fillStyle = '#52525B';
    ctx.fillText('Sample simulated paper supplier bill for TadkaTrack OCR test', 48, 540);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const commaIdx = dataUrl.indexOf(',');
  return {
    base64: dataUrl.slice(commaIdx + 1),
    mimeType: 'image/png',
    previewUrl: dataUrl,
  };
}

export const BillScanView: React.FC<BillScanViewProps> = ({
  ingredients,
  onConfirmBill,
  onSuccessDone,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<BillDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const runExtraction = async (imageBase64: string, mimeType: string, dataUrl: string) => {
    setPreviewUrl(dataUrl);
    setExtracting(true);
    setError(null);
    setSavedNotice(null);
    setDraft(null);

    try {
      const res = await fetch('/api/extract/bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          ingredientCatalog: ingredients.map((i) => ({
            id: i.id,
            name: i.name,
            unit: i.unit,
          })),
          todayIso,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not extract supplier bill.');
      }
      setDraft(data as BillDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bill extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const { base64, mimeType, previewUrl: url } = await fileToBase64(file);
      await runExtraction(base64, mimeType, url);
    } catch {
      setError('Could not read the selected image file.');
    }
  };

  const handleSampleBill = async () => {
    const sample = createSamplePaperBillDataUrl();
    await runExtraction(sample.base64, sample.mimeType, sample.previewUrl);
  };

  const updateBillItem = (idx: number, patch: Partial<BillLineItem>) => {
    if (!draft) return;
    const nextItems = draft.items.map((row, i) => {
      if (i !== idx) return row;
      const merged = { ...row, ...patch };
      if ('ingredientId' in patch && patch.ingredientId) {
        const match = ingredients.find((ing) => ing.id === patch.ingredientId);
        if (match) merged.itemName = match.name;
      }
      if (merged.unitPriceInr !== null && merged.quantity >= 0) {
        merged.lineTotalInr = Math.round(merged.unitPriceInr * merged.quantity * 100) / 100;
      }
      return merged;
    });
    const sum = nextItems.reduce((acc, r) => acc + (r.lineTotalInr ?? 0), 0);
    setDraft({
      ...draft,
      items: nextItems,
      totalBillInr: sum > 0 ? Math.round(sum * 100) / 100 : draft.totalBillInr,
    });
  };

  const removeBillItem = (idx: number) => {
    if (!draft) return;
    setDraft({ ...draft, items: draft.items.filter((_, i) => i !== idx) });
  };

  const addEmptyBillItem = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      items: [
        ...draft.items,
        {
          ingredientId: null,
          itemName: '',
          quantity: 1,
          unit: 'kg',
          unitPriceInr: null,
          lineTotalInr: null,
          unclearReason: null,
        },
      ],
    });
  };

  const stockAdditionPreview = useMemo(() => {
    if (!draft) return [];
    const ingMap = new Map(ingredients.map((i) => [i.id, i]));
    return draft.items
      .filter((i) => i.quantity > 0 && i.itemName.trim())
      .map((item) => {
        const matched = item.ingredientId ? ingMap.get(item.ingredientId) : null;
        if (!matched) {
          return `New ingredient "${item.itemName}": +${formatStockQty(item.quantity, item.unit)}`;
        }
        const converted = convertUnitQuantity(item.quantity, item.unit, matched.unit);
        const qty = converted !== null ? converted : item.quantity;
        return `${matched.name}: +${formatStockQty(qty, matched.unit)}`;
      });
  }, [draft, ingredients]);

  const handleConfirmBill = async () => {
    if (!draft) return;
    const validItems = draft.items.filter((i) => i.itemName.trim().length > 0 && i.quantity > 0);
    if (validItems.length === 0) {
      setError('Add at least one valid bill line item before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await onConfirmBill({
        billDate: draft.billDate,
        vendorName: draft.vendorName.trim() || 'Supplier Bill',
        items: validItems,
        totalBillInr: draft.totalBillInr,
      });
      setSavedNotice(
        `Bill saved & stock updated: ${result.stockUpdates
          .map((u) => `+${formatStockQty(u.addedQty, u.unit)} ${u.ingredientName}`)
          .join(', ')}.`
      );
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save supplier bill.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">Supplier Bill Photo → Stock Update</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Snap or upload a paper vendor bill. Gemini extracts items and prices for your verification before updating inventory.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload supplier bill image"
        />

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={extracting}
            className="min-h-[48px] px-5 py-3 bg-amber-700 text-white text-sm font-medium rounded-xl hover:bg-amber-800 disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4" />
            <Upload className="w-4 h-4" />
            Upload / Snap Bill Photo
          </button>

          <button
            type="button"
            onClick={handleSampleBill}
            disabled={extracting}
            className="min-h-[48px] px-4 py-3 bg-white border border-stone-300 text-zinc-800 text-sm font-medium rounded-xl hover:bg-stone-50 disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <FileText className="w-4 h-4 text-zinc-600" />
            Try Sample Paper Bill
          </button>
        </div>

        {extracting && (
          <p className="text-sm text-amber-800 font-medium">
            Reading supplier bill items with Gemini Vision…
          </p>
        )}

        {previewUrl && (
          <div className="border border-stone-200 rounded-xl p-3 bg-stone-50">
            <p className="text-xs text-zinc-500 mb-2">Uploaded bill preview (processed in memory only)</p>
            <img
              src={previewUrl}
              alt="Uploaded paper supplier bill preview"
              className="max-h-64 rounded-lg border border-stone-200 object-contain mx-auto"
            />
          </div>
        )}

        {error && (
          <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {savedNotice && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
              <span>{savedNotice}</span>
            </div>
            <button
              type="button"
              onClick={onSuccessDone}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 shrink-0"
            >
              View Updated Brief
            </button>
          </div>
        )}
      </div>

      {/* Verification Gate (NEVER auto-updates stock) */}
      {draft && (
        <section aria-label="Verify extracted supplier bill" className="bg-white border border-amber-300 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="pb-4 border-b border-stone-100">
            <h2 className="text-lg font-semibold text-zinc-900">Verify Extracted Bill Items</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Check each line item and link it to your kitchen ledger before adding stock.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="bill-vendor" className="block text-xs text-zinc-500 mb-1">
                Supplier / Vendor Name
              </label>
              <input
                id="bill-vendor"
                type="text"
                value={draft.vendorName}
                onChange={(e) => setDraft({ ...draft, vendorName: e.target.value })}
                className="w-full min-h-[40px] px-3 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="bill-date" className="block text-xs text-zinc-500 mb-1">
                Bill Date
              </label>
              <input
                id="bill-date"
                type="date"
                value={draft.billDate}
                onChange={(e) => setDraft({ ...draft, billDate: e.target.value })}
                className="w-full min-h-[40px] px-3 text-sm font-mono-num border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          {draft.needsClarification && draft.clarificationReasons.length > 0 && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              <p className="text-xs font-semibold text-amber-900">Items needing owner check:</p>
              <ul className="text-xs text-amber-800 space-y-0.5">
                {draft.clarificationReasons.map((reason, i) => (
                  <li key={i}>• {reason}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-3">
            {draft.items.map((item, idx) => (
              <div key={idx} className="p-3.5 border border-stone-200 rounded-xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-zinc-500 mb-1">Map to Ingredient</label>
                    <select
                      value={item.ingredientId ?? ''}
                      onChange={(e) =>
                        updateBillItem(idx, { ingredientId: e.target.value || null })
                      }
                      className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="">+ Create new ingredient</option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs text-zinc-500 mb-1">Bill Item Name</label>
                    <input
                      type="text"
                      value={item.itemName}
                      onChange={(e) => updateBillItem(idx, { itemName: e.target.value })}
                      className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs text-zinc-500 mb-1">Qty</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.quantity}
                      onChange={(e) => updateBillItem(idx, { quantity: Number(e.target.value) || 0 })}
                      className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block text-xs text-zinc-500 mb-1">Unit</label>
                    <select
                      value={item.unit}
                      onChange={(e) => updateBillItem(idx, { unit: e.target.value as Unit })}
                      className="w-full min-h-[40px] px-1.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      {SUPPORTED_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs text-zinc-500 mb-1">₹ / Unit</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.unitPriceInr ?? ''}
                      onChange={(e) =>
                        updateBillItem(idx, {
                          unitPriceInr: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeBillItem(idx)}
                      aria-label={`Remove ${item.itemName || 'bill row'}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-red-700 rounded-lg hover:bg-stone-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span>{item.unclearReason ? <span className="text-amber-800">{item.unclearReason}</span> : 'Matched'}</span>
                  <span className="font-mono-num font-medium text-zinc-800">
                    Line Total: {formatInr(item.lineTotalInr)}
                  </span>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addEmptyBillItem}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-zinc-700 border border-stone-300 rounded-lg hover:bg-stone-50 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add bill row
            </button>
          </div>

          {stockAdditionPreview.length > 0 && (
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg space-y-1 text-xs">
              <p className="font-semibold text-zinc-800">Stock Update Preview</p>
              <ul className="text-zinc-700 font-mono-num space-y-0.5">
                {stockAdditionPreview.map((line, i) => (
                  <li key={i}>• {line}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-stone-100">
            <p className="text-sm font-semibold text-zinc-900 font-mono-num">
              Bill Total: {formatInr(draft.totalBillInr)}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="min-h-[44px] px-4 py-2 text-sm font-medium text-zinc-700 border border-stone-300 rounded-xl hover:bg-stone-50"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleConfirmBill}
                disabled={saving}
                className="min-h-[44px] px-5 py-2 bg-amber-700 text-white text-sm font-semibold rounded-xl hover:bg-amber-800 disabled:opacity-50"
              >
                {saving ? 'Updating stock…' : 'Confirm & Update Stock'}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
