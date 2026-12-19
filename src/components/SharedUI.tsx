import React, { Component, ReactNode, useEffect, useState } from 'react';
import {
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  Info,
  ShieldCheck,
  Crown,
  Flame,
} from 'lucide-react';
import { getInitials, isUserRecentlyActive } from '../utils';
import {
  ALL_BADGE_LABELS,
  getBadgePillClass,
  resolveVerifiedBadgeType,
} from '../badges';
import { UserProfile, VerifiedBadgeType } from '../types';

export function VerifiedBadge({ size = 15 }: { size?: number }) {
  return (
    <span
      title="Verified Account"
      aria-label="Verified"
      className="inline-flex items-center justify-center rounded-full bg-[#0866FF] text-white shrink-0 align-middle shadow-2xs"
      style={{ width: size, height: size }}
    >
      <Check size={Math.max(9, Math.round(size * 0.68))} strokeWidth={3} />
    </span>
  );
}

/**
 * Long-form Video Creator Badge — Violet-Indigo rounded shield with cinema play emblem
 */
export function CreatorBadge({ size = 16 }: { size?: number }) {
  const gradId = React.useId();
  return (
    <span
      title="Verified Video Creator"
      aria-label="Creator Badge"
      className="inline-flex items-center justify-center shrink-0 align-middle drop-shadow-2xs"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#4338CA" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8L14.95 3.6L18.4 3.6L19.6 6.85L22.2 9.1L21.55 12.5L22.2 15.9L19.6 18.15L18.4 21.4L14.95 21.4L12 23.2L9.05 21.4L5.6 21.4L4.4 18.15L1.8 15.9L2.45 12.5L1.8 9.1L4.4 6.85L5.6 3.6L9.05 3.6L12 1.8Z"
          fill={`url(#${gradId})`}
        />
        <rect x="6.6" y="8" width="10.8" height="8" rx="2.2" fill="white" fillOpacity="0.22" />
        <path
          d="M10.1 9.15L15.4 12.25C15.72 12.44 15.72 12.9 15.4 13.09L10.1 16.19C9.77 16.38 9.35 16.14 9.35 15.76V9.58C9.35 9.2 9.77 8.96 10.1 9.15Z"
          fill="white"
        />
      </svg>
    </span>
  );
}

/**
 * Short Video / Reel Creator Badge — Magenta-Coral-Orange gradient spark badge with vertical reel play icon
 */
export function ShortCreatorBadge({ size = 16 }: { size?: number }) {
  const gradId = React.useId();
  return (
    <span
      title="Verified Short Video Creator"
      aria-label="Short Creator Badge"
      className="inline-flex items-center justify-center shrink-0 align-middle drop-shadow-2xs"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EC4899" />
            <stop offset="50%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#FB923C" />
          </linearGradient>
        </defs>
        <circle cx="12" cy="12" r="10.4" fill={`url(#${gradId})`} />
        <rect
          x="7.6"
          y="5.6"
          width="8.8"
          height="12.8"
          rx="2.3"
          stroke="white"
          strokeWidth="1.5"
          fill="white"
          fillOpacity="0.16"
        />
        <path
          d="M10.75 9.55L14.55 11.75C14.8 11.9 14.8 12.26 14.55 12.41L10.75 14.61C10.5 14.76 10.18 14.57 10.18 14.28V9.88C10.18 9.59 10.5 9.4 10.75 9.55Z"
          fill="white"
        />
        <path
          d="M19.3 3.2L19.95 4.85L21.6 5.5L19.95 6.15L19.3 7.8L18.65 6.15L17 5.5L18.65 4.85L19.3 3.2Z"
          fill="#FEF08A"
        />
      </svg>
    </span>
  );
}

/**
 * Gaming & Streamer Badge — Emerald-Cyan hexagonal esports crest with crisp white controller emblem
 */
export function GamingBadge({ size = 16 }: { size?: number }) {
  const gradId = React.useId();
  return (
    <span
      title="Verified Gamer & Streamer"
      aria-label="Gaming Badge"
      className="inline-flex items-center justify-center shrink-0 align-middle drop-shadow-2xs"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="55%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.8L20.8 6.9V17.1L12 22.2L3.2 17.1V6.9L12 1.8Z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M8.5 9.2H15.5C17.1 9.2 18.2 10.6 17.9 12.2L17.4 14.9C17.2 15.8 16.4 16.3 15.6 16.1C15.1 16 14.7 15.7 14.4 15.3L13.4 14.1H10.6L9.6 15.3C9.3 15.7 8.9 16 8.4 16.1C7.6 16.3 6.8 15.8 6.6 14.9L6.1 12.2C5.8 10.6 6.9 9.2 8.5 9.2Z"
          fill="white"
        />
        <path d="M9.1 11V13.4M7.9 12.2H10.3" stroke="#0D9488" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="14.9" cy="11.5" r="0.7" fill="#0D9488" />
        <circle cx="13.7" cy="12.7" r="0.7" fill="#0D9488" />
      </svg>
    </span>
  );
}

