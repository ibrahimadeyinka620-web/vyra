import type {
  Occasion,
  SavedLook,
  StylePreferences,
  UserPhoto,
  UserProfile,
  WardrobeItem,
} from './types.ts';
import { GARMENT_CATEGORIES } from './types.ts';

const STORAGE_KEY = 'vyra_workspace_v1';
export const LOCAL_SCHEMA_VERSION = 1;

export interface LocalWorkspaceState {
  version?: number;
  profile: UserProfile;
  preferences: StylePreferences;
  wardrobe: WardrobeItem[];
  photos: UserPhoto[];
  occasions: Occasion[];
  savedLooks: SavedLook[];
}

const VALID_CATEGORIES = new Set<string>(GARMENT_CATEGORIES);
const VALID_STATUSES = new Set<string>(['pending', 'confirmed', 'rejected']);

export function sanitizeLoadedWorkspace(raw: unknown): Partial<LocalWorkspaceState> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const result: Partial<LocalWorkspaceState> = { version: LOCAL_SCHEMA_VERSION };

  if (obj['profile'] && typeof obj['profile'] === 'object' && !Array.isArray(obj['profile'])) {
    result.profile = obj['profile'] as UserProfile;
  }

  if (obj['preferences'] && typeof obj['preferences'] === 'object' && !Array.isArray(obj['preferences'])) {
    const prefs = obj['preferences'] as Partial<StylePreferences>;
    result.preferences = {
      expressions: Array.isArray(prefs.expressions) ? prefs.expressions.slice(0, 2) : [],
      favouriteColours: Array.isArray(prefs.favouriteColours) ? prefs.favouriteColours.filter((c) => typeof c === 'string') : [],
      fitPreference: typeof prefs.fitPreference === 'string' ? prefs.fitPreference : 'Tailored',
      coveragePreference: typeof prefs.coveragePreference === 'string' ? prefs.coveragePreference : 'Balanced',
      aestheticDirection: typeof prefs.aestheticDirection === 'string' ? prefs.aestheticDirection : 'Timeless classic',
      personalInstructions: typeof prefs.personalInstructions === 'string' ? prefs.personalInstructions : '',
    };
  }

  if (Array.isArray(obj['wardrobe'])) {
    result.wardrobe = obj['wardrobe'].filter((entry): entry is WardrobeItem => {
      if (!entry || typeof entry !== 'object') return false;
      const item = entry as Partial<WardrobeItem>;
      return (
        typeof item.id === 'number' &&
        Number.isFinite(item.id) &&
        typeof item.name === 'string' &&
        typeof item.category === 'string' &&
        VALID_CATEGORIES.has(item.category) &&
        typeof item.colour === 'string' &&
        typeof item.imageUrl === 'string' &&
        typeof item.confirmationStatus === 'string' &&
        VALID_STATUSES.has(item.confirmationStatus)
      );
    });
  }

  if (Array.isArray(obj['photos'])) {
    result.photos = obj['photos'].filter((entry): entry is UserPhoto => {
      if (!entry || typeof entry !== 'object') return false;
      const photo = entry as Partial<UserPhoto>;
      return (
        typeof photo.id === 'number' &&
        Number.isFinite(photo.id) &&
        typeof photo.label === 'string' &&
        typeof photo.imageUrl === 'string' &&
        (photo.purpose === 'person' || photo.purpose === 'shelf')
      );
    });
  }

  if (Array.isArray(obj['occasions'])) {
    result.occasions = obj['occasions'].filter((entry): entry is Occasion => {
      if (!entry || typeof entry !== 'object') return false;
      const occ = entry as Partial<Occasion>;
      return (
        typeof occ.id === 'number' &&
        Number.isFinite(occ.id) &&
        typeof occ.type === 'string' &&
        typeof occ.title === 'string'
      );
    });
  }

  if (Array.isArray(obj['savedLooks'])) {
    result.savedLooks = obj['savedLooks'].filter((entry): entry is SavedLook => {
      if (!entry || typeof entry !== 'object') return false;
      const look = entry as Partial<SavedLook>;
      return (
        typeof look.id === 'number' &&
        Number.isFinite(look.id) &&
        typeof look.title === 'string' &&
        Array.isArray(look.itemSnapshots)
      );
    });
  }

  return result;
}

export function loadLocalWorkspace(): Partial<LocalWorkspaceState> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeLoadedWorkspace(parsed);
  } catch {
    return null;
  }
}

export function saveLocalWorkspace(state: LocalWorkspaceState): boolean {
  try {
    const payload: LocalWorkspaceState = {
      ...state,
      version: LOCAL_SCHEMA_VERSION,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // Gracefully fall back to in-memory state if browser storage quota is exceeded by large images.
    return false;
  }
}

export function clearLocalWorkspace(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
