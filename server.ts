import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  deleteAllUserData,
  deleteOccasionById,
  deleteSavedLookById,
  deleteUserPhotoById,
  deleteWardrobeItemById,
  getWorkspaceForUid,
  insertOccasion,
  insertSavedLook,
  insertUserPhoto,
  insertWardrobeItems,
  setDefaultPersonPhoto,
  updateSavedLookById,
  updateUserProfile,
  updateWardrobeItemById,
  upsertUserPreferences,
} from './src/db/queries.ts';
import { generateOutfitRecommendations, recognizeWardrobeImage } from './src/server/gemini.ts';
import {
  getClothsyApiKey,
  pollClothzyTryOnStatus,
  startClothzyTryOn,
} from './src/server/clothzy.ts';
import { createRateLimiter } from './src/server/rateLimit.ts';
import { validateRecognizeImageDataUrl } from './src/lib/stylistRules.ts';
import {
  GARMENT_CATEGORIES,
  OCCASION_TYPES,
  STYLE_EXPRESSIONS,
  type GarmentCategory,
  type StyleExpression,
} from './src/lib/types.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '16mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env['GEMINI_API_KEY']?.trim()),
    clothzyConfigured: Boolean(getClothsyApiKey()),
  });
});

app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = req.user!.name ?? '';
    const photoUrl = req.user!.picture ?? '';
    const data = await getWorkspaceForUid(uid, email, displayName, photoUrl);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load workspace.' });
  }
});

const profileSchema = z.object({
  displayName: z.string().max(80).optional(),
  bio: z.string().max(280).optional(),
  city: z.string().max(80).optional(),
  privateByDefault: z.boolean().optional(),
  keepPhotosForRefinement: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  occasionReminders: z.boolean().optional(),
  weeklyDigest: z.boolean().optional(),
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile details.' });
    return;
  }
  try {
    const updated = await updateUserProfile(req.user!.uid, req.user!.email ?? '', parsed.data);
    res.json({ profile: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update profile.' });
  }
});

const preferencesSchema = z.object({
  expressions: z.array(z.enum(STYLE_EXPRESSIONS)).max(2),
  favouriteColours: z.array(z.string().max(32)).max(12),
  fitPreference: z.string().max(40),
  coveragePreference: z.string().max(40),
  aestheticDirection: z.string().max(40),
  personalInstructions: z.string().max(500),
});

app.put('/api/preferences', requireAuth, async (req: AuthRequest, res) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select up to two style expressions and valid preferences.' });
    return;
  }
  try {
    const updated = await upsertUserPreferences(req.user!.uid, req.user!.email ?? '', parsed.data);
    res.json({ preferences: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save preferences.' });
  }
});

const wardrobeItemInputSchema = z.object({
  name: z.string().min(1).max(100),
  category: z.enum(GARMENT_CATEGORIES),
  colour: z.string().min(1).max(40),
  description: z.string().max(400).default(''),
  imageUrl: z.string().min(1),
  sourceType: z.enum(['individual', 'shelf_extracted', 'manual']).default('individual'),
  parentShelfPhotoId: z.number().int().positive().nullable().optional(),
  confirmationStatus: z.enum(['pending', 'confirmed', 'rejected']).default('pending'),
  aiConfidence: z.enum(['high', 'medium', 'low', 'manual']).default('manual'),
  characteristics: z.array(z.string().max(40)).max(8).default([]),
  seasonality: z.string().max(40).default('All seasons'),
  isDemo: z.boolean().optional(),
});

app.post('/api/wardrobe', requireAuth, async (req: AuthRequest, res) => {
  const arraySchema = z.object({ items: z.array(wardrobeItemInputSchema).min(1).max(20) });
  const parsed = arraySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid wardrobe item payload.' });
    return;
  }
  try {
    const created = await insertWardrobeItems(
      req.user!.uid,
      req.user!.email ?? '',
      parsed.data.items,
    );
    res.status(201).json({ items: created });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save wardrobe items.' });
  }
});

const wardrobePatchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  category: z.enum(GARMENT_CATEGORIES).optional(),
  colour: z.string().min(1).max(40).optional(),
  description: z.string().max(400).optional(),
  imageUrl: z.string().min(1).optional(),
  confirmationStatus: z.enum(['pending', 'confirmed', 'rejected']).optional(),
  characteristics: z.array(z.string().max(40)).max(8).optional(),
  seasonality: z.string().max(40).optional(),
});

app.patch('/api/wardrobe/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid garment ID.' });
    return;
  }
  const parsed = wardrobePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid garment update fields.' });
    return;
  }
  try {
    const updated = await updateWardrobeItemById(req.user!.uid, req.user!.email ?? '', id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update garment.' });
  }
});

app.delete('/api/wardrobe/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid garment ID.' });
    return;
  }
  try {
    const deleted = await deleteWardrobeItemById(req.user!.uid, req.user!.email ?? '', id);
    if (!deleted) {
      res.status(404).json({ error: 'Garment not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete garment.' });
  }
});

