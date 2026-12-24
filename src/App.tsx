import { useEffect, useState } from 'react';
import {
  DEFAULT_USER_PROFILE,
  DEMO_OCCASIONS,
  DEMO_PREFERENCES,
  DEMO_SAVED_LOOKS,
  DEMO_WARDROBE_ITEMS,
} from './lib/demoData.ts';
import {
  clearLocalWorkspace,
  loadLocalWorkspace,
  saveLocalWorkspace,
} from './lib/localStore.ts';
import type {
  Occasion,
  OutfitRecommendation,
  SavedLook,
  ScreenId,
  StylePreferences,
  UserPhoto,
  UserProfile,
  WardrobeItem,
} from './lib/types.ts';
import { filterConfirmedOutfitItems } from './lib/stylistRules.ts';
import { LayoutShell } from './components/LayoutShell.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { WardrobeScreen } from './components/WardrobeScreen.tsx';
import { ReviewScreen } from './components/ReviewScreen.tsx';
import { OccasionScreen } from './components/OccasionScreen.tsx';
import { PreferencesScreen } from './components/PreferencesScreen.tsx';
import { RecommendationsScreen } from './components/RecommendationsScreen.tsx';
import { TryOnScreen } from './components/TryOnScreen.tsx';
import { RefineScreen } from './components/RefineScreen.tsx';
import { SavedLooksScreen } from './components/SavedLooksScreen.tsx';
import { ProfileScreen } from './components/ProfileScreen.tsx';

let lastGeneratedId = 0;
function nextId(): number {
  const now = Date.now();
  lastGeneratedId = now > lastGeneratedId ? now : lastGeneratedId + 1;
  return lastGeneratedId;
}

function getInitialState() {
  const saved = loadLocalWorkspace();
  const occasions = Array.isArray(saved?.occasions) ? saved.occasions : DEMO_OCCASIONS;
  return {
    profile: saved?.profile
      ? { ...DEFAULT_USER_PROFILE, ...saved.profile }
      : {
          ...DEFAULT_USER_PROFILE,
          displayName: '',
          bio: 'Your wardrobe, preferences, and saved looks are stored directly on this device.',
        },
    preferences: saved?.preferences ?? DEMO_PREFERENCES,
    wardrobe: Array.isArray(saved?.wardrobe) ? saved.wardrobe : DEMO_WARDROBE_ITEMS,
    photos: Array.isArray(saved?.photos) ? saved.photos : [],
    occasions,
    savedLooks: Array.isArray(saved?.savedLooks) ? saved.savedLooks : DEMO_SAVED_LOOKS,
    activeOccasion: occasions[0] ?? DEMO_OCCASIONS[0],
  };
}

