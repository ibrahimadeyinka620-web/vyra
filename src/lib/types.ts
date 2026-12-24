export const GARMENT_CATEGORIES = [
  'Tops',
  'Shirts',
  'Trousers',
  'Dresses',
  'Skirts',
  'Outerwear',
  'Shoes',
  'Bags',
  'Accessories',
] as const;

export type GarmentCategory = (typeof GARMENT_CATEGORIES)[number];

export const OCCASION_TYPES = [
  'Party',
  'Wedding',
  'Date',
  'Work',
  'School',
  'Casual',
  'Other',
] as const;

export type OccasionType = (typeof OCCASION_TYPES)[number];

export const STYLE_EXPRESSIONS = [
  'Elegant',
  'Bold',
  'Modest',
  'Classy',
  'Confident',
  'Relaxed',
] as const;

export type StyleExpression = (typeof STYLE_EXPRESSIONS)[number];

export const FIT_PREFERENCES = ['Tailored', 'Relaxed', 'Oversized', 'Structured', 'Flowy'] as const;
export const COVERAGE_PREFERENCES = ['Modest & full', 'Balanced', 'Light & open'] as const;
export const AESTHETIC_DIRECTIONS = ['Timeless classic', 'Balanced modern', 'Forward trendy'] as const;

export type ScreenId =
  | 'home'
  | 'wardrobe'
  | 'review'
  | 'occasion'
  | 'preferences'
  | 'recommendations'
  | 'tryon'
  | 'refine'
  | 'saved'
  | 'profile';

export type ConfirmationStatus = 'pending' | 'confirmed' | 'rejected';
export type AiConfidence = 'high' | 'medium' | 'low' | 'manual';
export type SourceType = 'individual' | 'shelf_extracted' | 'manual';

export interface WardrobeItem {
  id: number;
  name: string;
  category: GarmentCategory;
  colour: string;
  description: string;
  imageUrl: string;
  sourceType: SourceType;
  parentShelfPhotoId?: number | null;
  confirmationStatus: ConfirmationStatus;
  aiConfidence: AiConfidence;
  characteristics: string[];
  seasonality: string;
  isDemo?: boolean;
  createdAt?: string;
}

export interface UserPhoto {
  id: number;
  label: string;
  purpose: 'person' | 'shelf';
  imageUrl: string;
  isDefault: boolean;
  consentGiven: boolean;
  createdAt?: string;
}

export interface Occasion {
  id: number;
  type: OccasionType;
  customLabel: string;
  title: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  dressCode: string;
  weatherNote: string;
  notes: string;
}

export interface StylePreferences {
  expressions: StyleExpression[];
  favouriteColours: string[];
  fitPreference: string;
  coveragePreference: string;
  aestheticDirection: string;
  personalInstructions: string;
}

export interface OutfitRecommendation {
  id: number;
  title: string;
  occasionType: string;
  expressionTag: string;
  itemIds: number[];
  explanation: string;
  stylingNote?: string;
  refinementPrompt?: string;
  tryOnImageUrl?: string;
  source?: 'gemini' | 'local';
  createdAt?: string;
}

export interface SavedLook {
  id: number;
  outfitId?: number | null;
  title: string;
  occasionType: string;
  expressionTag: string;
  explanation: string;
  itemSnapshots: Array<{
    id: number;
    name: string;
    category: string;
    colour: string;
    imageUrl: string;
  }>;
  tryOnResultUrl: string;
  isFavourite: boolean;
  eventDate: string;
  notes: string;
  isDemo?: boolean;
  createdAt?: string;
}

export interface UserProfile {
  email: string;
  displayName: string;
  photoUrl: string;
  bio: string;
  city: string;
  privateByDefault: boolean;
  keepPhotosForRefinement: boolean;
  notificationsEnabled: boolean;
  occasionReminders: boolean;
  weeklyDigest: boolean;
}
