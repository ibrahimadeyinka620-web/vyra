import type { ReactNode } from 'react';
import {
  Bookmark,
  Home,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  User,
} from 'lucide-react';
import type { ScreenId } from '../lib/types.ts';

interface LayoutShellProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  pendingReviewCount: number;
  children: ReactNode;
}

const STYLE_STEPS: Array<{ id: ScreenId; label: string }> = [
  { id: 'occasion', label: 'Occasion' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'recommendations', label: 'Outfits' },
  { id: 'tryon', label: 'Try-On' },
  { id: 'refine', label: 'Refine' },
];

export function LayoutShell({
  activeScreen,
  onNavigate,
  pendingReviewCount,
  children,
}: LayoutShellProps) {
  const isStyleFlow = STYLE_STEPS.some((s) => s.id === activeScreen);

  const navLinks: Array<{ id: ScreenId; label: string; active: boolean }> = [
    { id: 'wardrobe', label: 'Wardrobe', active: activeScreen === 'wardrobe' },
    {
      id: 'review',
      label: pendingReviewCount > 0 ? `Review (${pendingReviewCount})` : 'Review',
      active: activeScreen === 'review',
    },
    { id: 'occasion', label: 'Style Studio', active: isStyleFlow },
    { id: 'saved', label: 'Saved', active: activeScreen === 'saved' },
    { id: 'profile', label: 'Profile', active: activeScreen === 'profile' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#21192A]">
      {/* Top Bar Contract: 3 clean zones on desktop, compact 52px on mobile */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E6DFEC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[52px] md:h-[68px] flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-2xl md:text-[28px] font-semibold tracking-[0.14em] text-[#3D1C5E] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
          >
            VYRA
          </button>

          {/* Zone 2: 5 concise single-line desktop links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#675B75]"
          >
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                aria-current={link.active ? 'page' : undefined}
                onClick={() => onNavigate(link.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  link.active
                    ? 'text-[#3D1C5E]'
                    : 'hover:text-[#21192A]'
                }`}
              >
                {link.label}
                {link.active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#3D1C5E]" />
                )}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('occasion')}
              className="hidden md:inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Style Me
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label="Open profile"
              className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] text-[#3D1C5E] cursor-pointer"
            >
              <User className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      {/* Styling Workflow Sub-navigation */}
      {isStyleFlow && (
        <div className="bg-[#FFFFFF] border-b border-[#E6DFEC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-auto">
            <nav
              aria-label="Styling steps"
              className="flex items-center gap-1 py-2 min-w-max"
            >
              {STYLE_STEPS.map((step, index) => {
                const isActive = activeScreen === step.id;
                return (
                  <div key={step.id} className="flex items-center">
                    <button
                      type="button"
                      aria-current={isActive ? 'step' : undefined}
                      onClick={() => onNavigate(step.id)}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        isActive
                          ? 'bg-[#EAE1F4] text-[#3D1C5E]'
                          : 'text-[#675B75] hover:text-[#21192A] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      0{index + 1}. {step.label}
                    </button>
                    {index < STYLE_STEPS.length - 1 && (
                      <span className="mx-1 text-[#CBBCD9] select-none" aria-hidden="true">
                        /
                      </span>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-24 md:pb-16">
        {children}
      </main>

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-[#E6DFEC] bg-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#675B75]">
          <div className="flex items-center gap-3">
            <span className="font-display text-base font-semibold tracking-[0.14em] text-[#3D1C5E]">
              VYRA
            </span>
            <span aria-hidden="true">·</span>
            <span>Wear Your Expression.</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Saved privately on this device</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="hover:text-[#3D1C5E] underline-offset-4 hover:underline cursor-pointer"
            >
              Privacy &amp; Data Controls
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar: 60px + 52px header = 112px (13.2% of 844px viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#E6DFEC] grid grid-cols-5 items-center"
      >
        {[
          { id: 'home' as ScreenId, label: 'Home', icon: Home, active: activeScreen === 'home' },
          { id: 'wardrobe' as ScreenId, label: 'Wardrobe', icon: Shirt, active: activeScreen === 'wardrobe' || activeScreen === 'review' },
          { id: 'occasion' as ScreenId, label: 'Style Me', icon: Sparkles, active: activeScreen === 'occasion' || activeScreen === 'preferences' || activeScreen === 'recommendations' },
          { id: 'tryon' as ScreenId, label: 'Try-On', icon: SlidersHorizontal, active: activeScreen === 'tryon' || activeScreen === 'refine' },
          { id: 'saved' as ScreenId, label: 'Saved', icon: Bookmark, active: activeScreen === 'saved' },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={tab.active ? 'page' : undefined}
              onClick={() => onNavigate(tab.id)}
              className={`flex flex-col items-center justify-center min-h-[48px] transition-colors cursor-pointer ${
                tab.active ? 'text-[#3D1C5E]' : 'text-[#675B75]'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" strokeWidth={tab.active ? 2.1 : 1.6} />
              <span className="text-[10px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