export default function App() {
  const [initial] = useState(getInitialState);
  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [clothzyConfigured, setClothzyConfigured] = useState<boolean | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(initial.profile);
  const [preferences, setPreferences] = useState<StylePreferences>(initial.preferences);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>(initial.wardrobe);
  const [photos, setPhotos] = useState<UserPhoto[]>(initial.photos);
  const [occasions, setOccasions] = useState<Occasion[]>(initial.occasions);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>(initial.savedLooks);

  const [activeOccasion, setActiveOccasion] = useState<Occasion>(initial.activeOccasion);
  const [recommendations, setRecommendations] = useState<OutfitRecommendation[]>([]);
  const [recommendationsContextKey, setRecommendationsContextKey] = useState<string>('');
  const [selectedOutfit, setSelectedOutfit] = useState<OutfitRecommendation | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { clothzyConfigured?: boolean }) => {
        setClothzyConfigured(Boolean(data.clothzyConfigured));
      })
      .catch(() => setClothzyConfigured(false));
  }, []);

  useEffect(() => {
    const ok = saveLocalWorkspace({
      profile,
      preferences,
      wardrobe,
      photos,
      occasions,
      savedLooks,
    });
    if (!ok) {
      setStorageWarning(
        'Device storage is nearly full from large photos. Your latest changes stay active in this tab—removing older photos will free space.',
      );
    } else {
      setStorageWarning(null);
    }
  }, [profile, preferences, wardrobe, photos, occasions, savedLooks]);

  const pendingReviewCount = wardrobe.filter((i) => i.confirmationStatus === 'pending').length;

  function navigate(screen: ScreenId) {
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAddWardrobeItems(items: Array<Omit<WardrobeItem, 'id'>>) {
    const created: WardrobeItem[] = items.map((item) => ({
      ...item,
      id: nextId(),
    }));
    setWardrobe((prev) => [...created, ...prev]);
  }

  async function handleUpdateWardrobeItem(itemId: number, patch: Partial<WardrobeItem>) {
    setWardrobe((prev) => prev.map((i) => (i.id === itemId ? { ...i, ...patch } : i)));
  }

  async function handleDeleteWardrobeItem(itemId: number) {
    setWardrobe((prev) => prev.filter((i) => i.id !== itemId));
  }

  async function handleSaveOccasion(occasion: Omit<Occasion, 'id'>): Promise<Occasion> {
    const created: Occasion = { ...occasion, id: nextId() };
    setOccasions((prev) => [created, ...prev]);
    return created;
  }

  async function handleDeleteOccasion(occasionId: number) {
    setOccasions((prev) => {
      const next = prev.filter((o) => o.id !== occasionId);
      if (activeOccasion.id === occasionId) {
        setActiveOccasion(
          next[0] ?? {
            ...DEMO_OCCASIONS[0],
            id: nextId(),
            title: '',
            eventDate: '',
            eventTime: '',
            venue: '',
            dressCode: '',
            weatherNote: '',
            notes: '',
          },
        );
      }
      return next;
    });
  }

  async function handleSavePreferences(prefs: StylePreferences) {
    setPreferences(prefs);
  }

  async function handleSaveOutfit(outfit: OutfitRecommendation) {
    const items = filterConfirmedOutfitItems(outfit.itemIds, wardrobe);
    const payload = {
      title: outfit.title,
      occasionType: outfit.occasionType,
      expressionTag: outfit.expressionTag,
      explanation: outfit.explanation,
      itemSnapshots: items.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        colour: i.colour,
        imageUrl: i.imageUrl,
      })),
      tryOnResultUrl: outfit.tryOnImageUrl || '',
      isFavourite: false,
      eventDate: activeOccasion.eventDate || '',
      notes: '',
    };
    setSavedLooks((prev) => [{ id: nextId(), ...payload }, ...prev]);
  }

  async function handleUploadPersonPhoto(
    label: string,
    imageUrl: string,
    consentGiven: boolean,
  ): Promise<UserPhoto> {
    const created: UserPhoto = {
      id: nextId(),
      label,
      purpose: 'person',
      imageUrl,
      isDefault: photos.filter((p) => p.purpose === 'person').length === 0,
      consentGiven,
    };
    setPhotos((prev) => [created, ...prev]);
    return created;
  }

  async function handleSetDefaultPhoto(photoId: number) {
    setPhotos((prev) => prev.map((p) => ({ ...p, isDefault: p.id === photoId })));
  }

  async function handleDeletePhoto(photoId: number) {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  }

  async function handleSaveTryOnLook(
    outfit: OutfitRecommendation | null,
    garment: WardrobeItem,
    tryOnResultUrl: string,
  ) {
    const snapshots = outfit
      ? filterConfirmedOutfitItems(outfit.itemIds, wardrobe).map((i) => ({
          id: i.id,
          name: i.name,
          category: i.category,
          colour: i.colour,
          imageUrl: i.imageUrl,
        }))
      : [
          {
            id: garment.id,
            name: garment.name,
            category: garment.category,
            colour: garment.colour,
            imageUrl: garment.imageUrl,
          },
        ];

    const payload = {
      title: outfit?.title || `${garment.name} Try-On`,
      occasionType: outfit?.occasionType || activeOccasion.type,
      expressionTag: outfit?.expressionTag || preferences.expressions.join(' · '),
      explanation:
        outfit?.explanation || `Virtual try-on preview featuring your confirmed ${garment.name}.`,
      itemSnapshots: snapshots,
      tryOnResultUrl,
      isFavourite: false,
      eventDate: activeOccasion.eventDate || '',
      notes: '',
    };

    setSavedLooks((prev) => [{ id: nextId(), ...payload }, ...prev]);
  }

  async function handleToggleFavourite(look: SavedLook) {
    const next = !look.isFavourite;
    setSavedLooks((prev) => prev.map((l) => (l.id === look.id ? { ...l, isFavourite: next } : l)));
  }

  async function handleUpdateLookDate(lookId: number, eventDate: string) {
    setSavedLooks((prev) => prev.map((l) => (l.id === lookId ? { ...l, eventDate } : l)));
  }

  async function handleDeleteLook(lookId: number) {
    setSavedLooks((prev) => prev.filter((l) => l.id !== lookId));
  }

  async function handleUpdateProfile(patch: Partial<UserProfile>) {
    setProfile((prev) => ({ ...prev, ...patch }));
  }

  async function handleDeleteAllData() {
    clearLocalWorkspace();
    setWardrobe([]);
    setPhotos([]);
    setOccasions([]);
    setSavedLooks([]);
    setRecommendations([]);
    setRecommendationsContextKey('');
    setSelectedOutfit(null);
  }

  async function handleResetDemoWorkspace() {
    clearLocalWorkspace();
    setProfile({
      ...DEFAULT_USER_PROFILE,
      displayName: '',
      bio: 'Your wardrobe, preferences, and saved looks are stored directly on this device.',
    });
    setPreferences(DEMO_PREFERENCES);
    setWardrobe(DEMO_WARDROBE_ITEMS);
    setPhotos([]);
    setOccasions(DEMO_OCCASIONS);
    setActiveOccasion(DEMO_OCCASIONS[0]);
    setSavedLooks(DEMO_SAVED_LOOKS);
    setRecommendations([]);
    setRecommendationsContextKey('');
    setSelectedOutfit(null);
  }

  function handleTrySavedLook(look: SavedLook) {
    setSelectedOutfit({
      id: look.id,
      title: look.title,
      occasionType: look.occasionType,
      expressionTag: look.expressionTag,
      itemIds: look.itemSnapshots.map((s) => s.id),
      explanation: look.explanation,
      tryOnImageUrl: look.tryOnResultUrl,
    });
    navigate('tryon');
  }

  return (
    <LayoutShell
      activeScreen={activeScreen}
      onNavigate={navigate}
      pendingReviewCount={pendingReviewCount}
    >
      {storageWarning && (
        <div
          role="status"
          className="mb-6 p-4 rounded-xl border border-[#E6DFEC] bg-[#F3EEF8] text-sm text-[#2B1245]"
        >
          {storageWarning}
        </div>
      )}

      {activeScreen === 'home' && (
        <HomeScreen
          displayName={profile.displayName ? profile.displayName.split(' ')[0] : ''}
          wardrobe={wardrobe}
          savedLooks={savedLooks}
          occasions={occasions}
          onNavigate={navigate}
          onResetDemo={handleResetDemoWorkspace}
          onSelectOccasionForStyling={(occ) => {
            setActiveOccasion(occ);
            navigate('preferences');
          }}
          onTrySavedLook={handleTrySavedLook}
        />
      )}

      {activeScreen === 'wardrobe' && (
        <WardrobeScreen
          wardrobe={wardrobe}
          onAddItems={handleAddWardrobeItems}
          onReplaceItemImage={(itemId, url) => handleUpdateWardrobeItem(itemId, { imageUrl: url })}
          onDeleteItem={handleDeleteWardrobeItem}
          onResetDemo={handleResetDemoWorkspace}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'review' && (
        <ReviewScreen
          wardrobe={wardrobe}
          onConfirmItem={(item) => handleUpdateWardrobeItem(item.id, { confirmationStatus: 'confirmed' })}
          onUpdateItem={handleUpdateWardrobeItem}
          onDeleteItem={handleDeleteWardrobeItem}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'occasion' && (
        <OccasionScreen
          activeOccasion={activeOccasion}
          occasions={occasions}
          onSetActiveOccasion={setActiveOccasion}
          onSaveOccasion={handleSaveOccasion}
          onDeleteOccasion={handleDeleteOccasion}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'preferences' && (
        <PreferencesScreen
          preferences={preferences}
          onSavePreferences={handleSavePreferences}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'recommendations' && (
        <RecommendationsScreen
          wardrobe={wardrobe}
          activeOccasion={activeOccasion}
          preferences={preferences}
          recommendations={recommendations}
          lastContextKey={recommendationsContextKey}
          onSetRecommendations={(outfits, contextKey) => {
            setRecommendations(outfits);
            setRecommendationsContextKey(contextKey);
          }}
          onSelectForTryOn={(outfit) => {
            setSelectedOutfit(outfit);
            navigate('tryon');
          }}
          onSelectForRefine={(outfit) => {
            setSelectedOutfit(outfit);
            navigate('refine');
          }}
          onSaveOutfit={handleSaveOutfit}
          onResetDemo={handleResetDemoWorkspace}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'tryon' && (
        <TryOnScreen
          wardrobe={wardrobe}
          photos={photos}
          selectedOutfit={selectedOutfit}
          clothzyConfigured={clothzyConfigured}
          keepPhotosForRefinement={profile.keepPhotosForRefinement}
          onUploadPersonPhoto={handleUploadPersonPhoto}
          onSaveTryOnLook={handleSaveTryOnLook}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'refine' && (
        <RefineScreen
          wardrobe={wardrobe}
          activeOccasion={activeOccasion}
          preferences={preferences}
          currentOutfit={selectedOutfit ?? recommendations[0] ?? null}
          onApplyRefinedOutfit={(outfit) => {
            setSelectedOutfit(outfit);
            navigate('tryon');
          }}
          onSaveOutfit={handleSaveOutfit}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'saved' && (
        <SavedLooksScreen
          savedLooks={savedLooks}
          onToggleFavourite={handleToggleFavourite}
          onUpdateEventDate={handleUpdateLookDate}
          onDeleteLook={handleDeleteLook}
          onTryAgain={handleTrySavedLook}
          onNavigate={navigate}
        />
      )}

      {activeScreen === 'profile' && (
        <ProfileScreen
          profile={profile}
          preferences={preferences}
          photos={photos}
          onUpdateProfile={handleUpdateProfile}
          onUploadPersonPhoto={handleUploadPersonPhoto}
          onSetDefaultPhoto={handleSetDefaultPhoto}
          onDeletePhoto={handleDeletePhoto}
          onDeleteAllData={handleDeleteAllData}
          onResetDemo={handleResetDemoWorkspace}
          onNavigate={navigate}
        />
      )}
    </LayoutShell>
  );
}
