import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  occasions,
  outfits,
  savedLooks,
  stylePreferences,
  userPhotos,
  users,
  wardrobeItems,
} from './schema.ts';
import type { GarmentCategory, OccasionType, StyleExpression } from '../lib/types.ts';

function sanitizeDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error('Unable to complete database request. Please try again shortly.', {
    cause: error,
  });
}

export async function getOrCreateUser(uid: string, email: string, displayName = '', photoUrl = '') {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        photoUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    sanitizeDbError('getOrCreateUser', error);
  }
}

export async function getWorkspaceForUid(uid: string, email: string, displayName = '', photoUrl = '') {
  const user = await getOrCreateUser(uid, email, displayName, photoUrl);
  try {
    const [prefsRows, itemsRows, photosRows, occasionsRows, outfitsRows, savedRows] =
      await Promise.all([
        db.select().from(stylePreferences).where(eq(stylePreferences.userId, user.id)),
        db
          .select()
          .from(wardrobeItems)
          .where(eq(wardrobeItems.userId, user.id))
          .orderBy(desc(wardrobeItems.createdAt)),
        db
          .select()
          .from(userPhotos)
          .where(eq(userPhotos.userId, user.id))
          .orderBy(desc(userPhotos.createdAt)),
        db
          .select()
          .from(occasions)
          .where(eq(occasions.userId, user.id))
          .orderBy(desc(occasions.createdAt)),
        db
          .select()
          .from(outfits)
          .where(eq(outfits.userId, user.id))
          .orderBy(desc(outfits.createdAt)),
        db
          .select()
          .from(savedLooks)
          .where(eq(savedLooks.userId, user.id))
          .orderBy(desc(savedLooks.createdAt)),
      ]);

    return {
      profile: {
        email: user.email,
        displayName: user.displayName || displayName || 'VYRA Member',
        photoUrl: user.photoUrl || photoUrl || '',
        bio: user.bio || '',
        city: user.city || '',
        privateByDefault: user.privateByDefault,
        keepPhotosForRefinement: user.keepPhotosForRefinement,
        notificationsEnabled: user.notificationsEnabled,
        occasionReminders: user.occasionReminders,
        weeklyDigest: user.weeklyDigest,
      },
      preferences: prefsRows[0]
        ? {
            expressions: (prefsRows[0].expressions ?? []).slice(0, 2) as StyleExpression[],
            favouriteColours: prefsRows[0].favouriteColours ?? [],
            fitPreference: prefsRows[0].fitPreference,
            coveragePreference: prefsRows[0].coveragePreference,
            aestheticDirection: prefsRows[0].aestheticDirection,
            personalInstructions: prefsRows[0].personalInstructions,
          }
        : {
            expressions: ['Elegant', 'Classy'] as StyleExpression[],
            favouriteColours: ['Deep plum', 'Ivory'],
            fitPreference: 'Tailored',
            coveragePreference: 'Balanced',
            aestheticDirection: 'Timeless classic',
            personalInstructions: '',
          },
      wardrobe: itemsRows.map((row) => ({
        ...row,
        category: row.category as GarmentCategory,
        sourceType: row.sourceType as 'individual' | 'shelf_extracted' | 'manual',
        confirmationStatus: row.confirmationStatus as 'pending' | 'confirmed' | 'rejected',
        aiConfidence: row.aiConfidence as 'high' | 'medium' | 'low' | 'manual',
      })),
      photos: photosRows.map((row) => ({
        ...row,
        purpose: row.purpose as 'person' | 'shelf',
      })),
      occasions: occasionsRows.map((row) => ({
        ...row,
        type: row.type as OccasionType,
      })),
      outfits: outfitsRows,
      savedLooks: savedRows,
    };
  } catch (error) {
    sanitizeDbError('getWorkspaceForUid', error);
  }
}

export async function updateUserProfile(
  uid: string,
  email: string,
  patch: {
    displayName?: string;
    bio?: string;
    city?: string;
    privateByDefault?: boolean;
    keepPhotosForRefinement?: boolean;
    notificationsEnabled?: boolean;
    occasionReminders?: boolean;
    weeklyDigest?: boolean;
  },
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [updated] = await db
      .update(users)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(users.id, user.id))
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('updateUserProfile', error);
  }
}

export async function upsertUserPreferences(
  uid: string,
  email: string,
  prefs: {
    expressions: string[];
    favouriteColours: string[];
    fitPreference: string;
    coveragePreference: string;
    aestheticDirection: string;
    personalInstructions: string;
  },
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [updated] = await db
      .insert(stylePreferences)
      .values({
        userId: user.id,
        expressions: prefs.expressions.slice(0, 2),
        favouriteColours: prefs.favouriteColours,
        fitPreference: prefs.fitPreference,
        coveragePreference: prefs.coveragePreference,
        aestheticDirection: prefs.aestheticDirection,
        personalInstructions: prefs.personalInstructions,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: stylePreferences.userId,
        set: {
          expressions: prefs.expressions.slice(0, 2),
          favouriteColours: prefs.favouriteColours,
          fitPreference: prefs.fitPreference,
          coveragePreference: prefs.coveragePreference,
          aestheticDirection: prefs.aestheticDirection,
          personalInstructions: prefs.personalInstructions,
          updatedAt: new Date(),
        },
      })
      .returning();
    return updated;
  } catch (error) {
    sanitizeDbError('upsertUserPreferences', error);
  }
}

