import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClothzyGarmentTitle,
  buildStylingContextKey,
  buildWardrobeFallbackOutfits,
  filterConfirmedOutfitItems,
  getMissingWardrobeCategories,
  sanitizeRecommendationsToConfirmedWardrobe,
  shouldAllowAutoConfirmation,
  toggleStyleExpression,
  validateClothzyTryOnRequest,
  validateImageDataUrl,
  validateRecognizeImageDataUrl,
} from './stylistRules.ts';
import { sanitizeLoadedWorkspace } from './localStore.ts';
import { createRateLimiter } from '../server/rateLimit.ts';
import type { WardrobeItem } from './types.ts';

const sampleConfirmedTop: WardrobeItem = {
  id: 1,
  name: 'Ivory Silk Blouse',
  category: 'Shirts',
  colour: 'Ivory',
  description: 'Silk button-down',
  imageUrl: '/src/assets/images/garment_silk_blouse_1798047179906.jpg',
  sourceType: 'individual',
  confirmationStatus: 'confirmed',
  aiConfidence: 'high',
  characteristics: ['Silk', 'Long sleeve'],
  seasonality: 'All seasons',
};

const samplePendingDress: WardrobeItem = {
  id: 2,
  name: 'Unconfirmed Gown',
  category: 'Dresses',
  colour: 'Burgundy',
  description: 'Uncertain AI detection',
  imageUrl: '/src/assets/images/garment_midi_dress_1798047181571.jpg',
  sourceType: 'shelf_extracted',
  confirmationStatus: 'pending',
  aiConfidence: 'low',
  characteristics: ['Pleated'],
  seasonality: 'Autumn',
};

const sampleBag: WardrobeItem = {
  id: 3,
  name: 'Structured Leather Bag',
  category: 'Bags',
  colour: 'Black',
  description: 'Shoulder bag',
  imageUrl: '/src/assets/images/garment_structured_bag_1798047185120.jpg',
  sourceType: 'individual',
  confirmationStatus: 'confirmed',
  aiConfidence: 'high',
  characteristics: ['Leather'],
  seasonality: 'All seasons',
};

const sampleTrousers: WardrobeItem = {
  id: 4,
  name: 'Charcoal Wool Trousers',
  category: 'Trousers',
  colour: 'Charcoal',
  description: 'Wide-leg pleated',
  imageUrl: '/src/assets/images/garment_charcoal_trousers_1798047179689.jpg',
  sourceType: 'individual',
  confirmationStatus: 'confirmed',
  aiConfidence: 'high',
  characteristics: ['Wool', 'Pleated'],
  seasonality: 'All seasons',
};

test('toggleStyleExpression enforces maximum of 2 expressions', () => {
  const step1 = toggleStyleExpression([], 'Elegant');
  assert.deepEqual(step1.next, ['Elegant']);
  assert.equal(step1.limitReached, false);

  const step2 = toggleStyleExpression(step1.next, 'Modest');
  assert.deepEqual(step2.next, ['Elegant', 'Modest']);
  assert.equal(step2.limitReached, false);

  const step3 = toggleStyleExpression(step2.next, 'Bold');
  assert.deepEqual(step3.next, ['Elegant', 'Modest']);
  assert.equal(step3.limitReached, true);

  const removed = toggleStyleExpression(step2.next, 'Elegant');
  assert.deepEqual(removed.next, ['Modest']);
  assert.equal(removed.limitReached, false);
});

