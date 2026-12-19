import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ExternalLink, Megaphone, Sparkles } from 'lucide-react';
import {
  isSafeHttpUrl,
  isSafeMediaUrl,
  resolveActiveFallbackAd,
  ResolvedFallbackAd,
} from '../adUtils';
import { db } from '../firebase';
import { AdCampaign, AdNetworksConfig } from '../types';

interface SponsoredAdSlotProps {
  variant: 'sidebar' | 'infeed' | 'short';
  approvedAds: AdCampaign[];
  adNetworksConfig?: AdNetworksConfig | null;
  slotIndex?: number;
}

function buildSandboxedAdSrcDoc(rawHtml: string): string {
  const normalizedHtml = rawHtml.replace(/src=(["'])\/\//gi, 'src=$1https://');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      font-family: system-ui, -apple-system, sans-serif;
    }
    img, iframe { max-width: 100%; border: 0; }
  </style>
</head>
<body>${normalizedHtml}</body>
</html>`;
}

/**
 * Lazy-loaded In-Feed Ad wrapper using IntersectionObserver.
 * Only renders and fetches ad scripts/creatives when scrolled near the viewport.
 */
export function LazyInFeedAd({
  approvedAds,
  adNetworksConfig,
  slotIndex = 0,
}: {
  approvedAds: AdCampaign[];
  adNetworksConfig?: AdNetworksConfig | null;
  slotIndex?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="min-h-[1px]">
      {inView ? (
        <SponsoredAdSlot
          variant="infeed"
          approvedAds={approvedAds}
          adNetworksConfig={adNetworksConfig}
          slotIndex={slotIndex}
        />
      ) : (
        <div className="h-24 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-white/50 dark:bg-slate-900/40 flex items-center justify-center">
          <span className="text-[11px] uppercase tracking-wider text-slate-400">
            Advertisement
          </span>
        </div>
      )}
    </div>
  );
}

export function SponsoredAdSlot({
  variant,
  approvedAds,
  adNetworksConfig,
  slotIndex = 0,
}: SponsoredAdSlotProps) {
  const [userMediaFailed, setUserMediaFailed] = useState(false);
  const [fallbackImageFailed, setFallbackImageFailed] = useState(false);
  const [frameFailed, setFrameFailed] = useState(false);

  const selectedUserAd = useMemo(() => {
    if (!approvedAds || approvedAds.length === 0) return null;
    return approvedAds[slotIndex % approvedAds.length];
  }, [approvedAds, slotIndex]);

  const resolvedFallback: ResolvedFallbackAd | null = useMemo(() => {
    if (selectedUserAd) return null;
    return resolveActiveFallbackAd(adNetworksConfig);
  }, [selectedUserAd, adNetworksConfig]);

  useEffect(() => {
    setUserMediaFailed(false);
    setFallbackImageFailed(false);
    setFrameFailed(false);
  }, [
    selectedUserAd?.id,
    selectedUserAd?.mediaURL,
    resolvedFallback?.network,
    resolvedFallback?.scriptHtml,
    resolvedFallback?.iframeSrc,
    resolvedFallback?.bannerImageUrl,
  ]);

  const trackUserAdClick = (ad: AdCampaign) => {
    updateDoc(doc(db, 'ads', ad.id), {
      clicks: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  };

  // TIER 1: Active User-Paid Sponsored Campaign
  if (selectedUserAd) {
    const safeMedia = isSafeMediaUrl(selectedUserAd.mediaURL);
    const safeTargetUrl = isSafeHttpUrl(selectedUserAd.targetUrl);

    if (variant === 'sidebar') {
      return (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-500">Sponsored</span>
            <span className="text-[#0866FF] font-semibold truncate max-w-[110px]">
              {selectedUserAd.advertiserName}
            </span>
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
            {selectedUserAd.title}
          </div>
          {safeMedia && !userMediaFailed && (
            selectedUserAd.mediaType === 'video' ? (
              <video
                src={safeMedia}
                controls
                playsInline
                onError={() => setUserMediaFailed(true)}
                className="w-full h-36 rounded-xl bg-black object-cover"
              />
            ) : (
              <img
                src={safeMedia}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setUserMediaFailed(true)}
                className="w-full h-36 rounded-xl object-cover bg-slate-100 dark:bg-slate-800"
              />
            )
          )}
          {selectedUserAd.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
              {selectedUserAd.description}
            </p>
          )}
          {safeTargetUrl && (
            <a
              href={safeTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackUserAdClick(selectedUserAd)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6] transition-colors"
            >
              <span>Learn More</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      );
    }

    if (variant === 'short') {
      return (
        <div className="w-full max-w-[380px] rounded-3xl bg-white dark:bg-slate-900 border border-[#0866FF]/25 p-5 shadow-lg space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#0866FF]">
              <Megaphone className="w-3.5 h-3.5" />
              Sponsored · {selectedUserAd.advertiserName}
            </span>
            <span className="text-slate-400">{selectedUserAd.packageName || 'Promoted'}</span>
          </div>
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            {selectedUserAd.title}
          </h4>
          {safeMedia && !userMediaFailed && (
            selectedUserAd.mediaType === 'video' ? (
              <video
                src={safeMedia}
                controls
                playsInline
                onError={() => setUserMediaFailed(true)}
                className="w-full max-h-72 rounded-2xl bg-black"
              />
            ) : (
              <img
                src={safeMedia}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setUserMediaFailed(true)}
                className="w-full max-h-72 rounded-2xl object-cover"
              />
            )
          )}
          {selectedUserAd.description && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedUserAd.description}
            </p>
          )}
          {safeTargetUrl && (
            <a
              href={safeTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackUserAdClick(selectedUserAd)}
              className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold hover:bg-[#0756D6]"
            >
              <span>Visit Now</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      );
    }

    // In-feed user-paid sponsored card
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0866FF]/20 p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#0866FF]">
            <Megaphone className="w-3.5 h-3.5" />
            Sponsored · {selectedUserAd.advertiserName}
          </span>
          <span className="text-slate-400 text-[11px]">Advertisement</span>
        </div>
        <h4 className="text-base font-bold text-slate-900 dark:text-white">
          {selectedUserAd.title}
        </h4>
        {selectedUserAd.description && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {selectedUserAd.description}
          </p>
        )}
        {safeMedia && !userMediaFailed && (
          selectedUserAd.mediaType === 'video' ? (
            <video
              src={safeMedia}
              controls
              playsInline
              onError={() => setUserMediaFailed(true)}
              className="w-full max-h-72 rounded-xl bg-black"
            />
          ) : (
            <img
              src={safeMedia}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setUserMediaFailed(true)}
              className="w-full max-h-72 object-cover rounded-xl"
            />
          )
        )}
        {safeTargetUrl && (
          <a
            href={safeTargetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackUserAdClick(selectedUserAd)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6]"
          >
            <span>Learn More</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    );
  }

  // TIER 2: External Fallback Ad Network Waterfall (Adsterra -> Start.io -> Custom)
  if (!resolvedFallback) {
    return null;
  }

  const hasEmbedFrame =
    !frameFailed && (Boolean(resolvedFallback.iframeSrc) || Boolean(resolvedFallback.scriptHtml));
  const hasBannerImage = Boolean(resolvedFallback.bannerImageUrl) && !fallbackImageFailed;
  const hasFallbackCardContent =
    hasBannerImage || Boolean(resolvedFallback.clickUrl) || Boolean(resolvedFallback.description);

  if (!hasEmbedFrame && !hasFallbackCardContent) {
    return null;
  }

  const containerClass =
    variant === 'sidebar'
      ? 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5'
      : variant === 'short'
      ? 'w-full max-w-[380px] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-lg space-y-3'
      : 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3';

  const frameHeightClass = variant === 'sidebar' ? 'h-56' : 'h-64';

  return (
    <div className={containerClass}>
      <div className="flex items-center justify-between text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#0866FF]">
          <Sparkles className="w-3.5 h-3.5" />
          Sponsored
        </span>
        <span className="text-slate-400 truncate max-w-[140px]">
          Advertisement · {resolvedFallback.networkLabel}
        </span>
      </div>

      {hasEmbedFrame && (
        <div className={`w-full ${frameHeightClass} rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800/50`}>
          {resolvedFallback.iframeSrc ? (
            <iframe
              key={`${variant}_${slotIndex}_${resolvedFallback.network}_url`}
              src={resolvedFallback.iframeSrc}
              title={`Sponsored ${resolvedFallback.networkLabel}`}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              onError={() => setFrameFailed(true)}
              className="w-full h-full border-0"
            />
          ) : (
            <iframe
              key={`${variant}_${slotIndex}_${resolvedFallback.network}_doc_${resolvedFallback.scriptHtml.length}`}
              srcDoc={buildSandboxedAdSrcDoc(resolvedFallback.scriptHtml)}
              title={`Sponsored ${resolvedFallback.networkLabel}`}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              loading="lazy"
              onError={() => setFrameFailed(true)}
              className="w-full h-full border-0"
            />
          )}
        </div>
      )}

      {(!hasEmbedFrame || hasFallbackCardContent) && (
        <div className="space-y-2">
          {hasBannerImage && (
            <img
              src={resolvedFallback.bannerImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setFallbackImageFailed(true)}
              className={`w-full rounded-xl object-cover bg-slate-100 dark:bg-slate-800 ${
                variant === 'sidebar' ? 'h-32' : 'max-h-64'
              }`}
            />
          )}
          {resolvedFallback.title && (!hasEmbedFrame || hasBannerImage || resolvedFallback.clickUrl) && (
            <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              {resolvedFallback.title}
            </div>
          )}
          {resolvedFallback.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
              {resolvedFallback.description}
            </p>
          )}
          {resolvedFallback.clickUrl && (
            <a
              href={resolvedFallback.clickUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6] transition-colors ${
                variant === 'sidebar' || variant === 'short' ? 'w-full h-9' : 'px-4 py-2'
              }`}
            >
              <span>Visit</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
