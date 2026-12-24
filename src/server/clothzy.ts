import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import {
  CLOTHZY_SUPPORTED_CATEGORIES,
  validateImageDataUrl,
} from '../lib/stylistRules.ts';
import type { GarmentCategory } from '../lib/types.ts';

const DEFAULT_CLOTHSY_API_BASE = 'https://api.clothsyai.fabricvton.com/api/v1';

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  return false;
}

export function getClothsyApiKey(): string {
  return (process.env['CLOTHSY_API_KEY'] || process.env['CLOTHZY_API_KEY'] || '').trim();
}

function getSafeClothsyApiBase(): string {
  const raw = (
    process.env['CLOTHSY_API_BASE_URL'] ||
    process.env['CLOTHZY_API_BASE_URL'] ||
    DEFAULT_CLOTHSY_API_BASE
  ).trim();
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:') {
    throw new Error('CLOTHSY_API_BASE_URL must use HTTPS.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('CLOTHSY_API_BASE_URL points to a disallowed host.');
  }
  // Ensure we have exactly one /api/v1 suffix whether caller passes origin or full /api/v1 URL.
  const trimmedPath = parsed.pathname.replace(/\/+$/, '');
  const apiPath = trimmedPath.endsWith('/api/v1')
    ? trimmedPath
    : trimmedPath === '' || trimmedPath === '/'
      ? '/api/v1'
      : trimmedPath;
  return `${parsed.origin}${apiPath}`;
}

async function resolveImageToBuffer(
  imageValue: string,
  roleLabel: 'person' | 'garment',
): Promise<{ buffer: Buffer; mimeType: string; filename: string } | { externalUrl: string }> {
  const check = validateImageDataUrl(imageValue);
  if (!check.valid) {
    throw new Error(`Invalid ${roleLabel} image: ${check.reason}`);
  }

  const trimmed = imageValue.trim();

  if (/^https:\/\//i.test(trimmed)) {
    const parsed = new URL(trimmed);
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      throw new Error(`Disallowed ${roleLabel} image host.`);
    }
    return { externalUrl: trimmed };
  }

  if (trimmed.startsWith('/src/assets/images/')) {
    const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const relativeName = trimmed.slice('/src/assets/images/'.length);
    const resolved = path.resolve(baseDir, relativeName);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new Error(`Invalid ${roleLabel} asset path.`);
    }
    const buffer = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';
    return { buffer, mimeType, filename: path.basename(resolved) };
  }

  const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
  if (!match) {
    throw new Error(
      `Invalid ${roleLabel} image format. Clothsy AI accepts JPEG or PNG images up to 4 MB.`,
    );
  }
  const mimeType = match[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength > 4 * 1024 * 1024) {
    throw new Error(`The ${roleLabel} image exceeds Clothsy AI's 4 MB upload limit.`);
  }
  return { buffer, mimeType, filename: `${roleLabel}.${ext}` };
}

