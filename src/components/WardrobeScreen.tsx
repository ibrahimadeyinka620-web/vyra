import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GARMENT_CATEGORIES,
  type GarmentCategory,
  type ScreenId,
  type WardrobeItem,
} from '../lib/types.ts';
import { cropImageByBox2d, fileToResizedDataUrl } from '../lib/imageUtils.ts';
import { GarmentImage } from './GarmentImage.tsx';

interface WardrobeScreenProps {
  wardrobe: WardrobeItem[];
  onAddItems: (items: Array<Omit<WardrobeItem, 'id'>>) => Promise<void>;
  onReplaceItemImage: (itemId: number, newImageUrl: string) => Promise<void>;
  onDeleteItem: (itemId: number) => Promise<void>;
  onResetDemo?: () => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

interface PendingPreview {
  id: string;
  fileName: string;
  dataUrl: string;
  mode: 'individual' | 'shelf';
}

export function WardrobeScreen({
  wardrobe,
  onAddItems,
  onReplaceItemImage,
  onDeleteItem,
  onResetDemo,
  onNavigate,
}: WardrobeScreenProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | GarmentCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [uploadMode, setUploadMode] = useState<'individual' | 'shelf'>('individual');
  const [previews, setPreviews] = useState<PendingPreview[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);

  // Manual form state
  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState<GarmentCategory>('Tops');
  const [manualColour, setManualColour] = useState('');
  const [manualDescription, setManualDescription] = useState('');
  const [manualSeason, setManualSeason] = useState('All seasons');
  const [manualImageUrl, setManualImageUrl] = useState('');

  const activeItems = wardrobe.filter((item) => item.confirmationStatus !== 'rejected');
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const categoryCounts = GARMENT_CATEGORIES.reduce<Record<string, number>>((acc, cat) => {
    acc[cat] = activeItems.filter((item) => item.category === cat).length;
    return acc;
  }, {});

  const filteredItems = activeItems.filter((item) => {
    if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
    if (statusFilter === 'confirmed' && item.confirmationStatus !== 'confirmed') return false;
    if (statusFilter === 'pending' && item.confirmationStatus !== 'pending') return false;
    if (normalizedQuery) {
      const haystack = [
        item.name,
        item.category,
        item.colour,
        item.description,
        item.seasonality,
        item.characteristics.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });

  const hasActiveFilters = selectedCategory !== 'All' || statusFilter !== 'all' || normalizedQuery !== '';
  const pendingCount = wardrobe.filter((i) => i.confirmationStatus === 'pending').length;
  const confirmedCount = wardrobe.filter((i) => i.confirmationStatus === 'confirmed').length;

  async function handleFileSelection(e: ChangeEvent<HTMLInputElement>, mode: 'individual' | 'shelf') {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setFeedback(null);
    try {
      const nextPreviews: PendingPreview[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await fileToResizedDataUrl(file, mode === 'shelf' ? 1400 : 1000, 0.85);
        nextPreviews.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          dataUrl,
          mode,
        });
      }
      if (nextPreviews.length === 0) {
        setFeedback({ type: 'error', message: 'Please choose JPEG or PNG image files.' });
        return;
      }
      setPreviews((prev) => [...prev, ...nextPreviews]);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to preview selected images.',
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleAnalyzeAndSubmit() {
    if (previews.length === 0) return;
    setIsAnalyzing(true);
    setFeedback(null);

    const detectedToAdd: Array<Omit<WardrobeItem, 'id'>> = [];
    const errors: string[] = [];

    for (const preview of previews) {
      try {
        const res = await fetch('/api/ai/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: preview.dataUrl,
            mode: preview.mode,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          items?: Array<{
            name: string;
            category: GarmentCategory;
            colour: string;
            description: string;
            aiConfidence: 'high' | 'medium' | 'low';
            characteristics: string[];
            seasonality: string;
            box2d?: [number, number, number, number];
          }>;
        };

        if (!res.ok) {
          errors.push(`${preview.fileName}: ${data.error || 'AI recognition failed.'}`);
          // Still preserve individual photo as unconfirmed manual review item so user never loses work
          if (preview.mode === 'individual') {
            detectedToAdd.push({
              name: preview.fileName.replace(/\.[^.]+$/, '').slice(0, 60) || 'Uploaded Garment',
              category: 'Tops',
              colour: 'Unspecified',
              description: 'Uploaded for manual review because AI recognition was unavailable.',
              imageUrl: preview.dataUrl,
              sourceType: 'individual',
              confirmationStatus: 'pending',
              aiConfidence: 'low',
              characteristics: [],
              seasonality: 'All seasons',
            });
          }
          continue;
        }

        const items = data.items ?? [];
        if (items.length === 0) {
          errors.push(`${preview.fileName}: No clear clothing items were detected.`);
          continue;
        }

        for (const item of items) {
          const itemImage =
            preview.mode === 'shelf' && item.box2d
              ? await cropImageByBox2d(preview.dataUrl, item.box2d)
              : preview.dataUrl;

          detectedToAdd.push({
            name: item.name,
            category: item.category,
            colour: item.colour,
            description: item.description,
            imageUrl: itemImage,
            sourceType: preview.mode === 'shelf' ? 'shelf_extracted' : 'individual',
            confirmationStatus: 'pending', // Never auto-confirm AI detections!
            aiConfidence: item.aiConfidence,
            characteristics: item.characteristics,
            seasonality: item.seasonality,
          });
        }
      } catch (err) {
        errors.push(`${preview.fileName}: ${err instanceof Error ? err.message : 'Network error.'}`);
      }
    }

    if (detectedToAdd.length > 0) {
      await onAddItems(detectedToAdd);
      setPreviews([]);
      setFeedback({
        type: errors.length > 0 ? 'error' : 'success',
        message:
          errors.length > 0
            ? `Added ${detectedToAdd.length} item${detectedToAdd.length === 1 ? '' : 's'} to Wardrobe Review. Note: ${errors[0]}`
            : `Identified ${detectedToAdd.length} item${detectedToAdd.length === 1 ? '' : 's'} and queued them in Wardrobe Review for confirmation.`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: errors[0] || 'Could not identify any clothing items from the uploaded images.',
      });
    }

    setIsAnalyzing(false);
  }

  async function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    if (!manualName.trim() || !manualColour.trim()) {
      setFeedback({ type: 'error', message: 'Please enter both an item name and its primary colour.' });
      return;
    }
    await onAddItems([
      {
        name: manualName.trim(),
        category: manualCategory,
        colour: manualColour.trim(),
        description: manualDescription.trim(),
        imageUrl: manualImageUrl,
        sourceType: 'manual',
        confirmationStatus: 'confirmed',
        aiConfidence: 'manual',
        characteristics: [],
        seasonality: manualSeason,
      },
    ]);
    setManualName('');
    setManualColour('');
    setManualDescription('');
    setManualImageUrl('');
    setShowManualForm(false);
    setFeedback({ type: 'success', message: 'Added garment directly to your confirmed wardrobe.' });
  }

  async function handleReplaceFile(itemId: number, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToResizedDataUrl(file, 1000, 0.85);
      await onReplaceItemImage(itemId, dataUrl);
      setFeedback({ type: 'success', message: 'Garment photograph updated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Unable to replace photo.' });
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-10">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#21192A]">
            My Wardrobe
          </h1>
          <p className="text-sm sm:text-[15px] text-[#675B75] max-w-[60ch]">
            Upload single garments or photograph an entire shelf. AI separates detected items and holds them for your confirmation before styling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('review')}
              className="px-4 py-2.5 text-sm font-medium text-[#3D1C5E] bg-[#EAE1F4] hover:bg-[#DED0EE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              Review {pendingCount} pending
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#21192A] bg-[#FFFFFF] border border-[#E6DFEC] hover:bg-[#F3EEF8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Add manually</span>
          </button>
        </div>
      </div>

      {/* Upload Workspace */}
      <section className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto p-1 bg-[#F3EEF8] rounded-lg">
            <button
              type="button"
              onClick={() => setUploadMode('individual')}
              className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                uploadMode === 'individual'
                  ? 'bg-[#FFFFFF] text-[#3D1C5E] shadow-xs'
                  : 'text-[#675B75] hover:text-[#21192A]'
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" strokeWidth={1.7} />
              <span>Individual items</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('shelf')}
              className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                uploadMode === 'shelf'
                  ? 'bg-[#FFFFFF] text-[#3D1C5E] shadow-xs'
                  : 'text-[#675B75] hover:text-[#21192A]'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" strokeWidth={1.7} />
              <span className="sm:hidden">Shelf photo</span>
              <span className="hidden sm:inline">Wardrobe shelf photo</span>
            </button>
          </div>
          <p className="text-xs text-[#675B75]">
            JPEG or PNG · Private on this device
          </p>
        </div>

        <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBBCD9] bg-[#FAF8F5] hover:bg-[#F3EEF8]/60 transition-colors p-8 text-center cursor-pointer">
          <Upload className="w-7 h-7 text-[#3D1C5E] mb-3" strokeWidth={1.6} />
          <span className="text-sm font-medium text-[#21192A]">
            {uploadMode === 'shelf'
              ? 'Select a photograph of your clothing shelf or rack'
              : 'Select one or more individual garment photographs'}
          </span>
          <span className="text-xs text-[#675B75] mt-1.5 max-w-md">
            {uploadMode === 'shelf'
              ? 'VYRA detects each visible garment separately and crops individual images before review. Full shelf photos are never sent to virtual try-on.'
              : 'Clear flat-lay or hanger photographs against plain backgrounds produce the best recognition and Clothsy AI try-on results.'}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png"
            multiple={uploadMode === 'individual'}
            onChange={(e) => handleFileSelection(e, uploadMode)}
            className="sr-only"
          />
        </label>

        {previews.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-[#21192A] tabular-nums">
                Ready for AI recognition ({previews.length})
              </p>
              <button
                type="button"
                onClick={() => setPreviews([])}
                className="text-xs text-[#675B75] hover:text-[#21192A] cursor-pointer"
              >
                Clear queue
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
              {previews.map((p) => (
                <div key={p.id} className="space-y-1.5">
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-[#E6DFEC] bg-[#F2EEF5]">
                    <img src={p.dataUrl} alt={p.fileName} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPreviews((prev) => prev.filter((item) => item.id !== p.id))}
                      aria-label={`Remove preview ${p.fileName}`}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#FFFFFF]/90 text-[#21192A] flex items-center justify-center hover:bg-[#FFFFFF] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-[#675B75] truncate">
                    {p.mode === 'shelf' ? 'Shelf · ' : ''}{p.fileName}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={handleAnalyzeAndSubmit}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isAnalyzing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAnalyzing ? 'Identifying garments...' : 'Identify with AI & Review'}</span>
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`flex items-start gap-2.5 p-4 rounded-xl text-sm border ${
              feedback.type === 'success'
                ? 'bg-[#F3EEF8] border-[#D8C9E8] text-[#2B1245]'
                : 'bg-[#FDF4F2] border-[#EED2CC] text-[#7A2E22]'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <div className="space-y-1">
              <p>{feedback.message}</p>
              {feedback.type === 'success' && pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('review')}
                  className="text-xs font-semibold underline underline-offset-4 cursor-pointer"
                >
                  Open Wardrobe Review
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Manual Add Drawer */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-display text-2xl font-semibold text-[#21192A]">
            Add a clothing item manually
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1.5 text-sm">
              <span className="text-[#21192A] font-medium">Item name</span>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Black Linen Blazer"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] text-[#21192A]"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-[#21192A] font-medium">Category</span>
              <select
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value as GarmentCategory)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] text-[#21192A]"
              >
                {GARMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-[#21192A] font-medium">Primary colour</span>
              <input
                type="text"
                required
                value={manualColour}
                onChange={(e) => setManualColour(e.target.value)}
                placeholder="Black"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] text-[#21192A]"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="text-[#21192A] font-medium">Seasonality</span>
              <input
                type="text"
                value={manualSeason}
                onChange={(e) => setManualSeason(e.target.value)}
                placeholder="All seasons"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] text-[#21192A]"
              />
            </label>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="text-[#21192A] font-medium">Notes / description</span>
            <input
              type="text"
              value={manualDescription}
              onChange={(e) => setManualDescription(e.target.value)}
              placeholder="Relaxed drape, pairs with wide trousers"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DFEC] bg-[#FAF8F5] text-[#21192A]"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-sm text-[#3D1C5E] cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{manualImageUrl ? 'Photo attached (click to change)' : 'Attach garment photo (optional)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setManualImageUrl(await fileToResizedDataUrl(f, 1000, 0.85));
                  }
                }}
                className="sr-only"
              />
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="px-4 py-2.5 text-sm text-[#675B75] hover:text-[#21192A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#3D1C5E] hover:bg-[#2B1245] rounded-lg cursor-pointer"
              >
                Save to wardrobe
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search, Status & Category Filter Bar */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#675B75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by item, colour, or fabric..."
              aria-label="Search wardrobe"
              className="w-full pl-10 pr-9 py-2.5 text-sm rounded-lg border border-[#E6DFEC] bg-[#FFFFFF] text-[#21192A] placeholder:text-[#8E829B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#675B75] hover:text-[#21192A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="inline-flex p-1 bg-[#F3EEF8] rounded-lg self-start" role="group" aria-label="Filter by confirmation status">
            {([
              { id: 'all', label: `All (${activeItems.length})` },
              { id: 'confirmed', label: `Confirmed (${confirmedCount})` },
              { id: 'pending', label: `Review (${pendingCount})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  statusFilter === tab.id
                    ? 'bg-[#FFFFFF] text-[#3D1C5E] shadow-xs'
                    : 'text-[#675B75] hover:text-[#21192A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['All', ...GARMENT_CATEGORIES] as const).map((cat) => {
            const count = cat === 'All' ? activeItems.length : (categoryCounts[cat] ?? 0);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  selectedCategory === cat
                    ? 'bg-[#3D1C5E] text-white'
                    : 'bg-[#FFFFFF] border border-[#E6DFEC] text-[#675B75] hover:text-[#21192A]'
                }`}
              >
                {cat}{count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Wardrobe Grid */}
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] p-10 text-center space-y-3">
            <p className="font-display text-2xl text-[#21192A]">
              {activeItems.length === 0
                ? 'Your wardrobe is empty'
                : hasActiveFilters
                  ? 'No garments match your current filters'
                  : `No garments in ${selectedCategory} yet`}
            </p>
            <p className="text-sm text-[#675B75] max-w-md mx-auto">
              {activeItems.length === 0
                ? 'Upload a single garment photo, snap a full shelf, or add your first piece manually above.'
                : 'Try adjusting your search or clearing the active filters to see all wardrobe pieces.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="mt-1 inline-flex items-center px-4 py-2 text-xs font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
              >
                Clear filters
              </button>
            ) : activeItems.length === 0 && onResetDemo ? (
              <button
                type="button"
                onClick={() => void onResetDemo()}
                className="mt-1 inline-flex items-center px-4 py-2 text-xs font-medium text-[#3D1C5E] bg-[#F3EEF8] hover:bg-[#EAE1F4] rounded-lg cursor-pointer"
              >
                Restore sample capsule
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredItems.map((item) => {
              const isConfirmingDelete = confirmDeleteId === item.id;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#E6DFEC] bg-[#FFFFFF] overflow-hidden flex flex-col"
                >
                  <div className="aspect-[3/4] bg-[#F2EEF5] overflow-hidden">
                    <GarmentImage
                      src={item.imageUrl}
                      alt={item.name}
                      fallbackLabel={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <p className="text-xs text-[#675B75]">
                      <span>{item.category}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{item.colour}</span>
                      {item.confirmationStatus === 'pending' && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-[#8A4B16] font-medium">Needs review</span>
                        </>
                      )}
                      {item.isDemo && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>Demo</span>
                        </>
                      )}
                    </p>
                    <h3 className="text-[15px] font-semibold text-[#21192A] leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#675B75] line-clamp-2 flex-1">
                      {item.description || item.seasonality}
                    </p>
                    <div className="pt-3 mt-1 border-t border-[#F0EAF5] flex items-center justify-between gap-2 text-xs min-h-[36px]">
                      {!isConfirmingDelete ? (
                        <>
                          <label className="inline-flex items-center gap-1.5 py-1 text-[#3D1C5E] font-medium hover:text-[#2B1245] cursor-pointer">
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Replace photo</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png"
                              onChange={(e) => handleReplaceFile(item.id, e)}
                              className="sr-only"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="inline-flex items-center gap-1 py-1 text-[#675B75] hover:text-[#7A2E22] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center justify-between w-full gap-2">
                          <span className="text-[#7A2E22] font-medium">Remove item?</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteItem(item.id);
                                setConfirmDeleteId(null);
                                setFeedback({ type: 'success', message: `Removed "${item.name}" from your wardrobe.` });
                              }}
                              className="px-2.5 py-1 rounded-md bg-[#7A2E22] text-white font-medium cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[#675B75] hover:text-[#21192A] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
