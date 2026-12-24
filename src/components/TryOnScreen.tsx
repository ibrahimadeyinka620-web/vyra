import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  OutfitRecommendation,
  ScreenId,
  UserPhoto,
  WardrobeItem,
} from '../lib/types.ts';
import {
  buildClothzyGarmentTitle,
  CLOTHZY_SUPPORTED_CATEGORIES,
  filterConfirmedOutfitItems,
  getConfirmedWardrobe,
  validateClothzyTryOnRequest,
} from '../lib/stylistRules.ts';
import { fileToResizedDataUrl } from '../lib/imageUtils.ts';
import { GarmentImage } from './GarmentImage.tsx';

interface TryOnScreenProps {
  wardrobe: WardrobeItem[];
  photos: UserPhoto[];
  selectedOutfit: OutfitRecommendation | null;
  clothzyConfigured: boolean | null;
  keepPhotosForRefinement: boolean;
  onUploadPersonPhoto: (label: string, dataUrl: string, consent: boolean) => Promise<UserPhoto>;
  onSaveTryOnLook: (outfit: OutfitRecommendation | null, garment: WardrobeItem, tryOnResultUrl: string) => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function TryOnScreen({
  wardrobe,
  photos,
  selectedOutfit,
  clothzyConfigured,
  keepPhotosForRefinement,
  onUploadPersonPhoto,
  onSaveTryOnLook,
  onNavigate,
}: TryOnScreenProps) {
  const confirmedWardrobe = useMemo(() => getConfirmedWardrobe(wardrobe), [wardrobe]);
  const personPhotos = useMemo(() => photos.filter((p) => p.purpose === 'person'), [photos]);

  const outfitItems = useMemo(() => {
    if (!selectedOutfit) return [];
    return filterConfirmedOutfitItems(selectedOutfit.itemIds, wardrobe);
  }, [selectedOutfit, wardrobe]);

  const [selectedPersonPhotoId, setSelectedPersonPhotoId] = useState<number | null>(
    personPhotos.find((p) => p.isDefault)?.id ?? personPhotos[0]?.id ?? null,
  );
  const [ephemeralPersonDataUrl, setEphemeralPersonDataUrl] = useState('');
  const [garmentScope, setGarmentScope] = useState<'outfit' | 'all'>(
    outfitItems.length > 0 ? 'outfit' : 'all',
  );
  const [selectedGarmentId, setSelectedGarmentId] = useState<number | null>(() => {
    const apparelFromOutfit = outfitItems.find((i) => {
      const support = CLOTHZY_SUPPORTED_CATEGORIES.find((c) => c.category === i.category);
      return support && support.clothzySupport !== 'not_directly_supported';
    });
    return apparelFromOutfit?.id ?? confirmedWardrobe[0]?.id ?? null;
  });
  const [consentGiven, setConsentGiven] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [resultImageUrl, setResultImageUrl] = useState('');
  const [lastJobId, setLastJobId] = useState<string | null>(null);
  const [tryOnError, setTryOnError] = useState<{
    code?: string;
    message: string;
    canResumePoll?: boolean;
    endpointContract?: { uploadEndpoint: string; tryOnEndpoint: string; pollEndpoint?: string };
  } | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  const selectedPersonPhoto =
    personPhotos.find((p) => p.id === selectedPersonPhotoId) ?? null;
  const activePersonUrl = selectedPersonPhoto?.imageUrl || ephemeralPersonDataUrl;
  const selectedGarment =
    confirmedWardrobe.find((i) => i.id === selectedGarmentId) ?? null;

  const validation = validateClothzyTryOnRequest({
    personImageUrl: activePersonUrl,
    garment: selectedGarment,
    consentGiven,
    isShelfImage: false,
  });

  async function handlePersonUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setTryOnError(null);
    try {
      const dataUrl = await fileToResizedDataUrl(file, 1200, 0.88);
      if (keepPhotosForRefinement) {
        const created = await onUploadPersonPhoto(
          file.name.replace(/\.[^.]+$/, '').slice(0, 48) || 'Personal photo',
          dataUrl,
          true,
        );
        setSelectedPersonPhotoId(created.id);
        setEphemeralPersonDataUrl('');
      } else {
        setSelectedPersonPhotoId(null);
        setEphemeralPersonDataUrl(dataUrl);
      }
    } catch (err) {
      setTryOnError({
        message: err instanceof Error ? err.message : 'Unable to read the selected personal photograph.',
      });
    } finally {
      e.target.value = '';
    }
  }

