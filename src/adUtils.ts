import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import {
  AdCampaign,
  AdNetworksConfig,
  AdRevenueConfig,
  FallbackAdNetworkType,
} from './types';
import { toMillis } from './utils';

export const DEFAULT_AD_NETWORKS_CONFIG: AdNetworksConfig = {
  activeFallbackNetwork: 'none',
  adsterra: {
    enabled: false,
    placementType: 'banner',
    scriptTag: '',
    iframeSrc: '',
    bannerImageUrl: '',
    clickUrl: '',
    title: '',
    description: '',
  },
  startio: {
    enabled: false,
    appId: '',
    placementTag: '',
    scriptCode: '',
    bannerImageUrl: '',
    clickUrl: '',
    title: '',
    description: '',
  },
  custom: {
    enabled: false,
    zoneId: '',
    htmlScript: '',
    bannerImageUrl: '',
    clickUrl: '',
    title: '',
    description: '',
  },
  startioVideoEnabled: false,
  startioAppId: '',
  startioPlacementId: '',
  startioVideoTagUrl: '',
  startioEmbedHtml: '',
  startioVideoFallbackMediaUrl: '',
  startioVideoClickUrl: '',
  startioVideoTitle: '',
  videoAdFrequency: 2,
  skipAfterSeconds: 5,
};

export const DEFAULT_AD_REVENUE_CONFIG: AdRevenueConfig = {
  ratePerViewPost: 0.5,
  ratePerViewVideo: 1.0,
  ratePerViewShort: 0.75,
  minUniqueWatchMs: 30000,
};

export function mergeAdNetworksConfig(raw?: Partial<AdNetworksConfig> | null): AdNetworksConfig {
  return {
    activeFallbackNetwork: raw?.activeFallbackNetwork || 'none',
    adsterra: {
      ...DEFAULT_AD_NETWORKS_CONFIG.adsterra,
      ...(raw?.adsterra || {}),
    },
    startio: {
      ...DEFAULT_AD_NETWORKS_CONFIG.startio,
      ...(raw?.startio || {}),
    },
    custom: {
      ...DEFAULT_AD_NETWORKS_CONFIG.custom,
      ...(raw?.custom || {}),
    },
    startioVideoEnabled: Boolean(raw?.startioVideoEnabled),
    startioAppId: typeof raw?.startioAppId === 'string' ? raw.startioAppId : raw?.startio?.appId || '',
    startioPlacementId:
      typeof raw?.startioPlacementId === 'string'
        ? raw.startioPlacementId
        : raw?.startio?.placementTag || '',
    startioVideoTagUrl: typeof raw?.startioVideoTagUrl === 'string' ? raw.startioVideoTagUrl : '',
    startioEmbedHtml: typeof raw?.startioEmbedHtml === 'string' ? raw.startioEmbedHtml : '',
    startioVideoFallbackMediaUrl:
      typeof raw?.startioVideoFallbackMediaUrl === 'string' ? raw.startioVideoFallbackMediaUrl : '',
    startioVideoClickUrl:
      typeof raw?.startioVideoClickUrl === 'string' ? raw.startioVideoClickUrl : '',
    startioVideoTitle:
      typeof raw?.startioVideoTitle === 'string' ? raw.startioVideoTitle : '',
    videoAdFrequency:
      typeof raw?.videoAdFrequency === 'number' && raw.videoAdFrequency >= 1
        ? Math.floor(raw.videoAdFrequency)
        : DEFAULT_AD_NETWORKS_CONFIG.videoAdFrequency,
    skipAfterSeconds:
      typeof raw?.skipAfterSeconds === 'number' && raw.skipAfterSeconds >= 1
        ? Math.floor(raw.skipAfterSeconds)
        : DEFAULT_AD_NETWORKS_CONFIG.skipAfterSeconds,
    updatedAt: raw?.updatedAt,
  };
}

export function mergeAdRevenueConfig(raw?: Partial<AdRevenueConfig> | null): AdRevenueConfig {
  return {
    ratePerViewPost:
      typeof raw?.ratePerViewPost === 'number' && raw.ratePerViewPost >= 0
        ? raw.ratePerViewPost
        : DEFAULT_AD_REVENUE_CONFIG.ratePerViewPost,
    ratePerViewVideo:
      typeof raw?.ratePerViewVideo === 'number' && raw.ratePerViewVideo >= 0
        ? raw.ratePerViewVideo
        : DEFAULT_AD_REVENUE_CONFIG.ratePerViewVideo,
    ratePerViewShort:
      typeof raw?.ratePerViewShort === 'number' && raw.ratePerViewShort >= 0
        ? raw.ratePerViewShort
        : DEFAULT_AD_REVENUE_CONFIG.ratePerViewShort,
    minUniqueWatchMs:
      typeof raw?.minUniqueWatchMs === 'number' && raw.minUniqueWatchMs >= 1000
        ? raw.minUniqueWatchMs
        : DEFAULT_AD_REVENUE_CONFIG.minUniqueWatchMs,
    updatedAt: raw?.updatedAt,
  };
}

