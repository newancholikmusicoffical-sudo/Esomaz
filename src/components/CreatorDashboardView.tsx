import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Copyright,
  ExternalLink,
  Eye,
  Film,
  HeartHandshake,
  HelpCircle,
  Layers,
  Link2,
  Megaphone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  ALL_BADGE_FULL_LABELS,
  BADGE_CATEGORY_LIST,
  VERIFIED_BADGE_CATEGORIES,
  getBadgePillClass,
  resolveVerifiedBadgeType,
  submitBadgeApplication,
} from '../badges';
import { db, deleteMediaBatch, deleteMediaByUrl, handleFirestoreError, OperationType, uploadMediaFile, validateMediaFile } from '../firebase';
import {
  AdminRevenueEntry,
  CopyrightContentType,
  CopyrightStrike,
  GroupItem,
  MonetizationApplication,
  MonetizationConfig,
  PageItem,
  PostItem,
  ShortItem,
  UserPrivateInfo,
  UserProfile,
  VerificationBadgeCategory,
  VerificationRequest,
  WithdrawalRequest,
} from '../types';
import { formatRelativeTime, sortByNewest } from '../utils';
import { CategoryVerifiedBadge, Modal, UserAvatar, UserBadges } from './SharedUI';
import { CopyrightReportModal, CopyrightReportTarget } from './CopyrightReportModal';