async function uploadImageToClothsy(
  apiBase: string,
  apiKey: string,
  file: { buffer: Buffer; mimeType: string; filename: string },
): Promise<string> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimeType });
  form.append('file', blob, file.filename);

  const response = await fetch(`${apiBase}/images`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  const bodyText = await response.text().catch(() => '');
  let data: { id?: string; imageId?: string; error?: string; code?: string } = {};
  try {
    data = bodyText ? (JSON.parse(bodyText) as typeof data) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    const errDetail = data.error || bodyText.slice(0, 200) || `HTTP ${response.status}`;
    const err = new Error(`Clothsy AI image upload failed: ${errDetail}`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = data.code || 'CLOTHSY_UPLOAD_ERROR';
    err.status = response.status;
    throw err;
  }

  const imageId = data.id || data.imageId;
  if (!imageId) {
    throw new Error('Clothsy AI image upload did not return an image id.');
  }
  return imageId;
}

export interface ClothzyTryOnRequestBody {
  personImageUrl: string;
  garmentImageUrl: string;
  garmentTitle: string;
  garmentCategory: GarmentCategory;
  confirmationStatus: string;
  isShelfImage?: boolean;
  consentGiven: boolean;
}

export async function startClothzyTryOn(input: ClothzyTryOnRequestBody) {
  if (!input.personImageUrl?.trim()) {
    return {
      ok: false as const,
      status: 400,
      code: 'MISSING_PERSON_IMAGE',
      error: 'A personal photograph is required before starting Clothsy AI virtual try-on.',
    };
  }
  if (!input.garmentImageUrl?.trim()) {
    return {
      ok: false as const,
      status: 400,
      code: 'MISSING_GARMENT_IMAGE',
      error: 'An individual confirmed garment image is required before starting Clothsy AI virtual try-on.',
    };
  }
  if (input.confirmationStatus !== 'confirmed') {
    return {
      ok: false as const,
      status: 400,
      code: 'UNCONFIRMED_GARMENT',
      error: 'Only confirmed wardrobe garments can be submitted for virtual try-on.',
    };
  }
  if (input.isShelfImage) {
    return {
      ok: false as const,
      status: 400,
      code: 'SHELF_IMAGE_BLOCKED',
      error: 'Complete wardrobe shelf photographs cannot be used as a garment input. Select an individual cropped garment instead.',
    };
  }
  if (!input.consentGiven) {
    return {
      ok: false as const,
      status: 400,
      code: 'CONSENT_REQUIRED',
      error: 'Adult user consent is required before submitting your photo and garment to Clothsy AI.',
    };
  }

  const categorySupport = CLOTHZY_SUPPORTED_CATEGORIES.find(
    (entry) => entry.category === input.garmentCategory,
  );
  if (!categorySupport || categorySupport.clothzySupport === 'not_directly_supported') {
    return {
      ok: false as const,
      status: 400,
      code: 'UNSUPPORTED_CATEGORY',
      error: `Clothsy AI single-garment try-on does not directly render ${input.garmentCategory}. Select a top, shirt, outerwear piece, dress, trouser, or skirt.`,
    };
  }

  const apiKey = getClothsyApiKey();
  if (!apiKey) {
    return {
      ok: false as const,
      status: 503,
      code: 'CLOTHSY_NOT_CONFIGURED',
      error:
        'Clothsy AI credentials (CLOTHSY_API_KEY) are not configured on the server yet. Both required images passed validation, and the backend proxy is ready once you add your key in Settings > Secrets.',
      missingRequirements: ['CLOTHSY_API_KEY'],
      endpointContract: {
        uploadEndpoint: 'POST /api/v1/images (multipart/form-data, field: file -> 201 { id })',
        tryOnEndpoint: 'POST /api/v1/tryons (JSON: { personImageId | personImageUrl, garmentImageId | garmentImageUrl, title, consent: true } -> 202 { id, status: "pending" })',
        pollEndpoint: 'GET /api/v1/tryons/{id} -> { status: "success", resultUrl }',
      },
    };
  }

  try {
    const apiBase = getSafeClothsyApiBase();
    const resolvedPerson = await resolveImageToBuffer(input.personImageUrl, 'person');
    const resolvedGarment = await resolveImageToBuffer(input.garmentImageUrl, 'garment');

    const requestBody: Record<string, unknown> = {
      title: input.garmentTitle.slice(0, 120),
      consent: true,
    };

    if ('externalUrl' in resolvedPerson) {
      requestBody['personImageUrl'] = resolvedPerson.externalUrl;
    } else {
      requestBody['personImageId'] = await uploadImageToClothsy(apiBase, apiKey, resolvedPerson);
    }

    if ('externalUrl' in resolvedGarment) {
      requestBody['garmentImageUrl'] = resolvedGarment.externalUrl;
    } else {
      requestBody['garmentImageId'] = await uploadImageToClothsy(apiBase, apiKey, resolvedGarment);
    }

    const tryOnRes = await fetch(`${apiBase}/tryons`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify(requestBody),
    });

    const bodyText = await tryOnRes.text().catch(() => '');
    let parsed: {
      id?: string;
      status?: string;
      resultUrl?: string;
      error?: string;
      code?: string;
    } = {};
    try {
      parsed = bodyText ? (JSON.parse(bodyText) as typeof parsed) : {};
    } catch {
      parsed = {};
    }

    if (!tryOnRes.ok) {
      return {
        ok: false as const,
        status: tryOnRes.status,
        code: parsed.code || 'CLOTHSY_API_ERROR',
        error:
          parsed.error ||
          `Clothsy AI try-on request failed (HTTP ${tryOnRes.status})${bodyText ? `: ${bodyText.slice(0, 220)}` : ''}`,
      };
    }

    if (parsed.status === 'failed') {
      return {
        ok: false as const,
        status: 502,
        code: parsed.code || 'CLOTHSY_FAILED',
        error: parsed.error || 'Clothsy AI could not generate this try-on. Any used credit is refunded automatically.',
      };
    }

    if (!parsed.id && !parsed.resultUrl) {
      return {
        ok: false as const,
        status: 502,
        code: 'CLOTHSY_INVALID_RESPONSE',
        error: 'Clothsy AI did not return a try-on job ID or result URL.',
      };
    }

    return {
      ok: true as const,
      status: tryOnRes.status,
      id: parsed.id || '',
      tryOnStatus: parsed.status || (parsed.resultUrl ? 'success' : 'pending'),
      resultImageUrl: parsed.resultUrl || '',
    };
  } catch (error) {
    console.error('Clothsy AI proxy error:', error instanceof Error ? error.message : 'Unknown error');
    const errWithMeta = error as Error & { code?: string; status?: number };
    return {
      ok: false as const,
      status: errWithMeta.status && errWithMeta.status >= 400 && errWithMeta.status < 600 ? errWithMeta.status : 502,
      code: errWithMeta.code || 'CLOTHSY_NETWORK_ERROR',
      error:
        error instanceof Error
          ? error.message
          : 'Unable to reach Clothsy AI. Please retry.',
    };
  }
}

