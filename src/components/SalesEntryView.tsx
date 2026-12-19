import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Mic, Plus, Square, Trash2 } from 'lucide-react';
import { applyConfirmedSaleDeductions, formatInr, formatStockQty } from '../shared/kitchenEngine.ts';
import { Ingredient, MenuItem, SalesDraft, SalesLineItem } from '../shared/types.ts';

interface SalesEntryViewProps {
  menuItems: MenuItem[];
  ingredients: Ingredient[];
  onConfirmSale: (params: {
    date: string;
    rawInput: string;
    sourceType: 'voice' | 'text';
    items: SalesLineItem[];
  }) => Promise<{
    deductions: { ingredientId: string; ingredientName: string; deductedQty: number; unit: string }[];
    unmappedItems: string[];
  }>;
  onSuccessDone: () => void;
}

const SAMPLE_PHRASES = [
  'Aaj 18 thali aur 6 chai biki',
  '20 paneer rolls sold today',
  'Sold 12 veg thali, 15 masala chai, and 2 samosa plate for 100 rupees',
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const SalesEntryView: React.FC<SalesEntryViewProps> = ({
  menuItems,
  ingredients,
  onConfirmSale,
  onSuccessDone,
}) => {
  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<SalesDraft | null>(null);
  const [sourceType, setSourceType] = useState<'voice' | 'text'>('text');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleExtractText = async (overrideText?: string) => {
    const payloadText = (overrideText ?? inputText).trim();
    if (!payloadText) {
      setError('Type a Hindi or English sales update or record your voice first.');
      return;
    }
    setExtracting(true);
    setError(null);
    setSavedNotice(null);
    setSourceType('text');

    try {
      const res = await fetch('/api/extract/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: payloadText,
          menuCatalog: menuItems.map((m) => ({
            id: m.id,
            name: m.name,
            aliases: m.aliases,
            defaultPriceInr: m.defaultPriceInr,
            recipe: m.recipe,
          })),
          todayIso,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not parse sales update.');
      }
      setDraft(data as SalesDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract sales.');
    } finally {
      setExtracting(false);
    }
  };

  const startVoiceRecording = async () => {
    setError(null);
    setSavedNotice(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Voice recording is not supported in this browser. Please type your update below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        setRecordingSeconds(0);

        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 400) {
          setError('Recording was too short. Please speak clearly and try again.');
          return;
        }

        setExtracting(true);
        setSourceType('voice');
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/extract/sales', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType,
              menuCatalog: menuItems.map((m) => ({
                id: m.id,
                name: m.name,
                aliases: m.aliases,
                defaultPriceInr: m.defaultPriceInr,
                recipe: m.recipe,
              })),
              todayIso,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Could not transcribe voice update.');
          }
          setDraft(data as SalesDraft);
          if (data.transcript) {
            setInputText(data.transcript);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setExtracting(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError('Microphone permission denied or unavailable. Type your update instead.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const updateDraftItem = (idx: number, patch: Partial<SalesLineItem>) => {
    if (!draft) return;
    const nextItems = draft.items.map((item, i) => {
      if (i !== idx) return item;
      const merged = { ...item, ...patch };
      if ('menuItemId' in patch) {
        const matched = menuItems.find((m) => m.id === patch.menuItemId);
        if (matched) {
          merged.itemName = matched.name;
          merged.recipeMatched = matched.recipe.length > 0;
          if (merged.unitPriceInr === null) merged.unitPriceInr = matched.defaultPriceInr;
        } else {
          merged.recipeMatched = false;
        }
      }
      if (merged.unitPriceInr !== null && merged.quantity >= 0) {
        merged.totalInr = Math.round(merged.unitPriceInr * merged.quantity * 100) / 100;
      }
      return merged;
    });
    setDraft({ ...draft, items: nextItems });
  };

  const removeDraftItem = (idx: number) => {
    if (!draft) return;
    setDraft({ ...draft, items: draft.items.filter((_, i) => i !== idx) });
  };

  const addEmptyDraftItem = () => {
    if (!draft) return;
    setDraft({
      ...draft,
      items: [
        ...draft.items,
        {
          menuItemId: null,
          itemName: '',
          quantity: 1,
          unit: 'plates',
          unitPriceInr: null,
          totalInr: null,
          recipeMatched: false,
          unclearReason: null,
        },
      ],
    });
  };

  const deductionPreview = useMemo(() => {
    if (!draft) return null;
    return applyConfirmedSaleDeductions(ingredients, menuItems, draft.items);
  }, [draft, ingredients, menuItems]);

  const handleConfirmAndSave = async () => {
    if (!draft) return;
    const validItems = draft.items.filter((i) => i.itemName.trim().length > 0 && i.quantity > 0);
    if (validItems.length === 0) {
      setError('Add at least one item with quantity greater than 0 before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await onConfirmSale({
        date: draft.date,
        rawInput: draft.transcript || inputText || 'Voice update',
        sourceType,
        items: validItems,
      });
      const dedSummary =
        result.deductions.length > 0
          ? `Stock deducted: ${result.deductions.map((d) => `${d.deductedQty} ${d.unit} ${d.ingredientName}`).join(', ')}.`
          : 'Saved sale (no mapped recipes triggered stock deduction).';
      setSavedNotice(`Sale confirmed and saved. ${dedSummary}`);
      setDraft(null);
      setInputText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save confirmed sale.');
    } finally {
      setSaving(false);
    }
  };

  const draftTotalInr = draft
    ? draft.items.reduce((sum, item) => sum + (item.totalInr ?? 0), 0)
    : 0;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-stone-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900">Voice or Text Sales Entry</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Speak or type in Hindi, Hinglish, or English. Nothing is saved until you review and confirm the extracted items.
          </p>
        </div>

        {/* Voice Recorder Control */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={startVoiceRecording}
              disabled={extracting}
              className="min-h-[48px] px-5 py-3 bg-amber-700 text-white rounded-xl font-medium text-sm hover:bg-amber-800 disabled:opacity-50 inline-flex items-center justify-center gap-2.5 transition-colors"
            >
              <Mic className="w-5 h-5" />
              Tap to Speak Update
            </button>
          ) : (
            <button
              type="button"
              onClick={stopVoiceRecording}
              className="min-h-[48px] px-5 py-3 bg-red-600 text-white rounded-xl font-medium text-sm hover:bg-red-700 inline-flex items-center justify-center gap-2.5 transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
              <Square className="w-4 h-4 fill-current" />
              Stop Recording ({recordingSeconds}s)
            </button>
          )}

          <span className="text-xs text-zinc-500 text-center sm:text-left">
            Supports Hindi, Hinglish &amp; English voice clips
          </span>
        </div>

        {/* Text Input Fallback / Direct Entry */}
        <div className="space-y-2">
          <label htmlFor="sales-text-input" className="block text-xs font-medium text-zinc-700">
            Or type your update
          </label>
          <textarea
            id="sales-text-input"
            rows={3}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder='Example: "Aaj 18 thali aur 6 chai biki" or "20 paneer rolls sold today"'
            className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>

        {/* Quick Examples */}
        <div className="space-y-1.5">
          <p className="text-xs text-zinc-500">Quick examples:</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => {
                  setInputText(phrase);
                  handleExtractText(phrase);
                }}
                className="min-h-[36px] px-3 py-1.5 text-xs text-zinc-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors text-left"
              >
                &ldquo;{phrase}&rdquo;
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleExtractText()}
          disabled={extracting || !inputText.trim()}
          className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-zinc-900 text-white text-sm font-medium rounded-xl hover:bg-zinc-800 disabled:opacity-40 transition-colors"
        >
          {extracting ? 'Extracting items with Gemini…' : 'Extract for Review'}
        </button>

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
              View Daily Brief
            </button>
          </div>
        )}
      </div>

      {/* Confirmation Gate Card (NEVER auto-saves) */}
      {draft && (
        <section aria-label="Confirm extracted sales" className="bg-white border border-amber-300 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-stone-100">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Confirm Extracted Sales</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Draft only — review quantities, prices, and menu links before saving.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="sale-date-input" className="text-xs text-zinc-600">
                Date
              </label>
              <input
                id="sale-date-input"
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                className="min-h-[38px] px-2.5 py-1 text-xs font-mono-num border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          {draft.needsClarification && draft.clarificationReasons.length > 0 && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              <p className="text-xs font-semibold text-amber-900">Please verify unclear details:</p>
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
                  <div className="sm:col-span-4">
                    <label className="block text-xs text-zinc-500 mb-1">Link to Menu Item</label>
                    <select
                      value={item.menuItemId ?? ''}
                      onChange={(e) =>
                        updateDraftItem(idx, { menuItemId: e.target.value || null })
                      }
                      className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="">Unmapped (no recipe deduction)</option>
                      {menuItems.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({formatInr(m.defaultPriceInr)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs text-zinc-500 mb-1">Item Name</label>
                    <input
                      type="text"
                      value={item.itemName}
                      onChange={(e) => updateDraftItem(idx, { itemName: e.target.value })}
                      className="w-full min-h-[40px] px-2.5 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs text-zinc-500 mb-1">Qty</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={item.quantity}
                      onChange={(e) => updateDraftItem(idx, { quantity: Number(e.target.value) || 0 })}
                      className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs text-zinc-500 mb-1">Unit Price (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={item.unitPriceInr ?? ''}
                      placeholder="?"
                      onChange={(e) =>
                        updateDraftItem(idx, {
                          unitPriceInr: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full min-h-[40px] px-2.5 text-sm font-mono-num border border-stone-300 rounded-lg"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeDraftItem(idx)}
                      aria-label={`Remove ${item.itemName || 'item'}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-red-700 rounded-lg hover:bg-stone-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-zinc-500">
                  <span>
                    {item.unclearReason ? (
                      <span className="text-amber-800 font-medium">{item.unclearReason}</span>
                    ) : item.recipeMatched ? (
                      <span className="text-emerald-700">Recipe linked · stock will auto-deduct</span>
                    ) : (
                      <span>No recipe linked · stock untouched</span>
                    )}
                  </span>
                  <span className="font-mono-num font-medium text-zinc-800">
                    Line Total: {formatInr(item.totalInr)}
                  </span>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addEmptyDraftItem}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-zinc-700 border border-stone-300 rounded-lg hover:bg-stone-50 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add missing item
            </button>
          </div>

          {/* Transparent Stock Deduction Preview */}
          {deductionPreview && (
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg space-y-1.5 text-xs">
              <p className="font-semibold text-zinc-800">Ingredient Stock Impact Preview</p>
              {deductionPreview.deductions.length > 0 ? (
                <ul className="text-zinc-700 font-mono-num space-y-0.5">
                  {deductionPreview.deductions.map((d) => (
                    <li key={d.ingredientId}>
                      • {d.ingredientName}: -{formatStockQty(d.deductedQty, d.unit as Ingredient['unit'])}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-zinc-600">No ingredient stock will be deducted (no mapped recipes selected).</p>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-stone-100">
            <p className="text-sm font-semibold text-zinc-900 font-mono-num">
              Total Confirmed Sale: {formatInr(draftTotalInr)}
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
                onClick={handleConfirmAndSave}
                disabled={saving}
                className="min-h-[44px] px-5 py-2 bg-amber-700 text-white text-sm font-semibold rounded-xl hover:bg-amber-800 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Confirm & Save Sale'}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
