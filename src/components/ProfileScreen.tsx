import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ScreenId,
  StylePreferences,
  UserPhoto,
  UserProfile,
} from '../lib/types.ts';
import { fileToResizedDataUrl } from '../lib/imageUtils.ts';

interface ProfileScreenProps {
  profile: UserProfile;
  preferences: StylePreferences;
  photos: UserPhoto[];
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onUploadPersonPhoto: (label: string, dataUrl: string, consent: boolean) => Promise<UserPhoto>;
  onSetDefaultPhoto: (photoId: number) => Promise<void>;
  onDeletePhoto: (photoId: number) => Promise<void>;
  onDeleteAllData: () => Promise<void>;
  onResetDemo: () => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function ProfileScreen({
  profile,
  preferences,
  photos,
  onUpdateProfile,
  onUploadPersonPhoto,
  onSetDefaultPhoto,
  onDeletePhoto,
  onDeleteAllData,
  onResetDemo,
  onNavigate,
}: ProfileScreenProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [city, setCity] = useState(profile.city);
  const [bio, setBio] = useState(profile.bio);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [demoResetToast, setDemoResetToast] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setCity(profile.city);
    setBio(profile.bio);
  }, [profile.displayName, profile.city, profile.bio]);

  const personPhotos = photos.filter((p) => p.purpose === 'person');

  async function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    await onUpdateProfile({
      displayName: displayName.trim(),
      city: city.trim(),
      bio: bio.trim(),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2400);
  }

  async function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    try {
      const dataUrl = await fileToResizedDataUrl(file, 1200, 0.88);
      await onUploadPersonPhoto(
        file.name.replace(/\.[^.]+$/, '').slice(0, 48) || 'Personal photo',
        dataUrl,
        true,
      );
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to upload that photograph. Please try a JPEG or PNG.');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="space-y-1.5">
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
          Profile &amp; Preferences
        </h1>
        <p className="text-sm sm:text-[15px] text-[#675B75]">
          No sign-in required. Manage your personal details, private photos, styling defaults, and data controls stored directly on this device.
        </p>
      </div>

      {/* Account & Personal Details */}
      <form
        onSubmit={handleProfileSubmit}
        className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Personal details
          </h2>
          <span className="text-xs text-[#675B75]">
            Stored on this device
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-[#21192A]">Display name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
            />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-[#21192A]">City</span>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="London, Lagos, New York..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-[#21192A]">Style bio</span>
          <textarea
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5]"
          />
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
          >
            Save profile
          </button>
          {savedToast && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#3D1C5E]">
              <CheckCircle2 className="w-4 h-4" />
              Saved
            </span>
          )}
        </div>
      </form>

      {/* Style Summary */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Style preferences
          </h2>
          <p className="text-sm text-[#675B75]">
            {preferences.expressions.join(' · ') || 'No expression chosen'} · {preferences.fitPreference} fit · {preferences.coveragePreference} · {preferences.aestheticDirection}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('preferences')}
          className="px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg whitespace-nowrap cursor-pointer self-start sm:self-auto"
        >
          Edit preferences
        </button>
      </section>

      {/* Personal Photo Management */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[#21192A]">
              Private photo management
            </h2>
            <p className="text-xs text-[#675B75]">
              All personal and wardrobe photographs are private by default and used only for your try-on sessions.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer self-start">
            <Upload className="w-4 h-4" />
            <span>Add photo</span>
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={handlePhotoUpload}
              className="sr-only"
            />
          </label>
        </div>

        {photoError && (
          <div role="status" className="flex items-start gap-2 p-3.5 rounded-xl bg-[#FDF4F2] border border-[#EED2CC] text-xs text-[#7A2E22]">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>{photoError}</p>
          </div>
        )}

        {personPhotos.length === 0 ? (
          <p className="text-sm text-[#675B75]">No personal photographs saved yet.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {personPhotos.map((photo) => (
              <div key={photo.id} className="space-y-2">
                <div className="aspect-[3/4] rounded-xl overflow-hidden border border-[#E6DFEC] bg-[#FAF8F5]">
                  <img src={photo.imageUrl} alt={photo.label} className="w-full h-full object-cover" />
                </div>
                <p className="text-xs font-medium text-[#21192A] truncate">{photo.label}</p>
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => onSetDefaultPhoto(photo.id)}
                    className={`cursor-pointer ${photo.isDefault ? 'text-[#3D1C5E] font-semibold' : 'text-[#675B75] hover:text-[#21192A]'}`}
                  >
                    {photo.isDefault ? 'Default' : 'Set default'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePhoto(photo.id)}
                    aria-label={`Delete photo ${photo.label}`}
                    className="text-[#675B75] hover:text-[#7A2E22] cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & Data Controls */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#3D1C5E]" strokeWidth={1.6} />
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Privacy &amp; data controls
          </h2>
        </div>

        <div className="divide-y divide-[#F0EAF5]">
          {[
            {
              label: 'Keep wardrobe and photos private by default',
              desc: 'Saved only in this browser on your device with no sign-in required. Nothing is published publicly.',
              checked: profile.privateByDefault,
              onToggle: () => onUpdateProfile({ privateByDefault: !profile.privateByDefault }),
            },
            {
              label: 'Retain personal photo for outfit refinements',
              desc: 'Off by default for privacy. Turn on to keep your try-on photo saved on this device across reloads.',
              checked: profile.keepPhotosForRefinement,
              onToggle: () => onUpdateProfile({ keepPhotosForRefinement: !profile.keepPhotosForRefinement }),
            },
          ].map((setting) => (
            <label
              key={setting.label}
              className="py-4 flex items-start justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#21192A]">{setting.label}</p>
                <p className="text-xs text-[#675B75]">{setting.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={setting.checked}
                onChange={setting.onToggle}
                className="mt-1 accent-[#3D1C5E] w-4 h-4 shrink-0"
              />
            </label>
          ))}
        </div>

        <div className="pt-4 border-t border-[#E6DFEC] space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {!confirmResetOpen && (
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(true);
                  setConfirmClearOpen(false);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] border border-[#D8C9E8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset demo workspace</span>
              </button>
            )}
            {!confirmClearOpen && (
              <button
                type="button"
                onClick={() => {
                  setConfirmClearOpen(true);
                  setConfirmResetOpen(false);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#7A2E22] bg-[#FDF4F2] border border-[#EED2CC] hover:bg-[#FAE7E3] rounded-lg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete all uploaded images and saved data</span>
              </button>
            )}
            {demoResetToast && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#3D1C5E]" role="status">
                <CheckCircle2 className="w-4 h-4" />
                Sample demo wardrobe restored
              </span>
            )}
          </div>

          {confirmResetOpen && (
            <div className="rounded-xl border border-[#D8C9E8] bg-[#F3EEF8] p-4 space-y-3">
              <p className="text-sm text-[#2B1245]">
                This clears your local changes and personal photos, then restores VYRA&apos;s starter sample wardrobe, occasions, preferences, and example looks.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await onResetDemo();
                    setConfirmResetOpen(false);
                    setDemoResetToast(true);
                    setTimeout(() => setDemoResetToast(false), 3000);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
                >
                  Confirm reset demo
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="px-4 py-2 text-sm text-[#21192A] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {confirmClearOpen && (
            <div className="rounded-xl border border-[#EED2CC] bg-[#FDF4F2] p-4 space-y-3">
              <p className="text-sm text-[#7A2E22]">
                This permanently removes your wardrobe items, uploaded personal photographs, occasions, and saved looks.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteAllData();
                    setConfirmClearOpen(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#7A2E22] rounded-lg cursor-pointer"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="px-4 py-2 text-sm text-[#21192A] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Help & Support */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-3 text-sm text-[#675B75]">
        <h2 className="font-display text-2xl font-semibold text-[#21192A]">
          Help &amp; support
        </h2>
        <p className="leading-relaxed">
          VYRA pairs server-side Gemini image recognition and styling with an integration-ready Clothsy AI virtual try-on proxy. Your API credentials stay strictly on the server and are never exposed in browser code.
        </p>
        <p className="leading-relaxed">
          For shelf photographs, always confirm individual cropped detections in Wardrobe Review before generating outfits or running virtual try-on.
        </p>
      </section>
    </div>
  );
}
