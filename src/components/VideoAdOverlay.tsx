import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ExternalLink, FastForward, Loader2, Megaphone, Volume2, VolumeX } from 'lucide-react';
import {
  isDirectVideoUrl,
  isSafeHttpUrl,
  ResolvedVideoAd,
  tryResolveVastVideoTag,
} from '../adUtils';
import { db } from '../firebase';

interface VideoAdOverlayProps {
  adSlot: ResolvedVideoAd;
  onComplete: (qualified: boolean) => void;
  compact?: boolean;
}

function buildSandboxedVideoEmbedSrcDoc(rawHtml: string): string {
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
      height: 100%;
      background: #020617;
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      font-family: system-ui, -apple-system, sans-serif;
    }
    video, iframe, img { max-width: 100%; max-height: 100%; border: 0; }
  </style>
</head>
<body>${normalizedHtml}</body>
</html>`;
}

export function VideoAdOverlay({ adSlot, onComplete, compact = false }: VideoAdOverlayProps) {
  const completedRef = useRef(false);
  const finishOnce = (qualified: boolean) => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete(qualified);
  };

  const [resolving, setResolving] = useState(Boolean(adSlot.vastTagUrl && !adSlot.videoUrl));
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState(adSlot.videoUrl || '');
  const [resolvedClickUrl, setResolvedClickUrl] = useState(adSlot.clickUrl || '');
  const [videoFailed, setVideoFailed] = useState(false);
  const [embedFailed, setEmbedFailed] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [useFallbackNetwork, setUseFallbackNetwork] = useState(false);
  const [muted, setMuted] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(Math.max(1, adSlot.skipAfterSeconds || 5));

  // Safely resolve optional VAST XML tag URL with timeout + adblock/CORS fallback
  useEffect(() => {
    let active = true;
    completedRef.current = false;
    setVideoFailed(false);
    setEmbedFailed(false);
    setBannerFailed(false);
    setUseFallbackNetwork(false);
    setResolvedVideoUrl(adSlot.videoUrl || '');
    setResolvedClickUrl(adSlot.clickUrl || '');
    setSecondsLeft(Math.max(1, adSlot.skipAfterSeconds || 5));

    if (!adSlot.vastTagUrl || adSlot.videoUrl) {
      setResolving(false);
      return;
    }

    setResolving(true);
    void tryResolveVastVideoTag(adSlot.vastTagUrl)
      .then((res) => {
        if (!active) return;
        if (res?.mediaUrl) {
          setResolvedVideoUrl(res.mediaUrl);
          if (res.clickUrl) setResolvedClickUrl(res.clickUrl);
        } else if (!adSlot.embedHtml && !adSlot.bannerImageUrl && !adSlot.clickUrl) {
          if (adSlot.fallbackAd) {
            setUseFallbackNetwork(true);
          } else {
            finishOnce(false);
          }
        }
      })
      .catch(() => {
        if (!active) return;
        if (!adSlot.embedHtml && !adSlot.bannerImageUrl && !adSlot.clickUrl) {
          if (adSlot.fallbackAd) {
            setUseFallbackNetwork(true);
          } else {
            finishOnce(false);
          }
        }
      })
      .finally(() => {
        if (active) setResolving(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adSlot]);

  const activeFallback = useFallbackNetwork ? adSlot.fallbackAd : null;

  const activeVideoUrl = useMemo(() => {
    if (videoFailed) return '';
    if (resolvedVideoUrl) return resolvedVideoUrl;
    if (
      activeFallback?.clickUrl &&
      isDirectVideoUrl(activeFallback.clickUrl)
    ) {
      return activeFallback.clickUrl;
    }
    return '';
  }, [videoFailed, resolvedVideoUrl, activeFallback]);

  const activeEmbedHtml = useMemo(() => {
    if (embedFailed || activeVideoUrl) return '';
    if (useFallbackNetwork && activeFallback?.scriptHtml) return activeFallback.scriptHtml;
    return adSlot.embedHtml || '';
  }, [embedFailed, activeVideoUrl, useFallbackNetwork, activeFallback, adSlot.embedHtml]);

  const activeIframeSrc = useMemo(() => {
    if (embedFailed || activeVideoUrl || activeEmbedHtml) return '';
    if (useFallbackNetwork && activeFallback?.iframeSrc) return activeFallback.iframeSrc;
    return adSlot.iframeSrc || '';
  }, [
    embedFailed,
    activeVideoUrl,
    activeEmbedHtml,
    useFallbackNetwork,
    activeFallback,
    adSlot.iframeSrc,
  ]);

  const activeBannerUrl = useMemo(() => {
    if (bannerFailed || activeVideoUrl) return '';
    if (useFallbackNetwork && activeFallback?.bannerImageUrl) {
      return activeFallback.bannerImageUrl;
    }
    return adSlot.bannerImageUrl || '';
  }, [bannerFailed, activeVideoUrl, useFallbackNetwork, activeFallback, adSlot.bannerImageUrl]);

  const activeClickUrl = useMemo(() => {
    if (useFallbackNetwork && activeFallback?.clickUrl) return activeFallback.clickUrl;
    return isSafeHttpUrl(resolvedClickUrl);
  }, [useFallbackNetwork, activeFallback, resolvedClickUrl]);

  const activeTitle = useMemo(() => {
    if (useFallbackNetwork && activeFallback?.title) return activeFallback.title;
    return adSlot.title;
  }, [useFallbackNetwork, activeFallback, adSlot.title]);

  const activeBadgeLabel = useMemo(() => {
    if (useFallbackNetwork && activeFallback?.networkLabel) return activeFallback.networkLabel;
    return adSlot.networkLabel;
  }, [useFallbackNetwork, activeFallback, adSlot.networkLabel]);

  const hasRenderableCreative = Boolean(
    activeVideoUrl ||
      activeEmbedHtml ||
      activeIframeSrc ||
      activeBannerUrl ||
      activeClickUrl
  );

  // If resolving finished and nothing renderable or fallback is available, auto-resume main video cleanly
  useEffect(() => {
    if (resolving) return;
    if (!hasRenderableCreative) {
      if (!useFallbackNetwork && adSlot.fallbackAd) {
        setUseFallbackNetwork(true);
      } else {
        finishOnce(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolving, hasRenderableCreative, useFallbackNetwork]);

  // Countdown timer for Skip Ad UX
  useEffect(() => {
    if (resolving || !hasRenderableCreative) return;
    if (secondsLeft <= 0) return;
    const t = window.setTimeout(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [resolving, hasRenderableCreative, secondsLeft]);

  const trackClick = () => {
    if (adSlot.adCampaignId) {
      updateDoc(doc(db, 'ads', adSlot.adCampaignId), {
        clicks: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  };

  return (
    <div
      className={`relative w-full h-full bg-slate-950 text-white flex flex-col justify-between overflow-hidden ${
        compact ? 'min-h-[320px]' : 'min-h-[260px] max-h-[500px]'
      }`}
    >
      {/* Top Sponsored & Controls Bar */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3 py-2.5 bg-gradient-to-b from-black/85 to-transparent">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[11px] font-extrabold shrink-0">
            <Megaphone className="w-3 h-3" />
            বিজ্ঞাপন · Sponsored
          </span>
          <span className="text-[11px] text-white/80 font-medium truncate">
            {activeBadgeLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeVideoUrl && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="w-8 h-8 rounded-full bg-black/60 border border-white/15 flex items-center justify-center hover:bg-black/80 cursor-pointer"
              aria-label={muted ? 'শব্দ চালু করুন' : 'মিউট করুন'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          )}

          {resolving ? (
            <span className="px-3 py-1 rounded-full bg-white/15 text-[11px] font-semibold">
              লোড হচ্ছে...
            </span>
          ) : secondsLeft > 0 ? (
            <span className="px-3 py-1 rounded-full bg-black/70 border border-white/20 text-[11px] font-mono-num font-bold">
              স্কিপ করা যাবে {secondsLeft}s
            </span>
          ) : (
            <button
              type="button"
              onClick={() => finishOnce(true)}
              className="px-3.5 py-1.5 rounded-full bg-white text-slate-950 text-xs font-extrabold flex items-center gap-1 shadow-md hover:bg-slate-100 cursor-pointer"
            >
              <span>স্কিপ করুন (Skip Ad)</span>
              <FastForward className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Ad Stage */}
      <div className="relative flex-1 flex items-center justify-center px-3 py-2">
        {resolving ? (
          <div className="flex flex-col items-center gap-2 text-xs text-white/80 py-10">
            <Loader2 className="w-6 h-6 animate-spin text-[#0866FF]" />
            <span>স্পন্সরড বিজ্ঞাপন প্রস্তুত হচ্ছে...</span>
          </div>
        ) : activeVideoUrl ? (
          <video
            key={activeVideoUrl}
            src={activeVideoUrl}
            autoPlay
            playsInline
            muted={muted}
            onEnded={() => finishOnce(true)}
            onError={() => {
              setVideoFailed(true);
              if (!activeEmbedHtml && !activeIframeSrc && !activeBannerUrl && !activeClickUrl) {
                if (!useFallbackNetwork && adSlot.fallbackAd) {
                  setUseFallbackNetwork(true);
                } else {
                  finishOnce(false);
                }
              }
            }}
            className="w-full max-h-[380px] rounded-xl bg-black object-contain"
          />
        ) : activeIframeSrc ? (
          <iframe
            key={activeIframeSrc}
            src={activeIframeSrc}
            title={`Sponsored ${activeBadgeLabel}`}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer-when-downgrade"
            onError={() => {
              setEmbedFailed(true);
              if (!useFallbackNetwork && adSlot.fallbackAd) {
                setUseFallbackNetwork(true);
              } else if (!activeBannerUrl && !activeClickUrl) {
                finishOnce(false);
              }
            }}
            className="w-full h-60 rounded-xl border-0 bg-slate-900"
          />
        ) : activeEmbedHtml ? (
          <iframe
            key={`${activeBadgeLabel}_${activeEmbedHtml.length}`}
            srcDoc={buildSandboxedVideoEmbedSrcDoc(activeEmbedHtml)}
            title={`Sponsored ${activeBadgeLabel}`}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            onError={() => {
              setEmbedFailed(true);
              if (!useFallbackNetwork && adSlot.fallbackAd) {
                setUseFallbackNetwork(true);
              } else if (!activeBannerUrl && !activeClickUrl) {
                finishOnce(false);
              }
            }}
            className="w-full h-60 rounded-xl border-0 bg-slate-900"
          />
        ) : (
          <div className="w-full max-w-sm rounded-2xl bg-slate-900/95 border border-white/10 p-4 text-center space-y-3">
            {activeBannerUrl && (
              <img
                src={activeBannerUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setBannerFailed(true)}
                className="w-full max-h-40 object-cover rounded-xl mx-auto"
              />
            )}
            <div className="text-sm font-bold text-white">{activeTitle}</div>
            {adSlot.description && (
              <p className="text-xs text-slate-300 line-clamp-2">{adSlot.description}</p>
            )}
          </div>
        )}
      </div>

      {/* Bottom CTA Bar */}
      <div className="relative z-20 flex items-center justify-between gap-3 px-3 py-2.5 bg-gradient-to-t from-black/90 to-transparent">
        <div className="min-w-0">
          <div className="text-xs font-bold truncate text-white">{activeTitle}</div>
        </div>
        {activeClickUrl && (
          <a
            href={activeClickUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={trackClick}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-bold hover:bg-[#0756D6]"
          >
            <span>বিস্তারিত দেখুন</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
}