export function CreatorDashboardView({
  currentUser,
  privateInfo,
  allUsers,
  posts,
  shorts,
  pages,
  groups,
  monetizationConfig,
  onOpenAdsManager,
  onOpenPage,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo: UserPrivateInfo | null;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  pages: PageItem[];
  groups: GroupItem[];
  monetizationConfig: MonetizationConfig;
  onOpenAdsManager: () => void;
  onOpenPage: (pageId: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [section, setSection] = useState<'insights' | 'monetization' | 'verification' | 'tools' | 'copyright' | 'guidance'>('insights');
  const [moreInsightsOpen, setMoreInsightsOpen] = useState(false);

  // Live creator monetization, withdrawals, verifications, 50/50 revenue & copyright strikes
  const [myApps, setMyApps] = useState<MonetizationApplication[]>([]);
  const [myWithdrawals, setMyWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [myVerifications, setMyVerifications] = useState<VerificationRequest[]>([]);
  const [myRevenue, setMyRevenue] = useState<AdminRevenueEntry[]>([]);
  const [strikesAgainstMe, setStrikesAgainstMe] = useState<CopyrightStrike[]>([]);
  const [myFiledStrikes, setMyFiledStrikes] = useState<CopyrightStrike[]>([]);

  // Copyright Tools states
  const [crMode, setCrMode] = useState<'pick' | 'manual'>('pick');
  const [crType, setCrType] = useState<CopyrightContentType>('post');
  const [crSelectedId, setCrSelectedId] = useState('');
  const [crManualId, setCrManualId] = useState('');
  const [crManualTargetUid, setCrManualTargetUid] = useState('');
  const [crModalTarget, setCrModalTarget] = useState<CopyrightReportTarget | null>(null);
  const [appealingStrike, setAppealingStrike] = useState<CopyrightStrike | null>(null);
  const [appealText, setAppealText] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  // Monetization application target
  const [monTargetType, setMonTargetType] = useState<'profile' | 'page'>('profile');
  const [monTargetId, setMonTargetId] = useState(currentUser.uid);
  const [applyingMon, setApplyingMon] = useState(false);

  // Withdrawal form
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank'>('bkash');
  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [withdrawDetails, setWithdrawDetails] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  // Verification form
  const [verTargetType, setVerTargetType] = useState<'profile' | 'page'>('profile');
  const [verTargetId, setVerTargetId] = useState(currentUser.uid);
  const [verBadgeType, setVerBadgeType] = useState<VerificationBadgeCategory>('creator');
  const [verChannelLink, setVerChannelLink] = useState('');
  const [verFollowerCount, setVerFollowerCount] = useState(
    String(currentUser.followersCount || '')
  );
  const [verProofDetails, setVerProofDetails] = useState('');
  const [verReason, setVerReason] = useState('');
  const [verShowIdFields, setVerShowIdFields] = useState(false);
  const [verIdType, setVerIdType] = useState<'nid' | 'passport' | 'driving_license'>('nid');
  const [verFullName, setVerFullName] = useState(currentUser.displayName);
  const [verDocNumber, setVerDocNumber] = useState('');
  const [verDocUrl, setVerDocUrl] = useState('');
  const [verDocFile, setVerDocFile] = useState<File | null>(null);
  const [verProgress, setVerProgress] = useState(0);
  const [verSubmitting, setVerSubmitting] = useState(false);

  // Tools states
  const [libFilter, setLibFilter] = useState<'all' | 'posts' | 'shorts'>('all');
  const [badWordInput, setBadWordInput] = useState('');
  const [inviteTargetId, setInviteTargetId] = useState('');
  const [inviteReceiverId, setInviteReceiverId] = useState('');

  // Support ticket
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);

  const myPosts = useMemo(() => posts.filter((p) => p.authorId === currentUser.uid), [posts, currentUser.uid]);
  const myShorts = useMemo(() => shorts.filter((s) => s.authorId === currentUser.uid), [shorts, currentUser.uid]);
  const myPages = useMemo(
    () => pages.filter((p) => p.creatorId === currentUser.uid || p.admins.includes(currentUser.uid)),
    [pages, currentUser.uid]
  );
  const myGroups = useMemo(
    () => groups.filter((g) => g.creatorId === currentUser.uid || g.admins.includes(currentUser.uid)),
    [groups, currentUser.uid]
  );

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'monetizationApplications'), where('userId', '==', currentUser.uid)),
      (snap) => setMyApps(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonetizationApplication, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'monetizationApplications')
    );
    const u2 = onSnapshot(
      query(collection(db, 'withdrawalRequests'), where('userId', '==', currentUser.uid)),
      (snap) => setMyWithdrawals(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawalRequests')
    );
    const u3 = onSnapshot(
      query(collection(db, 'verificationRequests'), where('userId', '==', currentUser.uid)),
      (snap) => setMyVerifications(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRequest, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'verificationRequests')
    );
    const u4 = onSnapshot(
      query(collection(db, 'adminRevenue'), where('creatorId', '==', currentUser.uid)),
      (snap) => setMyRevenue(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRevenueEntry, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'adminRevenue')
    );
    const u5 = onSnapshot(
      query(collection(db, 'copyrightStrikes'), where('targetUserId', '==', currentUser.uid)),
      (snap) => setStrikesAgainstMe(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CopyrightStrike, 'id'>) })))),
      () => undefined
    );
    const u6 = onSnapshot(
      query(collection(db, 'copyrightStrikes'), where('reporterId', '==', currentUser.uid)),
      (snap) => setMyFiledStrikes(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CopyrightStrike, 'id'>) })))),
      () => undefined
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [currentUser.uid]);

  const totalViews = useMemo(() => {
    const pViews = myPosts.reduce((s, p) => s + (p.viewsCount || 0), 0);
    const sViews = myShorts.reduce((s, sh) => s + (sh.viewsCount || 0), 0);
    return pViews + sViews;
  }, [myPosts, myShorts]);

  const videoViews = useMemo(() => {
    const pv = myPosts
      .filter((p) => p.mediaType === 'video' || p.mediaType === 'short')
      .reduce((s, p) => s + (p.viewsCount || 0), 0);
    const sv = myShorts.reduce((s, sh) => s + (sh.viewsCount || 0), 0);
    return pv + sv;
  }, [myPosts, myShorts]);

  const totalEngagement = useMemo(() => {
    const pEng = myPosts.reduce(
      (s, p) => s + (p.likesCount || 0) + (p.commentsCount || 0) + (p.shareCount || 0),
      0
    );
    const sEng = myShorts.reduce(
      (s, sh) => s + (sh.likesCount || 0) + (sh.commentsCount || 0) + (sh.shareCount || 0),
      0
    );
    return pEng + sEng;
  }, [myPosts, myShorts]);

  const netFollowers = useMemo(() => {
    const pageFollowers = myPages.reduce((s, p) => s + (p.followersCount || 0), 0);
    return (currentUser.followersCount || 0) + pageFollowers;
  }, [currentUser.followersCount, myPages]);

  const totalPublishedPosts = myPosts.length + myShorts.length;

  // Monetization Qualifications Progress
  const reqFollowers = Math.max(1, monetizationConfig.requiredFollowers);
  const reqViews = Math.max(1, monetizationConfig.requiredViews);
  const reqPosts = Math.max(1, monetizationConfig.requiredPosts);

  const followersPct = Math.min(100, Math.round((netFollowers / reqFollowers) * 100));
  const viewsPct = Math.min(100, Math.round((totalViews / reqViews) * 100));
  const postsPct = Math.min(100, Math.round((totalPublishedPosts / reqPosts) * 100));
  const allQualified = netFollowers >= reqFollowers && totalViews >= reqViews && totalPublishedPosts >= reqPosts;

  // 50/50 Revenue Balance Calculation
  const totalEarnedCreator = useMemo(
    () => myRevenue.reduce((s, r) => s + (r.creatorShare || 0), 0),
    [myRevenue]
  );
  const totalWithdrawnOrPending = useMemo(
    () =>
      myWithdrawals
        .filter((w) => w.status !== 'rejected')
        .reduce((s, w) => s + (w.amount || 0), 0),
    [myWithdrawals]
  );
  const availableBalance = Math.max(
    0,
    (privateInfo?.earningsBalance || 0) + totalEarnedCreator - totalWithdrawnOrPending
  );

  const handleApplyMonetization = async () => {
    if (!allQualified || applyingMon) return;
    setApplyingMon(true);
    try {
      const targetName =
        monTargetType === 'page'
          ? myPages.find((p) => p.id === monTargetId)?.name || 'পেজ'
          : currentUser.displayName;
      await addDoc(collection(db, 'monetizationApplications'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        userEmail: privateInfo?.email || '',
        targetType: monTargetType,
        targetId: monTargetType === 'page' ? monTargetId : currentUser.uid,
        targetName,
        followersCount: netFollowers,
        viewsCount: totalViews,
        postsCount: totalPublishedPosts,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'মনিটাইজেশন আবেদন জমা হয়েছে! অ্যাডমিন পর্যালোচনা করবেন।');
    } catch {
      onToast('error', 'আবেদন জমা দেওয়া যায়নি।');
    } finally {
      setApplyingMon(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0 || amt > availableBalance || !withdrawAccount.trim()) {
      onToast('error', 'সঠিক পরিমাণ (ব্যালেন্সের মধ্যে) এবং অ্যাকাউন্ট নম্বর দিন।');
      return;
    }
    setWithdrawing(true);
    try {
      await addDoc(collection(db, 'withdrawalRequests'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        amount: amt,
        method: withdrawMethod,
        accountNumber: withdrawAccount.trim(),
        accountDetails: withdrawDetails.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setWithdrawAmount('');
      setWithdrawAccount('');
      setWithdrawDetails('');
      onToast('success', 'টাকা উত্তোলনের অনুরোধ পাঠানো হয়েছে!');
    } catch {
      onToast('error', 'অনুরোধ পাঠানো যায়নি।');
    } finally {
      setWithdrawing(false);
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verSubmitting) return;
    const cleanLink = verChannelLink.trim();
    const cleanReason = verReason.trim();
    if (!cleanLink) {
      onToast('error', 'Please enter your channel, page, or profile link.');
      return;
    }
    if (!cleanReason) {
      onToast('error', 'Please provide a brief reason or bio for applying.');
      return;
    }

    setVerSubmitting(true);
    setVerProgress(0);
    try {
      let docUrl = verDocUrl.trim();
      if (verDocFile) {
        docUrl = await uploadMediaFile(
          verDocFile,
          `verifications/${currentUser.uid}`,
          (pct) => setVerProgress(pct)
        );
      }
      const targetName =
        verTargetType === 'page'
          ? myPages.find((p) => p.id === verTargetId)?.name || 'Page'
          : currentUser.displayName;
      await submitBadgeApplication({
        userId: currentUser.uid,
        userName: currentUser.displayName,
        targetType: verTargetType,
        targetId: verTargetType === 'page' ? verTargetId : currentUser.uid,
        targetName,
        badgeType: verBadgeType,
        channelLink: cleanLink,
        followerCount: verFollowerCount.trim() || String(currentUser.followersCount || 0),
        proofDetails: verProofDetails.trim(),
        reason: cleanReason,
        idType: verIdType,
        fullName: verFullName.trim() || currentUser.displayName,
        documentNumber: verDocNumber.trim() || 'N/A',
        documentImageURL: docUrl,
        canSetPendingOnProfile: !currentUser.isVerified,
      });
      setVerChannelLink('');
      setVerProofDetails('');
      setVerReason('');
      setVerDocNumber('');
      setVerDocUrl('');
      setVerDocFile(null);
      setVerProgress(0);
      onToast(
        'success',
        `${ALL_BADGE_FULL_LABELS[verBadgeType]} application submitted for review!`
      );
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Could not submit verification application.'
      );
    } finally {
      setVerSubmitting(false);
    }
  };

  const moderationBadWords = privateInfo?.settings?.moderationBadWords || [];

  const handleSaveBadWords = async (nextList: string[]) => {
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        settings: {
          ...(privateInfo?.settings || {}),
          moderationBadWords: nextList,
        },
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'মডারেশন শব্দ তালিকা আপডেট হয়েছে।');
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteTargetId || !inviteReceiverId) return;
    const isPage = myPages.some((p) => p.id === inviteTargetId);
    const targetName =
      myPages.find((p) => p.id === inviteTargetId)?.name ||
      myGroups.find((g) => g.id === inviteTargetId)?.name ||
      'কমিউনিটি';
    try {
      await addDoc(collection(db, 'invites'), {
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        receiverId: inviteReceiverId,
        targetType: isPage ? 'page' : 'group',
        targetId: inviteTargetId,
        targetName,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        userId: inviteReceiverId,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorPhoto: currentUser.photoURL || '',
        type: 'invite',
        message: `${targetName}-এ যুক্ত হওয়ার আমন্ত্রণ জানিয়েছেন`,
        targetId: inviteTargetId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setInviteReceiverId('');
      onToast('success', 'ইনভাইট পাঠানো হয়েছে!');
    } catch {
      onToast('error', 'ইনভাইট পাঠানো যায়নি।');
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim() || supportSending) return;
    setSupportSending(true);
    try {
      await addDoc(collection(db, 'supportTickets'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        userEmail: privateInfo?.email || '',
        category: 'Creator Support',
        subject: supportSubject.trim(),
        message: supportMessage.trim(),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSupportSubject('');
      setSupportMessage('');
      onToast('success', 'ক্রিয়েটর সাপোর্ট টিকিট পাঠানো হয়েছে!');
    } catch {
      onToast('error', 'সাপোর্ট টিকিট পাঠানো যায়নি।');
    } finally {
      setSupportSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Section Tabs */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>ক্রিয়েটর ও পেজ ড্যাশবোর্ড</span>
                <UserBadges user={currentUser} size={16} />
              </h2>
              <p className="text-xs text-slate-500">পারফরম্যান্স, মনিটাইজেশন, ভেরিফিকেশন ও টুলস</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">ওয়ালেট ব্যালেন্স</div>
            <div className="text-base font-bold text-emerald-600 font-mono-num">
              ৳ {availableBalance.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'insights', label: 'পারফরম্যান্স ও ইনসাইটস' },
            { id: 'monetization', label: 'মনিটাইজেশন' },
            { id: 'verification', label: 'Verified Badge' },
            { id: 'tools', label: 'প্রয়োজনীয় টুলস' },
            {
              id: 'copyright',
              label:
                (currentUser.copyrightStrikesCount || 0) > 0
                  ? `Copyright Tools (${currentUser.copyrightStrikesCount})`
                  : 'Copyright Tools',
            },
            { id: 'guidance', label: 'গাইডলাইন ও সাহায্য' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id as typeof section)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                section === t.id
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: PERFORMANCE & INSIGHTS */}
      {section === 'insights' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#0866FF]" /> রিচ (Reach)
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{totalViews}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> এনগেজমেন্ট
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{totalEngagement}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-600" /> নেট ফলোয়ার
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{netFollowers}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Film className="w-4 h-4 text-purple-600" /> ভিডিও ও শর্টস ভিউ
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{videoViews}</div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">বিস্তারিত অডিয়েন্স ইনসাইটস</h3>
              <p className="text-xs text-slate-500">দেশ, বয়স ও সক্রিয় সময় দেখুন</p>
            </div>
            <button
              type="button"
              onClick={() => setMoreInsightsOpen(true)}
              className="px-4 py-2 rounded-full bg-[#0866FF]/10 text-[#0866FF] text-xs font-bold cursor-pointer"
            >
              বিস্তারিত ইনসাইটস দেখুন
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: MONETIZATION PROGRAM & 50/50 REVENUE SHARE */}
      {section === 'monetization' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-500" />
                  <span>মনিটাইজেশন প্রোগ্রাম ও যোগ্যতা</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  টার্গেট পূরণ হলে আপনার পোস্ট, ভিডিও ও শর্টসে বিজ্ঞাপন চলবে এবং ভিউ অনুযায়ী আয় আপনার ওয়ালেটে যুক্ত হবে।
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  currentUser.monetizationStatus === 'approved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : currentUser.monetizationStatus === 'pending'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                }`}
              >
                {currentUser.monetizationStatus === 'approved'
                  ? 'মনিটাইজড ✓'
                  : currentUser.monetizationStatus === 'pending'
                  ? 'আবেদন অপেক্ষমাণ'
                  : 'চালু নয়'}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>ফলোয়ার ({netFollowers} / {reqFollowers})</span>
                  <span className="font-mono-num">{followersPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[#0866FF]" style={{ width: `${followersPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>পোস্ট / ভিডিও / শর্টস ভিউ ({totalViews} / {reqViews})</span>
                  <span className="font-mono-num">{viewsPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${viewsPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>প্রকাশিত পোস্ট ও শর্টস ({totalPublishedPosts} / {reqPosts})</span>
                  <span className="font-mono-num">{postsPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-500" style={{ width: `${postsPct}%` }} />
                </div>
              </div>
            </div>

            {currentUser.monetizationStatus !== 'approved' && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {myPages.length > 0 && (
                  <select
                    value={monTargetType === 'profile' ? 'profile' : monTargetId}
                    onChange={(e) => {
                      if (e.target.value === 'profile') {
                        setMonTargetType('profile');
                        setMonTargetId(currentUser.uid);
                      } else {
                        setMonTargetType('page');
                        setMonTargetId(e.target.value);
                      }
                    }}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="profile">প্রোফাইল: {currentUser.displayName}</option>
                    {myPages.map((p) => (
                      <option key={p.id} value={p.id}>
                        পেজ: {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!allQualified || applyingMon}
                  onClick={handleApplyMonetization}
                  className="px-5 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {applyingMon
                    ? 'জমা হচ্ছে...'
                    : allQualified
                    ? 'মনিটাইজেশনের জন্য আবেদন করুন'
                    : 'আবেদন করতে সব শর্ত পূরণ করুন'}
                </button>
              </div>
            )}

            {/* 5 Tools Status Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
              {['Stars', 'Shorts Ads', 'In-Stream Ads', 'Subscriptions', 'Bonuses'].map((tool) => (
                <div
                  key={tool}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-center"
                >
                  <div className="text-xs font-bold">{tool}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {currentUser.monetizationStatus === 'approved' ? 'সক্রিয়' : 'লক'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 50/50 Earnings & Withdrawal Form */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-600" />
                <span>টাকা উত্তোলন ও আয়ের হিসাব</span>
              </h3>
              <span className="text-sm font-bold text-emerald-600 font-mono-num">
                উত্তোলনযোগ্য: ৳ {availableBalance.toFixed(2)}
              </span>
            </div>

            <form onSubmit={handleWithdraw} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                step="0.01"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="উত্তোলনের পরিমাণ (BDT ৳)"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <select
                value={withdrawMethod}
                onChange={(e) => setWithdrawMethod(e.target.value as typeof withdrawMethod)}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="bkash">bKash (বিকাশ)</option>
                <option value="nagad">Nagad (নগদ)</option>
                <option value="rocket">Rocket (রকেট)</option>
                <option value="upay">Upay (উপায়)</option>
                <option value="bank">Bank Transfer</option>
              </select>
              <input
                type="text"
                value={withdrawAccount}
                onChange={(e) => setWithdrawAccount(e.target.value)}
                placeholder="অ্যাকাউন্ট / মোবাইল নম্বর"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={withdrawDetails}
                onChange={(e) => setWithdrawDetails(e.target.value)}
                placeholder="অ্যাকাউন্টের নাম / ব্রাঞ্চ (ঐচ্ছিক)"
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                disabled={withdrawing || availableBalance <= 0}
                className="sm:col-span-2 h-10 rounded-full bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {withdrawing ? 'প্রক্রিয়াকরণ...' : 'উত্তোলনের অনুরোধ পাঠান'}
              </button>
            </form>

            {myWithdrawals.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-500">উত্তোলন ইতিহাস</div>
                {myWithdrawals.map((w) => (
                  <div key={w.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span>
                      ৳ {w.amount} · {w.method.toUpperCase()} ({w.accountNumber})
                    </span>
                    <span className="font-bold">
                      {w.status === 'paid'
                        ? 'পরিশোধিত'
                        : w.status === 'approved'
                        ? 'অনুমোদিত'
                        : w.status === 'rejected'
                        ? 'বাতিল'
                        : 'অপেক্ষমাণ'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {myApps.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-500">মনিটাইজেশন আবেদন</div>
                {myApps.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span>{a.targetName} ({a.targetType})</span>
                    <span className="font-bold">{a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: CATEGORY VERIFIED BADGE APPLICATION */}
      {section === 'verification' && (() => {
        const currentResolvedBadge = resolveVerifiedBadgeType(currentUser);
        const selectedMeta = VERIFIED_BADGE_CATEGORIES[verBadgeType];
        const latestStatus = myVerifications[0]?.status;
        const activeTargetId = verTargetType === 'page' ? verTargetId : currentUser.uid;
        const hasPendingForTarget = myVerifications.some(
          (v) => v.status === 'pending' && v.targetId === activeTargetId
        );

        return (
          <div className="space-y-4">
            {/* Current Status Banner */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl ${selectedMeta.iconBgClass} text-white flex items-center justify-center shadow-sm`}>
                    <BadgeCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Apply for Verified Badge
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Choose the verified badge category that best matches your content on Esomaz.
                    </p>
                  </div>
                </div>

                {/* Live Current Account Status Pill */}
                <div className="flex flex-wrap items-center gap-2">
                  {currentResolvedBadge ? (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${getBadgePillClass(
                        currentResolvedBadge
                      )}`}
                    >
                      <CategoryVerifiedBadge badgeType={currentResolvedBadge} size={15} />
                      <span>{ALL_BADGE_FULL_LABELS[currentResolvedBadge]}</span>
                    </span>
                  ) : latestStatus === 'pending' || currentUser.verificationStatus === 'pending' ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Application Pending</span>
                    </span>
                  ) : latestStatus === 'rejected' || currentUser.verificationStatus === 'rejected' ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Previously Rejected</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Not Verified Yet
                    </span>
                  )}
                </div>
              </div>

              {hasPendingForTarget && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Pending review:</strong> You already have an open verification request
                    for this {verTargetType}. Our team will review it shortly. You can still submit
                    updated details for a different category or page if needed.
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmitVerification} className="space-y-5">
                {/* Step 1: Select Badge Category Radio Cards */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    1. Select Badge Category
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {BADGE_CATEGORY_LIST.map((cat) => {
                      const isSelected = verBadgeType === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setVerBadgeType(cat.id)}
                          aria-pressed={isSelected}
                          className={`relative text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col gap-2.5 ${
                            isSelected
                              ? cat.selectedCardClass
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 shadow-xs border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                                <CategoryVerifiedBadge badgeType={cat.id} size={26} />
                              </div>
                              <div>
                                <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                                  {cat.label}
                                </div>
                                <div className={`text-[11px] font-semibold ${cat.accentText}`}>
                                  {cat.tagline}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                isSelected
                                  ? 'border-current ' + cat.accentText
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {isSelected && <span className="w-2 h-2 rounded-full bg-current" />}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {cat.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Badge Eligibility Hints */}
                  <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <CategoryVerifiedBadge badgeType={selectedMeta.id} size={15} />
                      <span>Eligibility hints for {selectedMeta.label}</span>
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      {selectedMeta.eligibilityHints.map((hint) => (
                        <li key={hint} className="flex items-start gap-1.5">
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${selectedMeta.accentText}`} />
                          <span>{hint}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Step 2: Application Details */}
                <div className="space-y-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    2. Channel & Authenticity Details
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Applying For
                      </label>
                      <select
                        value={verTargetType === 'profile' ? 'profile' : verTargetId}
                        onChange={(e) => {
                          if (e.target.value === 'profile') {
                            setVerTargetType('profile');
                            setVerTargetId(currentUser.uid);
                          } else {
                            setVerTargetType('page');
                            setVerTargetId(e.target.value);
                          }
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      >
                        <option value="profile">Profile: {currentUser.displayName}</option>
                        {myPages.map((p) => (
                          <option key={p.id} value={p.id}>
                            Page: {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Follower Count / Audience Size
                      </label>
                      <input
                        type="text"
                        value={verFollowerCount}
                        onChange={(e) => setVerFollowerCount(e.target.value)}
                        placeholder="e.g. 15,400 followers across Esomaz / YouTube"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Channel / Page Link <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="url"
                        value={verChannelLink}
                        onChange={(e) => setVerChannelLink(e.target.value)}
                        placeholder="https://youtube.com/@yourchannel or your Esomaz / social page URL"
                        required
                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Proof of Authenticity (Optional links or notable achievements)
                    </label>
                    <input
                      type="text"
                      value={verProofDetails}
                      onChange={(e) => setVerProofDetails(e.target.value)}
                      placeholder="e.g. Featured videos, tournament links, other verified handles"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Brief Reason / Bio for Applying <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={verReason}
                      onChange={(e) => setVerReason(e.target.value)}
                      placeholder={`Tell us about your ${selectedMeta.shortLabel.toLowerCase()} content and why this account should be verified...`}
                      required
                      maxLength={1000}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm resize-y"
                    />
                  </div>

                  {/* Proof Screenshot / Optional Identity Upload */}
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <Upload className="w-4 h-4 text-[#0866FF]" />
                        <span>Upload Proof Screenshot or ID Document (Optional)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setVerShowIdFields((prev) => !prev)}
                        className="text-[11px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                      >
                        {verShowIdFields ? 'Hide ID details' : 'Add optional ID details'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <input
                        type="url"
                        value={verDocUrl}
                        onChange={(e) => setVerDocUrl(e.target.value)}
                        placeholder="Screenshot / document image URL (optional)"
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          if (!f) {
                            setVerDocFile(null);
                            return;
                          }
                          try {
                            validateMediaFile(f);
                            setVerDocFile(f);
                          } catch (err) {
                            setVerDocFile(null);
                            onToast('error', err instanceof Error ? err.message : 'Invalid image file.');
                          }
                        }}
                        className="text-xs"
                      />
                    </div>

                    {verShowIdFields && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                        <select
                          value={verIdType}
                          onChange={(e) => setVerIdType(e.target.value as typeof verIdType)}
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        >
                          <option value="nid">National ID (NID)</option>
                          <option value="passport">Passport</option>
                          <option value="driving_license">Driving License</option>
                        </select>
                        <input
                          type="text"
                          value={verFullName}
                          onChange={(e) => setVerFullName(e.target.value)}
                          placeholder="Full legal name"
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                        <input
                          type="text"
                          value={verDocNumber}
                          onChange={(e) => setVerDocNumber(e.target.value)}
                          placeholder="Document # (optional)"
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                        />
                      </div>
                    )}

                    {verProgress > 0 && verProgress < 100 && (
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div className="h-full bg-[#0866FF]" style={{ width: `${verProgress}%` }} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>Selected:</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold ${getBadgePillClass(
                        verBadgeType
                      )}`}
                    >
                      <CategoryVerifiedBadge badgeType={verBadgeType} size={13} />
                      {selectedMeta.label}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={verSubmitting}
                    className="px-6 h-10 rounded-full bg-[#0866FF] hover:bg-[#0756D6] text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{verSubmitting ? 'Submitting...' : `Submit ${selectedMeta.label} Request`}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Application History & Status */}
            {myVerifications.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Your Verification Applications ({myVerifications.length})
                </div>
                <div className="space-y-2.5">
                  {myVerifications.map((v) => {
                    const reqBadge = v.badgeType || 'blue';
                    return (
                      <div
                        key={v.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${getBadgePillClass(
                                reqBadge
                              )}`}
                            >
                              <CategoryVerifiedBadge badgeType={reqBadge} size={13} />
                              {ALL_BADGE_FULL_LABELS[reqBadge]}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {v.targetName || v.userName}
                            </span>
                            <span className="text-slate-500 capitalize">({v.targetType})</span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] tracking-wide ${
                              v.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : v.status === 'rejected'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                            }`}
                          >
                            {v.status === 'approved'
                              ? 'Approved ✓'
                              : v.status === 'rejected'
                              ? 'Rejected'
                              : 'Pending Review'}
                          </span>
                        </div>

                        {(v.channelLink || v.followerCount) && (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                            {v.channelLink && (
                              <a
                                href={v.channelLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#0866FF] hover:underline truncate max-w-xs"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span className="truncate">{v.channelLink}</span>
                              </a>
                            )}
                            {v.followerCount && (
                              <span>
                                Followers: <strong className="font-mono-num">{v.followerCount}</strong>
                              </span>
                            )}
                          </div>
                        )}

                        {v.reason && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="font-semibold">Reason:</span> {v.reason}
                          </p>
                        )}

                        {v.status === 'rejected' && v.rejectionReason && (
                          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 text-[11px] text-rose-700 dark:text-rose-300">
                            <strong>Admin note:</strong> {v.rejectionReason}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* SECTION 4: CREATOR TOOLS */}
      {section === 'tools' && (
        <div className="space-y-4">
          {/* Quick Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenAdsManager}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3 text-left hover:border-[#0866FF] cursor-pointer"
            >
              <Megaphone className="w-6 h-6 text-[#0866FF]" />
              <div>
                <div className="text-sm font-bold">অ্যাড সেন্টার (Ad Center)</div>
                <div className="text-xs text-slate-500">পোস্ট বা পেজ বুস্ট করুন</div>
              </div>
            </button>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3">
              <HeartHandshake className="w-6 h-6 text-rose-500" />
              <div>
                <div className="text-sm font-bold">ফ্যান এনগেজমেন্ট টুলস</div>
                <div className="text-xs text-slate-500">
                  মোট {totalEngagement} এনগেজমেন্ট · টপ ফ্যান ব্যাজ সক্রিয়
                </div>
              </div>
            </div>
          </div>

          {/* Content Library */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0866FF]" />
                <span>কন্টেন্ট লাইব্রেরি ({totalPublishedPosts})</span>
              </h3>
              <div className="flex gap-1">
                {(['all', 'posts', 'shorts'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLibFilter(f)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      libFilter === f ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    {f === 'all' ? 'সব' : f === 'posts' ? 'পোস্ট' : 'শর্টস'}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(libFilter === 'all' || libFilter === 'posts') &&
                myPosts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs gap-2">
                    <span className="truncate flex-1">{p.text || p.mediaType}</span>
                    <span className="font-mono-num text-slate-500">{p.viewsCount || 0} ভিউ</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'posts', p.id));
                        await deleteMediaBatch([p.mediaURL, ...(p.mediaURLs || [])]);
                      }}
                      className="text-rose-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              {(libFilter === 'all' || libFilter === 'shorts') &&
                myShorts.map((sh) => (
                  <div key={sh.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs gap-2">
                    <span className="truncate flex-1">Short: {sh.title || sh.videoURL}</span>
                    <span className="font-mono-num text-slate-500">{sh.viewsCount || 0} ভিউ</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'shorts', sh.id));
                        await deleteMediaByUrl(sh.videoURL);
                      }}
                      className="text-rose-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              {totalPublishedPosts === 0 && (
                <p className="text-xs text-slate-500 text-center py-3">কোনো কন্টেন্ট পাওয়া যায়নি।</p>
              )}
            </div>
          </div>

          {/* Invite Friends & Moderation Assist */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleSendInvite}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0866FF]" />
                <span>ইনভাইট ফ্রেন্ডস (পেজ / গ্রুপ)</span>
              </h3>
              <select
                value={inviteTargetId}
                onChange={(e) => setInviteTargetId(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="">পেজ বা গ্রুপ বেছে নিন...</option>
                {myPages.map((p) => (
                  <option key={p.id} value={p.id}>
                    পেজ: {p.name}
                  </option>
                ))}
                {myGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    গ্রুপ: {g.name}
                  </option>
                ))}
              </select>
              <select
                value={inviteReceiverId}
                onChange={(e) => setInviteReceiverId(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="">ব্যবহারকারী বেছে নিন...</option>
                {allUsers
                  .filter((u) => u.uid !== currentUser.uid)
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName}
                    </option>
                  ))}
              </select>
              <button
                type="submit"
                className="w-full h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer"
              >
                ইনভাইট পাঠান
              </button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>মডারেশন অ্যাসিস্ট (স্প্যাম/অশালীন শব্দ ফিল্টার)</span>
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={badWordInput}
                  onChange={(e) => setBadWordInput(e.target.value)}
                  placeholder="নিষিদ্ধ শব্দ যোগ করুন..."
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!badWordInput.trim()) return;
                    void handleSaveBadWords([...moderationBadWords, badWordInput.trim()]);
                    setBadWordInput('');
                  }}
                  className="px-3.5 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold"
                >
                  যোগ করুন
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {moderationBadWords.map((w, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSaveBadWords(moderationBadWords.filter((_, i) => i !== idx))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  >
                    {w} ×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {myPages.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold">আপনার পেজ অ্যাক্সেস ও রোল পরিচালনা</h3>
              <div className="flex flex-wrap gap-2">
                {myPages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenPage(p.id)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-[#0866FF]/10 hover:text-[#0866FF]"
                  >
                    {p.name} ({p.admins.length} অ্যাডমিন · {p.moderators.length} মডারেটর)
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 4B: COPYRIGHT TOOLS & STRIKES */}
      {section === 'copyright' && (() => {
        const otherPosts = posts.filter((p) => p.authorId !== currentUser.uid);
        const otherShorts = shorts.filter((s) => s.authorId !== currentUser.uid);
        const pickableItems =
          crType === 'short'
            ? otherShorts.map((s) => ({
                id: s.id,
                label: `${s.title || 'Short video'} — ${s.authorName}`,
                targetUserId: s.authorId,
                targetUserName: s.authorName,
                contentTitle: s.title || 'Short video',
                contentPreviewURL: s.videoURL || '',
              }))
            : otherPosts
                .filter((p) =>
                  crType === 'image'
                    ? p.mediaType === 'image'
                    : crType === 'video'
                    ? p.mediaType === 'video' || p.mediaType === 'short'
                    : true
                )
                .map((p) => ({
                  id: p.id,
                  label: `${(p.text || `${crType.toUpperCase()} post`).slice(0, 60)} — ${p.authorName}`,
                  targetUserId: p.authorId,
                  targetUserName: p.authorName,
                  contentTitle: (p.text || `${crType} content`).slice(0, 140),
                  contentPreviewURL: p.mediaURL || p.mediaURLs?.[0] || '',
                }));

        const openClaimFromForm = () => {
          if (crMode === 'pick') {
            const chosen = pickableItems.find((i) => i.id === crSelectedId);
            if (!chosen) {
              onToast('error', 'Please select a post, image, video, or short to claim.');
              return;
            }
            setCrModalTarget({
              contentType: crType,
              contentId: chosen.id,
              targetUserId: chosen.targetUserId,
              targetUserName: chosen.targetUserName,
              contentTitle: chosen.contentTitle,
              contentPreviewURL: chosen.contentPreviewURL,
            });
            return;
          }
          if (!crManualId.trim()) {
            onToast('error', 'Please enter the content ID you want to report.');
            return;
          }
          const matchedUser = allUsers.find((u) => u.uid === crManualTargetUid.trim());
          setCrModalTarget({
            contentType: crType,
            contentId: crManualId.trim(),
            targetUserId: matchedUser?.uid || crManualTargetUid.trim() || 'unknown',
            targetUserName: matchedUser?.displayName || 'Unknown Creator',
            contentTitle: `Reported ${crType} (${crManualId.trim()})`,
          });
        };

        const handleAppealSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!appealingStrike || !appealText.trim() || submittingAppeal) return;
          setSubmittingAppeal(true);
          try {
            await updateDoc(doc(db, 'copyrightStrikes', appealingStrike.id), {
              appealText: appealText.trim().slice(0, 2000),
              status: 'appeal_pending',
              updatedAt: serverTimestamp(),
            });
            onToast('success', 'Appeal submitted. Admins will review it shortly.');
            setAppealingStrike(null);
            setAppealText('');
          } catch {
            onToast('error', 'Could not submit appeal. Please try again.');
          } finally {
            setSubmittingAppeal(false);
          }
        };

        const statusBadgeClass = (status: CopyrightStrike['status']) => {
          if (status === 'strike_issued' || status === 'content_removed' || status === 'appeal_rejected') {
            return 'bg-rose-500/15 text-rose-600 dark:text-rose-400';
          }
          if (status === 'appeal_approved' || status === 'dismissed') {
            return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
          }
          if (status === 'appeal_pending') {
            return 'bg-amber-500/15 text-amber-600 dark:text-amber-400';
          }
          return 'bg-sky-500/15 text-sky-600 dark:text-sky-400';
        };

        const statusLabel = (status: CopyrightStrike['status']) =>
          status.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-500" /> Active Strikes
                </div>
                <div className={`text-2xl font-bold mt-1 font-mono-num ${(currentUser.copyrightStrikesCount || 0) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {currentUser.copyrightStrikesCount || 0}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {(currentUser.copyrightStrikesCount || 0) >= 3
                    ? 'High risk of suspension'
                    : (currentUser.copyrightStrikesCount || 0) > 0
                    ? 'Account has active strike(s)'
                    : 'Your account is in good standing'}
                </div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Copyright className="w-4 h-4 text-amber-500" /> Strikes Against You
                </div>
                <div className="text-2xl font-bold mt-1 font-mono-num">{strikesAgainstMe.length}</div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0866FF]" /> Claims You Filed
                </div>
                <div className="text-2xl font-bold mt-1 font-mono-num">{myFiledStrikes.length}</div>
              </div>
            </div>

            {/* Submit a Copyright Claim */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Copyright className="w-4 h-4 text-[#0866FF]" />
                    <span>Submit a Copyright Claim</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Protect your original videos, shorts, images, or posts by filing an ownership claim.
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setCrMode('pick')}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      crMode === 'pick' ? 'bg-white dark:bg-slate-900 shadow-xs text-[#0866FF]' : 'text-slate-500'
                    }`}
                  >
                    Pick Content
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrMode('manual')}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      crMode === 'manual' ? 'bg-white dark:bg-slate-900 shadow-xs text-[#0866FF]' : 'text-slate-500'
                    }`}
                  >
                    Enter ID
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Content Type</label>
                  <select
                    value={crType}
                    onChange={(e) => {
                      setCrType(e.target.value as CopyrightContentType);
                      setCrSelectedId('');
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="post">Post</option>
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                    <option value="short">Short / Reel</option>
                  </select>
                </div>

                {crMode === 'pick' ? (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Select Reported Content</label>
                    <select
                      value={crSelectedId}
                      onChange={(e) => setCrSelectedId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">-- Choose a {crType} --</option>
                      {pickableItems.slice(0, 60).map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block font-semibold mb-1">Content ID</label>
                      <input
                        type="text"
                        value={crManualId}
                        onChange={(e) => setCrManualId(e.target.value)}
                        placeholder="Firestore Post/Short ID"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Uploader User ID (optional)</label>
                      <input
                        type="text"
                        value={crManualTargetUid}
                        onChange={(e) => setCrManualTargetUid(e.target.value)}
                        placeholder="Target user UID"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={openClaimFromForm}
                  className="px-4 h-9 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Continue to Claim Form</span>
                </button>
              </div>
            </div>

            {/* Strikes Against You */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold">Copyright Strikes Against You</h3>
              {strikesAgainstMe.length === 0 ? (
                <p className="text-xs text-slate-500">No copyright strikes on your account or content.</p>
              ) : (
                <div className="space-y-2.5">
                  {strikesAgainstMe.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {s.contentType.toUpperCase()} · {s.contentTitle || s.contentId}
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusBadgeClass(s.status)}`}>
                          {statusLabel(s.status)}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{s.reason}</div>
                      <div className="text-[11px] text-slate-400">
                        Reported by {s.reporterName} · {formatRelativeTime(s.createdAt)}
                      </div>
                      {s.adminNote && (
                        <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          <strong>Admin Note:</strong> {s.adminNote}
                        </div>
                      )}
                      {s.appealText && (
                        <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
                          <strong>Your Appeal:</strong> {s.appealText}
                        </div>
                      )}
                      {(s.status === 'strike_issued' || s.status === 'content_removed') && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAppealingStrike(s);
                              setAppealText(s.appealText || '');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0866FF] text-white font-semibold cursor-pointer"
                          >
                            Submit Appeal
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Claims You Filed */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold">Copyright Claims You Filed</h3>
              {myFiledStrikes.length === 0 ? (
                <p className="text-xs text-slate-500">You have not filed any copyright claims yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {myFiledStrikes.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {s.contentType.toUpperCase()} · {s.contentTitle || s.contentId}
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusBadgeClass(s.status)}`}>
                          {statusLabel(s.status)}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Against: <strong>{s.targetUserName}</strong> · {formatRelativeTime(s.createdAt)}
                      </div>
                      {s.adminNote && (
                        <div className="text-[11px] text-slate-500">
                          <strong>Admin Resolution:</strong> {s.adminNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <CopyrightReportModal
              open={Boolean(crModalTarget)}
              target={crModalTarget}
              currentUser={currentUser}
              onClose={() => setCrModalTarget(null)}
              onToast={onToast}
            />

            <Modal
              open={Boolean(appealingStrike)}
              onClose={() => setAppealingStrike(null)}
              title="Appeal Copyright Strike"
              maxWidth="max-w-md"
            >
              <form onSubmit={handleAppealSubmit} className="space-y-3 text-xs">
                <p className="text-slate-600 dark:text-slate-300">
                  Explain why this strike should be reversed (include proof of license, original creation date, or permission).
                </p>
                <textarea
                  rows={4}
                  value={appealText}
                  onChange={(e) => setAppealText(e.target.value)}
                  required
                  maxLength={2000}
                  placeholder="Write your appeal details..."
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAppealingStrike(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAppeal || !appealText.trim()}
                    className="px-4 py-2 rounded-xl bg-[#0866FF] text-white font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {submittingAppeal ? 'Submitting...' : 'Submit Appeal'}
                  </button>
                </div>
              </form>
            </Modal>
          </div>
        );
      })()}

      {/* SECTION 5: GUIDANCE & NEXT STEPS */}
      {section === 'guidance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>ক্রিয়েটর লেভেল ও প্রগ্রেস</span>
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span>লেভেল ১: প্রথম ৩টি পোস্ট প্রকাশ</span>
                  <CheckCircle2 className={`w-4 h-4 ${totalPublishedPosts >= 3 ? 'text-emerald-500' : 'text-slate-300'}`} />
                </div>
                <div className="flex items-center justify-between">
                  <span>লেভেল ২: প্রথম শর্টস ভিডিও আপলোড</span>
                  <CheckCircle2 className={`w-4 h-4 ${myShorts.length >= 1 ? 'text-emerald-500' : 'text-slate-300'}`} />
                </div>
                <div className="flex items-center justify-between">
                  <span>লেভেল ৩: ৫০+ এনগেজমেন্ট অর্জন</span>
                  <CheckCircle2 className={`w-4 h-4 ${totalEngagement >= 50 ? 'text-emerald-500' : 'text-slate-300'}`} />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>প্রোফাইল রেকমেন্ডেশন ও পলিসি স্ট্যাটাস</span>
              </h3>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 text-xs font-semibold">
                {currentUser.isBanned
                  ? 'সতর্কতা: আপনার অ্যাকাউন্টে সীমাবদ্ধতা রয়েছে।'
                  : 'চমৎকার! আপনার প্রোফাইল রেকমেন্ডেশনের জন্য উপযোগী এবং কোনো পলিসি ভায়োলেশন নেই।'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0866FF]" />
              <span>ইন্সপিরেশন হাব (কন্টেন্ট আইডিয়া ও টিপস)</span>
            </h3>
            <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-5">
              <li>সপ্তাহে অন্তত ২-৩টি ৯:১৬ শর্টস ভিডিও আপলোড করলে রিচ দ্রুত বাড়ে।</li>
              <li>পোস্টে @mention এবং প্রাসঙ্গিক প্রশ্ন যুক্ত করে কমেন্ট এনগেজমেন্ট বাড়ান।</li>
              <li>আপনার নিজস্ব ব্র্যান্ড বা ব্যবসার জন্য একটি পাবলিক পেজ খুলে নিয়মিত আপডেট দিন।</li>
            </ul>
          </div>

          <form
            onSubmit={handleSupportSubmit}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#0866FF]" />
              <span>ক্রিয়েটর সাপোর্ট ও সাহায্য</span>
            </h3>
            <input
              type="text"
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="সমস্যার বিষয়..."
              required
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <textarea
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              rows={3}
              placeholder="বিস্তারিত লিখুন..."
              required
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={supportSending}
              className="px-5 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{supportSending ? 'পাঠানো হচ্ছে...' : 'সাপোর্ট টিকিট পাঠান'}</span>
            </button>
          </form>
        </div>
      )}

      {/* See More Insights Modal */}
      <Modal
        open={moreInsightsOpen}
        onClose={() => setMoreInsightsOpen(false)}
        title="বিস্তারিত ইনসাইটস ও অডিয়েন্স বিশ্লেষণ"
      >
        <div className="space-y-4 text-sm">
          <div>
            <div className="font-bold text-xs text-slate-500 mb-2">শীর্ষ অঞ্চল</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span>ঢাকা বিভাগ</span><span className="font-mono-num font-bold">৪৮%</span></div>
              <div className="flex justify-between"><span>চট্টগ্রাম বিভাগ</span><span className="font-mono-num font-bold">২২%</span></div>
              <div className="flex justify-between"><span>সিলেট ও অন্যান্য</span><span className="font-mono-num font-bold">৩০%</span></div>
            </div>
          </div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
            <div className="font-bold text-xs text-slate-500 mb-2">বয়স ভিত্তিক দর্শক</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span>১৮–২৪ বছর</span><span className="font-mono-num font-bold">৪২%</span></div>
              <div className="flex justify-between"><span>২৫–৩৪ বছর</span><span className="font-mono-num font-bold">৩৮%</span></div>
              <div className="flex justify-between"><span>৩৫+ বছর</span><span className="font-mono-num font-bold">২০%</span></div>
            </div>
          </div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500">
            সর্বাধিক সক্রিয় সময়: সন্ধ্যা ৭:০০ – রাত ১১:০০
          </div>
        </div>
      </Modal>
    </div>
  );
}
