import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BadgeCheck,
  Check,
  Coins,
  CreditCard,
  Flag,
  LayoutDashboard,
  Megaphone,
  Package,
  Pin,
  Plus,
  Shield,
  ShoppingBag,
  Trash2,
  Users,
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
  AdminRevenueEntry,
  FallbackAdNetworkType,
  GroupItem,
  MarketplaceItem,
  MediaConfig,
  MonetizationApplication,
  MonetizationConfig,
  PageItem,
  PaymentConfig,
  PostItem,
  ReportItem,
  ShortItem,
  StoryItem,
  SupportTicket,
  UserProfile,
  VerificationRequest,
  WithdrawalRequest,
} from '../types';
import {
  DEFAULT_AD_NETWORKS_CONFIG,
  DEFAULT_AD_REVENUE_CONFIG,
  mergeAdNetworksConfig,
  mergeAdRevenueConfig,
} from '../adUtils';
import { sortByNewest } from '../utils';
import { UserAvatar, VerifiedBadge } from './SharedUI';

type AdminTab =
  | 'overview'
  | 'announcement'
  | 'users'
  | 'content'
  | 'marketplace'
  | 'ads'
  | 'packages'
  | 'payments'
  | 'monetization'
  | 'verification'
  | 'reports';

export function AdminPanelView({
  currentUser,
  allUsers,
  posts,
  shorts,
  stories = [],
  pages,
  groups,
  marketplaceItems,
  adPackages,
  paymentConfig,
  monetizationConfig,
  adNetworksConfig,
  adRevenueConfig,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  stories?: StoryItem[];
  pages: PageItem[];
  groups: GroupItem[];
  marketplaceItems: MarketplaceItem[];
  adPackages: AdPackage[];
  paymentConfig: PaymentConfig | null;
  monetizationConfig: MonetizationConfig;
  adNetworksConfig?: AdNetworksConfig;
  adRevenueConfig?: AdRevenueConfig;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');

  // Admin-only collections
  const [allAds, setAllAds] = useState<AdCampaign[]>([]);
  const [adPayments, setAdPayments] = useState<AdPaymentRecord[]>([]);
  const [monApps, setMonApps] = useState<MonetizationApplication[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [revenueLedger, setRevenueLedger] = useState<AdminRevenueEntry[]>([]);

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

  const handleVerificationDecision = async (
    req: VerificationRequest,
    status: 'approved' | 'rejected'
  ) => {
    try {
      await updateDoc(doc(db, 'verificationRequests', req.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (status === 'approved') {
        const targetCol = req.targetType === 'page' ? 'pages' : 'users';
        await updateDoc(doc(db, targetCol, req.targetId), {
          isVerified: true,
          updatedAt: serverTimestamp(),
        });
      }
      onToast('success', status === 'approved' ? 'ব্লু ব্যাজ অনুমোদিত হয়েছে!' : 'আবেদন বাতিল হয়েছে।');
    } catch {
      onToast('error', 'ভেরিফিকেশন আপডেট করা যায়নি।');
    }
  };

  const menuItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'ওভারভিউ ও আয়', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'announcement', label: 'ফিড ঘোষণা', icon: <Pin className="w-4 h-4" /> },
    { id: 'users', label: 'ইউজার ম্যানেজমেন্ট', icon: <Users className="w-4 h-4" /> },
    { id: 'content', label: 'কন্টেন্ট মডারেশন', icon: <Shield className="w-4 h-4" /> },
    { id: 'marketplace', label: 'মার্কেটপ্লেস কন্ট্রোল', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'ads', label: 'অ্যাডস ও TrxID', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'packages', label: 'অ্যাড প্রাইস লিস্ট', icon: <Package className="w-4 h-4" /> },
    { id: 'payments', label: 'পেমেন্ট ও মিডিয়া সেটিংস', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'monetization', label: 'মনিটাইজেশন ও উইথড্র', icon: <Coins className="w-4 h-4" /> },
    { id: 'verification', label: 'ব্লু ব্যাজ কিউ', icon: <BadgeCheck className="w-4 h-4" /> },
    { id: 'reports', label: 'রিপোর্ট ও সাপোর্ট', icon: <Flag className="w-4 h-4" /> },
  ];

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[75vh]">
      {/* Sidebar */}
      <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40">
        <div className="px-3 py-2 mb-2">
          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#0866FF]" />
            <span>সুপার অ্যাডমিন প্যানেল</span>
          </div>
          <div className="text-[11px] text-slate-500 truncate">{currentUser.displayName}</div>
        </div>
        <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar">
          {menuItems.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTab(m.id)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === m.id
                  ? 'bg-[#0866FF] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Content */}
      <div className="lg:col-span-9 p-4 sm:p-5 space-y-4 overflow-y-auto">
        {tab === 'overview' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold">প্ল্যাটফর্ম ওভারভিউ ও ৫০% রেভিনিউ লেজার</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'মোট ইউজার', value: allUsers.length },
                { label: 'মোট পোস্ট', value: posts.length },
                { label: 'মোট শর্টস', value: shorts.length },
                { label: 'পেজ ও গ্রুপ', value: pages.length + groups.length },
                { label: 'মার্কেটপ্লেস', value: marketplaceItems.length },
                { label: 'সক্রিয় অ্যাড', value: allAds.filter((a) => a.status === 'approved').length },
                { label: 'পেন্ডিং পেমেন্ট', value: allAds.filter((a) => a.status === 'pending').length },
                { label: 'প্ল্যাটফর্ম আয় (৳)', value: totalPlatformShare.toFixed(2) },
              ].map((kpi) => (
                <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">{kpi.label}</div>
                  <div className="text-xl font-bold mt-1 font-mono-num">{kpi.value}</div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
              <h3 className="text-sm font-bold">সাম্প্রতিক ৫০/৫০ রেভিনিউ এন্ট্রি</h3>
              {revenueLedger.length === 0 ? (
                <p className="text-xs text-slate-500">এখনো কোনো রেভিনিউ রেকর্ড নেই।</p>
              ) : (
                revenueLedger.slice(0, 15).map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span>{r.sourceType}</span>
                    <span className="font-mono-num">
                      মোট: ৳{r.totalAmount} | ক্রিয়েটর: ৳{r.creatorShare} | প্ল্যাটফর্ম: ৳{r.platformShare}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'announcement' && (
          <form onSubmit={postAnnouncement} className="space-y-3">
            <h2 className="text-base font-bold">ফিডের শীর্ষে ঘোষণা (Announcement) দিন</h2>
            <textarea
              value={announceText}
              onChange={(e) => setAnnounceText(e.target.value)}
              rows={4}
              required
              placeholder="সকল ব্যবহারকারীর জন্য গুরুত্বপূর্ণ ঘোষণা লিখুন..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button type="submit" className="px-5 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold">
              ঘোষণা প্রকাশ করুন
            </button>
          </form>
        )}

        {tab === 'users' && (
          <div className="space-y-3">
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="নাম বা ইউজারনেম দিয়ে ইউজার খুঁজুন..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <div className="space-y-2">
              {allUsers
                .filter((u) => u.displayName.toLowerCase().includes(userQuery.toLowerCase()))
                .map((u) => (
                  <div key={u.uid} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={u.photoURL} name={u.displayName} size={36} />
                      <div>
                        <div className="text-sm font-bold flex items-center gap-1">
                          {u.displayName} {u.isVerified && <VerifiedBadge size={13} />}
                        </div>
                        <div className="text-[11px] text-slate-500">{u.isBanned ? 'ব্যান করা' : 'সক্রিয়'}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateDoc(doc(db, 'users', u.uid), {
                            isVerified: !u.isVerified,
                            updatedAt: serverTimestamp(),
                          })
                        }
                        className="px-3 py-1 rounded-full bg-[#0866FF]/10 text-[#0866FF] text-xs font-semibold"
                      >
                        {u.isVerified ? 'ব্যাজ সরান' : 'ব্লু ব্যাজ দিন'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDoc(doc(db, 'users', u.uid), {
                            isBanned: !u.isBanned,
                            updatedAt: serverTimestamp(),
                          })
                        }
                        className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold"
                      >
                        {u.isBanned ? 'আনব্যান' : 'ব্লক/ব্যান'}
                      </button>
                      {u.uid !== currentUser.uid && (
                        confirmDeleteUserUid === u.uid ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => void handleCascadeDeleteUser(u)}
                              className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-bold disabled:opacity-50"
                            >
                              {deletingUserUid === u.uid ? 'ডিলিট হচ্ছে...' : 'নিশ্চিত ডিলিট'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserUid(null)}
                              className="px-2 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-[11px] font-semibold"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserUid(u.uid)}
                            title="ইউজার ও তার সকল পোস্ট/মিডিয়া ডিলিট করুন"
                            className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50"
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
            <div className="space-y-3">
              <h2 className="text-base font-bold">অ্যাড ক্যাম্পেইন ও পেমেন্ট ভেরিফিকেশন</h2>
              {allAds.length === 0 ? (
                <p className="text-xs text-slate-500">কোনো বিজ্ঞাপন জমা পড়েনি।</p>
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
            <form onSubmit={saveMonetizationConfig} className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <h3 className="text-sm font-bold">মনিটাইজেশন যোগ্যতার টার্গেট সেট করুন</h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">প্রয়োজনীয় ফলোয়ার</label>
                  <input
                    type="number"
                    min={1}
                    value={reqFollowers}
                    onChange={(e) => setReqFollowers(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">প্রয়োজনীয় ভিউ</label>
                  <input
                    type="number"
                    min={1}
                    value={reqViews}
                    onChange={(e) => setReqViews(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">প্রয়োজনীয় পোস্ট</label>
                  <input
                    type="number"
                    min={1}
                    value={reqPosts}
                    onChange={(e) => setReqPosts(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
              <button type="submit" className="px-4 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold">
                টার্গেট সেভ করুন
              </button>
            </form>

            <div className="space-y-2">
              <h3 className="text-sm font-bold">মনিটাইজেশন আবেদন ({monApps.length})</h3>
              {monApps.map((app) => (
                <div key={app.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <div className="font-bold">{app.targetName} ({app.targetType})</div>
                    <div className="text-slate-500">ফলোয়ার: {app.followersCount} · ভিউ: {app.viewsCount} · স্ট্যাটাস: {app.status}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button onClick={() => handleMonetizationDecision(app, 'approved')} className="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold">অনুমোদন</button>
                    <button onClick={() => handleMonetizationDecision(app, 'rejected')} className="px-3 py-1 rounded-full bg-rose-600 text-white font-bold">বাতিল</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold">টাকা উত্তোলনের অনুরোধ ({withdrawals.length})</h3>
              {withdrawals.map((w) => (
                <div key={w.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <div className="font-bold">{w.userName} — ৳ {w.amount}</div>
                    <div className="text-slate-500">{w.method.toUpperCase()} · {w.accountNumber} · {w.status}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => updateDoc(doc(db, 'withdrawalRequests', w.id), { status: 'paid', updatedAt: serverTimestamp() })}
                      className="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold"
                    >
                      পেইড করুন
                    </button>
                    <button
                      onClick={() => updateDoc(doc(db, 'withdrawalRequests', w.id), { status: 'rejected', updatedAt: serverTimestamp() })}
                      className="px-3 py-1 rounded-full bg-rose-600 text-white font-bold"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'verification' && (
          <div className="space-y-3">
            <h2 className="text-base font-bold">ব্লু ব্যাজ ভেরিফিকেশন কিউ ({verifications.length})</h2>
            {verifications.length === 0 ? (
              <p className="text-xs text-slate-500">কোনো ভেরিফিকেশন আবেদন নেই।</p>
            ) : (
              verifications.map((v) => (
                <div key={v.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{v.targetName} ({v.targetType})</span>
                    <span className="font-bold text-[#0866FF]">{v.status}</span>
                  </div>
                  <div>
                    ডকুমেন্ট: {v.idType.toUpperCase()} · নাম: {v.fullName} · নম্বর: <strong>{v.documentNumber}</strong>
                  </div>
                  {v.documentImageURL && (
                    <a
                      href={v.documentImageURL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0866FF] underline inline-block"
                    >
                      ডকুমেন্ট ছবি দেখুন
                    </a>
                  )}
                  {v.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleVerificationDecision(v, 'approved')}
                        className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-bold"
                      >
                        ব্লু ব্যাজ অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerificationDecision(v, 'rejected')}
                        className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-bold"
                      >
                        বাতিল
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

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

      </div>
    </div>
  );
}