export function CategoryVerifiedBadge({
  badgeType,
  size = 15,
}: {
  badgeType?: VerifiedBadgeType | '' | null;
  size?: number;
}) {
  if (badgeType === 'creator') return <CreatorBadge size={size} />;
  if (badgeType === 'short_creator') return <ShortCreatorBadge size={size} />;
  if (badgeType === 'gaming') return <GamingBadge size={size} />;
  if (badgeType === 'blue') return <VerifiedBadge size={size} />;
  return null;
}

export function ModeratorBadge({ size = 15 }: { size?: number }) {
  return (
    <span
      title="Moderator"
      aria-label="Moderator"
      className="inline-flex items-center justify-center rounded-full bg-indigo-600 text-white shrink-0 align-middle"
      style={{ width: size, height: size }}
    >
      <ShieldCheck size={Math.max(9, Math.round(size * 0.68))} strokeWidth={2.6} />
    </span>
  );
}

export function AdminBadge({ size = 15 }: { size?: number }) {
  return (
    <span
      title="Admin"
      aria-label="Admin"
      className="inline-flex items-center justify-center rounded-full bg-amber-500 text-white shrink-0 align-middle"
      style={{ width: size, height: size }}
    >
      <Crown size={Math.max(9, Math.round(size * 0.65))} strokeWidth={2.6} />
    </span>
  );
}

export function PopularBadge({ size = 15 }: { size?: number }) {
  return (
    <span
      title="Popular Person"
      aria-label="Popular"
      className="inline-flex items-center justify-center rounded-full bg-gradient-to-tr from-rose-500 to-orange-400 text-white shrink-0 align-middle"
      style={{ width: size, height: size }}
    >
      <Flame size={Math.max(9, Math.round(size * 0.66))} strokeWidth={2.6} />
    </span>
  );
}

export function UserBadges({
  user,
  size = 14,
  showLabels = false,
}: {
  user?: Partial<
    Pick<
      UserProfile,
      | 'isVerified'
      | 'badgeType'
      | 'isModerator'
      | 'isAdmin'
      | 'isPopular'
      | 'role'
      | 'followersCount'
    >
  > | null;
  size?: number;
  showLabels?: boolean;
}) {
  if (!user) return null;
  const resolvedBadge = resolveVerifiedBadgeType(user);
  const isAdmin = Boolean(user.isAdmin || user.role === 'admin');
  const isMod = Boolean(user.isModerator || user.role === 'moderator');
  const isPopular = Boolean(user.isPopular || (user.followersCount || 0) >= 1000);

  if (!resolvedBadge && !isAdmin && !isMod && !isPopular) return null;

  if (showLabels) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
        {resolvedBadge && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${getBadgePillClass(
              resolvedBadge
            )}`}
          >
            <CategoryVerifiedBadge badgeType={resolvedBadge} size={13} />
            {ALL_BADGE_LABELS[resolvedBadge]}
          </span>
        )}
        {isAdmin && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
            <AdminBadge size={12} /> Admin
          </span>
        )}
        {isMod && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold">
            <ModeratorBadge size={12} /> Moderator
          </span>
        )}
        {isPopular && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
            <PopularBadge size={12} /> Popular
          </span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-0.5 align-middle shrink-0">
      {resolvedBadge && <CategoryVerifiedBadge badgeType={resolvedBadge} size={size} />}
      {isAdmin && <AdminBadge size={size} />}
      {isMod && <ModeratorBadge size={size} />}
      {isPopular && <PopularBadge size={size} />}
    </span>
  );
}

export function UserAvatar({
  src,
  name,
  size = 40,
  isOnline,
  lastSeen,
  responsive = false,
  className = '',
}: {
  src?: string;
  name?: string;
  size?: number;
  isOnline?: boolean;
  lastSeen?: unknown;
  responsive?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showGreenDot =
    lastSeen !== undefined ? isUserRecentlyActive({ isOnline, lastSeen }) : Boolean(isOnline);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-[#0866FF]/10 text-[#0866FF] font-semibold select-none ${className}`}
      style={
        responsive
          ? { fontSize: Math.max(11, Math.round(size * 0.36)) }
          : { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }
      }
    >
      <div className="h-full w-full rounded-full overflow-hidden flex items-center justify-center">
        {src && !failed ? (
          <img
            src={src}
            alt={name || 'User'}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {showGreenDot && (
        <span
          title="Active now"
          className="absolute bottom-0 right-0 block rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
          style={{
            width: Math.max(8, Math.round(size * 0.24)),
            height: Math.max(8, Math.round(size * 0.24)),
          }}
        />
      )}
    </div>
  );
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur-md transition-all ${
            toast.type === 'error'
              ? 'bg-rose-50/95 dark:bg-rose-950/95 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : toast.type === 'success'
              ? 'bg-emerald-50/95 dark:bg-emerald-950/95 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          ) : toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0866FF]" />
          )}
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="p-0.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2].map((i) => (
        <div
          key={i}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 animate-pulse"
        >
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2 flex-1">
              <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-2.5 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          </div>
          <div className="space-y-2 mb-4">
            <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="h-44 w-full rounded-xl bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unable to load the application.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F0F2F5] dark:bg-slate-950 p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center shadow-sm">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
              Something went wrong
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 break-words mb-4">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-full bg-[#0866FF] text-white text-sm font-semibold hover:bg-[#0756D6] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