export function isCampaignActive(ad: AdCampaign, nowMs = Date.now()): boolean {
  if (ad.status !== 'approved') return false;
  const createdMs = toMillis(ad.createdAt);
  if (!createdMs) return true;
  const durationDays = Math.max(1, Number(ad.durationDays || 1));
  return createdMs + durationDays * 86_400_000 > nowMs;
}

export function isSafeHttpUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function isSafeMediaUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  return isSafeHttpUrl(trimmed);
}

export interface ResolvedFallbackAd {
  network: Exclude<FallbackAdNetworkType, 'none'>;
  networkLabel: string;
  title: string;
  description: string;
  scriptHtml: string;
  iframeSrc: string;
  bannerImageUrl: string;
  clickUrl: string;
}

function buildFallbackFromKey(
  key: Exclude<FallbackAdNetworkType, 'none'>,
  cfg: AdNetworksConfig
): ResolvedFallbackAd | null {
  if (key === 'adsterra' && cfg.adsterra.enabled) {
    const scriptHtml = cfg.adsterra.scriptTag.trim();
    const iframeSrc = isSafeHttpUrl(cfg.adsterra.iframeSrc);
    const bannerImageUrl = isSafeMediaUrl(cfg.adsterra.bannerImageUrl);
    const clickUrl = isSafeHttpUrl(cfg.adsterra.clickUrl);
    const title = cfg.adsterra.title.trim();
    const description = cfg.adsterra.description.trim();
    if (!scriptHtml && !iframeSrc && !bannerImageUrl && !clickUrl) return null;
    return {
      network: 'adsterra',
      networkLabel: 'Adsterra',
      title: title || 'স্পন্সরড পার্টনার',
      description,
      scriptHtml,
      iframeSrc,
      bannerImageUrl,
      clickUrl,
    };
  }

  if (key === 'startio' && cfg.startio.enabled) {
    const scriptHtml = cfg.startio.scriptCode.trim();
    const bannerImageUrl = isSafeMediaUrl(cfg.startio.bannerImageUrl);
    const clickUrl = isSafeHttpUrl(cfg.startio.clickUrl);
    const title = cfg.startio.title.trim();
    const description = cfg.startio.description.trim();
    const hasTagConfig = Boolean(cfg.startio.appId.trim() && cfg.startio.placementTag.trim());
    if (!scriptHtml && !bannerImageUrl && !clickUrl && !hasTagConfig) return null;
    return {
      network: 'startio',
      networkLabel: 'Start.io',
      title: title || 'স্পন্সরড পার্টনার',
      description,
      scriptHtml,
      iframeSrc: '',
      bannerImageUrl,
      clickUrl,
    };
  }

  if (key === 'custom' && cfg.custom.enabled) {
    const scriptHtml = cfg.custom.htmlScript.trim();
    const bannerImageUrl = isSafeMediaUrl(cfg.custom.bannerImageUrl);
    const clickUrl = isSafeHttpUrl(cfg.custom.clickUrl);
    const title = cfg.custom.title.trim();
    const description = cfg.custom.description.trim();
    if (!scriptHtml && !bannerImageUrl && !clickUrl) return null;
    return {
      network: 'custom',
      networkLabel: cfg.custom.zoneId.trim() ? `Ad Zone · ${cfg.custom.zoneId.trim()}` : 'স্পন্সরড নেটওয়ার্ক',
      title: title || 'স্পন্সরড পার্টনার',
      description,
      scriptHtml,
      iframeSrc: '',
      bannerImageUrl,
      clickUrl,
    };
  }

  return null;
}

/**
 * Resolves the active fallback network using Admin preference first,
 * then cascades through enabled fallback networks if the primary one has no creative/script.
 */
export function resolveActiveFallbackAd(
  rawConfig?: Partial<AdNetworksConfig> | null
): ResolvedFallbackAd | null {
  const cfg = mergeAdNetworksConfig(rawConfig);
  if (cfg.activeFallbackNetwork === 'none') {
    return null;
  }

  const order: Exclude<FallbackAdNetworkType, 'none'>[] = [
    cfg.activeFallbackNetwork,
    ...(['adsterra', 'startio', 'custom'] as const).filter((k) => k !== cfg.activeFallbackNetwork),
  ];

  for (const key of order) {
    const resolved = buildFallbackFromKey(key, cfg);
    if (resolved) return resolved;
  }
  return null;
}

