import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Calendar, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import {
  OCCASION_TYPES,
  type Occasion,
  type OccasionType,
  type ScreenId,
} from '../lib/types.ts';

interface OccasionScreenProps {
  activeOccasion: Occasion;
  occasions: Occasion[];
  onSetActiveOccasion: (occasion: Occasion) => void;
  onSaveOccasion: (occasion: Omit<Occasion, 'id'>) => Promise<Occasion>;
  onDeleteOccasion: (occasionId: number) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

const OCCASION_NOTES: Record<OccasionType, string> = {
  Party: 'Evening celebration, birthday, or social gathering.',
  Wedding: 'Ceremony, courtyard reception, or formal toast.',
  Date: 'Dinner, gallery opening, or relaxed evening out.',
  Work: 'Client meetings, presentations, or studio workday.',
  School: 'Lectures, study sessions, or campus events.',
  Casual: 'Weekend errands, coffee, or effortless daytime wear.',
  Other: 'Define a custom occasion in your own words.',
};

export function OccasionScreen({
  activeOccasion,
  occasions,
  onSetActiveOccasion,
  onSaveOccasion,
  onDeleteOccasion,
  onNavigate,
}: OccasionScreenProps) {
  const [type, setType] = useState<OccasionType>(activeOccasion.type);
  const [customLabel, setCustomLabel] = useState(activeOccasion.customLabel);
  const [title, setTitle] = useState(activeOccasion.title);
  const [eventDate, setEventDate] = useState(activeOccasion.eventDate);
  const [eventTime, setEventTime] = useState(activeOccasion.eventTime);
  const [venue, setVenue] = useState(activeOccasion.venue);
  const [dressCode, setDressCode] = useState(activeOccasion.dressCode);
  const [weatherNote, setWeatherNote] = useState(activeOccasion.weatherNote);
  const [notes, setNotes] = useState(activeOccasion.notes);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    setType(activeOccasion.type);
    setCustomLabel(activeOccasion.customLabel);
    setTitle(activeOccasion.title);
    setEventDate(activeOccasion.eventDate);
    setEventTime(activeOccasion.eventTime);
    setVenue(activeOccasion.venue);
    setDressCode(activeOccasion.dressCode);
    setWeatherNote(activeOccasion.weatherNote);
    setNotes(activeOccasion.notes);
  }, [
    activeOccasion.id,
    activeOccasion.type,
    activeOccasion.customLabel,
    activeOccasion.title,
    activeOccasion.eventDate,
    activeOccasion.eventTime,
    activeOccasion.venue,
    activeOccasion.dressCode,
    activeOccasion.weatherNote,
    activeOccasion.notes,
  ]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const resolvedTitle = title.trim() || `${type === 'Other' && customLabel.trim() ? customLabel.trim() : type} look`;
    const candidate = {
      type,
      customLabel: type === 'Other' ? customLabel.trim() : '',
      title: resolvedTitle,
      eventDate,
      eventTime,
      venue: venue.trim(),
      dressCode: dressCode.trim(),
      weatherNote: weatherNote.trim(),
      notes: notes.trim(),
    };

    const existingMatch = occasions.find(
      (occ) =>
        occ.type === candidate.type &&
        occ.customLabel === candidate.customLabel &&
        occ.title === candidate.title &&
        occ.eventDate === candidate.eventDate &&
        occ.eventTime === candidate.eventTime &&
        occ.venue === candidate.venue &&
        occ.dressCode === candidate.dressCode &&
        occ.weatherNote === candidate.weatherNote &&
        occ.notes === candidate.notes,
    );

