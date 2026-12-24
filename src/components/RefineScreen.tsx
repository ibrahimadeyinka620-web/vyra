import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Check, Loader2, Sparkles } from 'lucide-react';
import type {
  Occasion,
  OutfitRecommendation,
  ScreenId,
  StylePreferences,
  WardrobeItem,
} from '../lib/types.ts';
import {
  buildWardrobeFallbackOutfits,
  filterConfirmedOutfitItems,
  getConfirmedWardrobe,
} from '../lib/stylistRules.ts';
import { GarmentImage } from './GarmentImage.tsx';

interface RefineScreenProps {
  wardrobe: WardrobeItem[];
  activeOccasion: Occasion;
  preferences: StylePreferences;
  currentOutfit: OutfitRecommendation | null;
  onApplyRefinedOutfit: (outfit: OutfitRecommendation) => void;
  onSaveOutfit: (outfit: OutfitRecommendation) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

const QUICK_INSTRUCTIONS = [
  'Make it more elegant',
  'Try a different shirt',
  'Use black instead of purple',
  'Make it more casual',
  'I want something more modest',
  'Give me a more confident look',
];

export function RefineScreen({
  wardrobe,
  activeOccasion,
  preferences,
  currentOutfit,
  onApplyRefinedOutfit,
  onSaveOutfit,
  onNavigate,
}: RefineScreenProps) {
  const confirmed = getConfirmedWardrobe(wardrobe);
  const [prompt, setPrompt] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [history, setHistory] = useState<Array<{ instruction: string; summary: string }>>([]);
  const [refinedResults, setRefinedResults] = useState<OutfitRecommendation[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<number | null>(null);

  async function handleSave(outfit: OutfitRecommendation) {
    await onSaveOutfit(outfit);
    setSavedNoticeId(outfit.id);
    window.setTimeout(() => setSavedNoticeId((prev) => (prev === outfit.id ? null : prev)), 2500);
  }

  const displayedOutfits =
    refinedResults.length > 0 ? refinedResults : currentOutfit ? [currentOutfit] : [];

  async function runRefinement(instructionText: string) {
    const clean = instructionText.trim();
    if (!clean || confirmed.length === 0) return;
    setIsRefining(true);
    setNotice(null);

    try {
      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wardrobe: confirmed,
          occasion: activeOccasion,
          preferences,
          refinementPrompt: clean,
          currentOutfitIds: currentOutfit?.itemIds ?? [],
        }),
      });
      const data = (await res.json()) as {
        outfits?: OutfitRecommendation[];
        summary?: string;
        error?: string;
      };

