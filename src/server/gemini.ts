import { GoogleGenAI } from '@google/genai';
import { GARMENT_CATEGORIES } from '../lib/types.ts';
import type { Occasion, StylePreferences, WardrobeItem } from '../lib/types.ts';
import {
  getConfirmedWardrobe,
  sanitizeRecommendationsToConfirmedWardrobe,
} from '../lib/stylistRules.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) {
    throw new Error('Unsupported image format. Please upload a JPEG, PNG, or WebP photograph.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return { mimeType, base64: match[2] };
}

export interface RecognizedGarment {
  name: string;
  category: string;
  colour: string;
  description: string;
  aiConfidence: 'high' | 'medium' | 'low';
  characteristics: string[];
  seasonality: string;
  box2d?: [number, number, number, number];
}

export async function recognizeWardrobeImage(
  imageDataUrl: string,
  mode: 'individual' | 'shelf',
): Promise<{ items: RecognizedGarment[] }> {
  const ai = getGeminiClient();
  const { mimeType, base64 } = parseDataUrl(imageDataUrl);

  const instruction =
    mode === 'shelf'
      ? `You are VYRA's wardrobe vision specialist. Inspect this wardrobe shelf, rack, or closet photograph and detect each clearly visible individual clothing item or accessory separately.
For EVERY detected item, provide:
- name: concise editorial item name (e.g., "Ivory Silk Button-Down")
- category: strictly one of ${GARMENT_CATEGORIES.join(', ')}
- colour: dominant visible colour name
- description: 1 short sentence describing cut, fabric appearance, and details
- aiConfidence: "high", "medium", or "low" based on visibility/occlusion (use "medium" or "low" if partially obscured!)
- characteristics: 2 to 4 short factual traits (e.g., ["Long sleeve", "Structured", "Neutral"])
- seasonality: e.g. "All seasons", "Autumn / Winter", or "Spring / Summer"
- box2d: normalized bounding box [ymin, xmin, ymax, xmax] scaled 0 to 1000 tightly framing that single garment so it can be cropped individually.`
      : `You are VYRA's wardrobe vision specialist. Inspect this single garment photograph and identify it accurately.
Return an array containing 1 detected item with:
- name: concise editorial item name
- category: strictly one of ${GARMENT_CATEGORIES.join(', ')}
- colour: dominant visible colour name
- description: 1 short sentence describing silhouette, apparent fabric, and details
- aiConfidence: "high", "medium", or "low" (be honest if lighting or angle makes identification uncertain)
- characteristics: 2 to 4 short factual traits
- seasonality: e.g. "All seasons", "Autumn / Winter", or "Spring / Summer"
- box2d: [0, 0, 1000, 1000] unless the item sits in a smaller region.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64,
      },
      {
        type: 'text',
        text: instruction,
      },
    ],
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                category: { type: 'string' },
                colour: { type: 'string' },
                description: { type: 'string' },
                aiConfidence: { type: 'string' },
                characteristics: { type: 'array', items: { type: 'string' } },
                seasonality: { type: 'string' },
                box2d: { type: 'array', items: { type: 'number' } },
              },
              required: ['name', 'category', 'colour', 'description', 'aiConfidence', 'characteristics', 'seasonality'],
            },
          },
        },
        required: ['items'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{"items":[]}';
  const parsed = JSON.parse(raw) as { items?: RecognizedGarment[] };
  const validCategories = new Set<string>(GARMENT_CATEGORIES);

  const normalized: RecognizedGarment[] = (parsed.items ?? []).map((item) => {
    const aiConfidence: RecognizedGarment['aiConfidence'] =
      item.aiConfidence === 'high' || item.aiConfidence === 'low' ? item.aiConfidence : 'medium';
    return {
      name: String(item.name || 'Unnamed garment').slice(0, 80),
      category: validCategories.has(item.category) ? item.category : 'Tops',
      colour: String(item.colour || 'Neutral').slice(0, 40),
      description: String(item.description || '').slice(0, 220),
      aiConfidence,
      characteristics: Array.isArray(item.characteristics)
        ? item.characteristics.slice(0, 5).map((c) => String(c).slice(0, 40))
        : [],
      seasonality: String(item.seasonality || 'All seasons').slice(0, 40),
      box2d:
        Array.isArray(item.box2d) && item.box2d.length === 4
          ? (item.box2d.map((n) => Math.max(0, Math.min(1000, Number(n) || 0))) as [number, number, number, number])
          : undefined,
    };
  });

  return { items: normalized };
}

export async function generateOutfitRecommendations(params: {
  wardrobe: WardrobeItem[];
  occasion: Omit<Partial<Occasion>, 'type'> & { type: string };
  preferences: StylePreferences;
  refinementPrompt?: string;
  currentOutfitIds?: number[];
  requestAlternatives?: boolean;
}) {
  const confirmed = getConfirmedWardrobe(params.wardrobe);
  if (confirmed.length === 0) {
    throw new Error('No confirmed wardrobe items available. Confirm at least one garment in Wardrobe Review first.');
  }

  const ai = getGeminiClient();

  const inventorySummary = confirmed.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    colour: item.colour,
    description: item.description,
    characteristics: item.characteristics,
    seasonality: item.seasonality,
  }));

  const prompt = `You are VYRA, a calm, discerning personal fashion stylist. Your core rule is STRICT:
ONLY recommend garments using the exact numeric "id" values from the CONFIRMED WARDROBE list below. NEVER invent items or reference unconfirmed garments.

CONFIRMED WARDROBE (JSON):
${JSON.stringify(inventorySummary, null, 2)}

OCCASION:
- Type: ${params.occasion.type}${params.occasion.customLabel ? ` (${params.occasion.customLabel})` : ''}
- Title: ${params.occasion.title || 'Upcoming outing'}
- Dress code: ${params.occasion.dressCode || 'Not specified'}
- Venue: ${params.occasion.venue || 'Not specified'}
- Time: ${params.occasion.eventTime || 'Not specified'}
- Weather: ${params.occasion.weatherNote || 'Not specified'}

STYLE PREFERENCES:
- Desired expressions (max 2): ${params.preferences.expressions.join(', ') || 'Balanced'}
- Favourite colours: ${params.preferences.favouriteColours.join(', ') || 'Open'}
- Fit: ${params.preferences.fitPreference}
- Coverage: ${params.preferences.coveragePreference}
- Direction: ${params.preferences.aestheticDirection}
- Personal instructions: ${params.preferences.personalInstructions || 'None'}

${params.refinementPrompt ? `USER REFINEMENT REQUEST:\n"${params.refinementPrompt}"\nAdapt the outfits closely to satisfy this instruction using ONLY confirmed wardrobe items.` : ''}
${params.requestAlternatives ? 'Provide fresh alternative combinations different from previous selections whenever the wardrobe allows.' : ''}
${params.currentOutfitIds?.length ? `Previously shown outfit item IDs: ${JSON.stringify(params.currentOutfitIds)}` : ''}

Return 2 to 3 distinct outfit recommendations. Keep explanations clear, warm, concise (2 sentences max), and grounded in actual colours, drape, and occasion fit. Never claim an outfit has already been virtually or physically tried on.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are VYRA, a private luxury fashion stylist. Never fabricate clothes outside the confirmed wardrobe IDs provided. Respond only in valid JSON matching the schema.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          outfits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                expressionTag: { type: 'string' },
                itemIds: { type: 'array', items: { type: 'number' } },
                explanation: { type: 'string' },
                stylingNote: { type: 'string' },
              },
              required: ['title', 'expressionTag', 'itemIds', 'explanation'],
            },
          },
          summary: { type: 'string' },
        },
        required: ['outfits', 'summary'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{"outfits":[],"summary":""}';
  const parsed = JSON.parse(raw) as {
    outfits?: Array<{
      title: string;
      expressionTag: string;
      itemIds: number[];
      explanation: string;
      stylingNote?: string;
    }>;
    summary?: string;
  };

  const candidates = (parsed.outfits ?? []).map((o, idx) => ({
    id: Date.now() + idx,
    title: String(o.title || `Curated Look ${idx + 1}`).slice(0, 70),
    occasionType: params.occasion.type,
    expressionTag: String(o.expressionTag || params.preferences.expressions.join(' · ') || 'Balanced').slice(0, 50),
    itemIds: Array.isArray(o.itemIds) ? o.itemIds.map((id) => Number(id)).filter((n) => Number.isFinite(n)) : [],
    explanation: String(o.explanation || '').slice(0, 400),
    stylingNote: o.stylingNote ? String(o.stylingNote).slice(0, 180) : undefined,
    refinementPrompt: params.refinementPrompt || '',
    source: 'gemini' as const,
  }));

  const safeOutfits = sanitizeRecommendationsToConfirmedWardrobe(candidates, confirmed);
  return {
    outfits: safeOutfits,
    summary: String(parsed.summary || '').slice(0, 260),
  };
}