    if (existingMatch) {
      onSetActiveOccasion(existingMatch);
    } else {
      const created = await onSaveOccasion(candidate);
      onSetActiveOccasion(created);
    }
    onNavigate('preferences');
  }

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => onNavigate('wardrobe')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#675B75] hover:text-[#3D1C5E] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Wardrobe</span>
        </button>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
          Occasion Setup
        </h1>
        <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[60ch]">
          Tell VYRA where you are headed so every recommendation fits the setting, dress code, and time of day.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[#21192A]">
              Choose an occasion
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {OCCASION_TYPES.map((occ) => {
                const selected = type === occ;
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setType(occ)}
                    className={`p-4 text-left rounded-xl border transition-colors cursor-pointer ${
                      occ === 'Other' ? 'col-span-2 sm:col-span-3' : ''
                    } ${
                      selected
                        ? 'bg-[#EAE1F4] border-[#3D1C5E] text-[#2B1245]'
                        : 'bg-[#FAF8F5] border-[#E6DFEC] text-[#21192A] hover:bg-[#F3EEF8]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{occ}</p>
                    <p className="text-xs text-[#675B75] mt-1 leading-snug">
                      {OCCASION_NOTES[occ]}
                    </p>
                  </button>
                );
              })}
            </div>

            {type === 'Other' && (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-[#21192A]">Custom occasion name</span>
                <input
                  type="text"
                  required
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Book launch, graduation dinner, family portrait..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                />
              </label>
            )}
          </div>

          <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
            <button
              type="button"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((prev) => !prev)}
              className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
            >
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#21192A]">
                  Optional event details
                </h2>
                <p className="text-xs text-[#675B75] mt-0.5">
                  {title || dressCode || venue || eventDate
                    ? [title, dressCode, venue, eventDate].filter(Boolean).join(' · ')
                    : 'Add dress code, venue, date, or weather notes for sharper pairings.'}
                </p>
              </div>
              {showDetails ? (
                <ChevronUp className="w-5 h-5 text-[#675B75] shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#675B75] shrink-0" />
              )}
            </button>

            {showDetails && (
              <div className="space-y-4 pt-2 border-t border-[#F0EAF5]">
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-[#21192A]">Event title</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Saturday evening gallery dinner"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-[#21192A]">Dress code</span>
                    <input
                      type="text"
                      value={dressCode}
                      onChange={(e) => setDressCode(e.target.value)}
                      placeholder="Smart tailored, black tie optional..."
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-[#21192A]">Venue</span>
                    <input
                      type="text"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="Rooftop lounge, studio office..."
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-[#21192A]">Date</span>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] tabular-nums"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-[#21192A]">Time</span>
                    <input
                      type="time"
                      value={eventTime}
                      onChange={(e) => setEventTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] tabular-nums"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-[#21192A]">Weather or setting note</span>
                  <input
                    type="text"
                    value={weatherNote}
                    onChange={(e) => setWeatherNote(e.target.value)}
                    placeholder="Cool evening breeze, air-conditioned venue, light rain..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                  />
                </label>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-[#21192A]">Extra context</span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Will be walking outdoors for 15 minutes, prefer comfortable layers."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
                  />
                </label>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-7 py-3 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg transition-colors cursor-pointer"
              >
                <span>Continue to Style Preferences</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Saved occasions sidebar */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#21192A]">
              Saved occasions
            </h2>
            {occasions.length === 0 ? (
              <p className="text-sm text-[#675B75]">
                Occasions you set up will appear here for easy reuse.
              </p>
            ) : (
              <div className="divide-y divide-[#F0EAF5]">
                {occasions.map((occ) => {
                  const isActive = occ.id === activeOccasion.id;
                  return (
                    <div
                      key={occ.id}
                      className={`py-3.5 px-3 -mx-3 rounded-xl flex items-start justify-between gap-3 transition-colors ${
                        isActive ? 'bg-[#F3EEF8]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSetActiveOccasion(occ);
                          setType(occ.type);
                          setCustomLabel(occ.customLabel);
                          setTitle(occ.title);
                          setEventDate(occ.eventDate);
                          setEventTime(occ.eventTime);
                          setVenue(occ.venue);
                          setDressCode(occ.dressCode);
                          setWeatherNote(occ.weatherNote);
                          setNotes(occ.notes);
                        }}
                        className="text-left space-y-1 cursor-pointer flex-1"
                      >
                        <p className="text-xs text-[#675B75]">
                          <span>{occ.type === 'Other' && occ.customLabel ? occ.customLabel : occ.type}</span>
                          {isActive && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="text-[#3D1C5E] font-medium">Selected</span>
                            </>
                          )}
                          {occ.eventDate && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3 h-3" />
                                {occ.eventDate}
                              </span>
                            </>
                          )}
                        </p>
                        <p className="text-sm font-semibold text-[#21192A]">{occ.title}</p>
                        {occ.dressCode && (
                          <p className="text-xs text-[#675B75]">{occ.dressCode}</p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteOccasion(occ.id)}
                        aria-label={`Delete occasion ${occ.title}`}
                        className="p-2 text-[#675B75] hover:text-[#7A2E22] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </form>
    </div>
  );
}
