import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  Clock,
  Coins,
  Film,
  Flag,
  Gamepad2,
  Globe,
  HeartHandshake,
  HelpCircle,
  Home,
  LayoutGrid,
  Megaphone,
  Menu,
  MessageCircle,
  Newspaper,
  PlusSquare,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tv,
  User,
  Users,
  UsersRound,
  Video,
} from 'lucide-react';
import { db } from './firebase';
import {
  DEFAULT_BANNER_CONFIG,
  DEFAULT_MESSENGER_CONFIG,
  DEFAULT_NAV_MENUS,
  DEFAULT_SITE_SETTINGS,
} from './featureCatalog';
import {
  FeatureFlag,
  LanguagePack,
  MessengerControlConfig,
  NavMenuItem,
  NavPlacement,
  SiteBannerConfig,
  SiteSettingsConfig,
  UserProfile,
} from './types';

export const ICON_NAMES = [
  'Home',
  'Film',
  'Tv',
  'Video',
  'Users',
  'UsersRound',
  'User',
  'MessageCircle',
  'Bell',
  'LayoutGrid',
  'Menu',
  'ShoppingBag',
  'Flag',
  'Calendar',
  'HeartHandshake',
  'Gamepad2',
  'Clock',
  'Newspaper',
  'Bookmark',
  'Megaphone',
  'BarChart3',
  'Coins',
  'PlusSquare',
  'Settings',
  'Shield',
  'ShieldCheck',
  'HelpCircle',
  'Globe',
  'Sparkles',
] as const;

