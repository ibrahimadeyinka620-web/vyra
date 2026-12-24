import type {
  GarmentCategory,
  OccasionType,
  OutfitRecommendation,
  StyleExpression,
  StylePreferences,
  WardrobeItem,
} from './types.ts';

export const MAX_STYLE_EXPRESSIONS = 2;

export const CLOTHZY_SUPPORTED_CATEGORIES: ReadonlyArray<{
  category: GarmentCategory;
  clothzySupport: 'primary' | 'layer' | 'not_directly_supported';
  note: string;
}> = [
  { category: 'Tops', clothzySupport: 'primary', note: 'Supported upper-body garment try-on.' },
  { category: 'Shirts', clothzySupport: 'primary', note: 'Supported upper-body garment try-on.' },
  { category: 'Outerwear', clothzySupport: 'layer', note: 'Supported as outerwear drape on person photo.' },
  { category: 'Dresses', clothzySupport: 'primary', note: 'Supported full-length dress drape.' },
  { category: 'Trousers', clothzySupport: 'primary', note: 'Supported lower-body garment try-on.' },
  { category: 'Skirts', clothzySupport: 'primary', note: 'Supported lower-body garment try-on.' },
  { category: 'Shoes', clothzySupport: 'not_directly_supported', note: 'Single-garment try-on focuses on apparel; pair manually.' },
  { category: 'Bags', clothzySupport: 'not_directly_supported', note: 'Accessories are styled alongside your garment preview.' },
  { category: 'Accessories', clothzySupport: 'not_directly_supported', note: 'Accessories are styled alongside your garment preview.' },
];

export function toggleStyleExpression(
  current: StyleExpression[],
  expression: StyleExpression,
  maxAllowed = MAX_STYLE_EXPRESSIONS,
): { next: StyleExpression[]; limitReached: boolean } {
  if (current.includes(expression)) {
    return { next: current.filter((item) => item !== expression), limitReached: false };
  }
  if (current.length >= maxAllowed) {
    return { next: current, limitReached: true };
  }
  return { next: [...current, expression], limitReached: false };
}

export function getConfirmedWardrobe(items: WardrobeItem[]): WardrobeItem[] {
  return items.filter((item) => item.confirmationStatus === 'confirmed');
}

export function getPendingReviewItems(items: WardrobeItem[]): WardrobeItem[] {
  return items.filter((item) => item.confirmationStatus === 'pending');
}

export interface TryOnValidationInput {
  personImageUrl: string;
  garment: WardrobeItem | null;
  consentGiven: boolean;
  isShelfImage?: boolean;
}

export interface TryOnValidationResult {
  valid: boolean;
  missing: Array<'person_image' | 'garment_image' | 'consent' | 'unconfirmed_garment' | 'shelf_image_blocked' | 'unsupported_category'>;
  message: string;
  garmentCategorySupport: 'primary' | 'layer' | 'not_directly_supported' | null;
}

