import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Tooltip, useMapEvents, useMap } from 'react-leaflet';
import { Icon, LatLngBoundsExpression } from 'leaflet';
import { MapPin, Users, CheckCircle, X, Loader2, Search, LogIn, LogOut, Coffee, ZoomIn, Plus, Share2, Smartphone, Settings as SettingsIcon, MessageSquare, Images } from 'lucide-react';
import { INITIAL_STADIUMS } from './constants';
import { Stadium, AIInsight } from './types';
import { MapController } from './components/MapController';
import { fetchStadiumInsights, fetchStadiumsInArea, isAiUnavailable, searchSingleStadium } from './services/geminiService';
import { AuthModal } from './components/AuthModal';
import { WelcomeModal } from './components/WelcomeModal';
import { StadiumapLogo } from './components/StadiumapLogo';
import { ProfileAvatar } from './components/ProfileAvatar';
import { PassportView } from './components/PassportView';
import { PassportIcon } from './components/PassportIcon';
import { CountryFlag } from './components/CountryFlag';
import { SettingsModal } from './components/SettingsModal';
import { FeedbackModal } from './components/FeedbackModal';
import { VisitStepper } from './components/VisitStepper';
import { ShareSheet } from './components/ShareSheet';
import { InstallSteps } from './components/InstallSteps';
import { AlbumView } from './components/AlbumView';
import { PhotoImportModal } from './components/PhotoImportModal';
import { VisitLog } from './components/VisitLog';
import { applyImport, ImportChoice } from './shared/photoMatch';
import { deletePhoto, uploadLocalPhoto } from './services/photoStore';
import { useInstall } from './services/install';
import { shareNatively, ShareStats } from './services/share';
import { useSettings } from './services/settings';
import {
  Account,
  fetchCurrentAccount,
  fetchServerConfig,
  saveAccountVisits,
  signInWithGoogle,
  signOutOfAccount,
  deleteAccount,
} from './services/accountService';
import { resolveStadiumImage } from './services/stadiumImageService';
import { loadKnownStadiums, rememberStadiums } from './services/knownStadiums';
import { enrichVisitedCountries, hasRealCoords, locateVisitedByName } from './services/countryFromCoords';
import {
  hydrateVisitedStadiums,
  mergeVisitedStadiums,
  parseVisitedStadiums,
  MAX_VISITS,
  setVisits,
  addLogEntry,
  minVisitsOf,
  newEntryId,
  removeLogEntry,
  updateLogEntry,
  VisitEntry,
  VisitPhoto,
  toVisitedStadium,
  visitedIdsOf,
  visitsOf,
  visitedStadiumToStadium,
  VisitedStadium,
} from './shared/visitedStadiums';

const visitedFingerprint = (list: VisitedStadium[]) =>
  list
    .map(
      (s) =>
        `${s.id}|${s.country}|${s.city}|${s.name}|${s.coordinates.lat},${s.coordinates.lng}|${s.capacity}`
    )
    .sort()
    .join(';');

