import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  photoUrl: text('photo_url').default(''),
  bio: text('bio').default(''),
  city: text('city').default(''),
  privateByDefault: boolean('private_by_default').default(true).notNull(),
  keepPhotosForRefinement: boolean('keep_photos_for_refinement').default(true).notNull(),
  notificationsEnabled: boolean('notifications_enabled').default(true).notNull(),
  occasionReminders: boolean('occasion_reminders').default(true).notNull(),
  weeklyDigest: boolean('weekly_digest').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stylePreferences = pgTable('style_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  expressions: jsonb('expressions').$type<string[]>().default([]).notNull(),
  favouriteColours: jsonb('favourite_colours').$type<string[]>().default([]).notNull(),
  fitPreference: text('fit_preference').default('Tailored').notNull(),
  coveragePreference: text('coverage_preference').default('Balanced').notNull(),
  aestheticDirection: text('aesthetic_direction').default('Timeless classic').notNull(),
  personalInstructions: text('personal_instructions').default('').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const wardrobeItems = pgTable('wardrobe_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  colour: text('colour').notNull(),
  description: text('description').default('').notNull(),
  imageUrl: text('image_url').notNull(),
  sourceType: text('source_type').default('individual').notNull(), // 'individual' | 'shelf_extracted' | 'manual'
  parentShelfPhotoId: integer('parent_shelf_photo_id'),
  confirmationStatus: text('confirmation_status').default('pending').notNull(), // 'pending' | 'confirmed' | 'rejected'
  aiConfidence: text('ai_confidence').default('manual').notNull(), // 'high' | 'medium' | 'low' | 'manual'
  characteristics: jsonb('characteristics').$type<string[]>().default([]).notNull(),
  seasonality: text('seasonality').default('All seasons').notNull(),
  isDemo: boolean('is_demo').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userPhotos = pgTable('user_photos', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  purpose: text('purpose').default('person').notNull(), // 'person' | 'shelf'
  imageUrl: text('image_url').notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  consentGiven: boolean('consent_given').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const occasions = pgTable('occasions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(),
  customLabel: text('custom_label').default('').notNull(),
  title: text('title').notNull(),
  eventDate: text('event_date').default('').notNull(),
  eventTime: text('event_time').default('').notNull(),
  venue: text('venue').default('').notNull(),
  dressCode: text('dress_code').default('').notNull(),
  weatherNote: text('weather_note').default('').notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const outfits = pgTable('outfits', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  occasionId: integer('occasion_id').references(() => occasions.id, { onDelete: 'set null' }),
  occasionType: text('occasion_type').notNull(),
  title: text('title').notNull(),
  expressionTag: text('expression_tag').default('').notNull(),
  itemIds: jsonb('item_ids').$type<number[]>().default([]).notNull(),
  explanation: text('explanation').notNull(),
  refinementPrompt: text('refinement_prompt').default('').notNull(),
  tryOnImageUrl: text('try_on_image_url').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savedLooks = pgTable('saved_looks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  outfitId: integer('outfit_id').references(() => outfits.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  occasionType: text('occasion_type').notNull(),
  expressionTag: text('expression_tag').default('').notNull(),
  explanation: text('explanation').notNull(),
  itemSnapshots: jsonb('item_snapshots')
    .$type<Array<{ id: number; name: string; category: string; colour: string; imageUrl: string }>>()
    .default([])
    .notNull(),
  tryOnResultUrl: text('try_on_result_url').default('').notNull(),
  isFavourite: boolean('is_favourite').default(false).notNull(),
  eventDate: text('event_date').default('').notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  preferences: one(stylePreferences, {
    fields: [users.id],
    references: [stylePreferences.userId],
  }),
  wardrobeItems: many(wardrobeItems),
  userPhotos: many(userPhotos),
  occasions: many(occasions),
  outfits: many(outfits),
  savedLooks: many(savedLooks),
}));