export function validateClothzyTryOnRequest(input: TryOnValidationInput): TryOnValidationResult {
  const missing: TryOnValidationResult['missing'] = [];

  if (!input.personImageUrl || !input.personImageUrl.trim()) {
    missing.push('person_image');
  }

  if (!input.garment || !input.garment.imageUrl || !input.garment.imageUrl.trim()) {
    missing.push('garment_image');
  } else {
    if (input.garment.confirmationStatus !== 'confirmed') {
      missing.push('unconfirmed_garment');
    }
    if (input.isShelfImage) {
      missing.push('shelf_image_blocked');
    }
  }

  if (!input.consentGiven) {
    missing.push('consent');
  }

  let garmentCategorySupport: TryOnValidationResult['garmentCategorySupport'] = null;
  if (input.garment) {
    const entry = CLOTHZY_SUPPORTED_CATEGORIES.find((c) => c.category === input.garment?.category);
    garmentCategorySupport = entry ? entry.clothzySupport : 'not_directly_supported';
    if (garmentCategorySupport === 'not_directly_supported') {
      missing.push('unsupported_category');
    }
  }

  if (missing.includes('person_image') && missing.includes('garment_image')) {
    return {
      valid: false,
      missing,
      message: 'Please select both your personal photograph and a confirmed garment image before starting try-on.',
      garmentCategorySupport,
    };
  }
  if (missing.includes('person_image')) {
    return {
      valid: false,
      missing,
      message: 'Please upload or select your personal photograph first.',
      garmentCategorySupport,
    };
  }
  if (missing.includes('garment_image')) {
    return {
      valid: false,
      missing,
      message: 'Please select an individual garment from your confirmed wardrobe.',
      garmentCategorySupport,
    };
  }
  if (missing.includes('unconfirmed_garment')) {
    return {
      valid: false,
      missing,
      message: 'Only confirmed wardrobe items can be used for virtual try-on. Confirm this item in Wardrobe Review first.',
      garmentCategorySupport,
    };
  }
  if (missing.includes('shelf_image_blocked')) {
    return {
      valid: false,
      missing,
      message: 'Complete wardrobe shelf photographs cannot be sent to Clothzy. Identify and confirm an individual garment first.',
      garmentCategorySupport,
    };
  }
  if (missing.includes('unsupported_category')) {
    return {
      valid: false,
      missing,
      message: 'Clothzy single-garment try-on supports apparel (tops, shirts, outerwear, dresses, trousers, and skirts). Choose an apparel item from this outfit.',
      garmentCategorySupport,
    };
  }
  if (missing.includes('consent')) {
    return {
      valid: false,
      missing,
      message: 'Please confirm permission to send your personal photograph and garment image to Clothzy.',
      garmentCategorySupport,
    };
  }

  return {
    valid: true,
    missing: [],
    message: 'Both required images are ready for Clothzy virtual try-on.',
    garmentCategorySupport,
  };
}

export function buildClothzyGarmentTitle(item: WardrobeItem): string {
  const raw = `${item.colour} ${item.name} (${item.category})`.replace(/\s+/g, ' ').trim();
  return raw.slice(0, 120);
}

export function validateImageDataUrl(value: string): { valid: boolean; reason?: string } {
  const trimmed = (value || '').trim();
  if (!trimmed) return { valid: false, reason: 'Image is empty.' };
  if (trimmed.startsWith('/src/assets/images/')) return { valid: true };
  if (/^https:\/\//i.test(trimmed)) return { valid: true };
  const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return { valid: false, reason: 'Clothsy AI accepts JPEG or PNG images up to 4 MB.' };
  }
  const base64Length = match[2].length;
  const approxBytes = Math.floor((base64Length * 3) / 4);
  const maxBytes = 4 * 1024 * 1024;
  if (approxBytes > maxBytes) {
    return { valid: false, reason: 'Image exceeds the 4 MB Clothzy upload limit.' };
  }
  return { valid: true };
}

export function validateRecognizeImageDataUrl(value: string): { valid: boolean; reason?: string } {
  const trimmed = (value || '').trim();
  if (!trimmed) return { valid: false, reason: 'Please provide a wardrobe image to analyze.' };
  const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return { valid: false, reason: 'Only JPEG, PNG, or WebP image uploads are supported.' };
  }
  const cleanBase64 = match[2].replace(/\s+/g, '');
  const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
  const maxBytes = 6 * 1024 * 1024; // 6 MB cap for recognition uploads before server sends to Gemini
  if (approxBytes === 0) {
    return { valid: false, reason: 'Uploaded image data is empty.' };
  }
  if (approxBytes > maxBytes) {
    return { valid: false, reason: 'Image exceeds the 6 MB upload limit. Please choose a smaller photo.' };
  }
  return { valid: true };
}

export function buildStylingContextKey(
  wardrobe: WardrobeItem[],
  occasion: { type: string; customLabel?: string; title?: string; dressCode?: string; weatherNote?: string },
  preferences: StylePreferences,
): string {
  const confirmedIds = getConfirmedWardrobe(wardrobe)
    .map((item) => `${item.id}:${item.category}:${item.colour}`)
    .sort()
    .join(',');
  return JSON.stringify({
    c: confirmedIds,
    o: [
      occasion.type,
      occasion.customLabel || '',
      occasion.title || '',
      occasion.dressCode || '',
      occasion.weatherNote || '',
    ],
    p: [
      [...preferences.expressions].sort(),
      [...preferences.favouriteColours].sort(),
      preferences.fitPreference,
      preferences.coveragePreference,
      preferences.aestheticDirection,
      preferences.personalInstructions.trim(),
    ],
  });
}

