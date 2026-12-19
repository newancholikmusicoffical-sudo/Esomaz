import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  UserProfile,
  VerificationBadgeCategory,
  VerificationRequest,
  VerifiedBadgeType,
} from './types';
import { sortByNewest } from './utils';

export interface BadgeCategoryMeta {
  id: VerificationBadgeCategory;
  label: string;
  shortLabel: string;
  labelBn: string;
  tagline: string;
  description: string;
  eligibilityHints: string[];
  accentText: string;
  pillClass: string;
  selectedCardClass: string;
  iconBgClass: string;
}

export const VERIFIED_BADGE_CATEGORIES: Record<VerificationBadgeCategory, BadgeCategoryMeta> = {
  creator: {
    id: 'creator',
    label: 'Creator Badge',
    shortLabel: 'Creator',
    labelBn: 'ক্রিয়েটর ব্যাজ',
    tagline: 'For Long-Form Video Creators',
    description:
      'Awarded to authentic video creators producing original tutorials, vlogs, documentaries, music, or educational long-form content.',
    eligibilityHints: [
      'Original long-form videos published consistently',
      'Active channel or page with verifiable audience',
      'Complete profile bio and valid channel/page link',
    ],
    accentText: 'text-violet-600 dark:text-violet-400',
    pillClass:
      'bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25',
    selectedCardClass:
      'border-violet-500 bg-violet-50/70 dark:bg-violet-950/35 ring-2 ring-violet-500/25',
    iconBgClass: 'bg-gradient-to-br from-violet-600 to-indigo-600',
  },
  short_creator: {
    id: 'short_creator',
    label: 'Short Creator Badge',
    shortLabel: 'Short Creator',
    labelBn: 'শর্ট ক্রিয়েটর ব্যাজ',
    tagline: 'For Short Video & Reel Creators',
    description:
      'Recognizes creators crafting engaging vertical shorts, reels, quick clips, and high-retention micro-content.',
    eligibilityHints: [
      'Consistent uploads of original vertical Shorts / Reels',
      'Strong community engagement on short-form videos',
      'Authentic creator identity and linked social profile',
    ],
    accentText: 'text-rose-600 dark:text-rose-400',
    pillClass:
      'bg-gradient-to-r from-rose-500/12 to-orange-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25',
    selectedCardClass:
      'border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-2 ring-rose-500/25',
    iconBgClass: 'bg-gradient-to-br from-fuchsia-600 via-rose-500 to-orange-500',
  },
  gaming: {
    id: 'gaming',
    label: 'Gaming Badge',
    shortLabel: 'Gaming',
    labelBn: 'গেমিং ব্যাজ',
    tagline: 'For Gamers, Streamers & Esports',
    description:
      'Designed for dedicated gamers, live streamers, esports competitors, and gaming commentary channels.',
    eligibilityHints: [
      'Regular gameplay videos, livestreams, or esports content',
      'Verifiable gaming channel, team page, or stream link',
      'Positive community standing with original content',
    ],
    accentText: 'text-emerald-600 dark:text-emerald-400',
    pillClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
    selectedCardClass:
      'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 ring-2 ring-emerald-500/25',
    iconBgClass: 'bg-gradient-to-br from-emerald-500 to-cyan-500',
  },
};

export const BADGE_CATEGORY_LIST: BadgeCategoryMeta[] = [
  VERIFIED_BADGE_CATEGORIES.creator,
  VERIFIED_BADGE_CATEGORIES.short_creator,
  VERIFIED_BADGE_CATEGORIES.gaming,
];

export const ALL_BADGE_LABELS: Record<VerifiedBadgeType, string> = {
  blue: 'Verified',
  creator: 'Creator',
  short_creator: 'Short Creator',
  gaming: 'Gaming',
};

export const ALL_BADGE_FULL_LABELS: Record<VerifiedBadgeType, string> = {
  blue: 'Blue Verified Badge',
  creator: 'Creator Badge',
  short_creator: 'Short Creator Badge',
  gaming: 'Gaming Badge',
};

export function resolveVerifiedBadgeType(
  entity?: Pick<UserProfile, 'isVerified' | 'badgeType'> | null
): VerifiedBadgeType | null {
  if (!entity) return null;
  if (
    entity.badgeType === 'creator' ||
    entity.badgeType === 'short_creator' ||
    entity.badgeType === 'gaming' ||
    entity.badgeType === 'blue'
  ) {
    return entity.isVerified !== false ? entity.badgeType : null;
  }
  return entity.isVerified ? 'blue' : null;
}

export function getBadgePillClass(badgeType?: VerifiedBadgeType | '' | null): string {
  if (badgeType === 'creator') return VERIFIED_BADGE_CATEGORIES.creator.pillClass;
  if (badgeType === 'short_creator') return VERIFIED_BADGE_CATEGORIES.short_creator.pillClass;
  if (badgeType === 'gaming') return VERIFIED_BADGE_CATEGORIES.gaming.pillClass;
  return 'bg-[#0866FF]/12 text-[#0866FF] border border-[#0866FF]/25';
}