const photoSchema = z.object({
  label: z.string().min(1).max(80),
  purpose: z.enum(['person', 'shelf']).default('person'),
  imageUrl: z.string().min(1),
  isDefault: z.boolean().default(false),
  consentGiven: z.boolean().default(true),
});

app.post('/api/photos', requireAuth, async (req: AuthRequest, res) => {
  const parsed = photoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid photo upload.' });
    return;
  }
  try {
    const created = await insertUserPhoto(req.user!.uid, req.user!.email ?? '', parsed.data);
    res.status(201).json({ photo: created });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to store photo.' });
  }
});

app.patch('/api/photos/:id/default', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid photo ID.' });
    return;
  }
  try {
    const updated = await setDefaultPersonPhoto(req.user!.uid, req.user!.email ?? '', id);
    if (!updated) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    res.json({ photo: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update default photo.' });
  }
});

app.delete('/api/photos/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid photo ID.' });
    return;
  }
  try {
    const deleted = await deleteUserPhotoById(req.user!.uid, req.user!.email ?? '', id);
    if (!deleted) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete photo.' });
  }
});

const occasionSchema = z.object({
  type: z.enum(OCCASION_TYPES),
  customLabel: z.string().max(60).default(''),
  title: z.string().min(1).max(100),
  eventDate: z.string().max(30).default(''),
  eventTime: z.string().max(30).default(''),
  venue: z.string().max(120).default(''),
  dressCode: z.string().max(80).default(''),
  weatherNote: z.string().max(120).default(''),
  notes: z.string().max(300).default(''),
});

app.post('/api/occasions', requireAuth, async (req: AuthRequest, res) => {
  const parsed = occasionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid occasion details.' });
    return;
  }
  try {
    const created = await insertOccasion(req.user!.uid, req.user!.email ?? '', parsed.data);
    res.status(201).json({ occasion: created });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save occasion.' });
  }
});

app.delete('/api/occasions/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid occasion ID.' });
    return;
  }
  try {
    const deleted = await deleteOccasionById(req.user!.uid, req.user!.email ?? '', id);
    if (!deleted) {
      res.status(404).json({ error: 'Occasion not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete occasion.' });
  }
});

const savedLookSchema = z.object({
  title: z.string().min(1).max(100),
  occasionType: z.string().min(1).max(40),
  expressionTag: z.string().max(60).default(''),
  explanation: z.string().max(600),
  itemSnapshots: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        category: z.string(),
        colour: z.string(),
        imageUrl: z.string(),
      }),
    )
    .max(12),
  tryOnResultUrl: z.string().default(''),
  isFavourite: z.boolean().default(false),
  eventDate: z.string().max(30).default(''),
  notes: z.string().max(300).default(''),
});

app.post('/api/saved-looks', requireAuth, async (req: AuthRequest, res) => {
  const parsed = savedLookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid look details.' });
    return;
  }
  try {
    const created = await insertSavedLook(req.user!.uid, req.user!.email ?? '', parsed.data);
    res.status(201).json({ look: created });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save look.' });
  }
});

const savedLookPatchSchema = z.object({
  isFavourite: z.boolean().optional(),
  eventDate: z.string().max(30).optional(),
  notes: z.string().max(300).optional(),
  tryOnResultUrl: z.string().optional(),
});

app.patch('/api/saved-looks/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid look ID.' });
    return;
  }
  const parsed = savedLookPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload.' });
    return;
  }
  try {
    const updated = await updateSavedLookById(req.user!.uid, req.user!.email ?? '', id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Saved look not found.' });
      return;
    }
    res.json({ look: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update saved look.' });
  }
});

app.delete('/api/saved-looks/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid look ID.' });
    return;
  }
  try {
    const deleted = await deleteSavedLookById(req.user!.uid, req.user!.email ?? '', id);
    if (!deleted) {
      res.status(404).json({ error: 'Saved look not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete saved look.' });
  }
});

app.delete('/api/account/data', requireAuth, async (req: AuthRequest, res) => {
  try {
    const result = await deleteAllUserData(req.user!.uid, req.user!.email ?? '');
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to clear user data.' });
  }
});

// --- Lightweight in-memory rate limiters for public AI & try-on proxy routes ---
const recognizeLimiter = createRateLimiter(12, 60_000); // 12 image recognitions/min per IP
const recommendLimiter = createRateLimiter(20, 60_000); // 20 outfit generations/min per IP
const tryOnStartLimiter = createRateLimiter(6, 60_000); // 6 try-on starts/min per IP
const tryOnPollLimiter = createRateLimiter(60, 60_000); // 60 polls/min per IP

function applyRateLimit(
  limiter: ReturnType<typeof createRateLimiter>,
  req: express.Request,
  res: express.Response,
): boolean {
  const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
  const result = limiter.check(clientKey);
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(429).json({
      ok: false,
      code: 'RATE_LIMITED',
      error: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
    });
    return false;
  }
  return true;
}