export function getMissingWardrobeCategories(wardrobe: WardrobeItem[]): string[] {
  const confirmed = getConfirmedWardrobe(wardrobe);
  if (confirmed.length === 0) return [];
  const hasTop = confirmed.some((i) => i.category === 'Tops' || i.category === 'Shirts');
  const hasBottom = confirmed.some((i) => i.category === 'Trousers' || i.category === 'Skirts');
  const hasDress = confirmed.some((i) => i.category === 'Dresses');

  const hints: string[] = [];
  if (!hasDress && !hasTop) {
    hints.push('Add a confirmed top, shirt, or dress to unlock full outfit pairings.');
  }
  if (!hasDress && !hasBottom) {
    hints.push('Add confirmed trousers or a skirt (or a dress) to complete separates.');
  }
  if (!confirmed.some((i) => {
    const entry = CLOTHZY_SUPPORTED_CATEGORIES.find((c) => c.category === i.category);
    return entry && entry.clothzySupport !== 'not_directly_supported';
  })) {
    hints.push('Confirm at least one apparel item (top, shirt, outerwear, dress, trousers, or skirt) for virtual try-on.');
  }
  return hints;
}

export function filterConfirmedOutfitItems(
  itemIds: number[],
  wardrobe: WardrobeItem[],
): WardrobeItem[] {
  const confirmedMap = new Map(
    getConfirmedWardrobe(wardrobe).map((item) => [item.id, item]),
  );
  const seen = new Set<number>();
  const resolved: WardrobeItem[] = [];
  for (const id of itemIds) {
    if (seen.has(id)) continue;
    const found = confirmedMap.get(id);
    if (found) {
      seen.add(id);
      resolved.push(found);
    }
  }
  return resolved;
}

export function sanitizeRecommendationsToConfirmedWardrobe(
  recommendations: OutfitRecommendation[],
  wardrobe: WardrobeItem[],
): OutfitRecommendation[] {
  const confirmedIds = new Set(getConfirmedWardrobe(wardrobe).map((i) => i.id));
  return recommendations
    .map((rec) => ({
      ...rec,
      itemIds: rec.itemIds.filter((id) => confirmedIds.has(id)),
    }))
    .filter((rec) => rec.itemIds.length > 0);
}