export async function insertWardrobeItems(
  uid: string,
  email: string,
  items: Array<{
    name: string;
    category: string;
    colour: string;
    description: string;
    imageUrl: string;
    sourceType: string;
    parentShelfPhotoId?: number | null;
    confirmationStatus: string;
    aiConfidence: string;
    characteristics: string[];
    seasonality: string;
    isDemo?: boolean;
  }>,
) {
  const user = await getOrCreateUser(uid, email);
  try {
    return await db
      .insert(wardrobeItems)
      .values(
        items.map((item) => ({
          userId: user.id,
          ...item,
        })),
      )
      .returning();
  } catch (error) {
    sanitizeDbError('insertWardrobeItems', error);
  }
}

export async function updateWardrobeItemById(
  uid: string,
  email: string,
  itemId: number,
  patch: Partial<{
    name: string;
    category: string;
    colour: string;
    description: string;
    imageUrl: string;
    confirmationStatus: string;
    characteristics: string[];
    seasonality: string;
  }>,
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [updated] = await db
      .update(wardrobeItems)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(wardrobeItems.id, itemId), eq(wardrobeItems.userId, user.id)))
      .returning();
    return updated ?? null;
  } catch (error) {
    sanitizeDbError('updateWardrobeItemById', error);
  }
}

export async function deleteWardrobeItemById(uid: string, email: string, itemId: number) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [deleted] = await db
      .delete(wardrobeItems)
      .where(and(eq(wardrobeItems.id, itemId), eq(wardrobeItems.userId, user.id)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deleteWardrobeItemById', error);
  }
}

export async function insertUserPhoto(
  uid: string,
  email: string,
  photo: { label: string; purpose: 'person' | 'shelf'; imageUrl: string; isDefault: boolean; consentGiven: boolean },
) {
  const user = await getOrCreateUser(uid, email);
  try {
    if (photo.isDefault && photo.purpose === 'person') {
      await db
        .update(userPhotos)
        .set({ isDefault: false })
        .where(and(eq(userPhotos.userId, user.id), eq(userPhotos.purpose, 'person')));
    }
    const [created] = await db
      .insert(userPhotos)
      .values({ userId: user.id, ...photo })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('insertUserPhoto', error);
  }
}

export async function setDefaultPersonPhoto(uid: string, email: string, photoId: number) {
  const user = await getOrCreateUser(uid, email);
  try {
    await db
      .update(userPhotos)
      .set({ isDefault: false })
      .where(and(eq(userPhotos.userId, user.id), eq(userPhotos.purpose, 'person')));
    const [updated] = await db
      .update(userPhotos)
      .set({ isDefault: true })
      .where(and(eq(userPhotos.id, photoId), eq(userPhotos.userId, user.id)))
      .returning();
    return updated ?? null;
  } catch (error) {
    sanitizeDbError('setDefaultPersonPhoto', error);
  }
}

export async function deleteUserPhotoById(uid: string, email: string, photoId: number) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [deleted] = await db
      .delete(userPhotos)
      .where(and(eq(userPhotos.id, photoId), eq(userPhotos.userId, user.id)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deleteUserPhotoById', error);
  }
}

export async function insertOccasion(
  uid: string,
  email: string,
  occasion: {
    type: string;
    customLabel: string;
    title: string;
    eventDate: string;
    eventTime: string;
    venue: string;
    dressCode: string;
    weatherNote: string;
    notes: string;
  },
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [created] = await db
      .insert(occasions)
      .values({ userId: user.id, ...occasion })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('insertOccasion', error);
  }
}

export async function deleteOccasionById(uid: string, email: string, occasionId: number) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [deleted] = await db
      .delete(occasions)
      .where(and(eq(occasions.id, occasionId), eq(occasions.userId, user.id)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deleteOccasionById', error);
  }
}

export async function insertSavedLook(
  uid: string,
  email: string,
  look: {
    title: string;
    occasionType: string;
    expressionTag: string;
    explanation: string;
    itemSnapshots: Array<{ id: number; name: string; category: string; colour: string; imageUrl: string }>;
    tryOnResultUrl: string;
    isFavourite: boolean;
    eventDate: string;
    notes: string;
  },
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [created] = await db
      .insert(savedLooks)
      .values({ userId: user.id, ...look })
      .returning();
    return created;
  } catch (error) {
    sanitizeDbError('insertSavedLook', error);
  }
}

export async function updateSavedLookById(
  uid: string,
  email: string,
  lookId: number,
  patch: Partial<{ isFavourite: boolean; eventDate: string; notes: string; tryOnResultUrl: string }>,
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [updated] = await db
      .update(savedLooks)
      .set(patch)
      .where(and(eq(savedLooks.id, lookId), eq(savedLooks.userId, user.id)))
      .returning();
    return updated ?? null;
  } catch (error) {
    sanitizeDbError('updateSavedLookById', error);
  }
}

export async function deleteSavedLookById(uid: string, email: string, lookId: number) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [deleted] = await db
      .delete(savedLooks)
      .where(and(eq(savedLooks.id, lookId), eq(savedLooks.userId, user.id)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deleteSavedLookById', error);
  }
}

export async function deleteAllUserData(uid: string, email: string) {
  const user = await getOrCreateUser(uid, email);
  try {
    await Promise.all([
      db.delete(savedLooks).where(eq(savedLooks.userId, user.id)),
      db.delete(outfits).where(eq(outfits.userId, user.id)),
      db.delete(occasions).where(eq(occasions.userId, user.id)),
      db.delete(wardrobeItems).where(eq(wardrobeItems.userId, user.id)),
      db.delete(userPhotos).where(eq(userPhotos.userId, user.id)),
    ]);
    return { cleared: true };
  } catch (error) {
    sanitizeDbError('deleteAllUserData', error);
  }
}
