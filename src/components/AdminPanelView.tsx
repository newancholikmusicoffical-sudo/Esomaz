import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Activity,
  BadgeCheck,
  BarChart3,
  Bell,
  Calendar,
  Check,
  Coins,
  Copyright,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Globe,
  HardDrive,
  History,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  Megaphone,
  MessageCircle,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import {
  clearMediaConfigCache,
  db,
  deleteMediaBatch,
  deleteMediaByUrl,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AdCampaign,
  AdNetworksConfig,
  AdPackage,
  AdPaymentRecord,
  AdRevenueConfig,
  AdminAuditLog,
  AdminModuleId,
  AdminRevenueEntry,
  AdminRoleDefinition,
  BroadcastRecord,
  CopyrightStrike,
  EventItem,
  FallbackAdNetworkType,
  FundRequest,
  GroupItem,
  IpBlockEntry,
  MarketplaceItem,
  MediaConfig,
  MonetizationApplication,
  MonetizationConfig,
  PageItem,
  PaymentConfig,
  PostItem,
  PrivacyDefaultsConfig,
  ReportItem,
  SecurityLogEntry,
  ShortItem,
  StoryItem,
  SupportTicket,
  UserPrivateInfo,
  UserProfile,
  UserRole,
  VerificationRequest,
  VerifiedBadgeType,
  WithdrawalRequest,
} from '../types';
import {
  DEFAULT_AD_NETWORKS_CONFIG,
  DEFAULT_AD_REVENUE_CONFIG,
  mergeAdNetworksConfig,
  mergeAdRevenueConfig,
} from '../adUtils';
import {
  ALL_BADGE_FULL_LABELS,
  ALL_BADGE_LABELS,
  BADGE_CATEGORY_LIST,
  approveBadgeApplication,
  getBadgePillClass,
  rejectBadgeApplication,
  resolveVerifiedBadgeType,
} from '../badges';
import { useFeatureFlags } from '../featureFlags';
import { formatLastSeen, formatRelativeTime, sortByNewest, toMillis } from '../utils';
import { CategoryVerifiedBadge, Modal, UserAvatar, UserBadges } from './SharedUI';
import { exportToCsv, SimpleBarChart, StatCard } from './admin/AdminShared';
import { FeatureManagerModule } from './admin/FeatureManagerModule';
import { MenuBuilderModule } from './admin/MenuBuilderModule';
import {
  CommunitiesAdminModule,
  EventsAdminModule,
  MessengerControlsModule,
} from './admin/CommunityAndEventsModule';
import {
  BannerAnnouncementModule,
  BroadcastModule,
} from './admin/CommsAndBannerModule';
import {
  LanguageManagerModule,
  RolesPermissionsModule,
  SiteSettingsModule,
  StorageMediaModule,
} from './admin/RolesAndSettingsModule';
import {
  AnalyticsModule,
  AuditLogModule,
  SecurityCenterModule,
} from './admin/SecurityAndAnalyticsModule';
import {
  AccountsSecurityAdminModule,
  CopyrightStrikesAdminModule,
  PageAccessAdminModule,
  PrivacyDefaultsAdminModule,
} from './admin/TrustAndAccessModule';