// Define custom marker icons (a previewed pin grows a little, an opened one turns red)
const createCustomIcon = (isVisited: boolean, isSelected: boolean, isPreviewed = false) => {
  const color = isSelected ? '#e11d48' : (isVisited ? '#22c55e' : '#3b82f6');
  const scale = isSelected ? 1.5 : isPreviewed ? 1.3 : 1;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" fill="white" />
    </svg>
  `;

  return new Icon({
    iconUrl: `data:image/svg+xml;base64,${btoa(svg)}`,
    iconSize: [32 * scale, 32 * scale],
    iconAnchor: [16 * scale, 32 * scale],
    popupAnchor: [0, -32 * scale],
  });
};

// Component to handle map events (drag/zoom)
const MapEvents = ({
  onBoundsChange,
  onMapClick,
}: {
  onBoundsChange: (bounds: any, zoom: number) => void;
  onMapClick?: () => void;
}) => {
  const map = useMapEvents({
    moveend: () => {
      onBoundsChange(map.getBounds(), map.getZoom());
    },
    zoomend: () => {
      onBoundsChange(map.getBounds(), map.getZoom());
    },
    // Marker clicks don't bubble to the map in Leaflet, so this only fires on empty map
    click: (e) => {
      // A tap on a popup button (Dive in, close) can reach the map after React has already removed
      // the popup; treating it as an empty-map tap closed the card that had just opened
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target && (!target.isConnected || target.closest('.leaflet-popup'))) return;
      onMapClick?.();
    },
  });
  return null;
};

// Critical Component: Fixes the "cut off" map issue by forcing a resize calculation
const MapResizer = () => {
  const map = useMap();
  
  useEffect(() => {
    // Force invalidateSize immediately after mount
    map.invalidateSize();
    
    // And again after a short delay to ensure container is fully rendered
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => clearTimeout(timer);
  }, [map]);

  return null;
};

// Haversine formula to calculate distance between two points in meters
const getDistanceFromLatLonInMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371e3; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in meters
  return d;
};

const deg2rad = (deg: number) => {
  return deg * (Math.PI / 180);
};

function App() {
  // State
  const [allStadiums, setAllStadiums] = useState<Stadium[]>(() => loadKnownStadiums());
  const [visitedList, setVisitedList] = useState<VisitedStadium[]>([]);
  const [selectedStadium, setSelectedStadium] = useState<Stadium | null>(null);
  /** First tap on a pin only names the stadium; a second tap (or "Dive in") opens it. */
  const [previewStadium, setPreviewStadium] = useState<Stadium | null>(null);
  /** 0 = full hero, 1 = collapsed bar (image + title stay visible together). */
  const [stadiumHeroCollapse, setStadiumHeroCollapse] = useState(0);
  const [insights, setInsights] = useState<Record<string, AIInsight>>({});
  const [isLoadingInsight, setIsLoadingInsight] = useState<boolean>(false);
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isSearchingAI, setIsSearchingAI] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentZoom, setCurrentZoom] = useState<number>(3);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  
  // Auth State
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isPassportOpen, setIsPassportOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isInstallOpen, setIsInstallOpen] = useState(false);
  const install = useInstall();
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isAlbumOpen, setIsAlbumOpen] = useState(false);
  /** undefined: closed; null: from the album (place each photo); a stadium: from its card */
  const [importFor, setImportFor] = useState<Stadium | null | undefined>(undefined);
  const [cloudPhotos, setCloudPhotos] = useState(false);
  const [settings, updateSettings] = useSettings();

  useEffect(() => {
    setStadiumHeroCollapse(0);
  }, [selectedStadium?.id]);

  const HERO_MAX = 176;
  const HERO_MIN = 72;
  const stadiumHeroHeight = HERO_MAX - (HERO_MAX - HERO_MIN) * stadiumHeroCollapse;
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  /** True once we know whether a Google session exists, so the welcome never flashes for signed-in users. */
  const [accountChecked, setAccountChecked] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => {
    try {
      return localStorage.getItem('stadiumap_welcomed') === '1';
    } catch {
      return true;
    }
  });

  // Refs for debouncing and deduplication
  const scannedAreas = useRef<Set<string>>(new Set());
  const headerRef = useRef<HTMLDivElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const geocodeAttempted = useRef<Set<string>>(new Set());
  const accountRef = useRef<Account | null>(null);
  const currentUserRef = useRef<string | null>(null);
  accountRef.current = account;
  currentUserRef.current = currentUser;

  const visitedIds = useMemo(() => visitedIdsOf(visitedList), [visitedList]);
  const visitedIdSet = useMemo(() => new Set(visitedIds), [visitedIds]);
  const visitedEntry = selectedStadium ? visitedList.find((v) => v.id === selectedStadium.id) : undefined;
  const visitsById = useMemo(
    () => new Map(visitedList.map((entry) => [entry.id, visitsOf(entry)])),
    [visitedList]
  );
  const totalVisits = useMemo(
    () => visitedList.reduce((sum, entry) => sum + visitsOf(entry), 0),
    [visitedList]
  );
  const showCounts = settings.visitCounts;

  const persistVisited = (list: VisitedStadium[]) => {
    if (accountRef.current) {
      saveAccountVisits(list).catch((e) => console.error('Failed to save visits', e));
      return;
    }
    const storageKey = currentUserRef.current
      ? `stadiumap_visited_${currentUserRef.current}`
      : 'stadiumap_visited_guest';
    localStorage.setItem(storageKey, JSON.stringify(list));
  };

  const adoptVisited = (raw: unknown, known: Stadium[] = allStadiums, shouldPersist = false) => {
    const parsed = parseVisitedStadiums(raw) ?? [];
    const hydrated = hydrateVisitedStadiums(parsed, known);
    setVisitedList(hydrated);
    // Legacy id-only rows become full snapshots so country stats survive the next reload
    if (shouldPersist && visitedFingerprint(hydrated) !== visitedFingerprint(parsed)) {
      persistVisited(hydrated);
    } else if (shouldPersist && Array.isArray(raw) && raw.some((item) => typeof item === 'string')) {
      persistVisited(hydrated);
    }
    return hydrated;
  };

  // Load User Session
  useEffect(() => {
    const savedUser = localStorage.getItem('stadiumap_current_user');
    if (savedUser) {
      setCurrentUser(savedUser);
    }

    fetchServerConfig().then((config) => {
      setGoogleClientId(config.googleClientId);
      setCloudPhotos(config.cloudPhotos);
    });
    fetchCurrentAccount()
      .then(({ user, visited }) => {
        if (user) {
          setAccount(user);
          adoptVisited(visited ?? [], loadKnownStadiums(), true);
        }
      })
      .catch((e) => console.error("Failed to load account", e))
      .finally(() => setAccountChecked(true));
  }, []);

  // Load visited data whenever currentUser changes (a Google account keeps its visits on the server)
  useEffect(() => {
    if (account) return;
    let storageKey = 'stadiumap_visited_guest'; // Default for non-logged in
    if (currentUser) {
      storageKey = `stadiumap_visited_${currentUser}`;
    }

    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        adoptVisited(JSON.parse(saved), allStadiums, true);
      } catch (e) {
        console.error("Failed to parse visited stadiums", e);
        setVisitedList([]);
      }
    } else {
      setVisitedList([]);
    }
  }, [currentUser, account]);

  // When the map learns new stadiums, fill in country/name for older id-only visits
  useEffect(() => {
    setVisitedList((prev) => {
      if (prev.length === 0) return prev;
      const hydrated = hydrateVisitedStadiums(prev, allStadiums);
      if (visitedFingerprint(hydrated) === visitedFingerprint(prev)) return prev;
      persistVisited(hydrated);
      return hydrated;
    });
  }, [allStadiums]);

  // Missing country but we have coordinates → nearest known stadium, then reverse-geocode
  useEffect(() => {
    const pending = visitedList.filter(
      (entry) =>
        (!entry.country || entry.country === 'Unknown') &&
        hasRealCoords(entry.coordinates) &&
        !geocodeAttempted.current.has(entry.id)
    );
    if (pending.length === 0) return;

    pending.forEach((entry) => geocodeAttempted.current.add(entry.id));
    let cancelled = false;

    enrichVisitedCountries(visitedList, allStadiums).then((enriched) => {
      if (cancelled) return;
      if (visitedFingerprint(enriched) === visitedFingerprint(visitedList)) return;
      setVisitedList(enriched);
      persistVisited(enriched);
    });

    return () => {
      cancelled = true;
    };
  }, [visitedList, allStadiums]);

  // Old saves with neither a country nor coordinates: look the stadium up by name once per session
  const nameLookupAttempted = useRef<Set<string>>(new Set());
  useEffect(() => {
    const pending = visitedList.filter(
      (entry) =>
        (!entry.country || entry.country === 'Unknown') &&
        !hasRealCoords(entry.coordinates) &&
        !nameLookupAttempted.current.has(entry.id)
    );
    if (pending.length === 0) return;
    pending.forEach((entry) => nameLookupAttempted.current.add(entry.id));
    let cancelled = false;

    locateVisitedByName(visitedList, searchSingleStadium).then((located) => {
      if (cancelled || visitedFingerprint(located) === visitedFingerprint(visitedList)) return;
      setVisitedList(located);
      persistVisited(located);
    });

    return () => {
      cancelled = true;
    };
  }, [visitedList]);

  // Signing in with Google merges what this browser shows now into the account
  const handleGoogleCredential = async (credential: string) => {
    try {
      const { user, visited } = await signInWithGoogle(credential, visitedList);
      if (!user) return;
      setAccount(user);
      adoptVisited(visited ?? [], loadKnownStadiums(), true);
      setCurrentUser(null);
      localStorage.removeItem('stadiumap_current_user');
      setIsAuthModalOpen(false);
      dismissWelcome();
    } catch (e) {
      console.error("Google sign-in failed", e);
    }
  };

  // First visit, nobody signed in and nothing marked yet: say what this is and offer sign-in
  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    try {
      localStorage.setItem('stadiumap_welcomed', '1');
    } catch {
      // Private mode: the welcome may show again next visit
    }
  };
  const showWelcome =
    accountChecked && !welcomeDismissed && !account && !currentUser && visitedList.length === 0;

  // Handle Login
  const handleLogin = (username: string) => {
    // A brand-new profile takes over whatever was marked as guest, so those visits aren't lost
    const profileKey = `stadiumap_visited_${username}`;
    const guestKey = 'stadiumap_visited_guest';
    const guestVisits = localStorage.getItem(guestKey);
    if (localStorage.getItem(profileKey) === null && guestVisits && guestVisits !== '[]') {
      localStorage.setItem(profileKey, guestVisits);
      localStorage.removeItem(guestKey);
    }

    setCurrentUser(username);
    localStorage.setItem('stadiumap_current_user', username);
    dismissWelcome();
  };

  // Handle Logout
  const handleLogout = () => {
    if (account) {
      signOutOfAccount().catch((e) => console.error("Sign-out failed", e));
      setAccount(null);
    }
    setCurrentUser(null);
    localStorage.removeItem('stadiumap_current_user');
    setSelectedStadium(null);
  };

  // Delete the Google account on the server, then forget it in this browser too
  const handleDeleteAccount = async () => {
    await deleteAccount();
    if (currentUser) localStorage.removeItem(`stadiumap_visited_${currentUser}`);
    setAccount(null);
    setCurrentUser(null);
    setVisitedList([]);
    localStorage.removeItem('stadiumap_current_user');
    setSelectedStadium(null);
  };

  // Save the new list; roll back the screen if the account save fails
  const commitVisited = (next: VisitedStadium[]) => {
    const previous = visitedList;
    setVisitedList(next);

    if (account) {
      saveAccountVisits(next).catch((e) => {
        console.error("Failed to save visits", e);
        setVisitedList(previous);
      });
      return;
    }

    const storageKey = currentUser ? `stadiumap_visited_${currentUser}` : 'stadiumap_visited_guest';
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  // Toggle Visited Status — store a stadium snapshot so country stats survive reloads
  const toggleVisited = (stadium: Stadium) => {
    const existing = visitedList.find((entry) => entry.id === stadium.id);
    if (existing) {
      const visits = visitsOf(existing);
      if (
        showCounts &&
        visits > 1 &&
        !(existing.log ?? []).some((e) => e.photos?.length) &&
        !window.confirm(`Remove ${stadium.commonName || stadium.name} from your passport? This also clears its ${visits} visits.`)
      ) {
        return;
      }
      const photos = (existing.log ?? []).flatMap((e) => e.photos ?? []);
      if (
        photos.length &&
        !window.confirm(
          `Remove ${stadium.commonName || stadium.name} from your passport? Its ${photos.length} ${photos.length === 1 ? 'photo goes' : 'photos go'} too.`
        )
      ) {
        return;
      }
      commitVisited(visitedList.filter((entry) => entry.id !== stadium.id));
      photos.forEach((p) => deletePhoto(p));
      return;
    }
    commitVisited(mergeVisitedStadiums(visitedList, [toVisitedStadium(stadium)]));
  };

  /** Set how many times a stadium was visited; marks it visited first if needed. */
  const setVisitCount = (stadium: Stadium, visits: number) => {
    const existing = visitedList.find((entry) => entry.id === stadium.id);
    if (!existing) {
      commitVisited(mergeVisitedStadiums(visitedList, [setVisits(toVisitedStadium(stadium), visits)]));
      return;
    }
    if (visitsOf(existing) === Math.max(1, Math.min(MAX_VISITS, visits))) return;
    commitVisited(visitedList.map((entry) => (entry.id === stadium.id ? setVisits(entry, visits) : entry)));
  };

  // ---- visit details and photos ----

  // Async work (uploads) needs the newest list and save function, not the ones from when it started
  const visitedRef = useRef(visitedList);
  visitedRef.current = visitedList;
  const commitRef = useRef(commitVisited);
  commitRef.current = commitVisited;
  const uploadingRef = useRef(false);

  /** Upload photos that only live in this browser, then mark them as in the cloud. */
  const syncPhotosToCloud = async () => {
    if (!account || !cloudPhotos || uploadingRef.current) return;
    uploadingRef.current = true;
    try {
      const pending = visitedRef.current.flatMap((v) =>
        (v.log ?? []).flatMap((e) => (e.photos ?? []).filter((p) => !p.cloud).map((p) => p.id))
      );
      const uploaded = new Set<string>();
      for (const id of pending) {
        try {
          if (await uploadLocalPhoto(id)) uploaded.add(id);
        } catch (e) {
          console.error('Photo upload failed', e);
          break;
        }
      }
      if (!uploaded.size) return;
      const mark = (p: VisitPhoto): VisitPhoto => (uploaded.has(p.id) ? { ...p, cloud: true } : p);
      commitRef.current(
        visitedRef.current.map((v) =>
          v.log?.some((e) => e.photos?.some((p) => uploaded.has(p.id)))
            ? { ...v, log: v.log.map((e) => (e.photos ? { ...e, photos: e.photos.map(mark) } : e)) }
            : v
        )
      );
    } finally {
      uploadingRef.current = false;
    }
  };

  useEffect(() => {
    if (account && cloudPhotos) syncPhotosToCloud();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, cloudPhotos]);

  const handleImportApply = (choices: ImportChoice[], discovered: Stadium[]) => {
    const known = [...allStadiums];
    if (discovered.length) {
      rememberStadiums(discovered);
      const ids = new Set(known.map((s) => s.id));
      const fresh = discovered.filter((s) => !ids.has(s.id));
      known.push(...fresh);
      setAllStadiums((prev) => [...prev, ...fresh.filter((s) => !prev.some((p) => p.id === s.id))]);
    }
    const next = applyImport(visitedList, choices, new Map(known.map((s) => [s.id, s])));
    commitVisited(next);
    visitedRef.current = next;
    setTimeout(syncPhotosToCloud, 0);
  };

  const updateVisited = (stadiumId: string, change: (entry: VisitedStadium) => VisitedStadium) => {
    commitVisited(visitedList.map((v) => (v.id === stadiumId ? change(v) : v)));
  };

  const photosOfEntry = (stadiumId: string, entryId: string) =>
    visitedList.find((v) => v.id === stadiumId)?.log?.find((e) => e.id === entryId)?.photos ?? [];

  const handleDeletePhoto = (stadiumId: string, entryId: string, photoId: string) => {
    const photo = photosOfEntry(stadiumId, entryId).find((p) => p.id === photoId);
    updateVisited(stadiumId, (v) => {
      const target = v.log?.find((e) => e.id === entryId);
      if (!target) return v;
      const photos = (target.photos ?? []).filter((p) => p.id !== photoId);
      const { photos: _old, ...rest } = target;
      return updateLogEntry(v, photos.length ? { ...rest, photos } : rest);
    });
    if (photo) deletePhoto(photo);
  };

  const handleRemoveEntry = (stadiumId: string, entryId: string, uncount: boolean) => {
    const photos = photosOfEntry(stadiumId, entryId);
    updateVisited(stadiumId, (v) => removeLogEntry(v, entryId, uncount));
    photos.forEach((p) => deletePhoto(p));
  };

  const handleAddDated = (stadium: Stadium, date: string, match: string) => {
    const existing = visitedList.find((v) => v.id === stadium.id);
    const added: VisitEntry = { id: newEntryId(), date, ...(match ? { match } : {}) };
    if (!existing) {
      commitVisited(mergeVisitedStadiums(visitedList, [addLogEntry(toVisitedStadium(stadium), added, false)]));
      return;
    }
    const undated = visitsOf(existing) > (existing.log?.length ?? 0);
    updateVisited(stadium.id, (v) => addLogEntry(v, added, !undated));
  };

  const applyStadiumImage = (stadiumId: string, imageUrl: string) => {
    setAllStadiums((prev) => {
      const next = prev.map((s) => (s.id === stadiumId ? { ...s, imageUrl } : s));
      rememberStadiums(next.filter((s) => s.id === stadiumId));
      return next;
    });
    setSelectedStadium((prev) => (prev?.id === stadiumId ? { ...prev, imageUrl } : prev));
  };

  // Fetch a real photo + AI insights when a stadium is selected
  const handleStadiumSelect = async (stadium: Stadium) => {
    setPreviewStadium(null);
    setSelectedStadium(stadium);
    rememberStadiums([stadium]);

    if (!stadium.imageUrl || stadium.imageUrl.includes('picsum.photos') || stadium.imageUrl.includes('example.com')) {
      setIsLoadingImage(true);
      try {
        const imageUrl = await resolveStadiumImage(stadium);
        applyStadiumImage(stadium.id, imageUrl);
      } catch (e) {
        console.error('Failed to resolve stadium image', e);
      } finally {
        setIsLoadingImage(false);
      }
    }

    // If we don't have insights yet, fetch them
    if (!insights[stadium.id]) {
      setIsLoadingInsight(true);
      try {
        const insight = await fetchStadiumInsights(stadium);
        setInsights(prev => ({ ...prev, [stadium.id]: insight }));
      } finally {
        setIsLoadingInsight(false);
      }
    }
  };

  const handleMarkerClick = (stadium: Stadium) => {
    if (selectedStadium?.id === stadium.id) return;
    if (settings.tapMode === 'direct' || previewStadium?.id === stadium.id) {
      handleStadiumSelect(stadium);
      return;
    }
    setPreviewStadium(stadium);
  };

  // Keep the preview popup clear of the floating panel (left column on desktop, top bar on mobile)
  const previewPanPadding = (): { topLeft: [number, number]; bottomRight: [number, number] } => {
    const rect = headerRef.current?.getBoundingClientRect();
    const isDesktop = window.innerWidth >= 768;
    if (!rect) return { topLeft: [16, 16], bottomRight: [16, 16] };
    return isDesktop
      ? { topLeft: [rect.right + 16, 56], bottomRight: [24, 24] }
      : { topLeft: [12, rect.bottom + 12], bottomRight: [12, 24] };
  };

  // Helper to normalize longitude to -180 to 180
  const normalizeLng = (lng: number) => {
    return ((lng + 180) % 360 + 360) % 360 - 180;
  };

  // Handle Map Bounds Change (Scanning Logic)
  const handleBoundsChange = (bounds: any, zoom: number) => {
    setCurrentZoom(zoom);

    // Only scan if we are zoomed in enough (level 6+)
    if (zoom < 6) return;

    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    debounceTimer.current = setTimeout(async () => {
      const center = bounds.getCenter();
      // Bucket key to prevent re-scanning same viewport roughly
      const areaKey = `${center.lat.toFixed(1)},${center.lng.toFixed(1)},${zoom}`;
      
      if (scannedAreas.current.has(areaKey)) return;

      setIsScanning(true);
      try {
        const north = bounds.getNorth();
        const south = bounds.getSouth();
        const east = normalizeLng(bounds.getEast());
        const west = normalizeLng(bounds.getWest());

        const newStadiums = await fetchStadiumsInArea({
          north,
          south,
          east,
          west
        });

        if (newStadiums.length > 0) {
          addNewStadiumsToState(newStadiums);
        }
        scannedAreas.current.add(areaKey);
        setAiUnavailable(false);
      } catch (e) {
        if (isAiUnavailable(e)) setAiUnavailable(true);
        console.error("Scan failed", e);
      } finally {
        setIsScanning(false);
      }
    }, 1000); // 1s debounce
  };

  const addNewStadiumsToState = (newStadiums: Stadium[]) => {
    setAllStadiums(prev => {
      const existingStadiums = prev;
      
      // Filter out new stadiums that are duplicates
      const uniqueNew = newStadiums.filter(newS => {
        // 1. Check ID duplication (basic)
        const idExists = existingStadiums.some(exS => exS.id === newS.id);
        if (idExists) return false;

        // 2. Check Geographic Proximity (Advanced Deduplication)
        // If a stadium is within 1000 meters of an existing one, assume it's the same.
        const isDuplicateGeo = existingStadiums.some(exS => {
          const dist = getDistanceFromLatLonInMeters(
            newS.coordinates.lat, 
            newS.coordinates.lng, 
            exS.coordinates.lat, 
            exS.coordinates.lng
          );
          return dist < 1000; // 1km threshold
        });

        return !isDuplicateGeo;
      });

      const next = [...prev, ...uniqueNew];
      if (uniqueNew.length > 0) rememberStadiums(uniqueNew);
      return next;
    });
  };

  const filteredStadiums = useMemo(() => {
    // 1. Filter by search term
    let results = allStadiums;
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      results = results.filter(s => 
        s.name.toLowerCase().includes(lower) || 
        s.city.toLowerCase().includes(lower) ||
        s.homeTeams.some(t => t.toLowerCase().includes(lower))
      );
    }

    // 2. Filter by Zoom Level (Level of Detail)
    // Zoom < 5: Show only Initial Major Stadiums (to avoid clutter when zoomed out)
    // Zoom >= 5: Show All
    // Exception: If searching, show matches regardless of zoom
    if (currentZoom < 5 && !searchTerm) {
      const initialIds = new Set(INITIAL_STADIUMS.map(s => s.id));
      results = results.filter(s => initialIds.has(s.id));
    }

    return results;
  }, [searchTerm, allStadiums, currentZoom]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;

    // Check if we already have matches
    if (filteredStadiums.length > 0) {
      // Just select the first one if exact match, or let user choose from map
      if (filteredStadiums[0].name.toLowerCase() === searchTerm.toLowerCase()) {
         handleStadiumSelect(filteredStadiums[0]);
      }
      return;
    }

    // If no matches locally, ask AI to find it
    setIsSearchingAI(true);
    setSearchError(null);
    try {
      const foundStadium = await searchSingleStadium(searchTerm);
      if (foundStadium) {
        addNewStadiumsToState([foundStadium]);
        handleStadiumSelect(foundStadium);
        setSearchTerm(''); // Clear search to show the new stadium naturally
      } else {
        setSearchError("Couldn't find a stadium with that name.");
      }
    } catch (err) {
      if (isAiUnavailable(err)) {
        setAiUnavailable(true);
        setSearchError("AI search is unavailable: check the Gemini API key and billing.");
        return;
      }
      setSearchError("Error searching for stadium.");
    } finally {
      setIsSearchingAI(false);
    }
  };

  const visitedCount = visitedList.length;
  const visitedStadiums = useMemo(() => {
    const byId = new Map(allStadiums.map((s) => [s.id, s]));
    return visitedList
      .map((entry) => {
        const known = byId.get(entry.id);
        if (!known) return visitedStadiumToStadium(entry);
        return {
          ...known,
          ...visitedStadiumToStadium(entry),
          imageUrl: entry.imageUrl || known.imageUrl,
          country: entry.country !== 'Unknown' ? entry.country : known.country,
          city: entry.city !== 'Unknown' ? entry.city : known.city,
        };
      })
      .sort((a, b) => (a.commonName || a.name).localeCompare(b.commonName || b.name));
  }, [allStadiums, visitedList]);
  const countryCount = useMemo(
    () => new Set(visitedStadiums.map((s) => s.country).filter((c) => c && c !== 'Unknown')).size,
    [visitedStadiums]
  );
  const maxBounds: LatLngBoundsExpression = [
    [-90, -180],
    [90, 180]
  ];

  const shareStats: ShareStats = {
    stadiums: visitedCount,
    countries: countryCount,
    visits: showCounts ? totalVisits : null,
  };

  // The phone's share sheet when there is one (WhatsApp and friends); our own options otherwise
  const handleShare = async () => {
    if (!(await shareNatively(shareStats))) setIsShareOpen(true);
  };

  return (
    // Fixed positioning ensures it takes full viewport regardless of parents
    <div className="fixed inset-0 bg-slate-950 font-sans overflow-hidden">
      
      <WelcomeModal
        isOpen={showWelcome && !isAuthModalOpen}
        onContinueAsGuest={dismissWelcome}
        googleClientId={googleClientId}
        onGoogleCredential={(credential) => {
          dismissWelcome();
          handleGoogleCredential(credential);
        }}
        onChooseProfile={() => {
          dismissWelcome();
          setIsAuthModalOpen(true);
        }}
      />
      <AuthModal 
        isOpen={isAuthModalOpen} 
        onClose={() => setIsAuthModalOpen(false)} 
        onLogin={handleLogin} 
        googleClientId={googleClientId}
        onGoogleCredential={handleGoogleCredential}
      />

      <PassportView
        isOpen={isPassportOpen}
        onClose={() => setIsPassportOpen(false)}
        stadiums={visitedStadiums}
        onSelect={handleStadiumSelect}
        holderName={account?.name ?? currentUser ?? 'Guest'}
        holderPicture={account?.picture}
        visitsById={visitsById}
        showVisitCounts={showCounts}
        onShare={handleShare}
      />
      <InstallSteps isOpen={isInstallOpen} onClose={() => setIsInstallOpen(false)} />
      <AlbumView
        isOpen={isAlbumOpen}
        onClose={() => setIsAlbumOpen(false)}
        visited={visitedList}
        onAddPhotos={() => setImportFor(null)}
        onOpenStadium={(id) => {
          const stadium = allStadiums.find((s) => s.id === id) ?? visitedStadiums.find((s) => s.id === id);
          if (stadium) handleStadiumSelect(stadium);
        }}
        onDeletePhoto={handleDeletePhoto}
      />
      <PhotoImportModal
        isOpen={importFor !== undefined}
        onClose={() => setImportFor(undefined)}
        known={allStadiums}
        visited={visitedList}
        forStadium={importFor}
        onApply={handleImportApply}
      />
      <ShareSheet isOpen={isShareOpen} onClose={() => setIsShareOpen(false)} stats={shareStats} />
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        stadiumName={selectedStadium?.name ?? null}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onFeedback={() => {
          setIsSettingsOpen(false);
          setIsFeedbackOpen(true);
        }}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        isSignedIn={Boolean(account)}
        accountEmail={account?.email}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* Map Container - ABSOLUTE POSITIONING TO FIX LAYOUT BUGS */}
      <div className="absolute inset-0 z-0">
        <MapContainer 
          center={[20, 0]} 
          zoom={3} 
          minZoom={2}
          maxBounds={maxBounds}
          maxBoundsViscosity={1.0}
          scrollWheelZoom={true} 
          style={{ height: '100%', width: '100%', background: '#0f172a' }}
          zoomControl={false}
        >
           {/* Dark Mode Tiles with noWrap to prevent repetition */}
          <TileLayer
            attribution='Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={16}
            noWrap={true}
          />
          
          {/* Logic Components */}
          <MapController selectedCoordinates={selectedStadium?.coordinates || null} />
          <MapEvents
            onBoundsChange={handleBoundsChange}
            onMapClick={() => {
              setSelectedStadium(null);
              setPreviewStadium(null);
            }}
          />
          <MapResizer />

          {filteredStadiums.map((stadium) => {
            const isVisited = visitedIdSet.has(stadium.id);
            const isSelected = selectedStadium?.id === stadium.id;
            const isPreviewed = previewStadium?.id === stadium.id;

            return (
              <Marker
                key={stadium.id}
                position={[stadium.coordinates.lat, stadium.coordinates.lng]}
                icon={createCustomIcon(isVisited, isSelected, isPreviewed)}
                zIndexOffset={isSelected || isPreviewed ? 1000 : 0}
                keyboard
                title={stadium.name}
                eventHandlers={{
                  click: () => handleMarkerClick(stadium),
                }}
              >
                {!isPreviewed && !isSelected && (
                  <Tooltip direction="top" offset={[0, -30]} opacity={1} className="custom-tooltip">
                    <span className="font-bold">{stadium.name}</span>
                  </Tooltip>
                )}
              </Marker>
            );
          })}

          {previewStadium && (() => {
            const stadium = previewStadium;
            const padding = previewPanPadding();
            const place = [stadium.city, stadium.country].filter((part) => part && part !== 'Unknown').join(', ');
            return (
              <Popup
                key={stadium.id}
                position={[stadium.coordinates.lat, stadium.coordinates.lng]}
                offset={[0, -36]}
                closeButton={false}
                className="stadium-preview"
                autoPanPaddingTopLeft={padding.topLeft}
                autoPanPaddingBottomRight={padding.bottomRight}
                eventHandlers={{
                  // Only clear when this popup closes, not when it's swapped for another stadium
                  remove: () => setPreviewStadium((current) => (current?.id === stadium.id ? null : current)),
                }}
              >
                <div className="w-64 p-3">
                  <div className="flex items-start gap-2.5">
                    <CountryFlag country={stadium.country} className="w-5 h-3.5 mt-1 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white leading-snug">
                        {stadium.commonName || stadium.name}
                      </div>
                      {stadium.commonName && (
                        <div className="text-xs text-slate-400 truncate">{stadium.name}</div>
                      )}
                      {place && (
                        <div className="flex items-center gap-1 mt-1 text-xs text-slate-300">
                          <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">{place}</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewStadium(null)}
                      className="-mr-1 -mt-1 p-1 text-slate-500 hover:text-white rounded-md transition-colors"
                      aria-label="Close preview"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {visitedIdSet.has(stadium.id) && (
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-emerald-400">
                        <CheckCircle className="w-3.5 h-3.5" />
                        {showCounts
                          ? `In your passport · ${visitsById.get(stadium.id) ?? 1} ${
                              (visitsById.get(stadium.id) ?? 1) === 1 ? 'visit' : 'visits'
                            }`
                          : 'In your passport'}
                      </span>
                      {showCounts && (
                        <button
                          type="button"
                          onClick={() => setVisitCount(stadium, (visitsById.get(stadium.id) ?? 1) + 1)}
                          className="shrink-0 whitespace-nowrap flex items-center gap-0.5 text-slate-300 hover:text-white font-medium"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add visit
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleStadiumSelect(stadium)}
                    className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition-colors"
                  >
                    <ZoomIn className="w-4 h-4" />
                    Dive in
                  </button>
                  <div className="mt-1.5 text-xs text-slate-500 text-center">or tap the pin again</div>
                </div>
              </Popup>
            );
          })()}
        </MapContainer>
      </div>

      {/* UI Overlay Layer — fixed column height when a stadium is open so the card scrolls inside the viewport */}
      <div
        className={`absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 md:top-4 md:left-4 md:right-auto z-10 w-auto md:w-96 flex flex-col gap-2 md:gap-3 pointer-events-none ${
          selectedStadium ? 'h-[calc(100dvh-1.5rem-env(safe-area-inset-top))] max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top))] md:h-[calc(100dvh-2rem)] md:max-h-[calc(100dvh-2rem)]' : 'max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top))] md:max-h-[calc(100dvh-2rem)]'
        }`}
      >
        
        {/* Header — collapses to a slim profile bar while a stadium is open; expands again on close (X) */}
        <div
          ref={headerRef}
          className={`bg-slate-900 border border-slate-700/80 rounded-2xl shadow-xl shadow-black/40 pointer-events-auto shrink-0 transition-all duration-300 ${
            selectedStadium ? 'p-2' : 'p-3 md:p-5'
          }`}
        >
          {selectedStadium ? (
            <button
              type="button"
              onClick={() => setSelectedStadium(null)}
              className="flex items-center gap-2 min-w-0 w-full text-left rounded-xl hover:bg-slate-800/50 transition-colors -m-0.5 p-0.5"
              title="Close stadium"
            >
              <StadiumapLogo className="h-7 w-auto shrink-0" />
              <div className="min-w-0 flex-1">
                <h1 className="wordmark text-[13px] text-white truncate leading-tight">
                  Stadiumap
                </h1>
                <span className="text-xs text-slate-400 truncate block">
                  {visitedCount} visited
                  {countryCount > 0 ? ` · ${countryCount} ${countryCount === 1 ? 'country' : 'countries'}` : ''}
                </span>
              </div>
              {account || currentUser ? (
                <span className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-slate-800 border border-slate-700 shrink-0">
                  <ProfileAvatar
                    key={account?.picture ?? 'none'}
                    picture={account?.picture}
                    className="w-6 h-6"
                    iconClassName="w-3 h-3"
                  />
                  <span className="text-xs font-semibold text-white max-w-22 truncate">
                    {account?.name ?? currentUser}
                  </span>
                </span>
              ) : (
                <span className="p-1.5 bg-slate-800 text-slate-300 rounded-lg border border-slate-700 shrink-0">
                  <LogIn className="w-4 h-4" />
                </span>
              )}
            </button>
          ) : (
            <>
              <div className="flex items-center justify-between mb-2.5 md:mb-5">
                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                  <StadiumapLogo className="h-8 md:h-12 w-auto shrink-0" />
                  <div className="min-w-0">
                    <h1 className="wordmark text-[17px] md:text-[20px] text-white leading-none md:mb-1.5">
                      Stadiumap
                    </h1>
                    <p className="hidden md:block text-[13px] text-slate-400 whitespace-nowrap">
                      Football grounds you've visited
                    </p>
                  </div>
                </div>

                <div className="flex items-center shrink-0">
                {account || currentUser ? (
                  <button
                    onClick={handleLogout}
                    className="group shrink-0"
                    title={`${account?.name ?? currentUser}: switch profile`}
                    aria-label={`Signed in as ${account?.name ?? currentUser}. Switch profile`}
                  >
                    <div className="flex items-center gap-1.5 pl-1 pr-2 md:pr-2.5 py-1 bg-slate-800 rounded-full border border-slate-700 group-hover:border-red-500/50 transition-colors">
                      <ProfileAvatar
                        key={account?.picture ?? 'none'}
                        picture={account?.picture}
                        className="w-6 h-6"
                        iconClassName="w-3 h-3"
                      />
                      <span className="text-xs md:text-sm font-semibold text-white max-w-22 truncate">
                        {(account?.name ?? currentUser ?? '').split(' ')[0]}
                      </span>
                      <LogOut className="w-3 h-3 text-slate-400 group-hover:text-red-400" />
                    </div>
                  </button>
                ) : (
                  <button
                    onClick={() => setIsAuthModalOpen(true)}
                    className="p-1.5 md:p-2 bg-slate-800 hover:bg-emerald-500 text-slate-300 hover:text-white rounded-lg transition-all border border-slate-700 hover:border-emerald-400 shrink-0"
                    title="Choose a profile to save visits"
                  >
                    <LogIn className="w-4 h-4 md:w-5 md:h-5" />
                  </button>
                )}
                </div>
              </div>

              <div className="mb-2.5 md:mb-4 rounded-xl border border-slate-700/60 bg-linear-to-b from-slate-800/70 to-slate-900/50 flex items-center gap-2 md:gap-3 px-3 py-2.5 md:p-4">
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-sm md:text-base text-white font-bold leading-tight md:leading-6 truncate">
                    {visitedCount}{' '}
                    <span className="text-slate-400 text-xs md:text-sm font-medium">
                      {visitedCount === 1 ? 'stadium' : 'stadiums'}
                    </span>
                  </span>
                  <span className="text-xs md:text-sm text-slate-500 truncate">
                    {countryCount > 0
                      ? `in ${countryCount} ${countryCount === 1 ? 'country' : 'countries'}${
                          showCounts && totalVisits > visitedCount ? ` · ${totalVisits} visits` : ''
                        }`
                      : 'No visits yet'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAlbumOpen(true)}
                  className="shrink-0 p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
                  aria-label="Open your photo album"
                  title="Your photo album"
                >
                  <Images className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="shrink-0 p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
                  aria-label="Share your stadiums"
                  title="Share your stadiums"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPassportOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold transition-colors"
                  title="Open your stadium passport"
                >
                  <PassportIcon className="w-4 h-4" />
                  Passport
                </button>
              </div>

              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="absolute left-2.5 md:left-3 top-2 md:top-2.5 w-3.5 h-3.5 md:w-4 md:h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search a stadium, city or club"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setSearchError(null);
                  }}
                  className="w-full bg-slate-950/80 border border-slate-700/80 text-slate-200 text-sm rounded-xl pl-8 md:pl-10 pr-9 md:pr-10 py-2 md:py-2.5 focus:outline-hidden focus:border-emerald-400/70 focus:ring-1 focus:ring-emerald-400/30 transition-all placeholder:text-slate-600 hover:border-slate-600"
                />
                {isSearchingAI && (
                  <div className="absolute right-2.5 md:right-3 top-2 md:top-2.5">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                  </div>
                )}
              </form>

              {searchError && (
                <div className="mt-1.5 md:mt-2 text-xs text-red-400 bg-red-400/10 p-2 rounded-sm border border-red-400/20 animate-in fade-in">
                  {searchError}
                </div>
              )}
              {searchTerm && filteredStadiums.length === 0 && !isSearchingAI && !searchError && (
                <div className="mt-1.5 md:mt-2 text-xs text-slate-500 text-center">
                  Not on the map yet. Press Enter to look it up.
                </div>
              )}

              {install.canInstall && !install.dismissed && (
                <div className="mt-2 md:mt-3 flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 pl-3 pr-1.5 py-1.5">
                  <Smartphone className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden />
                  <button
                    type="button"
                    onClick={() => (install.mode === 'prompt' ? void install.promptInstall() : setIsInstallOpen(true))}
                    className="flex-1 min-w-0 text-left text-xs md:text-sm font-semibold text-emerald-300 hover:text-emerald-200 transition-colors"
                  >
                    Add Stadiumap to your home screen
                  </button>
                  <button
                    type="button"
                    onClick={install.dismiss}
                    className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
                    aria-label="Not now"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="mt-2 md:mt-3 pt-2 md:pt-2.5 border-t border-slate-800/80 flex items-center justify-between">
                <a
                  href="https://buymeacoffee.com/tomerchermesh"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-400 hover:text-emerald-400 transition-colors"
                  title="Support Stadiumap"
                >
                  <Coffee className="w-3 h-3 md:w-3.5 md:h-3.5 shrink-0 text-emerald-500/70 group-hover:text-emerald-400 transition-colors" />
                  Buy me a coffee
                </a>
                <div className="flex items-center gap-3 md:gap-4">
                  <button
                    type="button"
                    onClick={() => setIsFeedbackOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-400 hover:text-white transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    Feedback
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs md:text-sm font-medium text-slate-400 hover:text-white transition-colors"
                  >
                    <SettingsIcon className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    Settings
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Scanning Indicator — keep out of the way while reading a stadium card */}
        {isScanning && !selectedStadium && (
           <div className="bg-slate-900 border border-slate-700/80 px-3 py-2.5 rounded-xl shadow-lg shadow-black/40 flex items-center gap-2.5 pointer-events-auto">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
              <p className="text-sm text-slate-200">Looking for stadiums in this area…</p>
           </div>
        )}

        {/* Selected Stadium Detail Card — hero (image+title) shrinks together on scroll, never fully gone */}
        {selectedStadium && (
          <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-xl shadow-black/40 overflow-hidden flex flex-col animate-in fade-in slide-in-from-left-5 duration-300 pointer-events-auto flex-1 min-h-0">
            <div
              className="relative w-full group bg-slate-950 shrink-0 overflow-hidden"
              style={{ height: stadiumHeroHeight }}
            >
              {selectedStadium.imageUrl ? (
                <img
                  src={selectedStadium.imageUrl}
                  alt={selectedStadium.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  style={{
                    transform: `scale(${1 + stadiumHeroCollapse * 0.08})`,
                    transformOrigin: 'center top',
                  }}
                  onError={(e) => {
                    const img = e.currentTarget;
                    const { lat, lng } = selectedStadium.coordinates;
                    const d = 0.008;
                    img.onerror = null;
                    img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&bboxSR=4326&imageSR=4326&size=800,400&format=jpg&f=image`;
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-600">
                  {isLoadingImage ? (
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
                  ) : (
                    <MapPin className="w-8 h-8" />
                  )}
                </div>
              )}
              {isLoadingImage && selectedStadium.imageUrl && (
                <div className="absolute inset-0 bg-slate-950/40 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                </div>
              )}
              <div className="absolute inset-0 bg-linear-to-t from-slate-900 via-slate-900/40 to-transparent opacity-95" />
              <button
                onClick={() => setSelectedStadium(null)}
                className="absolute top-2.5 right-2.5 p-2 bg-slate-950/70 hover:bg-slate-950 text-white rounded-full transition-colors z-10"
                aria-label="Close stadium"
              >
                <X className="w-4 h-4" />
              </button>
              <div
                className="absolute left-4 right-12 flex flex-col justify-end"
                style={{
                  bottom: 8 + (1 - stadiumHeroCollapse) * 6,
                  top: stadiumHeroCollapse > 0.55 ? 8 : undefined,
                }}
              >
                <h2
                  className="font-bold text-white leading-tight drop-shadow-lg truncate"
                  style={{ fontSize: `${1.35 - stadiumHeroCollapse * 0.4}rem` }}
                >
                  {selectedStadium.name}
                </h2>
                {selectedStadium.commonName && stadiumHeroCollapse < 0.85 && (
                  <p
                    className="text-emerald-400 font-semibold truncate"
                    style={{
                      fontSize: `${0.875 - stadiumHeroCollapse * 0.15}rem`,
                      opacity: 1 - stadiumHeroCollapse * 0.7,
                    }}
                  >
                    {selectedStadium.commonName}
                  </p>
                )}
              </div>
            </div>

            <div
              className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 min-h-0 custom-scrollbar pb-[max(1.25rem,env(safe-area-inset-bottom))]"
              onScroll={(e) => {
                const y = e.currentTarget.scrollTop;
                setStadiumHeroCollapse(Math.min(1, Math.max(0, y / 110)));
              }}
            >
              {visitedIdSet.has(selectedStadium.id) && showCounts ? (
                <div className="mb-6">
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-1.5 pl-1">
                    <button
                      onClick={() => toggleVisited(selectedStadium)}
                      className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 rounded-lg text-emerald-400 font-semibold text-base hover:bg-emerald-500/10 transition-colors text-left"
                      title="Remove from your passport"
                    >
                      <CheckCircle className="w-5 h-5 shrink-0" />
                      Visited
                    </button>
                    <VisitStepper
                      visits={visitsById.get(selectedStadium.id) ?? 1}
                      onChange={(visits) => setVisitCount(selectedStadium, visits)}
                      min={visitedEntry ? minVisitsOf(visitedEntry) : 1}
                      stadiumName={selectedStadium.commonName || selectedStadium.name}
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 px-1">
                    Been more than once? Set how many times, older trips included.
                  </p>
                </div>
              ) : (
              <button
                onClick={() => toggleVisited(selectedStadium)}
                className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-base transition-colors duration-200 mb-6 ${
                  visitedIdSet.has(selectedStadium.id)
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50 hover:bg-emerald-500/30'
                    : 'bg-white text-slate-900 hover:bg-slate-200 border border-white'
                }`}
              >
                {visitedIdSet.has(selectedStadium.id) ? (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    Visited
                  </>
                ) : (
                  <>
                    <MapPin className="w-5 h-5" />
                    Mark as visited
                  </>
                )}
              </button>
              )}

              {!account && !currentUser && !visitedIdSet.has(selectedStadium.id) && (
                <p className="text-xs text-slate-500 text-center -mt-4 mb-4">
                  <button
                    onClick={() => setIsAuthModalOpen(true)}
                    className="underline hover:text-emerald-400"
                  >
                    Choose a profile
                  </button>{' '}
                  to save this permanently
                </p>
              )}

              {visitedEntry && (
                <VisitLog
                  entry={visitedEntry}
                  stadiumName={selectedStadium.commonName || selectedStadium.name}
                  onAddPhotos={() => setImportFor(selectedStadium)}
                  onAddDated={(date, match) => handleAddDated(selectedStadium, date, match)}
                  onUpdate={(updated) => updateVisited(selectedStadium.id, (v) => updateLogEntry(v, updated))}
                  onRemove={(entryId, uncount) => handleRemoveEntry(selectedStadium.id, entryId, uncount)}
                  onDeletePhoto={(entryId, photoId) => handleDeletePhoto(selectedStadium.id, entryId, photoId)}
                />
              )}

              <div className="grid grid-cols-2 gap-3 mb-6">
                <div className="bg-slate-950/50 p-3 rounded-xl border border-slate-800/50 hover:border-slate-700 transition-colors">
                  <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
                    <MapPin className="w-3 h-3" />
                    Location
                  </div>
                  <div className="text-slate-200 text-sm font-semibold truncate">
                    {selectedStadium.city}, {selectedStadium.country}
                  </div>
                </div>
                <div className="bg-slate-950/50 p-3 rounded-xl border border-slate-800/50 hover:border-slate-700 transition-colors">
                  <div className="flex items-center gap-1.5 text-slate-400 text-xs mb-1">
                    <Users className="w-3 h-3" />
                    Capacity
                  </div>
                  <div className="text-slate-200 text-sm font-semibold">
                    {selectedStadium.capacity.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mb-6">
                <h3 className="text-sm font-semibold text-slate-300 mb-2">Home teams</h3>
                <div className="flex flex-wrap gap-2">
                  {selectedStadium.homeTeams.map((team) => (
                    <span
                      key={team}
                      className="px-3 py-1 bg-slate-800 text-slate-200 text-xs font-medium rounded-full border border-slate-700"
                    >
                      {team}
                    </span>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-slate-300">About the ground</h3>
                  <span className="text-xs text-slate-500">Written by Gemini</span>
                </div>

                {isLoadingInsight ? (
                  <div className="flex items-center gap-2.5 py-3 text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                    <span className="text-sm">Writing a short history…</span>
                  </div>
                ) : insights[selectedStadium.id] ? (
                  <div className="space-y-4">
                    <p className="text-[15px] text-slate-300 leading-relaxed">
                      {insights[selectedStadium.id].description}
                    </p>
                    <div className="border-l-2 border-emerald-500/60 pl-3">
                      <p className="text-sm font-semibold text-slate-200 mb-0.5">Did you know?</p>
                      <p className="text-sm text-slate-400 leading-relaxed">
                        {insights[selectedStadium.id].funFact}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 py-2">A short history appears here once it loads.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      
      
      {/* Status top-right */}
      <div className="absolute top-4 right-4 z-10 hidden md:flex bg-slate-900 text-slate-400 text-sm px-3 py-1.5 rounded-lg border border-slate-800 items-center gap-2 shadow-lg shadow-black/40 pointer-events-none max-w-[20rem]">
         {currentZoom < 6 ? (
             <>
                 <span>Zoom in to see smaller grounds</span>
             </>
         ) : aiUnavailable ? (
             <>
                 <span className="text-amber-400">Can't find new stadiums right now: check the Gemini API key and billing</span>
             </>
         ) : (
             <>
                 <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                 <span>New stadiums appear as you move the map</span>
             </>
         )}
      </div>


    </div>
  );
}

export default App;