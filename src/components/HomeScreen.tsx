import { ArrowRight, Calendar, Heart, Plus } from 'lucide-react';
import { HERO_ATELIER_IMAGE } from '../lib/demoData.ts';
import type { Occasion, SavedLook, ScreenId, WardrobeItem } from '../lib/types.ts';
import { GarmentImage } from './GarmentImage.tsx';

interface HomeScreenProps {
  displayName: string;
  wardrobe: WardrobeItem[];
  savedLooks: SavedLook[];
  occasions: Occasion[];
  onNavigate: (screen: ScreenId) => void;
  onResetDemo: () => Promise<void>;
  onSelectOccasionForStyling: (occasion: Occasion) => void;
  onTrySavedLook: (look: SavedLook) => void;
}

export function HomeScreen({
  displayName,
  wardrobe,
  savedLooks,
  occasions,
  onNavigate,
  onResetDemo,
  onSelectOccasionForStyling,
  onTrySavedLook,
}: HomeScreenProps) {
  const confirmedItems = wardrobe.filter((i) => i.confirmationStatus === 'confirmed');
  const pendingItems = wardrobe.filter((i) => i.confirmationStatus === 'pending');
  const hasDemoItems = wardrobe.some((i) => i.isDemo);

  return (
    <div className="space-y-14 sm:space-y-20">
      {/* Hero Split — items-stretch for balanced height */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <p className="text-xs sm:text-sm tracking-[0.06em] text-[#675B75]">
            Wear Your Expression.
          </p>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[58px] font-semibold leading-[1.06] tracking-[-0.02em] text-[#21192A] balance-text">
            Curated outfits from the clothes you already own.
          </h1>

          <p className="text-[15px] sm:text-base leading-[1.65] text-[#675B75] max-w-[54ch]">
            {displayName ? `${displayName}, deciding` : 'Deciding'} what to wear shouldn&apos;t mean repeating the same outfits or guessing before you step out. VYRA organizes your closet, styles looks for your exact occasion and taste, and previews real garments on you with Clothsy AI—using only clothes you already own.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('occasion')}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg transition-colors cursor-pointer min-h-[48px]"
            >
              <span>Style Me</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wardrobe')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-medium text-[#3D1C5E] bg-[#FFFFFF] border border-[#E6DFEC] hover:bg-[#F3EEF8] rounded-lg transition-colors cursor-pointer min-h-[48px]"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Add to Wardrobe</span>
            </button>
          </div>
          {hasDemoItems ? (
            <p className="text-xs text-[#675B75]">
              Sample starter capsule loaded · No sign-in required ·{' '}
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="text-[#3D1C5E] underline underline-offset-4 hover:text-[#2B1245] cursor-pointer"
              >
                Manage or reset anytime
              </button>
            </p>
          ) : wardrobe.length === 0 ? (
            <p className="text-xs text-[#675B75]">
              Your wardrobe is currently empty ·{' '}
              <button
                type="button"
                onClick={() => void onResetDemo()}
                className="text-[#3D1C5E] font-medium underline underline-offset-4 hover:text-[#2B1245] cursor-pointer"
              >
                Restore sample capsule
              </button>
            </p>
          ) : null}
        </div>

        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-2xl border border-[#E6DFEC] bg-[#F2EEF5] aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[430px]">
            <GarmentImage
              src={HERO_ATELIER_IMAGE}
              alt="Curated VYRA capsule wardrobe rack featuring a deep plum blazer, ivory silk shirt, charcoal trousers, and champagne satin dress"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Clean 4-column summary strip below hero */}
      <section aria-label="Wardrobe overview" className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E6DFEC]">
        <button
          type="button"
          onClick={() => onNavigate('wardrobe')}
          className="text-left py-6 pr-4 sm:pr-6 border-r border-b lg:border-b-0 border-[#E6DFEC] hover:bg-[#FFFFFF]/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#675B75]">Confirmed pieces</p>
          <p className="font-display text-4xl font-semibold text-[#21192A] mt-1 tabular-nums">
            {confirmedItems.length}
          </p>
          <p className="text-xs text-[#3D1C5E] mt-1.5">Open wardrobe</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('review')}
          className="text-left py-6 pl-4 sm:pl-6 pr-4 sm:pr-6 border-b lg:border-b-0 lg:border-r border-[#E6DFEC] hover:bg-[#FFFFFF]/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#675B75]">Awaiting review</p>
          <p className="font-display text-4xl font-semibold text-[#21192A] mt-1 tabular-nums">
            {pendingItems.length}
          </p>
          <p className="text-xs text-[#3D1C5E] mt-1.5">
            {pendingItems.length > 0 ? 'Review AI detections' : 'All items confirmed'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('occasion')}
          className="text-left py-6 pr-4 sm:pr-6 lg:pl-6 border-r border-[#E6DFEC] hover:bg-[#FFFFFF]/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#675B75]">Upcoming occasions</p>
          <p className="font-display text-4xl font-semibold text-[#21192A] mt-1 tabular-nums">
            {occasions.length}
          </p>
          <p className="text-xs text-[#3D1C5E] mt-1.5">Plan an event</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('saved')}
          className="text-left py-6 pl-4 sm:pl-6 hover:bg-[#FFFFFF]/60 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#675B75]">Saved looks</p>
          <p className="font-display text-4xl font-semibold text-[#21192A] mt-1 tabular-nums">
            {savedLooks.length}
          </p>
          <p className="text-xs text-[#3D1C5E] mt-1.5">Revisit archive</p>
        </button>
      </section>

      {/* Recent Saved Looks */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#21192A]">
              Recent saved looks
            </h2>
            <p className="text-sm text-[#675B75] mt-1">
              Ready-to-wear combinations built from your confirmed closet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('saved')}
            className="text-sm font-medium text-[#3D1C5E] hover:text-[#2B1245] whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all looks
          </button>
        </div>

        {savedLooks.length === 0 ? (
          <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-10 text-center space-y-3">
            <p className="font-display text-2xl text-[#21192A]">No saved looks yet</p>
            <p className="text-sm text-[#675B75] max-w-md mx-auto">
              Start a styling session to generate outfit pairings from your wardrobe and save your favourites here.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('occasion')}
              className="mt-2 inline-flex items-center px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
            >
              Start styling
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {savedLooks.slice(0, 2).map((look) => (
              <article
                key={look.id}
                className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] overflow-hidden flex flex-col"
              >
                <div className="grid grid-cols-2 gap-px bg-[#E6DFEC]">
                  {(look.tryOnResultUrl
                    ? [{ id: 0, name: look.title, imageUrl: look.tryOnResultUrl }]
                    : look.itemSnapshots.slice(0, 2)
                  ).map((snap, idx) => (
                    <div
                      key={`${look.id}-${snap.id}-${idx}`}
                      className={`bg-[#F2EEF5] aspect-[3/4] overflow-hidden ${look.tryOnResultUrl ? 'col-span-2 aspect-[4/3]' : ''}`}
                    >
                      <GarmentImage
                        src={snap.imageUrl}
                        alt={snap.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
                <div className="p-6 flex-1 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#675B75]">
                        <span>{look.occasionType}</span>
                        {look.expressionTag && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{look.expressionTag}</span>
                          </>
                        )}
                        {look.eventDate && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="tabular-nums">{look.eventDate}</span>
                          </>
                        )}
                        {look.isDemo && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>Demo</span>
                          </>
                        )}
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-[#21192A] mt-1">
                        {look.title}
                      </h3>
                    </div>
                    {look.isFavourite && (
                      <Heart
                        className="w-4 h-4 text-[#3D1C5E] fill-[#3D1C5E] shrink-0 mt-1"
                        aria-label="Favourite look"
                      />
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-[#675B75] flex-1">
                    {look.explanation}
                  </p>
                  <div className="flex items-center gap-3 pt-2 border-t border-[#F0EAF5]">
                    <button
                      type="button"
                      onClick={() => onTrySavedLook(look)}
                      className="text-sm font-medium text-[#3D1C5E] hover:text-[#2B1245] cursor-pointer"
                    >
                      Open in Try-On
                    </button>
                    <span className="text-[#E6DFEC]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('saved')}
                      className="text-sm text-[#675B75] hover:text-[#21192A] cursor-pointer"
                    >
                      View details
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Occasions */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#21192A]">
              Upcoming occasions
            </h2>
            <p className="text-sm text-[#675B75] mt-1">
              Select an event to tailor outfits to its venue, dress code, and timing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('occasion')}
            className="text-sm font-medium text-[#3D1C5E] hover:text-[#2B1245] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add occasion
          </button>
        </div>

        <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] divide-y divide-[#E6DFEC]">
          {occasions.length === 0 ? (
            <div className="p-8 text-sm text-[#675B75] text-center">
              No occasions scheduled yet. Add an upcoming dinner, workday, or celebration to begin styling.
            </div>
          ) : (
            occasions.slice(0, 4).map((occasion) => (
              <div
                key={occasion.id}
                className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#675B75]">
                    <span>{occasion.type === 'Other' && occasion.customLabel ? occasion.customLabel : occasion.type}</span>
                    {occasion.dressCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{occasion.dressCode}</span>
                      </>
                    )}
                    {occasion.eventDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5" strokeWidth={1.6} />
                          {occasion.eventDate}
                          {occasion.eventTime ? ` at ${occasion.eventTime}` : ''}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-[#21192A]">
                    {occasion.title}
                  </h3>
                  {occasion.venue && (
                    <p className="text-xs text-[#675B75]">{occasion.venue}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectOccasionForStyling(occasion)}
                  className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                >
                  Style this event
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