export interface SubmitBadgeApplicationInput {
  userId: string;
  userName: string;
  targetType: 'profile' | 'page';
  targetId: string;
  targetName: string;
  badgeType: VerificationBadgeCategory;
  channelLink: string;
  followerCount: string;
  proofDetails: string;
  reason: string;
  idType?: 'nid' | 'passport' | 'driving_license';
  fullName?: string;
  documentNumber?: string;
  documentImageURL?: string;
  canSetPendingOnProfile?: boolean;
}

export async function submitBadgeApplication(input: SubmitBadgeApplicationInput): Promise<string> {
  const payload = {
    userId: input.userId,
    userName: input.userName,
    targetType: input.targetType,
    targetId: input.targetId,
    targetName: input.targetName,
    badgeType: input.badgeType,
    channelLink: input.channelLink.trim(),
    followerCount: input.followerCount.trim(),
    proofDetails: input.proofDetails.trim(),
    reason: input.reason.trim(),
    idType: input.idType || 'nid',
    fullName: (input.fullName || input.userName).trim(),
    documentNumber: (input.documentNumber || 'N/A').trim(),
    documentImageURL: (input.documentImageURL || '').trim(),
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, 'verificationRequests'), payload);

  // Mark verificationStatus as pending for non-verified profile targets
  if (input.targetType === 'profile' && input.canSetPendingOnProfile) {
    await updateDoc(doc(db, 'users', input.userId), {
      verificationStatus: 'pending',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }

  return docRef.id;
}

export async function fetchUserBadgeApplications(userId: string): Promise<VerificationRequest[]> {
  const snap = await getDocs(
    query(collection(db, 'verificationRequests'), where('userId', '==', userId))
  );
  return sortByNewest(
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRequest, 'id'>) }))
  );
}

export async function fetchAllBadgeApplications(): Promise<VerificationRequest[]> {
  const snap = await getDocs(collection(db, 'verificationRequests'));
  return sortByNewest(
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRequest, 'id'>) }))
  );
}

export async function approveBadgeApplication(
  req: VerificationRequest,
  adminActor: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>
): Promise<void> {
  const badgeType: VerifiedBadgeType =
    req.badgeType === 'creator' ||
    req.badgeType === 'short_creator' ||
    req.badgeType === 'gaming' ||
    req.badgeType === 'blue'
      ? req.badgeType
      : 'blue';

  await updateDoc(doc(db, 'verificationRequests', req.id), {
    status: 'approved',
    rejectionReason: '',
    updatedAt: serverTimestamp(),
  });

  const targetCol = req.targetType === 'page' ? 'pages' : 'users';
  await updateDoc(doc(db, targetCol, req.targetId), {
    isVerified: true,
    badgeType,
    verificationStatus: 'approved',
    updatedAt: serverTimestamp(),
  });

  await addDoc(collection(db, 'notifications'), {
    userId: req.userId,
    actorId: adminActor.uid,
    actorName: adminActor.displayName || 'Esomaz Admin',
    actorPhoto: adminActor.photoURL || '',
    type: 'verification',
    message: `Congratulations! Your ${ALL_BADGE_FULL_LABELS[badgeType]} application has been approved.`,
    targetId: req.targetId,
    isRead: false,
    createdAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function rejectBadgeApplication(
  req: VerificationRequest,
  rejectionReason: string,
  adminActor: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>
): Promise<void> {
  const cleanReason = rejectionReason.trim();
  const badgeType: VerifiedBadgeType =
    req.badgeType === 'creator' ||
    req.badgeType === 'short_creator' ||
    req.badgeType === 'gaming' ||
    req.badgeType === 'blue'
      ? req.badgeType
      : 'blue';

  await updateDoc(doc(db, 'verificationRequests', req.id), {
    status: 'rejected',
    rejectionReason: cleanReason,
    updatedAt: serverTimestamp(),
  });

  const targetCol = req.targetType === 'page' ? 'pages' : 'users';
  if (targetCol === 'users') {
    await updateDoc(doc(db, 'users', req.targetId), {
      verificationStatus: 'rejected',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } else {
    await updateDoc(doc(db, 'pages', req.targetId), {
      verificationStatus: 'rejected',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }

  await addDoc(collection(db, 'notifications'), {
    userId: req.userId,
    actorId: adminActor.uid,
    actorName: adminActor.displayName || 'Esomaz Admin',
    actorPhoto: adminActor.photoURL || '',
    type: 'verification',
    message: cleanReason
      ? `Your ${ALL_BADGE_FULL_LABELS[badgeType]} request was rejected: ${cleanReason}`
      : `Your ${ALL_BADGE_FULL_LABELS[badgeType]} request was rejected.`,
    targetId: req.targetId,
    isRead: false,
    createdAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function assignUserBadge(
  userId: string,
  badgeType: VerifiedBadgeType | ''
): Promise<void> {
  if (!badgeType) {
    await revokeUserBadge(userId);
    return;
  }
  await updateDoc(doc(db, 'users', userId), {
    isVerified: true,
    badgeType,
    verificationStatus: 'approved',
    updatedAt: serverTimestamp(),
  });
}

export async function revokeUserBadge(userId: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId), {
    isVerified: false,
    badgeType: '',
    verificationStatus: 'none',
    updatedAt: serverTimestamp(),
  });
}