export function AdminPanelView({
  currentUser,
  allUsers,
  posts,
  shorts,
  stories = [],
  pages,
  groups,
  events = [],
  marketplaceItems,
  adPackages,
  paymentConfig,
  monetizationConfig,
  adNetworksConfig,
  adRevenueConfig,
  isDark = false,
  onToggleDarkMode,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  stories?: StoryItem[];
  pages: PageItem[];
  groups: GroupItem[];
  events?: EventItem[];
  marketplaceItems: MarketplaceItem[];
  adPackages: AdPackage[];
  paymentConfig: PaymentConfig | null;
  monetizationConfig: MonetizationConfig;
  adNetworksConfig?: AdNetworksConfig;
  adRevenueConfig?: AdRevenueConfig;
  isDark?: boolean;
  onToggleDarkMode?: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const {
    features,
    navMenus,
    siteConfig,
    messengerConfig,
    siteBanner,
    languagePacks,
  } = useFeatureFlags();

  const [tab, setTab] = useState<AdminModuleId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminLang, setAdminLang] = useState<'en' | 'bn'>('en');
  const [notifOpen, setNotifOpen] = useState(false);

  // Admin-only collections
  const [allAds, setAllAds] = useState<AdCampaign[]>([]);
  const [adPayments, setAdPayments] = useState<AdPaymentRecord[]>([]);
  const [monApps, setMonApps] = useState<MonetizationApplication[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [revenueLedger, setRevenueLedger] = useState<AdminRevenueEntry[]>([]);
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleDefinition[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLog[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [securityLogs, setSecurityLogs] = useState<SecurityLogEntry[]>([]);
  const [ipBlocks, setIpBlocks] = useState<IpBlockEntry[]>([]);
  const [copyrightStrikes, setCopyrightStrikes] = useState<CopyrightStrike[]>([]);
  const [privacyDefaults, setPrivacyDefaults] = useState<PrivacyDefaultsConfig | null>(null);

  // Modals: Edit User, Inspect Monetization Applicant, Preview Verification Image
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editPrivateInfo, setEditPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editEmailNote, setEditEmailNote] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [editBadgeType, setEditBadgeType] = useState<VerifiedBadgeType | ''>('');
  const [editModerator, setEditModerator] = useState(false);
  const [editAdminBadge, setEditAdminBadge] = useState(false);
  const [editPopular, setEditPopular] = useState(false);
  const [editMonStatus, setEditMonStatus] = useState<'none' | 'pending' | 'approved' | 'rejected'>('none');
  const [editWalletDelta, setEditWalletDelta] = useState('');
  const [editEarningsDelta, setEditEarningsDelta] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingUserEdit, setSavingUserEdit] = useState(false);

  const [verFilterType, setVerFilterType] = useState<'all' | VerifiedBadgeType>('all');
  const [verFilterStatus, setVerFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [rejectModalReq, setRejectModalReq] = useState<VerificationRequest | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [processingVerId, setProcessingVerId] = useState<string | null>(null);

  const [inspectingApp, setInspectingApp] = useState<MonetizationApplication | null>(null);
  const [previewDocImage, setPreviewDocImage] = useState<string | null>(null);

  const [confirmDeleteUserUid, setConfirmDeleteUserUid] = useState<string | null>(null);
  const [deletingUserUid, setDeletingUserUid] = useState<string | null>(null);

  // Announcement form
  const [announceText, setAnnounceText] = useState('');

  // User search
  const [userQuery, setUserQuery] = useState('');

  // Package form
  const [pkgName, setPkgName] = useState('');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgDays, setPkgDays] = useState('');
  const [pkgReach, setPkgReach] = useState('');
  const [pkgFeatures, setPkgFeatures] = useState('');

  // Payment settings form
  const [bkashNum, setBkashNum] = useState(paymentConfig?.bkashNumber || '');
  const [nagadNum, setNagadNum] = useState(paymentConfig?.nagadNumber || '');
  const [rocketNum, setRocketNum] = useState(paymentConfig?.rocketNumber || '');
  const [upayNum, setUpayNum] = useState(paymentConfig?.upayNumber || '');
  const [bankDetails, setBankDetails] = useState(paymentConfig?.bankDetails || '');
  const [payInstructions, setPayInstructions] = useState(paymentConfig?.instructions || '');

  // Monetization thresholds form
  const [reqFollowers, setReqFollowers] = useState(String(monetizationConfig.requiredFollowers));
  const [reqViews, setReqViews] = useState(String(monetizationConfig.requiredViews));
  const [reqPosts, setReqPosts] = useState(String(monetizationConfig.requiredPosts));

  // Ticket reply
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  // Optional Cloudinary media fallback settings
  const [cloudinaryCloudName, setCloudinaryCloudName] = useState('');
  const [cloudinaryUploadPreset, setCloudinaryUploadPreset] = useState('');

  // Admin-controlled view payout rates (settings/adRevenueConfig)
  const [ratePost, setRatePost] = useState(
    String((adRevenueConfig || DEFAULT_AD_REVENUE_CONFIG).ratePerViewPost)
  );
  const [rateVideo, setRateVideo] = useState(
    String((adRevenueConfig || DEFAULT_AD_REVENUE_CONFIG).ratePerViewVideo)
  );
  const [rateShort, setRateShort] = useState(
    String((adRevenueConfig || DEFAULT_AD_REVENUE_CONFIG).ratePerViewShort)
  );
  const [minUniqueWatchMs, setMinUniqueWatchMs] = useState(
    String((adRevenueConfig || DEFAULT_AD_REVENUE_CONFIG).minUniqueWatchMs)
  );

  // Fallback Ad Networks form state (settings/adNetworks)
  const [netForm, setNetForm] = useState<AdNetworksConfig>(() =>
    mergeAdNetworksConfig(adNetworksConfig)
  );
  const [savingRateNet, setSavingRateNet] = useState(false);

  useEffect(() => {
    setBkashNum(paymentConfig?.bkashNumber || '');
    setNagadNum(paymentConfig?.nagadNumber || '');
    setRocketNum(paymentConfig?.rocketNumber || '');
    setUpayNum(paymentConfig?.upayNumber || '');
    setBankDetails(paymentConfig?.bankDetails || '');
    setPayInstructions(paymentConfig?.instructions || '');
  }, [paymentConfig]);

  useEffect(() => {
    setReqFollowers(String(monetizationConfig.requiredFollowers));
    setReqViews(String(monetizationConfig.requiredViews));
    setReqPosts(String(monetizationConfig.requiredPosts));
  }, [monetizationConfig]);

  useEffect(() => {
    const merged = mergeAdRevenueConfig(adRevenueConfig);
    setRatePost(String(merged.ratePerViewPost));
    setRateVideo(String(merged.ratePerViewVideo));
    setRateShort(String(merged.ratePerViewShort));
    setMinUniqueWatchMs(String(merged.minUniqueWatchMs));
  }, [adRevenueConfig]);

  useEffect(() => {
    setNetForm(mergeAdNetworksConfig(adNetworksConfig));
  }, [adNetworksConfig]);

  useEffect(() => {
    const subs = [
      onSnapshot(
        collection(db, 'ads'),
        (s) => setAllAds(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdCampaign, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'ads')
      ),
      onSnapshot(
        collection(db, 'adPayments'),
        (s) => setAdPayments(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdPaymentRecord, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'adPayments')
      ),
      onSnapshot(
        collection(db, 'monetizationApplications'),
        (s) => setMonApps(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonetizationApplication, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'monetizationApplications')
      ),
      onSnapshot(
        collection(db, 'withdrawalRequests'),
        (s) => setWithdrawals(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawalRequests')
      ),
      onSnapshot(
        collection(db, 'verificationRequests'),
        (s) => setVerifications(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRequest, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'verificationRequests')
      ),
      onSnapshot(
        collection(db, 'reports'),
        (s) => setReports(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportItem, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
      ),
      onSnapshot(
        collection(db, 'fundRequests'),
        (s) => setFundRequests(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FundRequest, 'id'>) })))),
        () => undefined
      ),
      onSnapshot(
        collection(db, 'supportTickets'),
        (s) => setTickets(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets')
      ),
      onSnapshot(
        collection(db, 'adminRevenue'),
        (s) => setRevenueLedger(sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRevenueEntry, 'id'>) })))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'adminRevenue')
      ),
      onSnapshot(
        doc(db, 'settings', 'mediaConfig'),
        (snap) => {
          if (snap.exists()) {
            const cfg = snap.data() as MediaConfig;
            setCloudinaryCloudName(cfg.cloudinaryCloudName || '');
            setCloudinaryUploadPreset(cfg.cloudinaryUploadPreset || '');
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/mediaConfig')
      ),
      onSnapshot(
        collection(db, 'adminRoles'),
        (s) =>
          setAdminRoles(
            s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRoleDefinition, 'id'>) }))
          ),
        () => undefined
      ),
      onSnapshot(
        collection(db, 'adminAuditLogs'),
        (s) =>
          setAdminAuditLogs(
            sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditLog, 'id'>) })))
          ),
        () => undefined
      ),
      onSnapshot(
        collection(db, 'broadcasts'),
        (s) =>
          setBroadcasts(
            sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BroadcastRecord, 'id'>) })))
          ),
        () => undefined
      ),
      onSnapshot(
        collection(db, 'securityLogs'),
        (s) =>
          setSecurityLogs(
            sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityLogEntry, 'id'>) })))
          ),
        () => undefined
      ),
      onSnapshot(
        collection(db, 'ipBlocks'),
        (s) =>
          setIpBlocks(
            sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IpBlockEntry, 'id'>) })))
          ),
        () => undefined
      ),
      onSnapshot(
        collection(db, 'copyrightStrikes'),
        (s) =>
          setCopyrightStrikes(
            sortByNewest(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CopyrightStrike, 'id'>) })))
          ),
        () => undefined
      ),
      onSnapshot(
        doc(db, 'settings', 'privacyDefaults'),
        (snap) => {
          if (snap.exists()) setPrivacyDefaults(snap.data() as PrivacyDefaultsConfig);
        },
        () => undefined
      ),
    ];
    return () => subs.forEach((u) => u());
  }, []);

  const totalPlatformShare = useMemo(
    () => revenueLedger.reduce((s, r) => s + (r.platformShare || 0), 0),
    [revenueLedger]
  );

  const handleDeletePostAdmin = async (p: PostItem) => {
    try {
      await deleteDoc(doc(db, 'posts', p.id));
      await deleteMediaBatch([p.mediaURL, ...(p.mediaURLs || [])]);
      onToast('success', 'পোস্ট ও সংযুক্ত মিডিয়া ডিলিট হয়েছে।');
    } catch {
      onToast('error', 'পোস্ট ডিলিট করা যায়নি।');
    }
  };

  const handleDeleteShortAdmin = async (s: ShortItem) => {
    try {
      await deleteDoc(doc(db, 'shorts', s.id));
      await deleteMediaByUrl(s.videoURL);
      onToast('success', 'শর্টস ভিডিও ডিলিট হয়েছে।');
    } catch {
      onToast('error', 'শর্টস ডিলিট করা যায়নি।');
    }
  };

  const handleDeletePageAdmin = async (pg: PageItem) => {
    try {
      await deleteDoc(doc(db, 'pages', pg.id));
      await deleteMediaBatch([pg.profileImage, pg.coverImage]);
      onToast('success', 'পেজ ও এর মিডিয়া ডিলিট হয়েছে।');
    } catch {
      onToast('error', 'পেজ ডিলিট করা যায়নি।');
    }
  };

  const handleDeleteGroupAdmin = async (g: GroupItem) => {
    try {
      await deleteDoc(doc(db, 'groups', g.id));
      await deleteMediaBatch([g.profileImage, g.coverImage]);
      onToast('success', 'গ্রুপ ও এর মিডিয়া ডিলিট হয়েছে।');
    } catch {
      onToast('error', 'গ্রুপ ডিলিট করা যায়নি।');
    }
  };

  const handleDeleteMarketplaceAdmin = async (m: MarketplaceItem) => {
    try {
      await deleteDoc(doc(db, 'marketplace', m.id));
      await deleteMediaBatch(m.imageURLs || []);
      onToast('success', 'মার্কেটপ্লেস আইটেম ও ছবি ডিলিট হয়েছে।');
    } catch {
      onToast('error', 'আইটেম ডিলিট করা যায়নি।');
    }
  };

  const handleCascadeDeleteUser = async (u: UserProfile) => {
    if (u.uid === currentUser.uid) return;
    setDeletingUserUid(u.uid);
    try {
      const userPosts = posts.filter((p) => p.authorId === u.uid);
      const userShorts = shorts.filter((s) => s.authorId === u.uid);
      const userStories = stories.filter((st) => st.authorId === u.uid);
      const userMarket = marketplaceItems.filter((m) => m.sellerId === u.uid);
      const userPages = pages.filter((pg) => pg.creatorId === u.uid);
      const userGroups = groups.filter((g) => g.creatorId === u.uid);

      const mediaToClean: (string | undefined | null)[] = [
        u.photoURL,
        u.coverURL,
        ...userPosts.flatMap((p) => [p.mediaURL, ...(p.mediaURLs || [])]),
        ...userShorts.map((s) => s.videoURL),
        ...userStories.map((st) => st.mediaURL),
        ...userMarket.flatMap((m) => m.imageURLs || []),
        ...userPages.flatMap((pg) => [pg.profileImage, pg.coverImage]),
        ...userGroups.flatMap((g) => [g.profileImage, g.coverImage]),
      ];

      await Promise.all([
        ...userPosts.map((p) => deleteDoc(doc(db, 'posts', p.id))),
        ...userShorts.map((s) => deleteDoc(doc(db, 'shorts', s.id))),
        ...userStories.map((st) => deleteDoc(doc(db, 'stories', st.id))),
        ...userMarket.map((m) => deleteDoc(doc(db, 'marketplace', m.id))),
        ...userPages.map((pg) => deleteDoc(doc(db, 'pages', pg.id))),
        ...userGroups.map((g) => deleteDoc(doc(db, 'groups', g.id))),
      ]);

      try {
        await deleteDoc(doc(db, 'users', u.uid, 'private', 'info'));
      } catch {
        // Private subdoc may not exist
      }
      await deleteDoc(doc(db, 'users', u.uid));
      await deleteMediaBatch(mediaToClean);

      setConfirmDeleteUserUid(null);
      onToast('success', `${u.displayName}-এর অ্যাকাউন্ট ও সকল কন্টেন্ট/মিডিয়া ডিলিট হয়েছে।`);
    } catch {
      onToast('error', 'ইউজার ও কন্টেন্ট সম্পূর্ণ ডিলিট করা যায়নি।');
    } finally {
      setDeletingUserUid(null);
    }
  };


  const postAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announceText.trim()) return;
    try {
      await addDoc(collection(db, 'posts'), {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: true,
        text: announceText.trim(),
        mediaURL: '',
        mediaType: 'none',
        privacy: 'public',
        likesCount: 0,
        commentsCount: 0,
        shareCount: 0,
        viewsCount: 0,
        reactionCounts: {},
        isAnnouncement: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAnnounceText('');
      onToast('success', 'অফিশিয়াল ঘোষণা ফিডের শীর্ষে পিন করা হয়েছে!');
    } catch {
      onToast('error', 'ঘোষণা প্রকাশ করা যায়নি।');
    }
  };

  const handleAdDecision = async (ad: AdCampaign, status: 'approved' | 'rejected') => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'ads', ad.id), { status, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'adPayments', ad.id), { status, updatedAt: serverTimestamp() });
      if (status === 'approved') {
        const revRef = doc(collection(db, 'adminRevenue'));
        batch.set(revRef, {
          sourceType: 'ad_campaign',
          creatorId: '',
          postId: ad.id,
          totalAmount: ad.budget,
          creatorShare: 0,
          platformShare: ad.budget,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onToast('success', status === 'approved' ? 'বিজ্ঞাপন অনুমোদিত ও লাইভ হয়েছে!' : 'বিজ্ঞাপন বাতিল হয়েছে।');
    } catch {
      onToast('error', 'অ্যাড স্ট্যাটাস আপডেট করা যায়নি।');
    }
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgName.trim() || !pkgPrice || !pkgDays) return;
    try {
      await addDoc(collection(db, 'adPackages'), {
        name: pkgName.trim(),
        price: Number(pkgPrice),
        durationDays: Number(pkgDays),
        estimatedReach: pkgReach.trim(),
        features: pkgFeatures
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isActive: true,
        allowCustomBudget: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPkgName('');
      setPkgPrice('');
      setPkgDays('');
      setPkgReach('');
      setPkgFeatures('');
      onToast('success', 'নতুন বিজ্ঞাপন প্যাকেজ যোগ হয়েছে!');
    } catch {
      onToast('error', 'প্যাকেজ যোগ করা যায়নি।');
    }
  };

  const seedStarterPackages = async () => {
    const starters = [
      {
        name: 'স্টার্টার বুস্ট',
        price: 100,
        durationDays: 1,
        estimatedReach: '২,০০০+ রিচ',
        features: ['মেইন ফিডে স্পন্সরড কার্ড', 'ক্লিক ট্র্যাকিং'],
      },
      {
        name: 'পপুলার প্রোমোশন',
        price: 250,
        durationDays: 3,
        estimatedReach: '৮,০০০+ রিচ',
        features: ['মেইন ফিডে স্পন্সরড কার্ড', 'হাইলাইটেড ব্যাজ', 'ক্রিয়েটর ইন-পোস্ট স্লট'],
      },
      {
        name: 'মেগা ক্যাম্পেইন',
        price: 500,
        durationDays: 7,
        estimatedReach: '২৫,০০০+ রিচ',
        features: ['প্রায়োরিটি ডিসপ্লে', 'হাইলাইটেড ব্যাজ', 'সকল ফিড ও পেজ প্লেসমেন্ট'],
      },
    ];
    try {
      for (const s of starters) {
        await addDoc(collection(db, 'adPackages'), {
          ...s,
          isActive: true,
          allowCustomBudget: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      onToast('success', 'ডিফল্ট অ্যাড প্যাকেজ তৈরি হয়েছে!');
    } catch {
      onToast('error', 'প্যাকেজ তৈরি করা যায়নি।');
    }
  };

  const savePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'paymentConfig'), {
        bkashNumber: bkashNum.trim(),
        nagadNumber: nagadNum.trim(),
        rocketNumber: rocketNum.trim(),
        upayNumber: upayNum.trim(),
        bankDetails: bankDetails.trim(),
        instructions: payInstructions.trim(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'পেমেন্ট গেটওয়ে নম্বর সেভ করা হয়েছে!');
    } catch {
      onToast('error', 'সেভ করা যায়নি।');
    }
  };

  const saveMediaSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'mediaConfig'), {
        cloudinaryCloudName: cloudinaryCloudName.trim(),
        cloudinaryUploadPreset: cloudinaryUploadPreset.trim(),
        updatedAt: serverTimestamp(),
      });
      clearMediaConfigCache();
      onToast('success', 'মিডিয়া ও Cloudinary সেটিংস সেভ হয়েছে!');
    } catch {
      onToast('error', 'মিডিয়া সেটিংস সেভ করা যায়নি।');
    }
  };

  const saveMonetizationConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'monetizationConfig'), {
        requiredFollowers: Number(reqFollowers) || 100,
        requiredViews: Number(reqViews) || 500,
        requiredPosts: Number(reqPosts) || 3,
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'মনিটাইজেশন টার্গেট আপডেট হয়েছে!');
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    }
  };

  const saveAdRatesAndNetworks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRateNet(true);
    try {
      const parsedPost = Math.max(0, Math.min(50, Number(ratePost) || 0));
      const parsedVideo = Math.max(0, Math.min(50, Number(rateVideo) || 0));
      const parsedShort = Math.max(0, Math.min(50, Number(rateShort) || 0));
      const parsedWatchMs = Math.max(1000, Number(minUniqueWatchMs) || 30000);

      await Promise.all([
        setDoc(doc(db, 'settings', 'adRevenueConfig'), {
          ratePerViewPost: parsedPost,
          ratePerViewVideo: parsedVideo,
          ratePerViewShort: parsedShort,
          minUniqueWatchMs: parsedWatchMs,
          updatedAt: serverTimestamp(),
        }),
        setDoc(doc(db, 'settings', 'adNetworks'), {
          activeFallbackNetwork: netForm.activeFallbackNetwork,
          adsterra: {
            enabled: Boolean(netForm.adsterra.enabled),
            placementType: netForm.adsterra.placementType || 'banner',
            scriptTag: netForm.adsterra.scriptTag.trim(),
            iframeSrc: netForm.adsterra.iframeSrc.trim(),
            bannerImageUrl: netForm.adsterra.bannerImageUrl.trim(),
            clickUrl: netForm.adsterra.clickUrl.trim(),
            title: netForm.adsterra.title.trim(),
            description: netForm.adsterra.description.trim(),
          },
          startio: {
            enabled: Boolean(netForm.startio.enabled),
            appId: netForm.startio.appId.trim(),
            placementTag: netForm.startio.placementTag.trim(),
            scriptCode: netForm.startio.scriptCode.trim(),
            bannerImageUrl: netForm.startio.bannerImageUrl.trim(),
            clickUrl: netForm.startio.clickUrl.trim(),
            title: netForm.startio.title.trim(),
            description: netForm.startio.description.trim(),
          },
          custom: {
            enabled: Boolean(netForm.custom.enabled),
            zoneId: netForm.custom.zoneId.trim(),
            htmlScript: netForm.custom.htmlScript.trim(),
            bannerImageUrl: netForm.custom.bannerImageUrl.trim(),
            clickUrl: netForm.custom.clickUrl.trim(),
            title: netForm.custom.title.trim(),
            description: netForm.custom.description.trim(),
          },
          startioVideoEnabled: Boolean(netForm.startioVideoEnabled),
          startioAppId: netForm.startioAppId.trim(),
          startioPlacementId: netForm.startioPlacementId.trim(),
          startioVideoTagUrl: netForm.startioVideoTagUrl.trim(),
          startioEmbedHtml: netForm.startioEmbedHtml.trim(),
          startioVideoFallbackMediaUrl: (netForm.startioVideoFallbackMediaUrl || '').trim(),
          startioVideoClickUrl: (netForm.startioVideoClickUrl || '').trim(),
          startioVideoTitle: (netForm.startioVideoTitle || '').trim(),
          videoAdFrequency: Math.max(1, Number(netForm.videoAdFrequency) || 2),
          skipAfterSeconds: Math.max(1, Number(netForm.skipAfterSeconds) || 5),
          updatedAt: serverTimestamp(),
        }),
      ]);

      onToast('success', 'অ্যাড ভিউ রেট ও ফলব্যাক নেটওয়ার্ক সেটিংস সেভ হয়েছে!');
    } catch {
      onToast('error', 'রেট ও অ্যাড নেটওয়ার্ক সেটিংস সেভ করা যায়নি।');
    } finally {
      setSavingRateNet(false);
    }
  };

  const handleMonetizationDecision = async (
    app: MonetizationApplication,
    status: 'approved' | 'rejected'
  ) => {
    try {
      await updateDoc(doc(db, 'monetizationApplications', app.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      const targetCol = app.targetType === 'page' ? 'pages' : 'users';
      await updateDoc(doc(db, targetCol, app.targetId), {
        monetizationStatus: status,
        updatedAt: serverTimestamp(),
      });
      onToast('success', status === 'approved' ? 'মনিটাইজেশন অনুমোদিত হয়েছে!' : 'আবেদন বাতিল হয়েছে।');
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    }
  };

  const openEditUserModal = async (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.displayName || '');
    setEditBio(u.bio || '');
    setEditEmailNote(u.emailNote || '');
    setEditRole(u.role || (u.isAdmin ? 'admin' : u.isModerator ? 'moderator' : 'user'));
    setEditBadgeType(resolveVerifiedBadgeType(u) || '');
    setEditModerator(Boolean(u.isModerator || u.role === 'moderator'));
    setEditAdminBadge(Boolean(u.isAdmin || u.role === 'admin'));
    setEditPopular(Boolean(u.isPopular));
    setEditMonStatus(u.monetizationStatus || 'none');
    setEditWalletDelta('');
    setEditEarningsDelta('');
    setEditReason('');
    setEditPrivateInfo(null);
    try {
      const pSnap = await getDoc(doc(db, 'users', u.uid, 'private', 'info'));
      if (pSnap.exists()) {
        setEditPrivateInfo(pSnap.data() as UserPrivateInfo);
      }
    } catch {
      // Admin may still edit public profile fields even if private doc does not exist yet
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || savingUserEdit) return;
    setSavingUserEdit(true);
    try {
      const cleanName = editName.trim() || editingUser.displayName;
      await updateDoc(doc(db, 'users', editingUser.uid), {
        displayName: cleanName,
        nameLower: cleanName.toLowerCase(),
        bio: editBio.trim(),
        emailNote: editEmailNote.trim(),
        role: editRole,
        isVerified: Boolean(editBadgeType),
        badgeType: editBadgeType,
        verificationStatus: editBadgeType ? 'approved' : 'none',
        isModerator: editModerator || editRole === 'moderator',
        isAdmin: editAdminBadge || editRole === 'admin',
        isPopular: editPopular,
        monetizationStatus: editMonStatus,
        updatedAt: serverTimestamp(),
      });

      const walletDeltaNum = Number(editWalletDelta) || 0;
      const earningsDeltaNum = Number(editEarningsDelta) || 0;

      if (walletDeltaNum !== 0 || earningsDeltaNum !== 0) {
        const privRef = doc(db, 'users', editingUser.uid, 'private', 'info');
        const privSnap = await getDoc(privRef);
        const existingWallet = privSnap.exists() ? Number(privSnap.data().walletBalance || 0) : 0;
        const existingEarnings = privSnap.exists() ? Number(privSnap.data().earningsBalance || 0) : 0;
        const nextWallet = Math.max(0, existingWallet + walletDeltaNum);
        const nextEarnings = Math.max(0, existingEarnings + earningsDeltaNum);

        if (privSnap.exists()) {
          await updateDoc(privRef, {
            walletBalance: nextWallet,
            earningsBalance: nextEarnings,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(privRef, {
            uid: editingUser.uid,
            walletBalance: nextWallet,
            earningsBalance: nextEarnings,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (earningsDeltaNum !== 0) {
          await addDoc(collection(db, 'adminRevenue'), {
            sourceType: 'monetization_split',
            creatorId: editingUser.uid,
            totalAmount: Math.abs(earningsDeltaNum),
            creatorShare: earningsDeltaNum > 0 ? earningsDeltaNum : 0,
            platformShare: 0,
            reason: editReason.trim() || `Admin earnings adjustment (${earningsDeltaNum > 0 ? '+' : ''}${earningsDeltaNum})`,
            createdAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }

      onToast('success', `Updated account settings for ${cleanName}.`);
      setEditingUser(null);
    } catch {
      onToast('error', 'Failed to update user account.');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleFundDecision = async (req: FundRequest, status: 'approved' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'fundRequests', req.id), {
        status,
        adminNote: status === 'approved' ? 'Verified and credited to Ad Wallet.' : 'Payment could not be verified.',
        updatedAt: serverTimestamp(),
      });
      if (status === 'approved') {
        const privRef = doc(db, 'users', req.userId, 'private', 'info');
        const privSnap = await getDoc(privRef);
        if (privSnap.exists()) {
          await updateDoc(privRef, {
            walletBalance: increment(req.amount),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(privRef, {
            uid: req.userId,
            walletBalance: req.amount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      onToast(
        'success',
        status === 'approved'
          ? `Approved ৳${req.amount} top-up for ${req.userName}.`
          : `Rejected top-up request from ${req.userName}.`
      );
    } catch {
      onToast('error', 'Could not update fund request.');
    }
  };

  const handleApproveVerification = async (req: VerificationRequest) => {
    if (processingVerId) return;
    setProcessingVerId(req.id);
    try {
      await approveBadgeApplication(req, currentUser);
      const badgeKey: VerifiedBadgeType = req.badgeType || 'blue';
      onToast('success', `${ALL_BADGE_FULL_LABELS[badgeKey]} granted to ${req.targetName || req.userName}!`);
    } catch {
      onToast('error', 'Could not approve verification request.');
    } finally {
      setProcessingVerId(null);
    }
  };

  const handleConfirmRejectVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalReq || processingVerId) return;
    setProcessingVerId(rejectModalReq.id);
    try {
      await rejectBadgeApplication(rejectModalReq, rejectReasonText, currentUser);
      onToast('success', `Verification request from ${rejectModalReq.targetName || rejectModalReq.userName} rejected.`);
      setRejectModalReq(null);
      setRejectReasonText('');
    } catch {
      onToast('error', 'Could not reject verification request.');
    } finally {
      setProcessingVerId(null);
    }
  };

  const pendingFundsCount = fundRequests.filter((f) => f.status === 'pending').length;
  const pendingVerificationsCount = verifications.filter((v) => v.status === 'pending').length;
  const pendingMonAppsCount = monApps.filter((m) => m.status === 'pending').length;
  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;
  const pendingStrikesCount = copyrightStrikes.filter(
    (s) => s.status === 'pending' || s.status === 'appeal_pending'
  ).length;
  const totalPendingAlerts =
    pendingFundsCount +
    pendingVerificationsCount +
    pendingMonAppsCount +
    pendingReportsCount +
    pendingStrikesCount;

  const isBn = adminLang === 'bn';

  const menuGroups: {
    group: string;
    groupBn: string;
    items: {
      id: AdminModuleId;
      label: string;
      labelBn: string;
      icon: React.ReactNode;
      badge?: number;
    }[];
  }[] = [
    {
      group: 'Core',
      groupBn: 'মূল ড্যাশবোর্ড',
      items: [
        { id: 'overview', label: 'Dashboard', labelBn: 'ড্যাশবোর্ড', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'features', label: 'Feature Manager', labelBn: 'ফিচার ম্যানেজার', icon: <SlidersHorizontal className="w-4 h-4" /> },
        { id: 'menus', label: 'Menu Builder', labelBn: 'মেনু বিল্ডার', icon: <LayoutGrid className="w-4 h-4" /> },
      ],
    },
    {
      group: 'Users & Content',
      groupBn: 'ইউজার ও কন্টেন্ট',
      items: [
        { id: 'users', label: 'Users Management', labelBn: 'ইউজার ম্যানেজমেন্ট', icon: <Users className="w-4 h-4" /> },
        { id: 'verification', label: 'Verification Queue', labelBn: 'ভেরিফিকেশন কিউ', icon: <BadgeCheck className="w-4 h-4" />, badge: pendingVerificationsCount },
        { id: 'content', label: 'Content Moderation', labelBn: 'কন্টেন্ট মডারেশন', icon: <Shield className="w-4 h-4" /> },
        { id: 'reports', label: 'Reports & Support', labelBn: 'রিপোর্ট ও সাপোর্ট', icon: <Flag className="w-4 h-4" />, badge: pendingReportsCount },
      ],
    },
    {
      group: 'Community & Chat',
      groupBn: 'কমিউনিটি ও চ্যাট',
      items: [
        { id: 'communities', label: 'Groups & Pages', labelBn: 'গ্রুপ ও পেজ', icon: <UsersRound className="w-4 h-4" /> },
        { id: 'marketplace', label: 'Marketplace', labelBn: 'মার্কেটপ্লেস', icon: <ShoppingBag className="w-4 h-4" /> },
        { id: 'events', label: 'Events', labelBn: 'ইভেন্টস', icon: <Calendar className="w-4 h-4" /> },
        { id: 'messenger', label: 'Messenger Controls', labelBn: 'মেসেঞ্জার কন্ট্রোল', icon: <MessageCircle className="w-4 h-4" /> },
      ],
    },
    {
      group: 'Monetization & Ads',
      groupBn: 'মনিটাইজেশন ও অ্যাড',
      items: [
        { id: 'monetization', label: 'Monetization & Payouts', labelBn: 'মনিটাইজেশন ও পেআউট', icon: <Coins className="w-4 h-4" />, badge: pendingMonAppsCount },
        { id: 'ads', label: 'Ads Manager', labelBn: 'অ্যাডস ম্যানেজার', icon: <Megaphone className="w-4 h-4" />, badge: pendingFundsCount },
        { id: 'packages', label: 'Ad Packages', labelBn: 'অ্যাড প্যাকেজ', icon: <Package className="w-4 h-4" /> },
        { id: 'payments', label: 'Payment & Media', labelBn: 'পেমেন্ট ও মিডিয়া', icon: <CreditCard className="w-4 h-4" /> },
      ],
    },
    {
      group: 'Comms & System',
      groupBn: 'যোগাযোগ ও সিস্টেম',
      items: [
        { id: 'broadcast', label: 'Notifications & Broadcast', labelBn: 'ব্রডকাস্ট নোটিফিকেশন', icon: <Send className="w-4 h-4" /> },
        { id: 'announcement', label: 'Announcements & Banner', labelBn: 'ঘোষণা ও ব্যানার', icon: <Pin className="w-4 h-4" /> },
        { id: 'roles', label: 'Roles & Permissions', labelBn: 'রোল ও পারমিশন', icon: <Shield className="w-4 h-4" /> },
        { id: 'settings', label: 'Site Settings', labelBn: 'সাইট সেটিংস', icon: <SlidersHorizontal className="w-4 h-4" /> },
        { id: 'languages', label: 'Language Manager', labelBn: 'ভাষা ম্যানেজার', icon: <Globe className="w-4 h-4" /> },
        { id: 'storage', label: 'Storage & Media', labelBn: 'স্টোরেজ ও মিডিয়া', icon: <HardDrive className="w-4 h-4" /> },
      ],
    },
    {
      group: 'Trust, Access & Safety',
      groupBn: 'নিরাপত্তা ও অ্যাক্সেস',
      items: [
        { id: 'pageAccess', label: 'Page Access Control', labelBn: 'পেজ অ্যাক্সেস কন্ট্রোল', icon: <UserCog className="w-4 h-4" /> },
        { id: 'privacyControls', label: 'Privacy & Public Content', labelBn: 'প্রাইভেসি ও পাবলিক কন্টেন্ট', icon: <Lock className="w-4 h-4" /> },
        { id: 'accountsSecurity', label: 'Accounts Center & Security', labelBn: 'অ্যাকাউন্টস সেন্টার ও সিকিউরিটি', icon: <KeyRound className="w-4 h-4" /> },
        { id: 'copyrightStrikes', label: 'Copyright Strikes & Tools', labelBn: 'কপিরাইট স্ট্রাইক ও টুলস', icon: <Copyright className="w-4 h-4" />, badge: pendingStrikesCount },
      ],
    },
    {
      group: 'Security & Analytics',
      groupBn: 'সিকিউরিটি ও অ্যানালিটিক্স',
      items: [
        { id: 'security', label: 'Security Center', labelBn: 'সিকিউরিটি সেন্টার', icon: <ShieldAlert className="w-4 h-4" /> },
        { id: 'audit', label: 'Audit Log', labelBn: 'অডিট লগ', icon: <History className="w-4 h-4" /> },
        { id: 'analytics', label: 'Analytics', labelBn: 'অ্যানালিটিক্স', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
  ];

  const allMenuFlat = menuGroups.flatMap((g) => g.items);
  const activeMenuItem = allMenuFlat.find((m) => m.id === tab);
  const searchLower = adminSearch.trim().toLowerCase();

  const last7DayPosts = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const count = posts.filter((p) => {
        const ms = toMillis(p.createdAt);
        return ms > 0 && new Date(ms).toISOString().slice(0, 10) === dayKey;
      }).length;
      out.push({ label, value: count });
    }
    return out;
  }, [posts]);

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col lg:flex-row min-h-[80vh]">
      {/* Collapsible Sidebar */}
      <aside
        className={`border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40 transition-all shrink-0 ${
          sidebarCollapsed ? 'lg:w-[70px]' : 'lg:w-64'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-2 py-1.5 mb-2">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                <Shield className="w-4 h-4 text-[#0866FF] shrink-0" />
                <span className="truncate">{isBn ? 'অ্যাডমিন প্যানেল' : 'Admin Panel'}</span>
              </div>
              <div className="text-[11px] text-slate-500 truncate">{currentUser.displayName}</div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto lg:max-h-[calc(85vh-70px)] no-scrollbar">
          {menuGroups.map((grp) => {
            const visibleItems = grp.items.filter(
              (m) =>
                !searchLower ||
                m.label.toLowerCase().includes(searchLower) ||
                m.labelBn.toLowerCase().includes(searchLower) ||
                grp.group.toLowerCase().includes(searchLower)
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={grp.group} className="flex lg:flex-col gap-1 shrink-0">
                {!sidebarCollapsed && (
                  <div className="hidden lg:block px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {isBn ? grp.groupBn : grp.group}
                  </div>
                )}
                {visibleItems.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTab(m.id)}
                    title={isBn ? m.labelBn : m.label}
                    className={`flex items-center ${
                      sidebarCollapsed ? 'justify-center px-2.5' : 'justify-between px-3'
                    } gap-2 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === m.id
                        ? 'bg-[#0866FF] text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0">{m.icon}</span>
                      {!sidebarCollapsed && (
                        <span className="truncate">{isBn ? m.labelBn : m.label}</span>
                      )}
                    </span>
                    {!sidebarCollapsed && Boolean(m.badge && m.badge > 0) && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          tab === m.id ? 'bg-white text-[#0866FF]' : 'bg-rose-600 text-white'
                        }`}
                      >
                        {m.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Admin Chrome Bar */}
        <header className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-slate-900/80 sticky top-0 z-10 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="text-slate-400 font-semibold hidden sm:inline">
              {isBn ? 'অ্যাডমিন প্যানেল' : 'Admin'}
            </span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="font-bold text-slate-900 dark:text-white truncate">
              {isBn ? activeMenuItem?.labelBn : activeMenuItem?.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder={isBn ? 'মডিউল খুঁজুন...' : 'Jump to module...'}
                className="h-8 pl-8 pr-2.5 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => setAdminLang((l) => (l === 'en' ? 'bn' : 'en'))}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Switch admin language"
            >
              {adminLang === 'en' ? 'BN' : 'EN'}
            </button>

            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Toggle light/dark mode"
              >
                {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer relative"
                title="Pending admin alerts"
              >
                <Bell className="w-3.5 h-3.5" />
                {totalPendingAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {totalPendingAlerts}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2 z-30 text-xs space-y-1">
                  <div className="px-2 py-1 font-bold text-slate-500 uppercase text-[10px]">
                    Pending Queues
                  </div>
                  <button
                    type="button"
                    onClick={() => { setTab('verification'); setNotifOpen(false); }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>Verification requests</span>
                    <span className="font-bold text-[#0866FF]">{pendingVerificationsCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('monetization'); setNotifOpen(false); }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>Monetization applications</span>
                    <span className="font-bold text-amber-600">{pendingMonAppsCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('ads'); setNotifOpen(false); }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>Fund top-up requests</span>
                    <span className="font-bold text-emerald-600">{pendingFundsCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('reports'); setNotifOpen(false); }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>Open reports</span>
                    <span className="font-bold text-rose-600">{pendingReportsCount}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Module Content */}
        <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
        {tab === 'overview' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">
                  {isBn ? 'প্ল্যাটফর্ম ওভারভিউ ও রেভিনিউ লেজার' : 'Platform Overview & Dashboard'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isBn
                    ? 'লাইভ ফিচার ফ্ল্যাগ, ইউজার গ্রোথ ও সাম্প্রতিক অ্যাক্টিভিটি'
                    : 'Live platform metrics, feature flags, and recent admin activity'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('features')}
                className="px-3.5 py-2 rounded-xl bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {isBn ? 'ফিচার ম্যানেজার খুলুন' : 'Open Feature Manager'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatCard label={isBn ? 'মোট ইউজার' : 'Total Users'} value={allUsers.length} icon={<Users className="w-4 h-4" />} tone="blue" />
              <StatCard label={isBn ? 'অনলাইন ইউজার' : 'Online Now'} value={allUsers.filter((u) => u.isOnline).length} icon={<Activity className="w-4 h-4" />} tone="emerald" />
              <StatCard label={isBn ? 'মোট পোস্ট' : 'Posts'} value={posts.length} icon={<LayoutGrid className="w-4 h-4" />} tone="indigo" />
              <StatCard label={isBn ? 'মোট শর্টস' : 'Shorts / Reels'} value={shorts.length} icon={<Eye className="w-4 h-4" />} tone="amber" />
              <StatCard label={isBn ? 'পেজ ও গ্রুপ' : 'Pages & Groups'} value={pages.length + groups.length} icon={<UsersRound className="w-4 h-4" />} tone="blue" />
              <StatCard label={isBn ? 'সক্রিয় ফিচার' : 'Live Features'} value={features.filter((f) => f.status === 'enabled').length} hint={`of ${features.length} configured`} icon={<SlidersHorizontal className="w-4 h-4" />} tone="emerald" />
              <StatCard label={isBn ? 'সক্রিয় অ্যাড' : 'Active Ads'} value={allAds.filter((a) => a.status === 'approved').length} hint={`${allAds.filter((a) => a.status === 'pending').length} pending`} icon={<Megaphone className="w-4 h-4" />} tone="amber" />
              <StatCard label={isBn ? 'প্ল্যাটফর্ম আয় (৳)' : 'Platform Revenue (৳)'} value={`৳${totalPlatformShare.toFixed(2)}`} icon={<Wallet className="w-4 h-4" />} tone="rose" />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <SimpleBarChart title="New Posts (Last 7 Days)" data={last7DayPosts} color="bg-[#0866FF]" />
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold">Recent Admin Activity</h3>
                  <button
                    type="button"
                    onClick={() => setTab('audit')}
                    className="text-[11px] font-semibold text-[#0866FF] hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                {adminAuditLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">No admin actions recorded yet.</p>
                ) : (
                  adminAuditLogs.slice(0, 6).map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <div className="min-w-0 truncate">
                        <span className="font-bold">{a.actorName}</span>{' '}
                        <span className="text-[#0866FF] font-semibold">{a.action}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatRelativeTime(a.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
              <h3 className="text-sm font-bold">{isBn ? 'সাম্প্রতিক রেভিনিউ এন্ট্রি' : 'Recent Revenue Ledger'}</h3>
              {revenueLedger.length === 0 ? (
                <p className="text-xs text-slate-500">No revenue records yet.</p>
              ) : (
                revenueLedger.slice(0, 12).map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span>{r.sourceType}</span>
                    <span className="font-mono-num">
                      Total: ৳{r.totalAmount} | Creator: ৳{r.creatorShare} | Platform: ৳{r.platformShare}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'announcement' && (
          <div className="space-y-6">
            <BannerAnnouncementModule
              banner={siteBanner}
              currentUser={currentUser}
              onToast={onToast}
            />
            <form onSubmit={postAnnouncement} className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold">ফিডের শীর্ষে ঘোষণা (Pinned Feed Post) দিন</h2>
              <textarea
                value={announceText}
                onChange={(e) => setAnnounceText(e.target.value)}
                rows={3}
                required
                placeholder="সকল ব্যবহারকারীর জন্য গুরুত্বপূর্ণ ঘোষণা লিখুন..."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <button type="submit" className="px-5 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer">
                ঘোষণা প্রকাশ করুন
              </button>
            </form>
          </div>
        )}

        {tab === 'users' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Users Management ({allUsers.length})</h2>
              <button
                type="button"
                onClick={() =>
                  exportToCsv(
                    'esomaz-users.csv',
                    allUsers.map((u) => ({
                      uid: u.uid,
                      displayName: u.displayName,
                      username: u.username || '',
                      role: u.role || 'user',
                      verified: Boolean(u.isVerified),
                      badgeType: u.badgeType || '',
                      followers: u.followersCount || 0,
                      monetization: u.monetizationStatus || 'none',
                      banned: Boolean(u.isBanned),
                    }))
                  )
                }
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Search users by name, username, or city..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <div className="space-y-2">
              {allUsers
                .filter(
                  (u) =>
                    u.displayName.toLowerCase().includes(userQuery.toLowerCase()) ||
                    (u.username || '').toLowerCase().includes(userQuery.toLowerCase())
                )
                .map((u) => (
                  <div
                    key={u.uid}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar
                        src={u.photoURL}
                        name={u.displayName}
                        size={40}
                        isOnline={u.isOnline}
                        lastSeen={u.lastSeen}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold flex flex-wrap items-center gap-1.5">
                          <span className="truncate">{u.displayName}</span>
                          <UserBadges user={u} size={13} />
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                          <span>{u.isBanned ? 'Banned' : 'Active'}</span>
                          <span>·</span>
                          <span>{formatLastSeen(u.lastSeen, u.isOnline, 'en')}</span>
                          <span>·</span>
                          <span>Monetization: <strong>{u.monetizationStatus || 'none'}</strong></span>
                          <span>·</span>
                          <span>Followers: {u.followersCount || 0}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openEditUserModal(u)}
                        className="px-3 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit Account
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDoc(doc(db, 'users', u.uid), {
                            isBanned: !u.isBanned,
                            updatedAt: serverTimestamp(),
                          })
                        }
                        className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                      >
                        {u.isBanned ? 'Unban' : 'Ban'}
                      </button>
                      {u.uid !== currentUser.uid && (
                        confirmDeleteUserUid === u.uid ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => void handleCascadeDeleteUser(u)}
                              className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                            >
                              {deletingUserUid === u.uid ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserUid(null)}
                              className="px-2 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserUid(u.uid)}
                            title="Delete user and content"
                            className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {tab === 'content' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold">পোস্ট, শর্টস, পেজ ও গ্রুপ মডারেশন</h2>
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-500">পোস্টসমূহ ({posts.length})</div>
              {posts.slice(0, 20).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span className="truncate flex-1">
                    <strong>{p.authorName}:</strong> {p.text || p.mediaType}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeletePostAdmin(p)}
                    className="px-2.5 py-1 rounded-full bg-rose-600 text-white"
                  >
                    ডিলিট
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-500">শর্টস ({shorts.length}), পেজ ({pages.length}), গ্রুপ ({groups.length})</div>
              {shorts.map((s) => (
                <div key={s.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span>Short: {s.title || s.authorName}</span>
                  <button type="button" onClick={() => void handleDeleteShortAdmin(s)} className="text-rose-600 font-bold">
                    ডিলিট
                  </button>
                </div>
              ))}
              {pages.map((pg) => (
                <div key={pg.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span>Page: {pg.name}</span>
                  <button type="button" onClick={() => void handleDeletePageAdmin(pg)} className="text-rose-600 font-bold">
                    ডিলিট
                  </button>
                </div>
              ))}
              {groups.map((g) => (
                <div key={g.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span>Group: {g.name}</span>
                  <button type="button" onClick={() => void handleDeleteGroupAdmin(g)} className="text-rose-600 font-bold">
                    ডিলিট
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'marketplace' && (
          <div className="space-y-2.5">
            <h2 className="text-base font-bold">মার্কেটপ্লেস কন্ট্রোল ({marketplaceItems.length})</h2>
            {marketplaceItems.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="font-bold">{m.title} — ৳ {m.price}</div>
                  <div className="text-slate-500">{m.sellerName} · {m.location} · {m.status}</div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateDoc(doc(db, 'marketplace', m.id), { isFeatured: !m.isFeatured, updatedAt: serverTimestamp() })}
                    className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-semibold"
                  >
                    {m.isFeatured ? 'আনফিচার' : 'ফিচার করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMarketplaceAdmin(m)}
                    className="px-3 py-1 rounded-full bg-rose-600 text-white font-semibold"
                  >
                    ডিলিট
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'ads' && (
          <div className="space-y-6">
            {/* Wallet Fund Top-Up Requests Queue */}
            <div className="space-y-3 p-4 rounded-xl bg-[#0866FF]/5 border border-[#0866FF]/20">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#0866FF]" />
                <span>Ad Wallet Fund Requests ({fundRequests.length})</span>
              </h2>
              {fundRequests.length === 0 ? (
                <p className="text-xs text-slate-500">No wallet fund top-up requests yet.</p>
              ) : (
                <div className="space-y-2">
                  {fundRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <div>
                        <div className="font-bold font-mono-num text-sm">
                          {req.userName} — ৳ {req.amount} ({req.paymentMethod.toUpperCase()})
                        </div>
                        <div className="text-slate-500">
                          Sender: {req.senderNumber} · TrxID: <strong>{req.trxId}</strong> · Status: <strong>{req.status}</strong>
                        </div>
                      </div>
                      {req.status === 'pending' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleFundDecision(req, 'approved')}
                            className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            Approve & Credit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFundDecision(req, 'rejected')}
                            className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="text-base font-bold">Ad Campaigns & Payment Verification</h2>
              {allAds.length === 0 ? (
                <p className="text-xs text-slate-500">No ad campaigns submitted yet.</p>
              ) : (
                allAds.map((ad) => {
                  const payment = adPayments.find((p) => p.adId === ad.id);
                  return (
                    <div key={ad.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold">{ad.title}</span>
                        <span className="font-bold uppercase text-[#0866FF]">{ad.status}</span>
                      </div>
                      <div className="text-slate-500">
                        বিজ্ঞাপনদাতা: {ad.advertiserName} · বাজেট: ৳{ad.budget} ({ad.durationDays} দিন) · {ad.paymentMethod.toUpperCase()}
                      </div>
                      {payment && (
                        <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono-num">
                          সেন্ডার: {payment.senderNumber} · TrxID: <strong>{payment.trxId}</strong>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleAdDecision(ad, 'approved')}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-bold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> অনুমোদন
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdDecision(ad, 'rejected')}
                          className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-bold flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> বাতিল
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Rate & Fallback Ad Network Settings */}
            <form
              onSubmit={saveAdRatesAndNetworks}
              className="space-y-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
            >
              <div>
                <h3 className="text-sm font-bold">
                  Rate & Network Settings (ভিউ পেআউট রেট ও ফলব্যাক অ্যাড নেটওয়ার্ক)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  সক্রিয় ইউজার অ্যাড না থাকলে অটোমেটিক অ্যাডস্টেরা (Adsterra), Start.io বা কাস্টম নেটওয়ার্ক চলবে এবং নিচের রেট অনুযায়ী ক্রিয়েটর আয় হিসাব হবে।
                </p>
              </div>

              {/* View Payout Rates (settings/adRevenueConfig) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    পোস্ট অ্যাড রেট / ভিউ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.01"
                    value={ratePost}
                    onChange={(e) => setRatePost(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    ভিডিও অ্যাড রেট / ভিউ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.01"
                    value={rateVideo}
                    onChange={(e) => setRateVideo(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    শর্টস অ্যাড রেট / ভিউ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.01"
                    value={rateShort}
                    onChange={(e) => setRateShort(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    ডিডুপ্লিকেশন উইন্ডো (ms)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={minUniqueWatchMs}
                    onChange={(e) => setMinUniqueWatchMs(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              {/* Active Fallback Network Selector (settings/adNetworks) */}
              <div>
                <label className="block text-xs font-bold mb-1.5">
                  সক্রিয় ফলব্যাক অ্যাড নেটওয়ার্ক (Active Fallback Network)
                </label>
                <select
                  value={netForm.activeFallbackNetwork}
                  onChange={(e) =>
                    setNetForm((prev) => ({
                      ...prev,
                      activeFallbackNetwork: e.target.value as FallbackAdNetworkType,
                    }))
                  }
                  className="w-full sm:w-72 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="none">কোনটিই নয় (বন্ধ রাখুন)</option>
                  <option value="adsterra">Adsterra (ব্যানার / নেটিভ / ডিরেক্ট লিঙ্ক)</option>
                  <option value="startio">Start.io (ট্যাগ / ব্যানার)</option>
                  <option value="custom">Custom Network (স্ক্রিপ্ট / জোন আইডি / ব্যানার)</option>
                </select>
              </div>

              {/* Adsterra Config */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">Adsterra কনফিগারেশন</span>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={netForm.adsterra.enabled}
                      onChange={(e) =>
                        setNetForm((prev) => ({
                          ...prev,
                          adsterra: { ...prev.adsterra, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>সক্রিয়</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={netForm.adsterra.placementType}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        adsterra: {
                          ...prev.adsterra,
                          placementType: e.target.value as 'banner' | 'native' | 'direct_link',
                        },
                      }))
                    }
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="banner">Banner / Iframe</option>
                    <option value="native">Native Banner</option>
                    <option value="direct_link">Direct Link / Card</option>
                  </select>
                  <input
                    type="url"
                    value={netForm.adsterra.iframeSrc}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        adsterra: { ...prev.adsterra, iframeSrc: e.target.value },
                      }))
                    }
                    placeholder="Iframe URL (ঐচ্ছিক)"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={netForm.adsterra.title}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        adsterra: { ...prev.adsterra, title: e.target.value },
                      }))
                    }
                    placeholder="ফলব্যাক কার্ড শিরোনাম"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.adsterra.clickUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        adsterra: { ...prev.adsterra, clickUrl: e.target.value },
                      }))
                    }
                    placeholder="Direct Link / Click URL (https://...)"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.adsterra.bannerImageUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        adsterra: { ...prev.adsterra, bannerImageUrl: e.target.value },
                      }))
                    }
                    placeholder="ব্যানার ছবি URL (ঐচ্ছিক)"
                    className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    value={netForm.adsterra.scriptTag}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        adsterra: { ...prev.adsterra, scriptTag: e.target.value },
                      }))
                    }
                    placeholder="Adsterra Script / Native HTML কোড (স্যান্ডবক্সড আইফ্রেমে চলবে)"
                    className="sm:col-span-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px]"
                  />
                </div>
              </div>

              {/* Start.io Config */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">Start.io কনফিগারেশন</span>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={netForm.startio.enabled}
                      onChange={(e) =>
                        setNetForm((prev) => ({
                          ...prev,
                          startio: { ...prev.startio, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>সক্রিয়</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={netForm.startio.appId}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startio: { ...prev.startio, appId: e.target.value },
                      }))
                    }
                    placeholder="Start.io App ID"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={netForm.startio.placementTag}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startio: { ...prev.startio, placementTag: e.target.value },
                      }))
                    }
                    placeholder="Placement / Tag ID"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={netForm.startio.title}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startio: { ...prev.startio, title: e.target.value },
                      }))
                    }
                    placeholder="ফলব্যাক কার্ড শিরোনাম"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.startio.clickUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startio: { ...prev.startio, clickUrl: e.target.value },
                      }))
                    }
                    placeholder="Click URL (https://...)"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.startio.bannerImageUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startio: { ...prev.startio, bannerImageUrl: e.target.value },
                      }))
                    }
                    placeholder="ফলব্যাক ব্যানার ছবি URL (ঐচ্ছিক)"
                    className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    value={netForm.startio.scriptCode}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startio: { ...prev.startio, scriptCode: e.target.value },
                      }))
                    }
                    placeholder="Start.io HTML/JS ট্যাগ কোড"
                    className="sm:col-span-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px]"
                  />
                </div>
              </div>

              {/* Start.io Video Ads Config (Shorts & Video Player) */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0866FF]/30 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm text-[#0866FF]">
                      Start.io Video Ads (ভিডিও ও শর্টস প্লেয়ার)
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      ইউজার পেইড ভিডিও অ্যাড না থাকলে ভিডিও প্লেয়ার ও শর্টসের মাঝে এই ভিডিও অ্যাড চলবে (ব্যর্থ হলে Adsterra/Custom fallback)।
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={netForm.startioVideoEnabled}
                      onChange={(e) =>
                        setNetForm((prev) => ({
                          ...prev,
                          startioVideoEnabled: e.target.checked,
                        }))
                      }
                    />
                    <span>ভিডিও অ্যাড সক্রিয়</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={netForm.startioAppId}
                    onChange={(e) =>
                      setNetForm((prev) => ({ ...prev, startioAppId: e.target.value }))
                    }
                    placeholder="Start.io App ID / Account ID"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={netForm.startioPlacementId}
                    onChange={(e) =>
                      setNetForm((prev) => ({ ...prev, startioPlacementId: e.target.value }))
                    }
                    placeholder="Start.io Placement ID / Ad Unit ID"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-500">
                      Video Ad Frequency (প্রতি N শর্টস পরপর)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={netForm.videoAdFrequency}
                      onChange={(e) =>
                        setNetForm((prev) => ({
                          ...prev,
                          videoAdFrequency: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-500">
                      Skip After Seconds (স্কিপ বাটন সময় - সেকেন্ড)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={netForm.skipAfterSeconds}
                      onChange={(e) =>
                        setNetForm((prev) => ({
                          ...prev,
                          skipAfterSeconds: Math.max(1, Number(e.target.value) || 5),
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <input
                    type="url"
                    value={netForm.startioVideoTagUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({ ...prev, startioVideoTagUrl: e.target.value }))
                    }
                    placeholder="Start.io Video Tag / VAST XML / MP4 URL (ঐচ্ছিক)"
                    className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={netForm.startioVideoTitle || ''}
                    onChange={(e) =>
                      setNetForm((prev) => ({ ...prev, startioVideoTitle: e.target.value }))
                    }
                    placeholder="ভিডিও অ্যাড শিরোনাম (ঐচ্ছিক)"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.startioVideoClickUrl || ''}
                    onChange={(e) =>
                      setNetForm((prev) => ({ ...prev, startioVideoClickUrl: e.target.value }))
                    }
                    placeholder="Click / Landing URL (https://...)"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.startioVideoFallbackMediaUrl || ''}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        startioVideoFallbackMediaUrl: e.target.value,
                      }))
                    }
                    placeholder="ফলব্যাক ভিডিও (.mp4) বা ব্যানার ছবি URL (AdBlock/CORS fallback)"
                    className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    value={netForm.startioEmbedHtml}
                    onChange={(e) =>
                      setNetForm((prev) => ({ ...prev, startioEmbedHtml: e.target.value }))
                    }
                    placeholder="Start.io Embed HTML / WebView Script Snippet (ঐচ্ছিক)"
                    className="sm:col-span-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px]"
                  />
                </div>
              </div>

              {/* Custom Network Config */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">Custom Ad Network কনফিগারেশন</span>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={netForm.custom.enabled}
                      onChange={(e) =>
                        setNetForm((prev) => ({
                          ...prev,
                          custom: { ...prev.custom, enabled: e.target.checked },
                        }))
                      }
                    />
                    <span>সক্রিয়</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={netForm.custom.zoneId}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        custom: { ...prev.custom, zoneId: e.target.value },
                      }))
                    }
                    placeholder="Zone / Slot ID"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    value={netForm.custom.title}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        custom: { ...prev.custom, title: e.target.value },
                      }))
                    }
                    placeholder="কাস্টম অ্যাড শিরোনাম"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.custom.bannerImageUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        custom: { ...prev.custom, bannerImageUrl: e.target.value },
                      }))
                    }
                    placeholder="কাস্টম ব্যানার ছবি URL"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    value={netForm.custom.clickUrl}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        custom: { ...prev.custom, clickUrl: e.target.value },
                      }))
                    }
                    placeholder="কাস্টম Click URL (https://...)"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    value={netForm.custom.htmlScript}
                    onChange={(e) =>
                      setNetForm((prev) => ({
                        ...prev,
                        custom: { ...prev.custom, htmlScript: e.target.value },
                      }))
                    }
                    placeholder="কাস্টম HTML/JS স্ক্রিপ্ট ট্যাগ"
                    className="sm:col-span-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-[11px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingRateNet}
                className="px-6 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {savingRateNet ? 'সেভ হচ্ছে...' : 'রেট ও অ্যাড নেটওয়ার্ক সেভ করুন'}
              </button>
            </form>
          </div>
        )}

        {tab === 'packages' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">অ্যাড প্রাইস ও প্যাকেজ লিস্ট</h2>
              {adPackages.length === 0 && (
                <button
                  type="button"
                  onClick={seedStarterPackages}
                  className="px-3.5 py-1.5 rounded-full bg-[#0866FF]/10 text-[#0866FF] text-xs font-bold"
                >
                  ডিফল্ট ৩টি প্যাকেজ যোগ করুন
                </button>
              )}
            </div>

            <form onSubmit={handleCreatePackage} className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <input
                type="text"
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                placeholder="প্যাকেজের নাম (যেমন: স্টার্টার বুস্ট)"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                type="number"
                min={1}
                value={pkgPrice}
                onChange={(e) => setPkgPrice(e.target.value)}
                placeholder="মূল্য (BDT ৳)"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                type="number"
                min={1}
                value={pkgDays}
                onChange={(e) => setPkgDays(e.target.value)}
                placeholder="মেয়াদ (দিন)"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                type="text"
                value={pkgReach}
                onChange={(e) => setPkgReach(e.target.value)}
                placeholder="আনুমানিক রিচ (যেমন: ৫,০০০+ রিচ)"
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                type="text"
                value={pkgFeatures}
                onChange={(e) => setPkgFeatures(e.target.value)}
                placeholder="সুবিধাসমূহ (কমা দিয়ে লিখুন)"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <button type="submit" className="sm:col-span-2 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center justify-center gap-1">
                <Plus className="w-4 h-4" /> নতুন প্যাকেজ সেভ করুন
              </button>
            </form>

            <div className="space-y-2">
              {adPackages.map((p) => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <div className="font-bold">{p.name} — ৳ {p.price} ({p.durationDays} দিন)</div>
                    <div className="text-slate-500">{p.estimatedReach}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateDoc(doc(db, 'adPackages', p.id), { isActive: !p.isActive, updatedAt: serverTimestamp() })}
                      className={`px-3 py-1 rounded-full font-semibold ${p.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}`}
                    >
                      {p.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'adPackages', p.id))}
                      className="text-rose-600 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'payments' && (
          <div className="space-y-6">
            <form onSubmit={savePaymentSettings} className="space-y-3">
              <h2 className="text-base font-bold">পেমেন্ট গেটওয়ে নম্বর সেট করুন</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={bkashNum}
                  onChange={(e) => setBkashNum(e.target.value)}
                  placeholder="bKash (বিকাশ) নম্বর"
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={nagadNum}
                  onChange={(e) => setNagadNum(e.target.value)}
                  placeholder="Nagad (নগদ) নম্বর"
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={rocketNum}
                  onChange={(e) => setRocketNum(e.target.value)}
                  placeholder="Rocket (রকেট) নম্বর"
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={upayNum}
                  onChange={(e) => setUpayNum(e.target.value)}
                  placeholder="Upay (উপায়) নম্বর"
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <input
                type="text"
                value={bankDetails}
                onChange={(e) => setBankDetails(e.target.value)}
                placeholder="Bank / Card / SSLCommerz তথ্য"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <textarea
                value={payInstructions}
                onChange={(e) => setPayInstructions(e.target.value)}
                rows={2}
                placeholder="ব্যবহারকারীদের জন্য পেমেন্ট নির্দেশনা (যেমন: Send Money করে TrxID দিন)..."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <button type="submit" className="px-6 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold">
                পেমেন্ট সেটিংস সেভ করুন
              </button>
            </form>

            <form
              onSubmit={saveMediaSettings}
              className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
            >
              <div>
                <h3 className="text-sm font-bold">মিডিয়া আপলোড ফলব্যাক (Cloudinary — ঐচ্ছিক)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Firebase Storage বাকেট সক্রিয় না থাকলে ছবি অটো-কম্প্রেস হয়ে সেভ হয়। বড় ভিডিও (Shorts/Post Video) আপলোডের জন্য ফ্রি Cloudinary Cloud Name ও Unsigned Upload Preset যোগ করতে পারেন।
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={cloudinaryCloudName}
                  onChange={(e) => setCloudinaryCloudName(e.target.value)}
                  placeholder="Cloudinary Cloud Name"
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <input
                  type="text"
                  value={cloudinaryUploadPreset}
                  onChange={(e) => setCloudinaryUploadPreset(e.target.value)}
                  placeholder="Unsigned Upload Preset"
                  className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <button type="submit" className="px-5 h-9 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold">
                মিডিয়া সেটিংস সেভ করুন
              </button>
            </form>
          </div>
        )}

        {tab === 'monetization' && (
          <div className="space-y-5">
            {/* Per-View Monetization Rate Config (Quick Access) */}
            <form onSubmit={saveAdRatesAndNetworks} className="space-y-3 p-4 rounded-xl bg-[#0866FF]/5 border border-[#0866FF]/20">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Per-View Monetization Rates (BDT ৳)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Post View Rate (৳)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={ratePost}
                    onChange={(e) => setRatePost(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Video View Rate (৳)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={rateVideo}
                    onChange={(e) => setRateVideo(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Short View Rate (৳)</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    value={rateShort}
                    onChange={(e) => setRateShort(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Dedup Window (ms)</label>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    value={minUniqueWatchMs}
                    onChange={(e) => setMinUniqueWatchMs(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingRateNet}
                className="px-4 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingRateNet ? 'Saving...' : 'Save Per-View Rates'}
              </button>
            </form>

            {/* Eligibility Targets */}
            <form onSubmit={saveMonetizationConfig} className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <h3 className="text-sm font-bold">Monetization Eligibility Targets</h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Required Followers</label>
                  <input
                    type="number"
                    min={1}
                    value={reqFollowers}
                    onChange={(e) => setReqFollowers(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Required Views</label>
                  <input
                    type="number"
                    min={1}
                    value={reqViews}
                    onChange={(e) => setReqViews(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Required Posts</label>
                  <input
                    type="number"
                    min={1}
                    value={reqPosts}
                    onChange={(e) => setReqPosts(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
              <button type="submit" className="px-4 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer">
                Save Targets
              </button>
            </form>

            {/* Monetization Applications Queue with Inspect Account */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Monetization Applications ({monApps.length})</h3>
              {monApps.length === 0 ? (
                <p className="text-xs text-slate-500">No monetization applications yet.</p>
              ) : (
                monApps.map((app) => (
                  <div key={app.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                    <div>
                      <div className="font-bold text-sm">
                        {app.targetName || app.userName} ({app.targetType})
                      </div>
                      <div className="text-slate-500">
                        Followers: {app.followersCount || 0} · Views: {app.viewsCount || 0} · Posts: {app.postsCount || 0} · Status: <strong>{app.status}</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectingApp(app)}
                        className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Inspect Account
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMonetizationDecision(app, 'approved')}
                        className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMonetizationDecision(app, 'rejected')}
                        className="px-3 py-1.5 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Fund Top-Up Requests Queue (also accessible here for convenience) */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-[#0866FF]" />
                <span>Ad Wallet Fund Requests ({fundRequests.length})</span>
              </h3>
              {fundRequests.length === 0 ? (
                <p className="text-xs text-slate-500">No wallet fund top-up requests.</p>
              ) : (
                fundRequests.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                    <div>
                      <div className="font-bold font-mono-num">
                        {req.userName} — ৳ {req.amount} ({req.paymentMethod.toUpperCase()})
                      </div>
                      <div className="text-slate-500">
                        Sender: {req.senderNumber} · TrxID: <strong>{req.trxId}</strong> · Status: <strong>{req.status}</strong>
                      </div>
                    </div>
                    {req.status === 'pending' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleFundDecision(req, 'approved')}
                          className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          Approve & Credit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleFundDecision(req, 'rejected')}
                          className="px-3 py-1.5 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Withdrawals */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold">Creator Withdrawal Requests ({withdrawals.length})</h3>
              {withdrawals.map((w) => (
                <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <div className="font-bold">{w.userName} — ৳ {w.amount}</div>
                    <div className="text-slate-500">{w.method.toUpperCase()} · {w.accountNumber} · {w.status}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateDoc(doc(db, 'withdrawalRequests', w.id), { status: 'paid', updatedAt: serverTimestamp() })}
                      className="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Mark Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDoc(doc(db, 'withdrawalRequests', w.id), { status: 'rejected', updatedAt: serverTimestamp() })}
                      className="px-3 py-1 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'verification' && (() => {
          const normalized = verifications.map((v) => ({
            ...v,
            resolvedType: (v.badgeType || 'blue') as VerifiedBadgeType,
          }));
          const filtered = normalized.filter((v) => {
            if (verFilterType !== 'all' && v.resolvedType !== verFilterType) return false;
            if (verFilterStatus !== 'all' && v.status !== verFilterStatus) return false;
            return true;
          });
          const countByType = (t: VerifiedBadgeType) =>
            normalized.filter((v) => v.resolvedType === t).length;
          const countByStatus = (s: 'pending' | 'approved' | 'rejected') =>
            normalized.filter((v) => v.status === s).length;

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Verification Requests ({filtered.length} / {verifications.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Review category-specific badge applications, inspect channel links, and approve or reject.
                  </p>
                </div>
              </div>

              {/* Filters: Badge Type & Status */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                    Badge:
                  </span>
                  <button
                    type="button"
                    onClick={() => setVerFilterType('all')}
                    className={`px-3 py-1 rounded-full font-semibold cursor-pointer ${
                      verFilterType === 'all'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    All ({verifications.length})
                  </button>
                  {(['creator', 'short_creator', 'gaming', 'blue'] as VerifiedBadgeType[]).map((bt) => (
                    <button
                      key={bt}
                      type="button"
                      onClick={() => setVerFilterType(bt)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold cursor-pointer border ${
                        verFilterType === bt
                          ? getBadgePillClass(bt) + ' ring-1 ring-current'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <CategoryVerifiedBadge badgeType={bt} size={13} />
                      <span>{ALL_BADGE_LABELS[bt]}</span>
                      <span className="opacity-70 font-mono-num">({countByType(bt)})</span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                    Status:
                  </span>
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setVerFilterStatus(st)}
                      className={`px-3 py-1 rounded-full font-semibold capitalize cursor-pointer border ${
                        verFilterStatus === st
                          ? 'bg-[#0866FF] text-white border-[#0866FF]'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {st} ({st === 'all' ? verifications.length : countByStatus(st)})
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  No verification requests match your current filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filtered.map((v) => {
                    const applicant = allUsers.find((u) => u.uid === v.userId);
                    const hasLegacyId =
                      v.documentNumber && v.documentNumber !== 'N/A' && v.fullName;
                    const isBusy = processingVerId === v.id;

                    return (
                      <div
                        key={v.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar src={applicant?.photoURL} name={v.userName} size={42} />
                            <div className="min-w-0">
                              <div className="font-bold text-sm flex flex-wrap items-center gap-1.5">
                                <span className="truncate">{v.targetName || v.userName}</span>
                                {applicant && <UserBadges user={applicant} size={13} />}
                                <span className="text-[11px] font-normal text-slate-500 capitalize">
                                  ({v.targetType})
                                </span>
                              </div>
                              <div className="text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span>Account: {v.userName}</span>
                                <span>·</span>
                                <span className="font-mono-num">
                                  On-platform followers: {applicant?.followersCount || 0}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] ${getBadgePillClass(
                                v.resolvedType
                              )}`}
                            >
                              <CategoryVerifiedBadge badgeType={v.resolvedType} size={13} />
                              {ALL_BADGE_FULL_LABELS[v.resolvedType]}
                            </span>
                            <span
                              className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] tracking-wide ${
                                v.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  : v.status === 'rejected'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              }`}
                            >
                              {v.status}
                            </span>
                          </div>
                        </div>

                        {/* Application Details Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                          <div>
                            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                              Channel / Page Link
                            </div>
                            {v.channelLink ? (
                              <a
                                href={v.channelLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#0866FF] font-semibold hover:underline break-all mt-0.5"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                <span>{v.channelLink}</span>
                              </a>
                            ) : (
                              <span className="text-slate-400">Not provided</span>
                            )}
                          </div>
                          <div>
                            <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                              Submitted Follower Count
                            </div>
                            <div className="font-bold font-mono-num mt-0.5">
                              {v.followerCount || String(applicant?.followersCount || 0)}
                            </div>
                          </div>
                          {v.proofDetails && (
                            <div className="md:col-span-2">
                              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                                Proof of Authenticity
                              </div>
                              <div className="text-slate-700 dark:text-slate-200 mt-0.5">
                                {v.proofDetails}
                              </div>
                            </div>
                          )}
                          {v.reason && (
                            <div className="md:col-span-2">
                              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                                Reason / Bio for Applying
                              </div>
                              <div className="text-slate-700 dark:text-slate-200 mt-0.5 whitespace-pre-wrap">
                                {v.reason}
                              </div>
                            </div>
                          )}
                        </div>

                        {hasLegacyId && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-lg border border-slate-200/70 dark:border-slate-700/70 text-[11px]">
                            <div>
                              <span className="text-slate-500">ID Type:</span>{' '}
                              <strong>{(v.idType || 'nid').toUpperCase()}</strong>
                            </div>
                            <div>
                              <span className="text-slate-500">Full Name:</span>{' '}
                              <strong>{v.fullName}</strong>
                            </div>
                            <div>
                              <span className="text-slate-500">Document #:</span>{' '}
                              <strong className="font-mono-num">{v.documentNumber}</strong>
                            </div>
                          </div>
                        )}

                        {v.documentImageURL && (
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setPreviewDocImage(v.documentImageURL || null)}
                              className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                            >
                              <img
                                src={v.documentImageURL}
                                alt="Verification Proof"
                                referrerPolicy="no-referrer"
                                className="w-40 h-24 object-cover group-hover:scale-105 transition-transform"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewDocImage(v.documentImageURL || null)}
                              className="text-[#0866FF] font-semibold hover:underline cursor-pointer"
                            >
                              Preview Full Proof / Document Image
                            </button>
                          </div>
                        )}

                        {v.status === 'rejected' && v.rejectionReason && (
                          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-[11px]">
                            <strong>Rejection reason:</strong> {v.rejectionReason}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {v.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveVerification(v)}
                              className="px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve {ALL_BADGE_LABELS[v.resolvedType]} Badge</span>
                            </button>
                          )}
                          {v.status === 'pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectModalReq(v);
                                setRejectReasonText(v.rejectionReason || '');
                              }}
                              className="px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          )}
                          {applicant && (
                            <button
                              type="button"
                              onClick={() => void openEditUserModal(applicant)}
                              className="px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              Manage User Badges
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {tab === 'reports' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-bold">রিপোর্ট কিউ ({reports.length})</h3>
              {reports.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-2">
                  <div>
                    <div className="font-bold">{r.targetType} ({r.targetId}) — {r.status}</div>
                    <div className="text-slate-500">রিপোর্টার: {r.reporterName} · কারণ: {r.reason}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => updateDoc(doc(db, 'reports', r.id), { status: 'resolved', updatedAt: serverTimestamp() })}
                      className="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold"
                    >
                      সমাধান
                    </button>
                    <button
                      onClick={() => updateDoc(doc(db, 'reports', r.id), { status: 'dismissed', updatedAt: serverTimestamp() })}
                      className="px-3 py-1 rounded-full bg-slate-200 text-slate-800 font-bold"
                    >
                      খারিজ
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold">সাপোর্ট টিকিট ({tickets.length})</h3>
              {tickets.map((t) => (
                <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between font-bold">
                    <span>{t.subject} ({t.userName})</span>
                    <span className="text-[#0866FF]">{t.status}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{t.message}</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyMap[t.id] ?? t.adminReply ?? ''}
                      onChange={(e) => setReplyMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="অ্যাডমিনের উত্তর লিখুন..."
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateDoc(doc(db, 'supportTickets', t.id), {
                          adminReply: replyMap[t.id] || '',
                          status: 'resolved',
                          updatedAt: serverTimestamp(),
                        })
                      }
                      className="px-3.5 h-9 rounded-full bg-[#0866FF] text-white font-bold"
                    >
                      উত্তর পাঠান
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'features' && (
          <FeatureManagerModule
            features={features}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'menus' && (
          <MenuBuilderModule
            navMenus={navMenus}
            features={features}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'communities' && (
          <CommunitiesAdminModule
            pages={pages}
            groups={groups}
            allUsers={allUsers}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'events' && (
          <EventsAdminModule
            events={events}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'messenger' && (
          <MessengerControlsModule
            config={messengerConfig}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'broadcast' && (
          <BroadcastModule
            allUsers={allUsers}
            broadcasts={broadcasts}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'roles' && (
          <RolesPermissionsModule
            roles={adminRoles}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'settings' && (
          <SiteSettingsModule
            siteConfig={siteConfig}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'languages' && (
          <LanguageManagerModule
            languagePacks={languagePacks}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'storage' && (
          <StorageMediaModule
            siteConfig={siteConfig}
            postsCount={posts.length}
            shortsCount={shorts.length}
            storiesCount={stories.length}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'security' && (
          <SecurityCenterModule
            siteConfig={siteConfig}
            securityLogs={securityLogs}
            ipBlocks={ipBlocks}
            features={features}
            navMenus={navMenus}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'audit' && <AuditLogModule auditLogs={adminAuditLogs} />}

        {tab === 'analytics' && (
          <AnalyticsModule
            allUsers={allUsers}
            posts={posts}
            shorts={shorts}
          />
        )}

        {tab === 'pageAccess' && (
          <PageAccessAdminModule
            pages={pages}
            allUsers={allUsers}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'privacyControls' && (
          <PrivacyDefaultsAdminModule
            privacyDefaults={privacyDefaults}
            allUsers={allUsers}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'accountsSecurity' && (
          <AccountsSecurityAdminModule
            allUsers={allUsers}
            pages={pages}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        {tab === 'copyrightStrikes' && (
          <CopyrightStrikesAdminModule
            strikes={copyrightStrikes}
            allUsers={allUsers}
            currentUser={currentUser}
            onToast={onToast}
          />
        )}

        </div>
      </div>

      {/* Modal 1: Edit User Account (Profile, Role, Badges, Monetization, Wallet, Earnings) */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit Account — ${editingUser?.displayName || ''}`}
        maxWidth="max-w-xl"
      >
        {editingUser && (
          <form onSubmit={handleSaveUserEdit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Display Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="user">User</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Bio</label>
              <textarea
                rows={2}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Email / Account Note (Admin)</label>
              <input
                type="text"
                value={editEmailNote}
                onChange={(e) => setEditEmailNote(e.target.value)}
                placeholder="Optional admin note or contact email"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            {/* Badges Assignment */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold">Assigned Badges</div>
                {editBadgeType && (
                  <button
                    type="button"
                    onClick={() => setEditBadgeType('')}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Revoke Verified Badge
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Verified Badge Category
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={editBadgeType}
                    onChange={(e) => setEditBadgeType(e.target.value as VerifiedBadgeType | '')}
                    className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="">None / Revoked</option>
                    <option value="creator">Creator Badge (Long-form Video)</option>
                    <option value="short_creator">Short Creator Badge (Shorts / Reels)</option>
                    <option value="gaming">Gaming Badge (Gamers / Streamers)</option>
                    <option value="blue">Blue Verified Badge (Legacy)</option>
                  </select>
                  {editBadgeType && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${getBadgePillClass(
                        editBadgeType
                      )}`}
                    >
                      <CategoryVerifiedBadge badgeType={editBadgeType} size={14} />
                      <span>{ALL_BADGE_LABELS[editBadgeType]}</span>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {BADGE_CATEGORY_LIST.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setEditBadgeType(cat.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        editBadgeType === cat.id
                          ? cat.pillClass + ' ring-1 ring-current'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <CategoryVerifiedBadge badgeType={cat.id} size={13} />
                      <span>{cat.shortLabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editModerator} onChange={(e) => setEditModerator(e.target.checked)} />
                  <span>Moderator Badge</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editAdminBadge} onChange={(e) => setEditAdminBadge(e.target.checked)} />
                  <span>Admin Badge</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editPopular} onChange={(e) => setEditPopular(e.target.checked)} />
                  <span>Popular Badge</span>
                </label>
              </div>
            </div>

            {/* Direct Monetization Status */}
            <div>
              <label className="block font-semibold mb-1">Monetization Status</label>
              <select
                value={editMonStatus}
                onChange={(e) => setEditMonStatus(e.target.value as typeof editMonStatus)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="none">None</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved (Grant Monetization)</option>
                <option value="rejected">Rejected / Revoked</option>
              </select>
            </div>

            {/* Wallet & Creator Earnings Adjustments */}
            <div className="p-3 rounded-xl bg-[#0866FF]/5 border border-[#0866FF]/20 space-y-3">
              <div className="font-bold text-[#0866FF]">Wallet & Earnings Adjustments</div>
              <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <div>Current Ad Wallet: <strong className="font-mono-num">৳ {editPrivateInfo?.walletBalance ?? 0}</strong></div>
                <div>Current Earnings Offset: <strong className="font-mono-num">৳ {editPrivateInfo?.earningsBalance ?? 0}</strong></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Add / Deduct Ad Wallet (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editWalletDelta}
                    onChange={(e) => setEditWalletDelta(e.target.value)}
                    placeholder="e.g. 500 or -100"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Adjust Creator Earnings (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editEarningsDelta}
                    onChange={(e) => setEditEarningsDelta(e.target.value)}
                    placeholder="e.g. 250 or -50"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
                  />
                </div>
              </div>
              <input
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason / note for adjustment (saved to revenue ledger)"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 h-9 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingUserEdit}
                className="px-5 h-9 rounded-full bg-[#0866FF] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {savingUserEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal 2: Inspect Monetization Applicant Account */}
      <Modal
        open={Boolean(inspectingApp)}
        onClose={() => setInspectingApp(null)}
        title="Inspect Applicant Account"
        maxWidth="max-w-lg"
      >
        {inspectingApp && (() => {
          const applicant = allUsers.find((u) => u.uid === inspectingApp.userId);
          const applicantPosts = posts.filter((p) => p.authorId === inspectingApp.userId);
          const applicantShorts = shorts.filter((s) => s.authorId === inspectingApp.userId);
          const totalViews =
            applicantPosts.reduce((sum, p) => sum + (p.viewsCount || 0), 0) +
            applicantShorts.reduce((sum, s) => sum + (s.viewsCount || 0), 0);

          return (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={applicant?.photoURL}
                  name={applicant?.displayName || inspectingApp.userName}
                  size={56}
                  isOnline={applicant?.isOnline}
                  lastSeen={applicant?.lastSeen}
                />
                <div className="space-y-1">
                  <div className="text-base font-bold flex items-center gap-1.5">
                    <span>{applicant?.displayName || inspectingApp.userName}</span>
                    {applicant && <UserBadges user={applicant} size={15} />}
                  </div>
                  <div className="text-slate-500">
                    @{applicant?.username || 'user'} · {applicant?.currentCity || 'No city listed'}
                  </div>
                  {applicant && <UserBadges user={applicant} showLabels />}
                </div>
              </div>

              {applicant?.bio && (
                <p className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300">
                  {applicant.bio}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono-num">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Followers</div>
                  <div className="text-lg font-bold">{applicant?.followersCount ?? inspectingApp.followersCount ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Following</div>
                  <div className="text-lg font-bold">{applicant?.followingCount ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Posts</div>
                  <div className="text-lg font-bold">{applicantPosts.length}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Shorts</div>
                  <div className="text-lg font-bold">{applicantShorts.length}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 sm:col-span-2">
                  <div className="text-[11px] text-slate-500">Total Post + Short Views</div>
                  <div className="text-lg font-bold text-[#0866FF]">{totalViews}</div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleMonetizationDecision(inspectingApp, 'rejected');
                    setInspectingApp(null);
                  }}
                  className="px-4 h-9 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleMonetizationDecision(inspectingApp, 'approved');
                    setInspectingApp(null);
                  }}
                  className="px-5 h-9 rounded-full bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Approve Monetization
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal 3: Verification Document Full Preview */}
      <Modal
        open={Boolean(previewDocImage)}
        onClose={() => setPreviewDocImage(null)}
        title="Verification Document Preview"
        maxWidth="max-w-2xl"
      >
        {previewDocImage && (
          <img
            src={previewDocImage}
            alt="Verification Document"
            referrerPolicy="no-referrer"
            className="w-full max-h-[70vh] object-contain rounded-xl bg-black/5"
          />
        )}
      </Modal>

      {/* Modal 4: Reject Verification Request (Optional Reason) */}
      <Modal
        open={Boolean(rejectModalReq)}
        onClose={() => {
          setRejectModalReq(null);
          setRejectReasonText('');
        }}
        title="Reject Verification Request"
        maxWidth="max-w-md"
      >
        {rejectModalReq && (
          <form onSubmit={handleConfirmRejectVerification} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">
                {rejectModalReq.targetName || rejectModalReq.userName}
              </div>
              <div className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <CategoryVerifiedBadge badgeType={rejectModalReq.badgeType || 'blue'} size={13} />
                <span>{ALL_BADGE_FULL_LABELS[rejectModalReq.badgeType || 'blue']}</span>
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1.5">
                Rejection Reason (Optional — shown to applicant)
              </label>
              <textarea
                rows={3}
                value={rejectReasonText}
                onChange={(e) => setRejectReasonText(e.target.value)}
                placeholder="e.g. Channel link could not be verified, insufficient original content, please reapply once active."
                maxLength={500}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectModalReq(null);
                  setRejectReasonText('');
                }}
                className="px-4 h-9 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingVerId === rejectModalReq.id}
                className="px-5 h-9 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-60 cursor-pointer"
              >
                {processingVerId === rejectModalReq.id ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
