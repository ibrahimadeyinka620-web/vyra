import { useState } from 'react';
import { Calendar, Heart, Trash2 } from 'lucide-react';
import {
  OCCASION_TYPES,
  type SavedLook,
  type ScreenId,
} from '../lib/types.ts';
import { GarmentImage } from './GarmentImage.tsx';

interface SavedLooksScreenProps {
  savedLooks: SavedLook[];
  onToggleFavourite: (look: SavedLook) => Promise<void>;
  onUpdateEventDate: (lookId: number, eventDate: string) => Promise<void>;
  onDeleteLook: (lookId: number) => Promise<void>;
  onTryAgain: (look: SavedLook) => void;
  onNavigate: (screen: ScreenId) => void;
}

export function SavedLooksScreen({
  savedLooks,
  onToggleFavourite,
  onUpdateEventDate,
  onDeleteLook,
  onTryAgain,
  onNavigate,
}: SavedLooksScreenProps) {
  const [filter, setFilter] = useState<'All' | 'Favourites' | string>('All');
  const [editingDateId, setEditingDateId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const filtered = savedLooks.filter((look) => {
    if (filter === 'All') return true;
    if (filter === 'Favourites') return look.isFavourite;
    return look.occasionType === filter;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
            Saved Looks
          </h1>
          <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[60ch]">
            Your private lookbook. Revisit favourite outfits, attach upcoming event dates, and send any saved look back to Virtual Try-On.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('occasion')}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          Create a new look
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(['All', 'Favourites', ...OCCASION_TYPES] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab
                ? 'bg-[#3D1C5E] text-white'
                : 'bg-[#FFFFFF] border border-[#E6DFEC] text-[#675B75] hover:text-[#21192A]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-12 text-center space-y-4">
          <p className="font-display text-3xl text-[#21192A]">
            {savedLooks.length === 0 ? 'Your lookbook is empty' : 'No looks match this filter'}
          </p>
          <p className="text-sm text-[#675B75] max-w-md mx-auto">
            {savedLooks.length === 0
              ? 'Save outfits from Recommendations, Refinement, or Virtual Try-On to build your personal archive.'
              : `You have ${savedLooks.length} saved look${savedLooks.length === 1 ? '' : 's'} in other categories.`}
          </p>
          {savedLooks.length === 0 ? (
            <button
              type="button"
              onClick={() => onNavigate('occasion')}
              className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
            >
              Start styling
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFilter('All')}
              className="inline-flex items-center px-4 py-2 text-xs font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
            >
              Show all looks
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {filtered.map((look) => (
            <article
              key={look.id}
              className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] overflow-hidden flex flex-col"
            >
              {look.tryOnResultUrl ? (
                <div className="h-[240px] sm:h-[280px] bg-[#F2EEF5] overflow-hidden">
                  <GarmentImage
                    src={look.tryOnResultUrl}
                    alt={look.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className={`grid gap-px bg-[#E6DFEC] h-[240px] sm:h-[280px] ${
                    look.itemSnapshots.length === 1
                      ? 'grid-cols-1'
                      : look.itemSnapshots.length === 2
                        ? 'grid-cols-2'
                        : look.itemSnapshots.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {look.itemSnapshots.slice(0, 4).map((snap, i) => (
                    <div key={`${look.id}-${snap.id}-${i}`} className="h-full bg-[#F2EEF5] overflow-hidden">
                      <GarmentImage
                        src={snap.imageUrl}
                        alt={snap.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="p-6 flex-1 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#675B75]">
                      <span>{look.occasionType}</span>
                      {look.expressionTag && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{look.expressionTag}</span>
                        </>
                      )}
                      {look.tryOnResultUrl && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-[#3D1C5E] font-medium">AI try-on preview</span>
                        </>
                      )}
                      {look.isDemo && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>Demo</span>
                        </>
                      )}
                    </p>
                    <h2 className="font-display text-3xl font-semibold text-[#21192A]">
                      {look.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFavourite(look)}
                    aria-label={look.isFavourite ? `Unfavourite ${look.title}` : `Favourite ${look.title}`}
                    className="p-2 rounded-lg hover:bg-[#F3EEF8] text-[#3D1C5E] cursor-pointer"
                  >
                    <Heart
                      className={`w-5 h-5 ${look.isFavourite ? 'fill-[#3D1C5E]' : ''}`}
                      strokeWidth={1.75}
                    />
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-[#675B75]">
                  {look.explanation}
                </p>

                <div className="space-y-1 text-xs text-[#675B75]">
                  {look.itemSnapshots.map((s, idx) => (
                    <span key={`${s.id}-${idx}`}>
                      {idx > 0 ? ' · ' : ''}
                      {s.name}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F0EAF5] mt-auto">
                  {editingDateId === look.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={look.eventDate}
                        onChange={(e) => {
                          onUpdateEventDate(look.id, e.target.value);
                          setEditingDateId(null);
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] tabular-nums"
                      />
                      {look.eventDate && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateEventDate(look.id, '');
                            setEditingDateId(null);
                          }}
                          className="text-xs text-[#675B75] hover:text-[#7A2E22] cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingDateId(null)}
                        className="text-xs text-[#675B75] hover:text-[#21192A] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingDateId(look.id)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#675B75] hover:text-[#3D1C5E] cursor-pointer tabular-nums"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{look.eventDate ? look.eventDate : 'Attach event date'}</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    {confirmDeleteId === look.id ? (
                      <>
                        <span className="text-xs text-[#7A2E22] font-medium">Delete?</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteLook(look.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#7A2E22] rounded-lg cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#675B75] hover:text-[#21192A] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onTryAgain(look)}
                          className="px-3.5 py-2 text-xs font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
                        >
                          Try again
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(look.id)}
                          aria-label={`Delete saved look ${look.title}`}
                          className="p-2 text-[#675B75] hover:text-[#7A2E22] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