test('validateClothzyTryOnRequest blocks missing person image, missing garment, unconfirmed items, shelf photos, and non-apparel', () => {
  const bothMissing = validateClothzyTryOnRequest({
    personImageUrl: '',
    garment: null,
    consentGiven: true,
  });
  assert.equal(bothMissing.valid, false);
  assert.ok(bothMissing.missing.includes('person_image'));
  assert.ok(bothMissing.missing.includes('garment_image'));

  const missingPerson = validateClothzyTryOnRequest({
    personImageUrl: '',
    garment: sampleConfirmedTop,
    consentGiven: true,
  });
  assert.equal(missingPerson.valid, false);
  assert.deepEqual(missingPerson.missing, ['person_image']);

  const unconfirmed = validateClothzyTryOnRequest({
    personImageUrl: 'https://example.com/person.jpg',
    garment: samplePendingDress,
    consentGiven: true,
  });
  assert.equal(unconfirmed.valid, false);
  assert.ok(unconfirmed.missing.includes('unconfirmed_garment'));

  const shelfBlocked = validateClothzyTryOnRequest({
    personImageUrl: 'https://example.com/person.jpg',
    garment: sampleConfirmedTop,
    consentGiven: true,
    isShelfImage: true,
  });
  assert.equal(shelfBlocked.valid, false);
  assert.ok(shelfBlocked.missing.includes('shelf_image_blocked'));

  const nonApparel = validateClothzyTryOnRequest({
    personImageUrl: 'https://example.com/person.jpg',
    garment: sampleBag,
    consentGiven: true,
  });
  assert.equal(nonApparel.valid, false);
  assert.ok(nonApparel.missing.includes('unsupported_category'));

  const valid = validateClothzyTryOnRequest({
    personImageUrl: 'data:image/jpeg;base64,aGVsbG8=',
    garment: sampleConfirmedTop,
    consentGiven: true,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.missing.length, 0);
});

test('filterConfirmedOutfitItems and sanitizeRecommendationsToConfirmedWardrobe exclude pending or invented IDs', () => {
  const resolved = filterConfirmedOutfitItems([1, 2, 999, 1, 4], [sampleConfirmedTop, samplePendingDress, sampleTrousers]);
  assert.deepEqual(resolved.map((i) => i.id), [1, 4]);

  const sanitized = sanitizeRecommendationsToConfirmedWardrobe(
    [
      {
        id: 10,
        title: 'Mixed Look',
        occasionType: 'Work',
        expressionTag: 'Classy',
        itemIds: [1, 2, 999],
        explanation: 'Test',
      },
      {
        id: 11,
        title: 'Only Unconfirmed',
        occasionType: 'Party',
        expressionTag: 'Bold',
        itemIds: [2, 888],
        explanation: 'Should drop',
      },
    ],
    [sampleConfirmedTop, samplePendingDress],
  );
  assert.equal(sanitized.length, 1);
  assert.deepEqual(sanitized[0].itemIds, [1]);
});

test('buildWardrobeFallbackOutfits uses only confirmed garments, tags local source, and handles refinement instructions', () => {
  const outfits = buildWardrobeFallbackOutfits(
    [sampleConfirmedTop, samplePendingDress, sampleTrousers, sampleBag],
    'Work',
    {
      expressions: ['Classy', 'Modest'],
      favouriteColours: ['Ivory'],
      fitPreference: 'Tailored',
      coveragePreference: 'Modest & full',
      aestheticDirection: 'Timeless classic',
      personalInstructions: '',
    },
    'Make it more casual',
  );
  assert.equal(outfits.length >= 1, true);
  assert.ok(!outfits[0].itemIds.includes(samplePendingDress.id));
  assert.equal(outfits[0].expressionTag, 'Relaxed');
  assert.equal(outfits[0].source, 'local');
});

test('never auto-confirms AI detections and validates Clothzy image formats', () => {
  assert.equal(shouldAllowAutoConfirmation('high'), false);
  assert.equal(shouldAllowAutoConfirmation('medium'), false);
  assert.equal(shouldAllowAutoConfirmation('low'), false);
  assert.equal(shouldAllowAutoConfirmation('manual'), true);
  assert.equal(validateImageDataUrl('data:image/jpeg;base64,aGVsbG8=').valid, true);
  assert.equal(validateImageDataUrl('javascript:alert(1)').valid, false);
  assert.ok(buildClothzyGarmentTitle(sampleConfirmedTop).length <= 120);
});

test('buildStylingContextKey detects occasion, preference, and wardrobe changes', () => {
  const prefs = {
    expressions: ['Elegant' as const],
    favouriteColours: ['Ivory'],
    fitPreference: 'Tailored',
    coveragePreference: 'Balanced',
    aestheticDirection: 'Timeless classic',
    personalInstructions: '',
  };
  const keyA = buildStylingContextKey([sampleConfirmedTop, sampleTrousers], { type: 'Work' }, prefs);
  const keyB = buildStylingContextKey([sampleConfirmedTop, sampleTrousers], { type: 'Party' }, prefs);
  const keyC = buildStylingContextKey(
    [sampleConfirmedTop, sampleTrousers],
    { type: 'Work' },
    { ...prefs, fitPreference: 'Relaxed' },
  );
  const keyD = buildStylingContextKey(
    [sampleConfirmedTop, sampleTrousers, samplePendingDress],
    { type: 'Work' },
    prefs,
  );
  assert.notEqual(keyA, keyB);
  assert.notEqual(keyA, keyC);
  assert.equal(keyA, keyD); // Pending items do not affect styling context key
});

test('getMissingWardrobeCategories flags missing tops, bottoms, or apparel', () => {
  const bagOnly = getMissingWardrobeCategories([sampleBag]);
  assert.equal(bagOnly.length, 3);

  const complete = getMissingWardrobeCategories([sampleConfirmedTop, sampleTrousers]);
  assert.equal(complete.length, 0);
});

test('validateRecognizeImageDataUrl enforces MIME allowlist and size limit', () => {
  assert.equal(validateRecognizeImageDataUrl('data:image/jpeg;base64,aGVsbG8=').valid, true);
  assert.equal(validateRecognizeImageDataUrl('data:image/png;base64,aGVsbG8=').valid, true);
  assert.equal(validateRecognizeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=').valid, false);
  assert.equal(validateRecognizeImageDataUrl('https://example.com/photo.jpg').valid, false);
  const oversized = `data:image/jpeg;base64,${'A'.repeat(9 * 1024 * 1024)}`;
  assert.equal(validateRecognizeImageDataUrl(oversized).valid, false);
});

test('sanitizeLoadedWorkspace drops malformed entries and preserves valid workspace data', () => {
  const cleaned = sanitizeLoadedWorkspace({
    wardrobe: [sampleConfirmedTop, { id: 'bad', name: 'Broken' }, { ...sampleConfirmedTop, category: 'UnknownCat' }],
    photos: [{ id: 1, label: 'Me', purpose: 'person', imageUrl: 'data:image/jpeg;base64,aa', isDefault: true, consentGiven: true }, { id: 2, label: 'Bad', purpose: 'other', imageUrl: '' }],
    preferences: { expressions: ['Elegant', 'Classy', 'Bold'], favouriteColours: ['Plum', 123] },
  });
  assert.equal(cleaned?.wardrobe?.length, 1);
  assert.equal(cleaned?.photos?.length, 1);
  assert.deepEqual(cleaned?.preferences?.expressions, ['Elegant', 'Classy']);
  assert.deepEqual(cleaned?.preferences?.favouriteColours, ['Plum']);
  assert.equal(sanitizeLoadedWorkspace('not-an-object'), null);
});

test('createRateLimiter blocks burst requests and resets after window elapses', () => {
  const limiter = createRateLimiter(2, 10_000);
  assert.equal(limiter.check('ip-1', 0).allowed, true);
  assert.equal(limiter.check('ip-1', 1000).allowed, true);
  const blocked = limiter.check('ip-1', 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.equal(limiter.check('ip-2', 2000).allowed, true);
  assert.equal(limiter.check('ip-1', 10_500).allowed, true);
});
