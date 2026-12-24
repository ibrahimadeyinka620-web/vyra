import { useState } from 'react';
import { Check, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import {
  GARMENT_CATEGORIES,
  type GarmentCategory,
  type ScreenId,
  type WardrobeItem,
} from '../lib/types.ts';
import { GarmentImage } from './GarmentImage.tsx';

interface ReviewScreenProps {
  wardrobe: WardrobeItem[];
  onConfirmItem: (item: WardrobeItem) => Promise<void>;
  onUpdateItem: (itemId: number, patch: Partial<WardrobeItem>) => Promise<void>;
  onDeleteItem: (itemId: number) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function ReviewScreen({
  wardrobe,
  onConfirmItem,
  onUpdateItem,
  onDeleteItem,
  onNavigate,
}: ReviewScreenProps) {
  const pendingItems = wardrobe.filter((item) => item.confirmationStatus === 'pending');
  const confirmedCount = wardrobe.filter((item) => item.confirmationStatus === 'confirmed').length;
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState<GarmentCategory>('Tops');
  const [draftColour, setDraftColour] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftTraits, setDraftTraits] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isConfirmingAll, setIsConfirmingAll] = useState(false);

  function showFeedback(message: string) {
    setFeedback(message);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === message ? null : prev));
    }, 3000);
  }

  function startEditing(item: WardrobeItem) {
    setEditingId(item.id);
    setDraftName(item.name);
    setDraftCategory(item.category);
    setDraftColour(item.colour);
    setDraftDescription(item.description);
    setDraftTraits(item.characteristics.join(', '));
  }

  async function saveEdit(item: WardrobeItem, alsoConfirm: boolean) {
    const resolvedName = draftName.trim() || item.name;
    const patch: Partial<WardrobeItem> = {
      name: resolvedName,
      category: draftCategory,
      colour: draftColour.trim() || item.colour,
      description: draftDescription.trim(),
      characteristics: draftTraits
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6),
    };
    await onUpdateItem(item.id, alsoConfirm ? { ...patch, confirmationStatus: 'confirmed' } : patch);
    setEditingId(null);
    showFeedback(
      alsoConfirm
        ? `Confirmed "${resolvedName}" and added it to your wardrobe.`
        : `Saved updates for "${resolvedName}".`,
    );
  }

  async function handleConfirmAll() {
    if (pendingItems.length === 0) return;
    setIsConfirmingAll(true);
    for (const item of pendingItems) {
      await onConfirmItem(item);
    }
    setIsConfirmingAll(false);
    showFeedback(`Confirmed all ${pendingItems.length} pending item${pendingItems.length === 1 ? '' : 's'}.`);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
            Wardrobe Review
          </h1>
          <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[62ch]">
            Review every AI-detected item before it enters your confirmed wardrobe. Uncertain detections are never auto-confirmed or recommended in outfits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('wardrobe')}
          className="px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#FFFFFF] border border-[#E6DFEC] hover:bg-[#F3EEF8] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          Upload more items
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-4 rounded-xl bg-[#F3EEF8] border border-[#D8C9E8] text-sm text-[#2B1245]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3D1C5E]" />
          <span>{feedback}</span>
        </div>
      )}

      {pendingItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-12 text-center space-y-4">
          <h2 className="font-display text-3xl font-semibold text-[#21192A]">
            Every garment is reviewed
          </h2>
          <p className="text-sm text-[#675B75] max-w-md mx-auto">
            You have <span className="font-medium text-[#21192A] tabular-nums">{confirmedCount}</span> confirmed piece{confirmedCount === 1 ? '' : 's'} ready for styling. Upload more individual photos or shelf images anytime, or move straight into setting up an occasion.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('occasion')}
              className="px-6 py-3 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
            >
              Set up an occasion
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wardrobe')}
              className="px-5 py-3 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
            >
              Back to Wardrobe
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#675B75] tabular-nums">
              {pendingItems.length} awaiting confirmation · {confirmedCount} confirmed
            </p>
            {pendingItems.length > 1 && (
              <button
                type="button"
                disabled={isConfirmingAll}
                onClick={handleConfirmAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isConfirmingAll ? 'Confirming...' : `Confirm all (${pendingItems.length})`}</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {pendingItems.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] overflow-hidden grid grid-cols-1 sm:grid-cols-12"
                >
                  <div className="sm:col-span-5 bg-[#F2EEF5] aspect-[3/4] sm:aspect-auto min-h-[240px]">
                    <GarmentImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-5">
                    {!isEditing ? (
                      <div className="space-y-3">
                        <p className="text-xs text-[#675B75]">
                          <span>{item.sourceType === 'shelf_extracted' ? 'Shelf detection' : 'Single upload'}</span>
                          {item.isDemo && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span>Demo</span>
                            </>
                          )}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span
                            className={
                              item.aiConfidence === 'low'
                                ? 'text-[#8A4B16] font-medium'
                                : 'text-[#3D1C5E] font-medium'
                            }
                          >
                            {item.aiConfidence === 'high'
                              ? 'High recognition clarity'
                              : item.aiConfidence === 'medium'
                                ? 'Verify details'
                                : 'Uncertain detection'}
                          </span>
                        </p>

                        <h2 className="font-display text-2xl font-semibold text-[#21192A]">
                          {item.name}
                        </h2>

                        <p className="text-sm text-[#21192A]">
                          <span>{item.category}</span>
                          <span className="mx-1.5 text-[#675B75]" aria-hidden="true">·</span>
                          <span>{item.colour}</span>
                          <span className="mx-1.5 text-[#675B75]" aria-hidden="true">·</span>
                          <span className="text-[#675B75]">{item.seasonality}</span>
                        </p>

                        {item.description && (
                          <p className="text-sm leading-relaxed text-[#675B75]">
                            {item.description}
                          </p>
                        )}

                        {item.characteristics.length > 0 && (
                          <p className="text-xs text-[#675B75] pt-1">
                            Traits: {item.characteristics.join(' · ')}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <label className="block space-y-1 text-xs">
                          <span className="font-medium text-[#21192A]">Item name</span>
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                          <label className="block space-y-1 text-xs">
                            <span className="font-medium text-[#21192A]">Category</span>
                            <select
                              value={draftCategory}
                              onChange={(e) => setDraftCategory(e.target.value as GarmentCategory)}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                            >
                              {GARMENT_CATEGORIES.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block space-y-1 text-xs">
                            <span className="font-medium text-[#21192A]">Colour</span>
                            <input
                              type="text"
                              value={draftColour}
                              onChange={(e) => setDraftColour(e.target.value)}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                            />
                          </label>
                        </div>
                        <label className="block space-y-1 text-xs">
                          <span className="font-medium text-[#21192A]">Description</span>
                          <textarea
                            rows={2}
                            value={draftDescription}
                            onChange={(e) => setDraftDescription(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                          />
                        </label>
                        <label className="block space-y-1 text-xs">
                          <span className="font-medium text-[#21192A]">Characteristics (comma-separated)</span>
                          <input
                            type="text"
                            value={draftTraits}
                            onChange={(e) => setDraftTraits(e.target.value)}
                            className="w-full px-3 py-2 text-sm rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                          />
                        </label>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[#F0EAF5]">
                      {!isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await onConfirmItem(item);
                              showFeedback(`Confirmed "${item.name}" and added it to your wardrobe.`);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Confirm item</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditing(item)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteItem(item.id);
                              showFeedback(`Deleted "${item.name}" from review queue.`);
                            }}
                            aria-label={`Delete detected item ${item.name}`}
                            className="inline-flex items-center gap-1 px-3 py-2 text-sm text-[#675B75] hover:text-[#7A2E22] ml-auto cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Delete</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => saveEdit(item, true)}
                            className="px-4 py-2 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
                          >
                            Save &amp; confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEdit(item, false)}
                            className="px-3.5 py-2 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] rounded-lg cursor-pointer"
                          >
                            Save draft
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-2 text-sm text-[#675B75] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