// --- Server-side Gemini AI Proxy ---
const recognizeSchema = z.object({
  imageDataUrl: z.string().min(10).max(9 * 1024 * 1024),
  mode: z.enum(['individual', 'shelf']).default('individual'),
});

app.post('/api/ai/recognize', async (req, res) => {
  if (!applyRateLimit(recognizeLimiter, req, res)) return;
  const parsed = recognizeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid wardrobe image to analyze.' });
    return;
  }
  const imageCheck = validateRecognizeImageDataUrl(parsed.data.imageDataUrl);
  if (!imageCheck.valid) {
    res.status(400).json({ error: imageCheck.reason || 'Unsupported or oversized wardrobe image.' });
    return;
  }
  try {
    const result = await recognizeWardrobeImage(parsed.data.imageDataUrl, parsed.data.mode);
    res.json({
      items: result.items.map((item) => ({
        ...item,
        confirmationStatus: 'pending' as const,
      })),
    });
  } catch (error) {
    console.error('Gemini recognize error:', error instanceof Error ? error.message : 'Unknown error');
    const message = error instanceof Error ? error.message : 'Failed to analyze clothing image.';
    const status = message.includes('not configured') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

const recommendSchema = z.object({
  wardrobe: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      category: z.enum(GARMENT_CATEGORIES),
      colour: z.string(),
      description: z.string().default(''),
      imageUrl: z.string(),
      sourceType: z.enum(['individual', 'shelf_extracted', 'manual']).default('individual'),
      confirmationStatus: z.enum(['pending', 'confirmed', 'rejected']),
      aiConfidence: z.enum(['high', 'medium', 'low', 'manual']).default('manual'),
      characteristics: z.array(z.string()).default([]),
      seasonality: z.string().default('All seasons'),
    }),
  ),
  occasion: z.object({
    type: z.string().min(1),
    customLabel: z.string().optional(),
    title: z.string().optional(),
    dressCode: z.string().optional(),
    venue: z.string().optional(),
    eventTime: z.string().optional(),
    weatherNote: z.string().optional(),
  }),
  preferences: z.object({
    expressions: z.array(z.enum(STYLE_EXPRESSIONS)).max(2),
    favouriteColours: z.array(z.string()),
    fitPreference: z.string(),
    coveragePreference: z.string(),
    aestheticDirection: z.string(),
    personalInstructions: z.string(),
  }),
  refinementPrompt: z.string().max(400).optional(),
  currentOutfitIds: z.array(z.number()).optional(),
  requestAlternatives: z.boolean().optional(),
});

app.post('/api/ai/recommend', async (req, res) => {
  if (!applyRateLimit(recommendLimiter, req, res)) return;
  const parsed = recommendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid styling request details.' });
    return;
  }
  try {
    const result = await generateOutfitRecommendations({
      wardrobe: parsed.data.wardrobe,
      occasion: parsed.data.occasion,
      preferences: {
        ...parsed.data.preferences,
        expressions: parsed.data.preferences.expressions as StyleExpression[],
      },
      refinementPrompt: parsed.data.refinementPrompt,
      currentOutfitIds: parsed.data.currentOutfitIds,
      requestAlternatives: parsed.data.requestAlternatives,
    });
    res.json(result);
  } catch (error) {
    console.error('Gemini recommend error:', error instanceof Error ? error.message : 'Unknown error');
    const message = error instanceof Error ? error.message : 'Unable to generate styling recommendations.';
    const status = message.includes('not configured')
      ? 503
      : message.includes('No confirmed wardrobe items')
        ? 400
        : 502;
    res.status(status).json({ error: message });
  }
});

// --- Server-side Clothzy Virtual Try-On Proxy ---
const tryOnSchema = z.object({
  personImageUrl: z.string().default(''),
  garmentImageUrl: z.string().default(''),
  garmentTitle: z.string().max(120).default('Selected Garment'),
  garmentCategory: z.enum(GARMENT_CATEGORIES).default('Tops'),
  confirmationStatus: z.string().default('pending'),
  isShelfImage: z.boolean().optional(),
  consentGiven: z.boolean().default(false),
});

app.post('/api/tryon', async (req, res) => {
  if (!applyRateLimit(tryOnStartLimiter, req, res)) return;
  const parsed = tryOnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid virtual try-on request payload.' });
    return;
  }
  const outcome = await startClothzyTryOn({
    ...parsed.data,
    garmentCategory: parsed.data.garmentCategory as GarmentCategory,
  });
  if (!outcome.ok) {
    res.status(outcome.status).json(outcome);
    return;
  }
  res.status(outcome.status).json(outcome);
});

app.get('/api/tryon/:id', async (req, res) => {
  if (!applyRateLimit(tryOnPollLimiter, req, res)) return;
  const outcome = await pollClothzyTryOnStatus(String(req.params.id || ''));
  if (!outcome.ok) {
    res.status(outcome.status).json(outcome);
    return;
  }
  res.json(outcome);
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VYRA server running at http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VYRA server:', err);
  process.exit(1);
});