export function hasAnyActiveAdSource(
  activeUserAds: AdCampaign[],
  adNetworksConfig?: Partial<AdNetworksConfig> | null
): boolean {
  if (activeUserAds.length > 0) return true;
  if (rawHasStartioVideo(adNetworksConfig)) return true;
  return Boolean(resolveActiveFallbackAd(adNetworksConfig));
}

export function rawHasStartioVideo(rawConfig?: Partial<AdNetworksConfig> | null): boolean {
  const cfg = mergeAdNetworksConfig(rawConfig);
  if (!cfg.startioVideoEnabled) return false;
  return Boolean(
    isSafeHttpUrl(cfg.startioVideoTagUrl) ||
      cfg.startioEmbedHtml.trim() ||
      isSafeMediaUrl(cfg.startioVideoFallbackMediaUrl) ||
      isSafeHttpUrl(cfg.startioVideoClickUrl) ||
      (cfg.startioAppId.trim() && cfg.startioPlacementId.trim())
  );
}

export interface ResolvedVideoAd {
  source: 'user_ad' | 'startio_video' | 'fallback_network';
  networkLabel: string;
  adCampaignId?: string;
  title: string;
  description?: string;
  videoUrl?: string;
  vastTagUrl?: string;
  embedHtml?: string;
  iframeSrc?: string;
  bannerImageUrl?: string;
  clickUrl?: string;
  skipAfterSeconds: number;
  fallbackAd: ResolvedFallbackAd | null;
}

export function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url);
}