export function buildWardrobeFallbackOutfits(
  wardrobe: WardrobeItem[],
  occasionType: OccasionType | string,
  preferences: StylePreferences,
  refinementPrompt = '',
): OutfitRecommendation[] {
  const confirmed = getConfirmedWardrobe(wardrobe);
  if (confirmed.length === 0) return [];

  const promptLower = refinementPrompt.toLowerCase();
  const preferredColours = new Set(
    [
      ...preferences.favouriteColours,
      ...(promptLower.includes('black') ? ['black'] : []),
      ...(promptLower.includes('plum') || promptLower.includes('purple') ? ['plum', 'purple'] : []),
      ...(promptLower.includes('ivory') || promptLower.includes('cream') ? ['ivory', 'cream'] : []),
      ...(promptLower.includes('champagne') ? ['champagne'] : []),
      ...(promptLower.includes('charcoal') ? ['charcoal', 'grey', 'gray'] : []),
    ].map((c) => c.toLowerCase()),
  );

  const byScore = (items: WardrobeItem[]) =>
    [...items].sort((a, b) => {
      const aCol = [...preferredColours].some((c) => a.colour.toLowerCase().includes(c)) ? 2 : 0;
      const bCol = [...preferredColours].some((c) => b.colour.toLowerCase().includes(c)) ? 2 : 0;
      const aAvoidPurple = promptLower.includes('instead of purple') && /plum|purple/i.test(a.colour) ? -5 : 0;
      const bAvoidPurple = promptLower.includes('instead of purple') && /plum|purple/i.test(b.colour) ? -5 : 0;
      return bCol + bAvoidPurple - (aCol + aAvoidPurple);
    });

  const tops = byScore(confirmed.filter((i) => i.category === 'Tops' || i.category === 'Shirts'));
  const bottoms = byScore(confirmed.filter((i) => i.category === 'Trousers' || i.category === 'Skirts'));
  const dresses = byScore(confirmed.filter((i) => i.category === 'Dresses'));
  const outerwear = byScore(confirmed.filter((i) => i.category === 'Outerwear'));
  const bags = byScore(confirmed.filter((i) => i.category === 'Bags' || i.category === 'Accessories' || i.category === 'Shoes'));

  const exprLabel = preferences.expressions.length > 0
    ? preferences.expressions.join(' · ')
    : 'Balanced';

  const outfits: OutfitRecommendation[] = [];

  const formatItem = (item: WardrobeItem) =>
    item.name.toLowerCase().includes(item.colour.toLowerCase())
      ? item.name.toLowerCase()
      : `${item.colour.toLowerCase()} ${item.name.toLowerCase()}`;

  if (tops[0] && bottoms[0]) {
    const ids = [tops[0].id, bottoms[0].id];
    const includeOuter = outerwear[0] && !promptLower.includes('casual') && !(promptLower.includes('instead of purple') && /plum|purple/i.test(outerwear[0].colour));
    if (includeOuter) ids.push(outerwear[0].id);
    if (bags[0]) ids.push(bags[0].id);
    outfits.push({
      id: 1,
      title: includeOuter ? 'Tailored Presence' : 'Clean Minimal Separates',
      occasionType,
      expressionTag: promptLower.includes('casual') ? 'Relaxed' : exprLabel,
      itemIds: ids,
      explanation: `Pairs your ${formatItem(tops[0])} with ${formatItem(bottoms[0])}${includeOuter ? ` and layers your ${formatItem(outerwear[0])} for structure` : ''}${bags[0] ? `, anchored by your ${formatItem(bags[0])}` : ''} for a cohesive ${occasionType.toLowerCase()} silhouette.`,
      refinementPrompt,
      source: 'local',
    });
  }

  if (dresses[0]) {
    const ids = [dresses[0].id];
    if (outerwear[0] && !promptLower.includes('instead of purple') && !(promptLower.includes('no jacket') || promptLower.includes('no blazer'))) {
      ids.push(outerwear[0].id);
    }
    if (bags[0]) ids.push(bags[0].id);
    outfits.push({
      id: 2,
      title: promptLower.includes('modest') ? 'Soft Modest Drape' : 'Luminous Midi Edit',
      occasionType,
      expressionTag: promptLower.includes('elegant') || preferences.expressions.includes('Elegant') ? 'Elegant · Modest' : exprLabel,
      itemIds: ids,
      explanation: `Centers on your ${dresses[0].name.toLowerCase()} for effortless movement and refined coverage${ids.includes(outerwear[0]?.id ?? -1) ? `, contrasted with the structured ${outerwear[0].name.toLowerCase()}` : ''}${bags[0] ? ` and finished with your ${bags[0].name.toLowerCase()}` : ''}.`,
      refinementPrompt,
      source: 'local',
    });
  }

  if (outfits.length === 0) {
    outfits.push({
      id: 1,
      title: 'Curated Wardrobe Edit',
      occasionType,
      expressionTag: exprLabel,
      itemIds: confirmed.slice(0, 4).map((i) => i.id),
      explanation: `Built exclusively from your confirmed pieces for ${occasionType.toLowerCase()}. Add a top, bottom, or dress to unlock richer combinations.`,
      refinementPrompt,
      source: 'local',
    });
  }

  return outfits;
}

export function shouldAllowAutoConfirmation(aiConfidence: WardrobeItem['aiConfidence']): boolean {
  // Never auto-confirm AI detections — user must always review and confirm.
  return aiConfidence === 'manual';
}