  function stopPolling() {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }

  async function pollForResult(jobId: string, attempt = 0) {
    const MAX_ATTEMPTS = 32; // ~80 seconds at 2.5s intervals
    if (attempt >= MAX_ATTEMPTS) {
      setIsSubmitting(false);
      setProgressStage('');
      setTryOnError({
        code: 'POLL_TIMEOUT',
        canResumePoll: true,
        message: 'Try-on generation is taking longer than expected. Check the status again before starting a new request.',
      });
      return;
    }

    try {
      const res = await fetch(`/api/tryon/${encodeURIComponent(jobId)}`);
      const data = (await res.json()) as {
        ok?: boolean;
        tryOnStatus?: string;
        resultImageUrl?: string;
        code?: string;
        error?: string;
      };

      if (!res.ok || data.tryOnStatus === 'failed') {
        setIsSubmitting(false);
        setProgressStage('');
        setLastJobId(null);
        setTryOnError({
          code: data.code,
          message:
            data.error ||
            'Clothsy AI could not complete this try-on. Credits for failed try-ons are refunded automatically.',
        });
        return;
      }

      if (data.tryOnStatus === 'success' && data.resultImageUrl) {
        setResultImageUrl(data.resultImageUrl);
        setLastJobId(null);
        setIsSubmitting(false);
        setProgressStage('');
        return;
      }

      setProgressStage(`Generating try-on with Clothsy AI (${Math.round((attempt + 1) * 2.5)}s elapsed)...`);
      pollTimerRef.current = window.setTimeout(() => {
        void pollForResult(jobId, attempt + 1);
      }, 2500);
    } catch {
      setIsSubmitting(false);
      setProgressStage('');
      setTryOnError({
        canResumePoll: true,
        message: 'Lost connection while waiting for the try-on result. You can check status again or retry.',
      });
    }
  }

  function handleResumePolling() {
    if (!lastJobId) return;
    stopPolling();
    setTryOnError(null);
    setIsSubmitting(true);
    setProgressStage('Checking your existing Clothsy AI try-on job...');
    void pollForResult(lastJobId, 0);
  }

  async function handleRunTryOn() {
    stopPolling();
    setTryOnError(null);
    setResultImageUrl('');
    setLastJobId(null);
    setSavedConfirmed(false);

    if (!validation.valid || !selectedGarment) {
      setTryOnError({ message: validation.message });
      return;
    }

    setIsSubmitting(true);
    setProgressStage('Uploading both images to Clothsy AI...');
    try {
      const res = await fetch('/api/tryon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personImageUrl: activePersonUrl,
          garmentImageUrl: selectedGarment.imageUrl,
          garmentTitle: buildClothzyGarmentTitle(selectedGarment),
          garmentCategory: selectedGarment.category,
          confirmationStatus: selectedGarment.confirmationStatus,
          isShelfImage: false,
          consentGiven,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        id?: string;
        tryOnStatus?: string;
        code?: string;
        error?: string;
        resultImageUrl?: string;
        endpointContract?: { uploadEndpoint: string; tryOnEndpoint: string; pollEndpoint?: string };
      };

      if (!res.ok) {
        setIsSubmitting(false);
        setProgressStage('');
        setTryOnError({
          code: data.code,
          message:
            data.error ||
            'Clothsy AI virtual try-on could not start this request. Please review both images and retry.',
          endpointContract: data.endpointContract,
        });
        return;
      }

      if (data.tryOnStatus === 'success' && data.resultImageUrl) {
        setResultImageUrl(data.resultImageUrl);
        setIsSubmitting(false);
        setProgressStage('');
        return;
      }

      if (data.id) {
        setLastJobId(data.id);
        setProgressStage('Queued with Clothsy AI. Most results are ready in under 30 seconds...');
        pollTimerRef.current = window.setTimeout(() => {
          void pollForResult(data.id!, 0);
        }, 2500);
        return;
      }

      setIsSubmitting(false);
      setProgressStage('');
      setTryOnError({
        message: 'Clothsy AI did not return a try-on job ID or result URL.',
      });
    } catch {
      setIsSubmitting(false);
      setProgressStage('');
      setTryOnError({
        message: 'Could not reach the virtual try-on proxy. Check your connection and try again.',
      });
    }
  }

  async function handleSaveResult() {
    if (!selectedGarment || !resultImageUrl) return;
    await onSaveTryOnLook(selectedOutfit, selectedGarment, resultImageUrl);
    setSavedConfirmed(true);
  }

