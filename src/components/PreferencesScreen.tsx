import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import {
  AESTHETIC_DIRECTIONS,
  COVERAGE_PREFERENCES,
  FIT_PREFERENCES,
  STYLE_EXPRESSIONS,
  type ScreenId,
  type StyleExpression,
  type StylePreferences,
} from '../lib/types.ts';
import { toggleStyleExpression } from '../lib/stylistRules.ts';

interface PreferencesScreenProps {
  preferences: StylePreferences;
  onSavePreferences: (prefs: StylePreferences) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

const EXPRESSION_COPY: Record<StyleExpression, string> = {
  Elegant: 'Fluid lines, luminous textures, quiet grace.',
  Bold: 'Intentional colour contrast and sharp presence.',
  Modest: 'Thoughtful coverage with refined proportion.',
  Classy: 'Timeless tailoring and understated polish.',
  Confident: 'Structured shoulders and assured silhouettes.',
  Relaxed: 'Breathable drape and effortless calm.',
};

const COLOUR_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Deep plum', hex: '#3D1C5E' },
  { name: 'Black', hex: '#1E1B22' },
  { name: 'Ivory', hex: '#F4EFE6' },
  { name: 'Charcoal', hex: '#434047' },
  { name: 'Champagne', hex: '#DFC9A8' },
  { name: 'Navy', hex: '#233252' },
  { name: 'Lavender', hex: '#BFA7DC' },
  { name: 'Camel', hex: '#B48862' },
  { name: 'Burgundy', hex: '#662436' },
  { name: 'Olive', hex: '#5D6342' },
];

export function PreferencesScreen({
  preferences,
  onSavePreferences,
  onNavigate,
}: PreferencesScreenProps) {
  const [expressions, setExpressions] = useState<StyleExpression[]>(preferences.expressions);
  const [favouriteColours, setFavouriteColours] = useState<string[]>(preferences.favouriteColours);
  const [fitPreference, setFitPreference] = useState(preferences.fitPreference);
  const [coveragePreference, setCoveragePreference] = useState(preferences.coveragePreference);
  const [aestheticDirection, setAestheticDirection] = useState(preferences.aestheticDirection);
  const [personalInstructions, setPersonalInstructions] = useState(preferences.personalInstructions);
  const [limitNotice, setLimitNotice] = useState(false);

  useEffect(() => {
    setExpressions(preferences.expressions);
    setFavouriteColours(preferences.favouriteColours);
    setFitPreference(preferences.fitPreference);
    setCoveragePreference(preferences.coveragePreference);
    setAestheticDirection(preferences.aestheticDirection);
    setPersonalInstructions(preferences.personalInstructions);
  }, [preferences]);

  function handleExpressionClick(expr: StyleExpression) {
    const result = toggleStyleExpression(expressions, expr, 2);
    setExpressions(result.next);
    setLimitNotice(result.limitReached);
  }

  function handleColourToggle(colour: string) {
    setFavouriteColours((prev) =>
      prev.includes(colour) ? prev.filter((c) => c !== colour) : [...prev, colour],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSavePreferences({
      expressions,
      favouriteColours,
      fitPreference,
      coveragePreference,
      aestheticDirection,
      personalInstructions: personalInstructions.trim(),
    });
    onNavigate('recommendations');
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-4xl">
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => onNavigate('occasion')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#675B75] hover:text-[#3D1C5E] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Occasion</span>
        </button>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
          Style Preferences
        </h1>
        <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[60ch]">
          Select up to two expressions to guide VYRA&apos;s styling decisions, along with your preferred palette, fit, and coverage.
        </p>
      </div>

      {/* Expression Selection (Max 2) */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Preferred style expressions
          </h2>
          <span className="text-xs text-[#675B75] tabular-nums">
            {expressions.length} of 2 selected
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {STYLE_EXPRESSIONS.map((expr) => {
            const active = expressions.includes(expr);
            return (
              <button
                key={expr}
                type="button"
                onClick={() => handleExpressionClick(expr)}
                className={`p-4 text-left rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EAE1F4] border-[#3D1C5E] text-[#2B1245]'
                    : 'bg-[#FAF8F5] border-[#E6DFEC] text-[#21192A] hover:bg-[#F3EEF8]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{expr}</span>
                  {active && <Check className="w-4 h-4 text-[#3D1C5E]" />}
                </div>
                <p className="text-xs text-[#675B75] mt-1 leading-snug">
                  {EXPRESSION_COPY[expr]}
                </p>
              </button>
            );
          })}
        </div>

        {limitNotice && (
          <p className="text-xs text-[#8A4B16]" role="status">
            You can select up to two expressions. Deselect one first to choose another.
          </p>
        )}
      </section>

      {/* Favourite colours */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Favourite colours
          </h2>
          <p className="text-xs text-[#675B75]">
            Choose tones you feel most confident wearing; VYRA favours matching pieces already in your wardrobe.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {COLOUR_SWATCHES.map((swatch) => {
            const active = favouriteColours.includes(swatch.name);
            return (
              <button
                key={swatch.name}
                type="button"
                aria-pressed={active}
                onClick={() => handleColourToggle(swatch.name)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3D1C5E] border-[#3D1C5E] text-white'
                    : 'bg-[#FAF8F5] border-[#E6DFEC] text-[#21192A] hover:bg-[#F3EEF8]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                    active ? 'border-white/70 ring-1 ring-white/25' : 'border-black/15'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
                <span>{swatch.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Fit, coverage, aesthetic direction */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-[#21192A]">Clothing fit</p>
            <div className="space-y-1.5">
              {FIT_PREFERENCES.map((fit) => (
                <button
                  key={fit}
                  type="button"
                  onClick={() => setFitPreference(fit)}
                  className={`w-full px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                    fitPreference === fit
                      ? 'bg-[#EAE1F4] border-[#3D1C5E] text-[#2B1245] font-medium'
                      : 'bg-[#FAF8F5] border-[#E6DFEC] text-[#21192A]'
                  }`}
                >
                  {fit}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-[#21192A]">Coverage preference</p>
            <div className="space-y-1.5">
              {COVERAGE_PREFERENCES.map((cov) => (
                <button
                  key={cov}
                  type="button"
                  onClick={() => setCoveragePreference(cov)}
                  className={`w-full px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                    coveragePreference === cov
                      ? 'bg-[#EAE1F4] border-[#3D1C5E] text-[#2B1245] font-medium'
                      : 'bg-[#FAF8F5] border-[#E6DFEC] text-[#21192A]'
                  }`}
                >
                  {cov}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-[#21192A]">Classic or trendy</p>
            <div className="space-y-1.5">
              {AESTHETIC_DIRECTIONS.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setAestheticDirection(dir)}
                  className={`w-full px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors cursor-pointer ${
                    aestheticDirection === dir
                      ? 'bg-[#EAE1F4] border-[#3D1C5E] text-[#2B1245] font-medium'
                      : 'bg-[#FAF8F5] border-[#E6DFEC] text-[#21192A]'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="block space-y-1.5 text-sm pt-2">
          <span className="font-semibold text-[#21192A]">Personal style instructions</span>
          <textarea
            rows={3}
            value={personalInstructions}
            onChange={(e) => setPersonalInstructions(e.target.value)}
            placeholder="Share anything else VYRA should know — fabrics you love, pieces you avoid, or styling habits."
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('occasion')}
            className="text-sm text-[#675B75] hover:text-[#3D1C5E] cursor-pointer"
          >
            Back to Occasion
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-7 py-3 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg transition-colors cursor-pointer"
          >
            <span>Generate Outfit Recommendations</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </form>
  );
}