export async function tryResolveVastVideoTag(tagUrl: string): Promise<{
  mediaUrl: string;
  clickUrl: string;
} | null> {
  const safeTag = isSafeHttpUrl(tagUrl);
  if (!safeTag) return null;
  if (isDirectVideoUrl(safeTag)) {
    return { mediaUrl: safeTag, clickUrl: '' };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(safeTag, { signal: controller.signal });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || !text.includes('<VAST')) return null;

    const parser = new DOMParser();
    const xml = parser.parseFromString(text, 'application/xml');
    if (xml.querySelector('parsererror')) return null;

    const mediaFiles = Array.from(xml.querySelectorAll('MediaFile'));
    let chosenMedia = '';
    for (const mf of mediaFiles) {
      const type = (mf.getAttribute('type') || '').toLowerCase();
      const rawUrl = (mf.textContent || '').trim();
      const safe = isSafeHttpUrl(rawUrl);
      if (safe && (type.includes('mp4') || type.includes('webm') || isDirectVideoUrl(safe))) {
        chosenMedia = safe;
        break;
      }
      if (!chosenMedia && safe) {
        chosenMedia = safe;
      }
    }
    if (!chosenMedia) return null;

    const clickNode = xml.querySelector('ClickThrough');
    const clickUrl = isSafeHttpUrl(clickNode?.textContent || '');
    return { mediaUrl: chosenMedia, clickUrl };
  } catch {
    // Handles CORS, AdBlock, AbortError, network failure gracefully with zero unhandled rejection
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Resolves Pre-Roll Video Ad Waterfall:
 * 1. Active user-paid video ad campaigns (mediaType === 'video')
 * 2. Start.io Video Ads (if startioVideoEnabled is ON)
 * 3. External fallback network (Adsterra / Start.io banner / Custom Network)
 */
export function resolveVideoAdSlot(
  activeUserAds: AdCampaign[],
  rawConfig?: Partial<AdNetworksConfig> | null,
  slotIndex = 0
): ResolvedVideoAd | null {
  const cfg = mergeAdNetworksConfig(rawConfig);
  const skipAfterSeconds = Math.max(1, Number(cfg.skipAfterSeconds) || 5);
  const fallbackAd = resolveActiveFallbackAd(cfg);

  const userVideoAds = activeUserAds.filter(
    (ad) => ad.mediaType === 'video' && Boolean(isSafeMediaUrl(ad.mediaURL))
  );
  if (userVideoAds.length > 0) {
    const ad = userVideoAds[slotIndex % userVideoAds.length];
    return {
      source: 'user_ad',
      networkLabel: ad.advertiserName || 'স্পন্সরড',
      adCampaignId: ad.id,
      title: ad.title,
      description: ad.description,
      videoUrl: isSafeMediaUrl(ad.mediaURL),
      clickUrl: isSafeHttpUrl(ad.targetUrl),
      skipAfterSeconds,
      fallbackAd,
    };
  }

  if (rawHasStartioVideo(cfg)) {
    const safeTagUrl = isSafeHttpUrl(cfg.startioVideoTagUrl);
    const safeFallbackMedia = isSafeMediaUrl(cfg.startioVideoFallbackMediaUrl);
    const safeBannerFromBannerCfg = isSafeMediaUrl(cfg.startio.bannerImageUrl);
    const safeClick =
      isSafeHttpUrl(cfg.startioVideoClickUrl) || isSafeHttpUrl(cfg.startio.clickUrl);

    const directVideo =
      (safeTagUrl && isDirectVideoUrl(safeTagUrl) ? safeTagUrl : '') ||
      (safeFallbackMedia && isDirectVideoUrl(safeFallbackMedia) ? safeFallbackMedia : '');

    const fallbackImage =
      (safeFallbackMedia && !isDirectVideoUrl(safeFallbackMedia) ? safeFallbackMedia : '') ||
      safeBannerFromBannerCfg;

    return {
      source: 'startio_video',
      networkLabel: 'Start.io Video',
      title: cfg.startioVideoTitle?.trim() || cfg.startio.title?.trim() || 'স্পন্সরড ভিডিও বিজ্ঞাপন',
      description: cfg.startio.description?.trim() || '',
      videoUrl: directVideo,
      vastTagUrl: safeTagUrl && !isDirectVideoUrl(safeTagUrl) ? safeTagUrl : '',
      embedHtml: cfg.startioEmbedHtml.trim() || cfg.startio.scriptCode.trim(),
      bannerImageUrl: fallbackImage,
      clickUrl: safeClick,
      skipAfterSeconds,
      fallbackAd,
    };
  }

  if (fallbackAd) {
    return {
      source: 'fallback_network',
      networkLabel: fallbackAd.networkLabel,
      title: fallbackAd.title,
      description: fallbackAd.description,
      embedHtml: fallbackAd.scriptHtml,
      iframeSrc: fallbackAd.iframeSrc,
      bannerImageUrl: fallbackAd.bannerImageUrl,
      clickUrl: fallbackAd.clickUrl,
      skipAfterSeconds,
      fallbackAd,
    };
  }

  return null;
}

// In-memory cache + localStorage deduplication so rapid reloads or remounts never double-count views
const recentAdImpressionsMemory = new Map<string, number>();

export function canCountUniqueAdView(
  viewerUid: string,
  contentType: 'post' | 'video' | 'short',
  contentId: string,
  minUniqueWatchMs: number
): boolean {
  const dedupWindowMs = Math.max(5000, Number(minUniqueWatchMs) || 30000);
  const key = `esomaz_ad_view_${viewerUid}_${contentType}_${contentId}`;
  const now = Date.now();

  const memTs = recentAdImpressionsMemory.get(key) || 0;
  if (memTs && now - memTs < dedupWindowMs) {
    return false;
  }

  try {
    const stored = window.localStorage.getItem(key);
    const storedTs = stored ? Number(stored) : 0;
    if (storedTs && !Number.isNaN(storedTs) && now - storedTs < dedupWindowMs) {
      recentAdImpressionsMemory.set(key, storedTs);
      return false;
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  return true;
}

export function markUniqueAdViewCounted(
  viewerUid: string,
  contentType: 'post' | 'video' | 'short',
  contentId: string
): void {
  const key = `esomaz_ad_view_${viewerUid}_${contentType}_${contentId}`;
  const now = Date.now();
  recentAdImpressionsMemory.set(key, now);
  try {
    window.localStorage.setItem(key, String(now));
  } catch {
    // Ignore storage errors
  }
}

export async function recordMonetizedAdImpression(params: {
  viewerUid: string;
  creatorId: string;
  contentId: string;
  contentType: 'post' | 'video' | 'short';
  revenueConfig: AdRevenueConfig;
}): Promise<boolean> {
  const { viewerUid, creatorId, contentId, contentType, revenueConfig } = params;
  if (!viewerUid || !creatorId || viewerUid === creatorId) return false;

  const rate =
    contentType === 'short'
      ? Number(revenueConfig.ratePerViewShort || 0)
      : contentType === 'video'
      ? Number(revenueConfig.ratePerViewVideo || 0)
      : Number(revenueConfig.ratePerViewPost || 0);

  if (!Number.isFinite(rate) || rate <= 0) return false;

  if (!canCountUniqueAdView(viewerUid, contentType, contentId, revenueConfig.minUniqueWatchMs)) {
    return false;
  }

  markUniqueAdViewCounted(viewerUid, contentType, contentId);

  const creatorShare = Number(rate.toFixed(4));
  const platformShare = Number(rate.toFixed(4));
  const totalAmount = Number((creatorShare + platformShare).toFixed(4));

  try {
    await addDoc(collection(db, 'adminRevenue'), {
      sourceType: 'ad_impression',
      creatorId,
      postId: contentId,
      totalAmount,
      creatorShare,
      platformShare,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}