export function DynamicIcon({
  name,
  className = 'w-5 h-5',
}: {
  name?: string;
  className?: string;
}) {
  switch (name) {
    case 'Home':
      return <Home className={className} />;
    case 'Film':
      return <Film className={className} />;
    case 'Tv':
      return <Tv className={className} />;
    case 'Video':
      return <Video className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'UsersRound':
      return <UsersRound className={className} />;
    case 'User':
      return <User className={className} />;
    case 'MessageCircle':
      return <MessageCircle className={className} />;
    case 'Bell':
      return <Bell className={className} />;
    case 'LayoutGrid':
      return <LayoutGrid className={className} />;
    case 'Menu':
      return <Menu className={className} />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} />;
    case 'Flag':
      return <Flag className={className} />;
    case 'Calendar':
      return <Calendar className={className} />;
    case 'HeartHandshake':
      return <HeartHandshake className={className} />;
    case 'Gamepad2':
      return <Gamepad2 className={className} />;
    case 'Clock':
      return <Clock className={className} />;
    case 'Newspaper':
      return <Newspaper className={className} />;
    case 'Bookmark':
      return <Bookmark className={className} />;
    case 'Megaphone':
      return <Megaphone className={className} />;
    case 'BarChart3':
      return <BarChart3 className={className} />;
    case 'Coins':
      return <Coins className={className} />;
    case 'PlusSquare':
      return <PlusSquare className={className} />;
    case 'Settings':
      return <Settings className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'HelpCircle':
      return <HelpCircle className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export async function logAdminAudit(
  actor: Pick<UserProfile, 'uid' | 'displayName'>,
  action: string,
  module: string,
  details?: string,
  target?: { id?: string; label?: string }
) {
  try {
    await addDoc(collection(db, 'adminAuditLogs'), {
      actorId: actor.uid,
      actorName: actor.displayName || 'Admin',
      action: action.slice(0, 160),
      module: module.slice(0, 80),
      targetId: target?.id || '',
      targetLabel: target?.label || '',
      details: (details || '').slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit logging
  }
}

interface FeatureFlagsContextValue {
  features: FeatureFlag[];
  navMenus: NavMenuItem[];
  siteConfig: SiteSettingsConfig;
  messengerConfig: MessengerControlConfig;
  siteBanner: SiteBannerConfig;
  languagePacks: LanguagePack[];
  loaded: boolean;
  getFlag: (key: string) => FeatureFlag | undefined;
  isFeatureEnabled: (key: string, user?: { isVerified?: boolean; isAdmin?: boolean }) => boolean;
  isFeatureVisible: (key: string, user?: { isVerified?: boolean; isAdmin?: boolean }) => boolean;
  getFeatureLabel: (key: string, fallback: string) => string;
  getMenuItems: (placement: NavPlacement, isAdmin: boolean, isVerified?: boolean) => NavMenuItem[];
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue>({
  features: [],
  navMenus: DEFAULT_NAV_MENUS,
  siteConfig: DEFAULT_SITE_SETTINGS,
  messengerConfig: DEFAULT_MESSENGER_CONFIG,
  siteBanner: DEFAULT_BANNER_CONFIG,
  languagePacks: [],
  loaded: false,
  getFlag: () => undefined,
  isFeatureEnabled: () => true,
  isFeatureVisible: () => true,
  getFeatureLabel: (_k, fallback) => fallback,
  getMenuItems: (placement, isAdmin) =>
    DEFAULT_NAV_MENUS.filter(
      (m) =>
        m.visible &&
        (m.placement === placement || m.placement === 'all') &&
        (!m.requiresAdmin || isAdmin)
    ).sort((a, b) => a.order - b.order),
});

export function FeatureFlagsProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [features, setFeatures] = useState<FeatureFlag[]>([]);
  const [navMenus, setNavMenus] = useState<NavMenuItem[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteSettingsConfig>(DEFAULT_SITE_SETTINGS);
  const [messengerConfig, setMessengerConfig] = useState<MessengerControlConfig>(
    DEFAULT_MESSENGER_CONFIG
  );
  const [siteBanner, setSiteBanner] = useState<SiteBannerConfig>(DEFAULT_BANNER_CONFIG);
  const [languagePacks, setLanguagePacks] = useState<LanguagePack[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setFeatures([]);
      setNavMenus([]);
      setSiteConfig(DEFAULT_SITE_SETTINGS);
      setMessengerConfig(DEFAULT_MESSENGER_CONFIG);
      setSiteBanner(DEFAULT_BANNER_CONFIG);
      setLanguagePacks([]);
      setLoaded(false);
      return;
    }

    const unsubs = [
      onSnapshot(
        collection(db, 'featureFlags'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<FeatureFlag, 'id'>) }))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          setFeatures(list);
          setLoaded(true);
        },
        () => setLoaded(true)
      ),
      onSnapshot(
        collection(db, 'navMenus'),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<NavMenuItem, 'id'>) }))
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          setNavMenus(list);
        },
        () => setNavMenus([])
      ),
      onSnapshot(
        doc(db, 'settings', 'siteConfig'),
        (snap) => {
          if (snap.exists()) {
            setSiteConfig({ ...DEFAULT_SITE_SETTINGS, ...(snap.data() as Partial<SiteSettingsConfig>) });
          } else {
            setSiteConfig(DEFAULT_SITE_SETTINGS);
          }
        },
        () => setSiteConfig(DEFAULT_SITE_SETTINGS)
      ),
      onSnapshot(
        doc(db, 'settings', 'messengerConfig'),
        (snap) => {
          if (snap.exists()) {
            setMessengerConfig({
              ...DEFAULT_MESSENGER_CONFIG,
              ...(snap.data() as Partial<MessengerControlConfig>),
            });
          } else {
            setMessengerConfig(DEFAULT_MESSENGER_CONFIG);
          }
        },
        () => setMessengerConfig(DEFAULT_MESSENGER_CONFIG)
      ),
      onSnapshot(
        doc(db, 'settings', 'siteBanner'),
        (snap) => {
          if (snap.exists()) {
            setSiteBanner({
              ...DEFAULT_BANNER_CONFIG,
              ...(snap.data() as Partial<SiteBannerConfig>),
            });
          } else {
            setSiteBanner(DEFAULT_BANNER_CONFIG);
          }
        },
        () => setSiteBanner(DEFAULT_BANNER_CONFIG)
      ),
      onSnapshot(
        collection(db, 'languages'),
        (snap) => {
          setLanguagePacks(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LanguagePack, 'id'>) }))
          );
        },
        () => setLanguagePacks([])
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [enabled]);

  const flagByKey = useMemo(() => {
    const map = new Map<string, FeatureFlag>();
    features.forEach((f) => map.set(f.key, f));
    return map;
  }, [features]);

  const value = useMemo<FeatureFlagsContextValue>(() => {
    const checkVisibility = (
      flag: FeatureFlag,
      user?: { isVerified?: boolean; isAdmin?: boolean }
    ) => {
      if (user?.isAdmin) return true;
      if (flag.visibility === 'admin') return Boolean(user?.isAdmin);
      if (flag.visibility === 'verified') return Boolean(user?.isVerified);
      return true;
    };

    const getFlag = (key: string) => flagByKey.get(key);

    const isFeatureEnabled = (
      key: string,
      user?: { isVerified?: boolean; isAdmin?: boolean }
    ) => {
      const f = flagByKey.get(key);
      if (!f) return true;
      if (f.status !== 'enabled') return false;
      return checkVisibility(f, user);
    };

    const isFeatureVisible = (
      key: string,
      user?: { isVerified?: boolean; isAdmin?: boolean }
    ) => {
      const f = flagByKey.get(key);
      if (!f) return true;
      if (f.status === 'hidden' || f.status === 'disabled') return false;
      return checkVisibility(f, user);
    };

    const getFeatureLabel = (key: string, fallback: string) => {
      const f = flagByKey.get(key);
      return f?.name?.trim() ? f.name : fallback;
    };

    const getMenuItems = (
      placement: NavPlacement,
      isAdmin: boolean,
      isVerified = false
    ) => {
      const source = navMenus.length > 0 ? navMenus : DEFAULT_NAV_MENUS;
      return source
        .filter((m) => {
          if (!m.visible) return false;
          if (m.placement !== placement && m.placement !== 'all') return false;
          if (m.requiresAdmin && !isAdmin) return false;
          if (m.featureKey) {
            const flag = flagByKey.get(m.featureKey);
            if (flag) {
              if (flag.status === 'hidden' || flag.status === 'disabled') return false;
              if (!checkVisibility(flag, { isAdmin, isVerified })) return false;
            }
          }
          return true;
        })
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    };

    return {
      features,
      navMenus,
      siteConfig,
      messengerConfig,
      siteBanner,
      languagePacks,
      loaded,
      getFlag,
      isFeatureEnabled,
      isFeatureVisible,
      getFeatureLabel,
      getMenuItems,
    };
  }, [features, navMenus, siteConfig, messengerConfig, siteBanner, languagePacks, loaded, flagByKey]);

  return (
    <FeatureFlagsContext.Provider value={value}>
      {children}
    </FeatureFlagsContext.Provider>
  );
}

export function useFeatureFlags() {
  return useContext(FeatureFlagsContext);
}

export function useFeatureFlag(
  key: string,
  user?: { isVerified?: boolean; isAdmin?: boolean }
) {
  const ctx = useFeatureFlags();
  const flag = ctx.getFlag(key);
  return {
    flag,
    enabled: ctx.isFeatureEnabled(key, user),
    visible: ctx.isFeatureVisible(key, user),
    comingSoon: flag?.status === 'coming_soon',
    label: flag?.name,
  };
}

export function useNavMenus(placement: NavPlacement, isAdmin: boolean, isVerified = false) {
  const ctx = useFeatureFlags();
  return useMemo(
    () => ctx.getMenuItems(placement, isAdmin, isVerified),
    [ctx, placement, isAdmin, isVerified]
  );
}