      if (!res.ok || !data.outfits || data.outfits.length === 0) {
        const fallback = buildWardrobeFallbackOutfits(
          confirmed,
          activeOccasion.type,
          preferences,
          clean,
        );
        setRefinedResults(fallback);
        setHistory((prev) => [
          { instruction: clean, summary: 'Updated pairings locally from your confirmed wardrobe.' },
          ...prev,
        ]);
        setNotice(data.error ? `Applied local refinement while AI styling is unavailable.` : null);
      } else {
        setRefinedResults(data.outfits.map((o) => ({ ...o, source: o.source ?? 'gemini' })));
        setHistory((prev) => [
          { instruction: clean, summary: data.summary || 'Gemini AI adjusted recommendations to match your request.' },
          ...prev,
        ]);
      }
      setPrompt('');
    } catch {
      const fallback = buildWardrobeFallbackOutfits(
        confirmed,
        activeOccasion.type,
        preferences,
        clean,
      );
      setRefinedResults(fallback);
      setHistory((prev) => [
        { instruction: clean, summary: 'Applied wardrobe-based refinement.' },
        ...prev,
      ]);
      setPrompt('');
    } finally {
      setIsRefining(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runRefinement(prompt);
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => onNavigate('recommendations')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#675B75] hover:text-[#3D1C5E] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Outfits</span>
        </button>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
          Outfit Refinement
        </h1>
        <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[60ch]">
          Tell VYRA how you want to adjust the look in plain language. Every revision draws strictly from your confirmed wardrobe.
        </p>
      </div>

      {/* Refinement Input */}
      <form onSubmit={handleSubmit} className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-5">
        <div className="flex flex-wrap gap-2">
          {QUICK_INSTRUCTIONS.map((text) => (
            <button
              key={text}
              type="button"
              disabled={isRefining}
              onClick={() => runRefinement(text)}
              className="px-3.5 py-2 text-xs sm:text-sm text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {text}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Swap the blazer for something softer and more modest"
            aria-label="Outfit refinement instruction"
            className="flex-1 px-4 py-3 text-sm rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] text-[#21192A]"
          />
          <button
            type="submit"
            disabled={isRefining || !prompt.trim()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {isRefining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isRefining ? 'Refining...' : 'Refine outfit'}</span>
          </button>
        </div>

        {notice && <p role="status" className="text-xs text-[#675B75]">{notice}</p>}
      </form>

      {currentOutfit && refinedResults.length === 0 && (
        <p className="text-xs text-[#675B75]">
          Starting look: <span className="font-medium text-[#21192A]">{currentOutfit.title}</span>. Choose a quick suggestion or enter your own note above to generate an updated version.
        </p>
      )}

      {/* Updated Outfits */}
      {displayedOutfits.length === 0 ? (
        <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-10 text-center space-y-3">
          <p className="font-display text-2xl text-[#21192A]">Start from an outfit recommendation</p>
          <p className="text-sm text-[#675B75]">
            Type an instruction above or visit Recommendations to pick a starting look.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('recommendations')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] rounded-lg cursor-pointer"
          >
            View Recommendations
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {displayedOutfits.map((outfit) => {
            const items = filterConfirmedOutfitItems(outfit.itemIds, wardrobe);
            return (
              <article
                key={outfit.id}
                className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] overflow-hidden flex flex-col"
              >
                <div
                  className={`grid gap-px bg-[#E6DFEC] h-[230px] sm:h-[260px] ${
                    items.length === 1
                      ? 'grid-cols-1'
                      : items.length === 2
                        ? 'grid-cols-2'
                        : items.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {items.slice(0, 4).map((item) => (
                    <div key={item.id} className="h-full bg-[#F2EEF5] overflow-hidden">
                      <GarmentImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
                <div className="p-6 flex-1 flex flex-col gap-3">
                  <p className="text-xs text-[#675B75]">
                    {outfit.occasionType} · {outfit.expressionTag}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className={outfit.source === 'gemini' ? 'text-[#3D1C5E] font-medium' : 'text-[#675B75]'}>
                      {outfit.source === 'gemini' ? 'Gemini AI' : 'Local pairing'}
                    </span>
                    {outfit.refinementPrompt ? ` · Adjusted: "${outfit.refinementPrompt}"` : ''}
                  </p>
                  <h2 className="font-display text-3xl font-semibold text-[#21192A]">
                    {outfit.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#675B75] flex-1">
                    {outfit.explanation}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[#F0EAF5]">
                    <button
                      type="button"
                      onClick={() => onApplyRefinedOutfit(outfit)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
                    >
                      <span>Regenerate Try-On</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSave(outfit)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
                    >
                      {savedNoticeId === outfit.id ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Bookmark className="w-4 h-4" />
                      )}
                      <span>{savedNoticeId === outfit.id ? 'Saved' : 'Save look'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Refinement Log */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Recent adjustments
          </h2>
          <ul className="divide-y divide-[#F0EAF5] text-sm">
            {history.map((entry, idx) => (
              <li key={idx} className="py-3 space-y-0.5">
                <p className="font-medium text-[#21192A]">&ldquo;{entry.instruction}&rdquo;</p>
                <p className="text-xs text-[#675B75]">{entry.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