export async function pollClothzyTryOnStatus(jobId: string) {
  const safeId = jobId.trim();
  if (!safeId || !/^[A-Za-z0-9_-]{3,128}$/.test(safeId)) {
    return {
      ok: false as const,
      status: 400,
      code: 'INVALID_TRYON_ID',
      error: 'Invalid try-on job ID.',
    };
  }

  const apiKey = getClothsyApiKey();
  if (!apiKey) {
    return {
      ok: false as const,
      status: 503,
      code: 'CLOTHSY_NOT_CONFIGURED',
      error: 'CLOTHSY_API_KEY is not configured on the server.',
    };
  }

  try {
    const apiBase = getSafeClothsyApiBase();
    const res = await fetch(`${apiBase}/tryons/${encodeURIComponent(safeId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    const bodyText = await res.text().catch(() => '');
    let parsed: {
      id?: string;
      status?: string;
      resultUrl?: string;
      error?: string;
      code?: string;
    } = {};
    try {
      parsed = bodyText ? (JSON.parse(bodyText) as typeof parsed) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      return {
        ok: false as const,
        status: res.status,
        code: parsed.code || 'CLOTHSY_POLL_ERROR',
        error: parsed.error || `Failed to check try-on status (HTTP ${res.status}).`,
      };
    }

    if (parsed.status === 'failed') {
      return {
        ok: false as const,
        status: 200,
        id: parsed.id || safeId,
        tryOnStatus: 'failed' as const,
        code: parsed.code || 'CLOTHSY_FAILED',
        error:
          parsed.error ||
          'Clothsy AI could not complete this try-on. Credits for failed try-ons are refunded automatically.',
      };
    }

    return {
      ok: true as const,
      status: 200,
      id: parsed.id || safeId,
      tryOnStatus: parsed.status || 'pending',
      resultImageUrl: parsed.resultUrl || '',
    };
  } catch (error) {
    console.error('Clothsy AI poll error:', error instanceof Error ? error.message : 'Unknown error');
    return {
      ok: false as const,
      status: 502,
      code: 'CLOTHSY_NETWORK_ERROR',
      error: error instanceof Error ? error.message : 'Network error checking try-on status.',
    };
  }
}