  const candidateGarments =
    garmentScope === 'outfit' && outfitItems.length > 0 ? outfitItems : confirmedWardrobe;
  const selectedGarmentSupport = selectedGarment
    ? CLOTHZY_SUPPORTED_CATEGORIES.find((c) => c.category === selectedGarment.category)
    : null;
  const selectedGarmentUnsupported =
    Boolean(selectedGarmentSupport && selectedGarmentSupport.clothzySupport === 'not_directly_supported');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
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
            Virtual Try-On
          </h1>
          <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[64ch]">
            Powered by Clothsy AI. Every try-on combines two separate inputs: your personal photograph and one individual garment from your confirmed wardrobe.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('refine')}
          className="px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#FFFFFF] border border-[#E6DFEC] hover:bg-[#F3EEF8] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          Refine outfit instead
        </button>
      </div>

      {/* Honest integration status note */}
      {clothzyConfigured === false && (
        <div className="rounded-xl border border-[#E0D4EB] bg-[#F3EEF8] p-5 flex items-start gap-3 text-sm text-[#2B1245]">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#3D1C5E]" />
          <div className="space-y-1">
            <p className="font-semibold">Integration-ready — Clothsy AI key not yet set</p>
            <p className="text-[#4B3960] leading-relaxed">
              The server proxy implements Clothsy AI&apos;s async workflow (<code className="text-xs bg-white/70 px-1.5 py-0.5 rounded">POST /api/v1/images</code> → <code className="text-xs bg-white/70 px-1.5 py-0.5 rounded">POST /api/v1/tryons</code> → <code className="text-xs bg-white/70 px-1.5 py-0.5 rounded">GET /api/v1/tryons/&#123;id&#125;</code>). Add <code className="text-xs bg-white/70 px-1.5 py-0.5 rounded">CLOTHSY_API_KEY</code> in Settings &gt; Secrets to enable live try-on generation. VYRA never simulates results with unrelated stock photographs.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Required 2-Input Panel */}
        <div className="lg:col-span-7 space-y-6">
          {/* Input 1: Person Image */}
          <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#675B75]">Required input 1 of 2</p>
                <h2 className="font-display text-2xl font-semibold text-[#21192A]">
                  Personal photograph
                </h2>
              </div>
              <span className="text-xs font-medium text-[#3D1C5E]">
                {activePersonUrl ? 'Selected' : 'Missing'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-4 aspect-[3/4] rounded-xl overflow-hidden border border-[#E6DFEC] bg-[#FAF8F5] flex items-center justify-center">
                {activePersonUrl ? (
                  <img
                    src={activePersonUrl}
                    alt="Selected personal photograph for virtual try-on"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-4 space-y-2 text-[#675B75]">
                    <User className="w-7 h-7 mx-auto opacity-50" strokeWidth={1.5} />
                    <p className="text-xs">No personal photo selected yet</p>
                  </div>
                )}
              </div>

              <div className="sm:col-span-8 space-y-4">
                <p className="text-sm text-[#675B75] leading-relaxed">
                  Use a clear, well-lit front-facing photo (JPEG or PNG, max 4 MB). Your photograph is only sent when you consent below.{' '}
                  {keepPhotosForRefinement
                    ? 'Saving across reloads is turned on in Profile.'
                    : 'Used for this session only (turn on retention in Profile to keep it saved).'}
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>{activePersonUrl ? 'Upload a different photo' : 'Upload personal photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={handlePersonUpload}
                      className="sr-only"
                    />
                  </label>
                  {activePersonUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPersonPhotoId(null);
                        setEphemeralPersonDataUrl('');
                        setResultImageUrl('');
                        setTryOnError(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm text-[#675B75] hover:text-[#7A2E22] rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Remove photo</span>
                    </button>
                  )}
                </div>

                {personPhotos.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs text-[#675B75]">Saved private photos</p>
                    <div className="flex flex-wrap gap-2">
                      {personPhotos.map((photo) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => {
                            setSelectedPersonPhotoId(photo.id);
                            setEphemeralPersonDataUrl('');
                          }}
                          className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                            selectedPersonPhotoId === photo.id
                              ? 'bg-[#3D1C5E] text-white border-[#3D1C5E]'
                              : 'bg-[#FAF8F5] text-[#21192A] border-[#E6DFEC]'
                          }`}
                        >
                          {photo.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Input 2: Individual Confirmed Garment */}
          <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#675B75]">Required input 2 of 2</p>
                <h2 className="font-display text-2xl font-semibold text-[#21192A]">
                  Individual garment image
                </h2>
              </div>
              <span className="text-xs font-medium text-[#3D1C5E]">
                {selectedGarment ? selectedGarment.category : 'Missing'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#675B75] leading-relaxed max-w-md">
                Clothsy AI single-garment try-on supports one apparel item at a time (tops, shirts, outerwear, dresses, trousers, or skirts). Complete shelf photos are blocked automatically.
              </p>
              {outfitItems.length > 0 && confirmedWardrobe.length > outfitItems.length && (
                <div className="inline-flex p-1 bg-[#F3EEF8] rounded-lg self-start shrink-0" role="group" aria-label="Garment picker scope">
                  <button
                    type="button"
                    onClick={() => setGarmentScope('outfit')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      garmentScope === 'outfit'
                        ? 'bg-[#FFFFFF] text-[#3D1C5E] shadow-xs'
                        : 'text-[#675B75] hover:text-[#21192A]'
                    }`}
                  >
                    This outfit ({outfitItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setGarmentScope('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      garmentScope === 'all'
                        ? 'bg-[#FFFFFF] text-[#3D1C5E] shadow-xs'
                        : 'text-[#675B75] hover:text-[#21192A]'
                    }`}
                  >
                    All confirmed ({confirmedWardrobe.length})
                  </button>
                </div>
              )}
            </div>

            {candidateGarments.length === 0 ? (
              <div className="rounded-xl border border-[#E6DFEC] bg-[#FAF8F5] p-6 text-center space-y-3">
                <p className="text-sm text-[#675B75]">
                  No confirmed wardrobe items available yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('wardrobe')}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#3D1C5E] rounded-lg cursor-pointer"
                >
                  Open My Wardrobe
                </button>
              </div>
            ) : (
              <div
                className={`grid gap-3 ${
                  candidateGarments.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {candidateGarments.map((item) => {
                  const support = CLOTHZY_SUPPORTED_CATEGORIES.find(
                    (c) => c.category === item.category,
                  );
                  const supported =
                    support && support.clothzySupport !== 'not_directly_supported';
                  const active = selectedGarmentId === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedGarmentId(item.id);
                        setTryOnError(null);
                      }}
                      className={`text-left rounded-xl overflow-hidden border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#3D1C5E] ring-1 ring-[#3D1C5E] bg-[#F3EEF8]'
                          : 'border-[#E6DFEC] bg-[#FAF8F5] hover:bg-[#F3EEF8]/60'
                      }`}
                    >
                      <div className="aspect-[3/4] bg-[#F2EEF5] relative">
                        <GarmentImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                        {active && (
                          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#3D1C5E] text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <p className="text-xs font-semibold text-[#21192A] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#675B75]">
                          {item.category}
                          {!supported ? ' · Style only' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedGarmentUnsupported && selectedGarment && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF8EF] border border-[#E9D8B8] text-xs text-[#6B4312]"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <p>
                  <span className="font-semibold">{selectedGarment.name}</span> ({selectedGarment.category}) is marked <span className="font-semibold">Style only</span> because Clothsy AI try-on supports apparel garments only. Choose a top, shirt, outerwear, dress, trouser, or skirt to generate a try-on.
                </p>
              </div>
            )}

            {outfitItems.length > 0 && garmentScope === 'outfit' && confirmedWardrobe.length > outfitItems.length && (
              <p className="text-xs text-[#675B75]">
                Showing pieces from <span className="font-medium text-[#21192A]">{selectedOutfit?.title}</span>. Switch to &ldquo;All confirmed&rdquo; above to try any other garment without re-uploading your photo.
              </p>
            )}
          </section>

          {/* Consent & Submit */}
          <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-4">
            <label className="flex items-start gap-3 text-sm text-[#21192A] cursor-pointer">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                className="mt-1 accent-[#3D1C5E] w-4 h-4 shrink-0"
              />
              <span className="leading-relaxed text-[#675B75]">
                I confirm this is my own adult photograph and consent to VYRA submitting both selected images securely through the server proxy to Clothsy AI for virtual try-on generation.
              </span>
            </label>

            {!validation.valid && (
              <p className="text-xs text-[#8A4B16]" role="status">
                {validation.message}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isSubmitting || !validation.valid}
                onClick={handleRunTryOn}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmitting ? 'Generating try-on...' : 'Generate Virtual Try-On'}</span>
              </button>

              {tryOnError && (
                <button
                  type="button"
                  disabled={isSubmitting || !validation.valid}
                  onClick={handleRunTryOn}
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Right: Output Preview Stage */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-[#21192A]">
                Try-on result
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-[#675B75]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#3D1C5E]" />
                <span>Private</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px] text-[#675B75] py-2 border-y border-[#F0EAF5] text-center">
              <span className={activePersonUrl ? 'text-[#3D1C5E] font-medium' : ''}>
                1. Photo {activePersonUrl ? '✓' : 'needed'}
              </span>
              <span className={selectedGarment && !selectedGarmentUnsupported ? 'text-[#3D1C5E] font-medium' : ''}>
                2. Garment {selectedGarment && !selectedGarmentUnsupported ? '✓' : 'needed'}
              </span>
              <span className={resultImageUrl ? 'text-[#3D1C5E] font-medium' : ''}>
                3. Result {resultImageUrl ? '✓' : 'pending'}
              </span>
            </div>

            <div className="aspect-[3/4] rounded-xl border border-[#E6DFEC] bg-[#FAF8F5] overflow-hidden flex flex-col items-center justify-center p-6 text-center">
              {isSubmitting ? (
                <div className="space-y-3 text-[#3D1C5E]">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto" />
                  <p className="text-sm font-medium">{progressStage || 'Submitting both images to Clothsy AI...'}</p>
                  <p className="text-xs text-[#675B75]">
                    Preserving your identity while draping {selectedGarment?.name || 'the selected garment'}.
                  </p>
                </div>
              ) : resultImageUrl ? (
                <img
                  src={resultImageUrl}
                  alt={`Virtual try-on result with ${selectedGarment?.name || 'selected garment'}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : tryOnError ? (
                <div className="space-y-3 text-left max-w-sm">
                  <AlertCircle className="w-6 h-6 text-[#8A4B16]" />
                  <p className="text-sm font-semibold text-[#21192A]">
                    {tryOnError.code === 'CLOTHSY_NOT_CONFIGURED'
                      ? 'Clothsy AI API key required'
                      : 'Virtual try-on unavailable'}
                  </p>
                  <p className="text-xs leading-relaxed text-[#675B75]">
                    {tryOnError.message}
                  </p>
                  {tryOnError.code && tryOnError.code !== 'CLOTHSY_NOT_CONFIGURED' && (
                    <p className="text-[11px] text-[#675B75]">Error code: {tryOnError.code}</p>
                  )}
                  {tryOnError.endpointContract && (
                    <div className="p-3 rounded-lg bg-[#FFFFFF] border border-[#E6DFEC] text-[11px] text-[#675B75] space-y-1">
                      <p className="font-medium text-[#21192A]">Configured backend contract:</p>
                      <p>{tryOnError.endpointContract.uploadEndpoint}</p>
                      <p>{tryOnError.endpointContract.tryOnEndpoint}</p>
                      {tryOnError.endpointContract.pollEndpoint && (
                        <p>{tryOnError.endpointContract.pollEndpoint}</p>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {tryOnError.canResumePoll && lastJobId && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleResumePolling}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Check status again</span>
                      </button>
                    )}
                    {validation.valid && tryOnError.code !== 'CLOTHSY_NOT_CONFIGURED' && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleRunTryOn}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry try-on</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 max-w-xs text-[#675B75]">
                  <p className="font-display text-2xl text-[#21192A]">Ready when you are</p>
                  <p className="text-xs leading-relaxed">
                    Select both your personal photo and one confirmed apparel item, confirm consent, and start generation. No preview is fabricated beforehand.
                  </p>
                </div>
              )}
            </div>

            {resultImageUrl && (
              <p className="text-xs text-[#675B75]">
                Generated with AI via Clothsy AI · Preview link available for 24 hours. Save to keep in your archive.
              </p>
            )}

            {resultImageUrl && (
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#F0EAF5]">
                <button
                  type="button"
                  onClick={handleSaveResult}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
                >
                  <Bookmark className="w-4 h-4" />
                  <span>{savedConfirmed ? 'Saved to Looks' : 'Save result'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResultImageUrl('');
                    setSavedConfirmed(false);
                    setTryOnError(null);
                  }}
                  className="px-3.5 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
                >
                  Try another garment
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('refine')}
                  className="px-3 py-2.5 text-sm text-[#675B75] hover:text-[#3D1C5E] cursor-pointer"
                >
                  Refine outfit
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
