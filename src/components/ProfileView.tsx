import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Briefcase,
  Camera,
  ExternalLink,
  GraduationCap,
  Heart,
  Link2,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  ShieldBan,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { db, deleteMediaByUrl, uploadMediaFile } from '../firebase';
import { useLanguage } from '../i18n';
import { FriendshipItem, PostItem, ShortItem, UserProfile, VisibilityScope } from '../types';
import { deterministicPairId, formatLastSeen, formatRelativeTime, normalizeUrl } from '../utils';
import { PostCard } from './PostCard';
import { Modal, UserAvatar, UserBadges } from './SharedUI';

export function ProfileView({
  profileUser,
  currentUser,
  allUsers,
  posts,
  shorts,
  friendships,
  isFollowing: isFollowingProp,
  isAdmin,
  onOpenProfile,
  onStartChat,
  onToggleFollowUser,
  onBlockUser,
  onToast,
}: {
  profileUser: UserProfile;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  friendships: FriendshipItem[];
  isFollowing?: boolean;
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onStartChat: (user: UserProfile) => void;
  onToggleFollowUser?: (targetUid: string, targetName: string) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const [tab, setTab] = useState<'posts' | 'shorts' | 'about' | 'friends' | 'photos'>('posts');
  const [localFollowing, setLocalFollowing] = useState(false);
  const isFollowing = isFollowingProp !== undefined ? isFollowingProp : localFollowing;
  const [editOpen, setEditOpen] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});
  const [failedShortIds, setFailedShortIds] = useState<Record<string, boolean>>({});
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [connectionsTab, setConnectionsTab] = useState<'followers' | 'following' | 'friends'>('followers');
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [followerUsers, setFollowerUsers] = useState<UserProfile[]>([]);
  const [followingUsers, setFollowingUsers] = useState<UserProfile[]>([]);
  const [mutualFriendUsers, setMutualFriendUsers] = useState<UserProfile[]>([]);

  const [displayName, setDisplayName] = useState(profileUser.displayName);
  const [bio, setBio] = useState(profileUser.bio || '');
  const [work, setWork] = useState(profileUser.work || '');
  const [education, setEducation] = useState(profileUser.education || '');
  const [currentCity, setCurrentCity] = useState(profileUser.currentCity || '');
  const [relationshipStatus, setRelationshipStatus] = useState(profileUser.relationshipStatus || '');
  const [photoURL, setPhotoURL] = useState(profileUser.photoURL || '');
  const [coverURL, setCoverURL] = useState(profileUser.coverURL || '');
  const [instagram, setInstagram] = useState(profileUser.linkedAccounts?.instagram || '');
  const [whatsapp, setWhatsapp] = useState(profileUser.linkedAccounts?.whatsapp || '');
  const [youtube, setYoutube] = useState(profileUser.linkedAccounts?.youtube || '');
  const [tiktok, setTiktok] = useState(profileUser.linkedAccounts?.tiktok || '');
  const [saving, setSaving] = useState(false);

  const isMe = profileUser.uid === currentUser.uid;
  const followId = `${currentUser.uid}_user_${profileUser.uid}`;

  useEffect(() => {
    setDisplayName(profileUser.displayName);
    setBio(profileUser.bio || '');
    setWork(profileUser.work || '');
    setEducation(profileUser.education || '');
    setCurrentCity(profileUser.currentCity || '');
    setRelationshipStatus(profileUser.relationshipStatus || '');
    setPhotoURL(profileUser.photoURL || '');
    setCoverURL(profileUser.coverURL || '');
    setInstagram(profileUser.linkedAccounts?.instagram || '');
    setWhatsapp(profileUser.linkedAccounts?.whatsapp || '');
    setYoutube(profileUser.linkedAccounts?.youtube || '');
    setTiktok(profileUser.linkedAccounts?.tiktok || '');
    setCoverFailed(false);
    setFailedPhotoIds({});
    setFailedShortIds({});
  }, [profileUser]);

  useEffect(() => {
    if (isMe || isFollowingProp !== undefined) return;
    getDoc(doc(db, 'follows', followId))
      .then((s) => setLocalFollowing(s.exists()))
      .catch(() => undefined);
  }, [followId, isMe, isFollowingProp]);

  const friendship = useMemo(() => {
    const pairId = deterministicPairId(currentUser.uid, profileUser.uid);
    return friendships.find((f) => f.id === pairId);
  }, [friendships, currentUser.uid, profileUser.uid]);

  const userPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.authorId === profileUser.uid &&
          (p.privacy !== 'only_me' || isMe || isAdmin)
      ),
    [posts, profileUser.uid, isMe, isAdmin]
  );

  const userShorts = useMemo(
    () => shorts.filter((s) => s.authorId === profileUser.uid),
    [shorts, profileUser.uid]
  );

  const userPhotos = useMemo(
    () =>
      userPosts.filter(
        (p) =>
          p.mediaType === 'image' &&
          typeof p.mediaURL === 'string' &&
          p.mediaURL.trim().length > 0 &&
          !failedPhotoIds[p.id]
      ),
    [userPosts, failedPhotoIds]
  );

  const visibleUserShorts = useMemo(
    () =>
      userShorts.filter(
        (s) =>
          typeof s.videoURL === 'string' &&
          s.videoURL.trim().length > 0 &&
          !failedShortIds[s.id]
      ),
    [userShorts, failedShortIds]
  );

  const isFriendWithProfile = useMemo(
    () => friendship?.status === 'accepted',
    [friendship]
  );

  const canViewScope = (scope?: VisibilityScope) => {
    const resolved = scope || 'public';
    if (isMe || isAdmin) return true;
    if (resolved === 'only_me') return false;
    if (resolved === 'friends') return isFriendWithProfile;
    return true;
  };

  const whoCanFollow = profileUser.settings?.publicContent?.whoCanFollow || 'public';
  const showFollowButton =
    isMe || isAdmin || whoCanFollow === 'public' || isFriendWithProfile || isFollowing;
  const canViewFollowers =
    (whoCanFollow === 'friends' ? isMe || isAdmin || isFriendWithProfile : true) &&
    canViewScope(profileUser.settings?.connectionVisibility?.followers);
  const canViewFollowing = canViewScope(profileUser.settings?.connectionVisibility?.following);
  const canViewFriends = canViewScope(profileUser.settings?.connectionVisibility?.friends);
  const canViewPublicProfileInfo = canViewScope(
    profileUser.settings?.publicContent?.publicProfileInfo
  );

  const loadConnectionsData = async () => {
    setConnectionsLoading(true);
    try {
      const [followersSnap, followingSnap, friendsSnap] = await Promise.all([
        canViewFollowers
          ? getDocs(
              query(
                collection(db, 'follows'),
                where('targetId', '==', profileUser.uid),
                where('targetType', '==', 'user')
              )
            )
          : Promise.resolve(null),
        canViewFollowing
          ? getDocs(
              query(
                collection(db, 'follows'),
                where('followerId', '==', profileUser.uid),
                where('targetType', '==', 'user')
              )
            )
          : Promise.resolve(null),
        canViewFriends
          ? getDocs(
              query(
                collection(db, 'friendships'),
                where('users', 'array-contains', profileUser.uid),
                where('status', '==', 'accepted')
              )
            )
          : Promise.resolve(null),
      ]);

      if (followersSnap) {
        const ids = new Set(followersSnap.docs.map((d) => String(d.data().followerId || '')));
        setFollowerUsers(allUsers.filter((u) => ids.has(u.uid)));
      } else {
        setFollowerUsers([]);
      }

      if (followingSnap) {
        const ids = new Set(followingSnap.docs.map((d) => String(d.data().targetId || '')));
        setFollowingUsers(allUsers.filter((u) => ids.has(u.uid)));
      } else {
        setFollowingUsers([]);
      }

      if (friendsSnap) {
        const ids = new Set<string>();
        friendsSnap.docs.forEach((d) => {
          const usersArr = (d.data().users as string[]) || [];
          const other = usersArr.find((id) => id !== profileUser.uid);
          if (other) ids.add(other);
        });
        setMutualFriendUsers(allUsers.filter((u) => ids.has(u.uid)));
      } else {
        setMutualFriendUsers([]);
      }
    } catch {
      // Keep UI clean if query fails
    } finally {
      setConnectionsLoading(false);
    }
  };

  const openConnectionsModal = (initialTab: 'followers' | 'following' | 'friends') => {
    setConnectionsTab(initialTab);
    setConnectionsOpen(true);
    void loadConnectionsData();
  };

  useEffect(() => {
    if (tab === 'friends' && !isMe && canViewFriends) {
      void loadConnectionsData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, profileUser.uid]);

  const profileFriends = useMemo(() => {
    if (isMe) {
      return friendships
        .filter((f) => f.status === 'accepted')
        .map((f) => allUsers.find((u) => u.uid === f.users.find((id) => id !== currentUser.uid)))
        .filter(Boolean) as UserProfile[];
    }
    return canViewFriends ? mutualFriendUsers : [];
  }, [isMe, friendships, allUsers, currentUser.uid, canViewFriends, mutualFriendUsers]);

  const handleToggleFollow = async () => {
    try {
      if (isFollowing) {
        await deleteDoc(doc(db, 'follows', followId));
        await updateDoc(doc(db, 'users', profileUser.uid), {
          followersCount: increment(-1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        await updateDoc(doc(db, 'users', currentUser.uid), {
          followingCount: increment(-1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        setLocalFollowing(false);
        onToast('info', 'Unfollowed.');
      } else {
        await setDoc(doc(db, 'follows', followId), {
          followerId: currentUser.uid,
          targetId: profileUser.uid,
          targetType: 'user',
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', profileUser.uid), {
          followersCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        await updateDoc(doc(db, 'users', currentUser.uid), {
          followingCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        setLocalFollowing(true);
        onToast('success', `You are now following ${profileUser.displayName}!`);
      }
    } catch {
      onToast('error', 'Could not update follow status.');
    }
  };

  const handleFriendAction = async () => {
    const pairId = deterministicPairId(currentUser.uid, profileUser.uid);
    try {
      if (!friendship) {
        await setDoc(doc(db, 'friendships', pairId), {
          users: [currentUser.uid, profileUser.uid].sort(),
          requesterId: currentUser.uid,
          receiverId: profileUser.uid,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'notifications'), {
          userId: profileUser.uid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorPhoto: currentUser.photoURL || '',
          type: 'friend_request',
          message: 'আপনাকে ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছেন',
          targetId: currentUser.uid,
          isRead: false,
          createdAt: serverTimestamp(),
        });
        onToast('success', 'ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে।');
      } else if (friendship.status === 'pending' && friendship.receiverId === currentUser.uid) {
        await updateDoc(doc(db, 'friendships', pairId), {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        onToast('success', 'এখন আপনারা বন্ধু!');
      } else {
        await deleteDoc(doc(db, 'friendships', pairId));
        onToast('info', 'ফ্রেন্ডশিপ বাতিল করা হয়েছে।');
      }
    } catch {
      onToast('error', 'অ্যাকশন সম্পন্ন করা যায়নি।');
    }
  };

  const handleQuickImageUpload = async (file: File, field: 'photoURL' | 'coverURL') => {
    try {
      const previousUrl = field === 'photoURL' ? currentUser.photoURL : currentUser.coverURL;
      onToast('info', 'ছবি আপলোড হচ্ছে...');
      const url = await uploadMediaFile(file, `profiles/${currentUser.uid}`);
      await updateDoc(doc(db, 'users', currentUser.uid), {
        [field]: url,
        updatedAt: serverTimestamp(),
      });
      if (previousUrl && previousUrl !== url) {
        await deleteMediaByUrl(previousUrl);
      }
      if (field === 'photoURL') setPhotoURL(url);
      else setCoverURL(url);
      onToast('success', 'ছবি আপডেট করা হয়েছে!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        displayName: displayName.trim(),
        nameLower: displayName.trim().toLowerCase(),
        bio: bio.trim(),
        work: work.trim(),
        education: education.trim(),
        currentCity: currentCity.trim(),
        relationshipStatus: relationshipStatus.trim(),
        photoURL: photoURL.trim(),
        coverURL: coverURL.trim(),
        linkedAccounts: {
          instagram: instagram.trim(),
          whatsapp: whatsapp.trim(),
          youtube: youtube.trim(),
          tiktok: tiktok.trim(),
        },
        updatedAt: serverTimestamp(),
      });
      setEditOpen(false);
      onToast('success', 'প্রোফাইল তথ্য আপডেট করা হয়েছে!');
    } catch {
      onToast('error', 'প্রোফাইল আপডেট করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const isLockedForViewer = Boolean(profileUser.isProfileLocked && !isMe && friendship?.status !== 'accepted' && !isAdmin);

  return (
    <div className="space-y-4 min-w-0 w-full">
      {/* Cover & Avatar Header Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        {/* Cover Banner: overflow-hidden & z-0 scoped strictly to the banner */}
        <div className="relative z-0 h-40 sm:h-56 md:h-60 w-full rounded-t-2xl overflow-hidden bg-gradient-to-br from-[#0866FF] via-sky-500 to-blue-700">
          {canViewPublicProfileInfo && profileUser.coverURL && profileUser.coverURL.trim() && !coverFailed && (
            <img
              src={profileUser.coverURL.trim()}
              alt="কভার ছবি"
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
          {isMe && (
            <label className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-10 px-2.5 sm:px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer hover:bg-black/75 whitespace-nowrap shrink-0">
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>কভার পরিবর্তন</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleQuickImageUpload(f, 'coverURL');
                }}
              />
            </label>
          )}
        </div>

        {/* Profile Info Area: Only the circular avatar overlaps the bottom edge of the cover */}
        <div className="px-4 sm:px-6 pb-4 sm:pb-5">
          <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4 mb-4">
            {/* Avatar Only Overlap */}
            <div className="relative z-10 -mt-12 sm:-mt-14 w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-full ring-4 ring-white dark:ring-slate-900 bg-white dark:bg-slate-800">
              <UserAvatar
                src={profileUser.photoURL}
                name={profileUser.displayName}
                size={112}
                responsive
                isOnline={profileUser.isOnline}
                lastSeen={profileUser.lastSeen}
                className="w-full h-full"
              />
              {isMe && (
                <label
                  title="প্রোফাইল ছবি পরিবর্তন"
                  className="absolute bottom-0.5 right-0.5 z-20 w-8 h-8 rounded-full bg-slate-900 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-md cursor-pointer hover:bg-slate-800"
                >
                  <Camera className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleQuickImageUpload(f, 'photoURL');
                    }}
                  />
                </label>
              )}
            </div>

            {/* Name, Badges, Meta & Actions sit cleanly BELOW the cover banner */}
            <div className="flex-1 min-w-0 pt-1 sm:pt-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
              <div className="min-w-0 space-y-1.5 flex-1 basis-[220px]">
                <h1 className="text-xl sm:text-2xl font-bold leading-tight text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5 break-words">
                  <span className="break-words">{profileUser.displayName}</span>
                  <UserBadges user={profileUser} size={18} />
                  {profileUser.isProfileLocked && (
                    <span title="Locked Profile" className="inline-flex shrink-0">
                      <Lock className="w-4 h-4 text-slate-400" />
                    </span>
                  )}
                </h1>
                <UserBadges user={profileUser} showLabels />
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono-num">
                  <span className="whitespace-nowrap shrink-0">
                    @{profileUser.username || 'user'}
                  </span>
                  {(whoCanFollow !== 'friends' || isMe || isAdmin || isFriendWithProfile) && (
                    <button
                      type="button"
                      onClick={() => openConnectionsModal('followers')}
                      className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline cursor-pointer"
                    >
                      <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                      <strong className="text-slate-800 dark:text-slate-200">{profileUser.followersCount || 0}</strong>
                      <span>{isBn ? 'ফলোয়ার' : 'followers'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openConnectionsModal('following')}
                    className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline cursor-pointer"
                  >
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                    <strong className="text-slate-800 dark:text-slate-200">{profileUser.followingCount || 0}</strong>
                    <span>{isBn ? 'ফলোয়িং' : 'following'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openConnectionsModal('friends')}
                    className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline cursor-pointer"
                  >
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      {isMe ? profileFriends.length : profileUser.friendsCount || 0}
                    </strong>
                    <span>{isBn ? 'বন্ধু' : 'friends'}</span>
                  </button>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-emerald-600 dark:text-emerald-400 font-medium">
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
                    <span>{formatLastSeen(profileUser.lastSeen, profileUser.isOnline, lang)}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
                {isMe ? (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0756D6] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>{isBn ? 'প্রোফাইল এডিট' : 'Edit Profile'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFriendAction}
                      className="px-3.5 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0756D6] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {friendship?.status === 'accepted' ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{isBn ? 'বন্ধু' : 'Friends'}</span>
                        </>
                      ) : friendship?.status === 'pending' ? (
                        <span>
                          {friendship.receiverId === currentUser.uid
                            ? isBn ? 'গ্রহণ করুন' : 'Accept Request'
                            : isBn ? 'অনুরোধ পাঠানো হয়েছে' : 'Request Sent'}
                        </span>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          <span>{isBn ? 'বন্ধু হন' : 'Add Friend'}</span>
                        </>
                      )}
                    </button>
                    {showFollowButton && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFollowUser
                            ? onToggleFollowUser(profileUser.uid, profileUser.displayName)
                            : handleToggleFollow()
                        }
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          isFollowing
                            ? 'bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                            : 'border border-[#0866FF] text-[#0866FF] hover:bg-[#0866FF]/10'
                        }`}
                      >
                        {isFollowing ? (isBn ? 'ফলো করছেন' : 'Following') : (isBn ? 'ফলো করুন' : 'Follow')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartChat(profileUser)}
                      className="px-3.5 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{isBn ? 'মেসেজ' : 'Message'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onBlockUser(profileUser.uid, profileUser.displayName)}
                      className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-rose-600 inline-flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      title={isBn ? 'ব্লক' : 'Block'}
                      aria-label={isBn ? 'ব্লক' : 'Block'}
                    >
                      <ShieldBan className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {canViewPublicProfileInfo && profileUser.bio && (
            <p className="text-sm text-slate-700 dark:text-slate-300 mb-3 break-words">
              {profileUser.bio}
            </p>
          )}

          {/* Profile Tabs */}
          <div className="flex items-center gap-1 border-t border-slate-100 dark:border-slate-800 pt-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
            {[
              { id: 'posts', label: isBn ? 'পোস্ট' : 'Posts' },
              { id: 'shorts', label: isBn ? 'শর্টস ও ভিডিও' : 'Shorts & Videos' },
              { id: 'about', label: isBn ? 'পরিচিতি' : 'About' },
              { id: 'friends', label: isBn ? 'বন্ধুরা' : 'Friends' },
              { id: 'photos', label: isBn ? 'ছবি' : 'Photos' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#0866FF]/10 text-[#0866FF]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLockedForViewer ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 text-center">
          <Lock className="w-10 h-10 text-[#0866FF] mx-auto mb-2" />
          <h3 className="text-base font-bold break-words">{profileUser.displayName} তার প্রোফাইল লক করেছেন</h3>
          <p className="text-sm text-slate-500 mt-1">শুধুমাত্র তার বন্ধুরা পোস্ট ও ছবি দেখতে পারবেন।</p>
        </div>
      ) : (
        <>
          {tab === 'posts' && (
            <div className="space-y-4 min-w-0">
              {userPosts.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                  এখনো কোনো পোস্ট করা হয়নি।
                </div>
              ) : (
                userPosts.map((p) => (
                  <PostCard
                    key={p.id}
                    post={p}
                    currentUser={currentUser}
                    allUsers={allUsers}
                    friendships={friendships}
                    isAdmin={isAdmin}
                    onOpenProfile={onOpenProfile}
                    onBlockUser={onBlockUser}
                    onToast={onToast}
                  />
                ))
              )}
            </div>
          )}

          {tab === 'shorts' && (
            <div className="space-y-4 min-w-0">
              {visibleUserShorts.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                  কোনো শর্টস বা ভিডিও নেই।
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {visibleUserShorts.map((sh) => (
                    <div
                      key={sh.id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
                    >
                      <video
                        src={sh.videoURL}
                        controls
                        playsInline
                        preload="metadata"
                        onError={() => setFailedShortIds((prev) => ({ ...prev, [sh.id]: true }))}
                        className="w-full h-64 bg-black object-cover"
                      />
                      <div className="p-3 min-w-0">
                        <div className="text-sm font-bold break-words">{sh.title || 'শর্টস ভিডিও'}</div>
                        <div className="text-xs text-slate-500 mt-0.5 font-mono-num">
                          {sh.viewsCount || 0} ভিউ · {sh.likesCount || 0} লাইক
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'about' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5 text-sm min-w-0">
              <div className="flex items-start gap-3 min-w-0">
                <Briefcase className="w-4 h-4 text-[#0866FF] shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">কর্মস্থল: {profileUser.work || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="flex items-start gap-3 min-w-0">
                <GraduationCap className="w-4 h-4 text-[#0866FF] shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">শিক্ষা: {profileUser.education || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="flex items-start gap-3 min-w-0">
                <MapPin className="w-4 h-4 text-[#0866FF] shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">বর্তমান শহর: {profileUser.currentCity || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="flex items-start gap-3 min-w-0">
                <Heart className="w-4 h-4 text-[#0866FF] shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">সম্পর্ক: {profileUser.relationshipStatus || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                যোগদানের সময়: {formatRelativeTime(profileUser.createdAt)}
              </div>

              {profileUser.linkedAccounts &&
                Object.values(profileUser.linkedAccounts).some(Boolean) && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="font-bold text-xs text-slate-500">সংযুক্ত অ্যাকাউন্ট</div>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(profileUser.linkedAccounts).map(([k, v]) =>
                        v ? (
                          <a
                            key={k}
                            href={normalizeUrl(v)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#0866FF] whitespace-nowrap shrink-0"
                          >
                            <Link2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="capitalize">{k}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : null
                      )}
                    </div>
                  </div>
                )}
            </div>
          )}

          {tab === 'friends' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 min-w-0">
              {!canViewFriends ? (
                <p className="text-sm text-slate-500 text-center py-6 flex items-center justify-center gap-2">
                  <Lock className="w-4 h-4" />
                  <span>{isBn ? 'এই বন্ধু তালিকাটি প্রাইভেট।' : 'This Friends list is private.'}</span>
                </p>
              ) : profileFriends.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  {isMe ? (isBn ? 'কোনো বন্ধু নেই।' : 'No friends yet.') : (isBn ? 'কোনো বন্ধু দেখা যাচ্ছে না।' : 'No mutual friends to show.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
                  {profileFriends.map((fr) => (
                    <button
                      key={fr.uid}
                      type="button"
                      onClick={() => onOpenProfile(fr.uid)}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-left cursor-pointer min-w-0 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <UserAvatar src={fr.photoURL} name={fr.displayName} size={38} isOnline={fr.isOnline} />
                      <span className="text-xs font-bold truncate min-w-0">{fr.displayName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'photos' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 min-w-0">
              {userPhotos.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">কোনো ছবি পাওয়া যায়নি।</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {userPhotos.map((p) => (
                    <img
                      key={p.id}
                      src={p.mediaURL?.trim()}
                      alt="ছবি"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPhotoIds((prev) => ({ ...prev, [p.id]: true }))}
                      className="w-full h-36 sm:h-40 object-cover rounded-xl bg-slate-100 dark:bg-slate-800"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Edit Profile Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="প্রোফাইল এডিট করুন">
        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">নাম</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">বায়ো (Bio)</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">প্রোফাইল ছবির URL</label>
              <input
                type="url"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">কভার ছবির URL</label>
              <input
                type="url"
                value={coverURL}
                onChange={(e) => setCoverURL(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={work}
              onChange={(e) => setWork(e.target.value)}
              placeholder="কর্মস্থল"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              placeholder="শিক্ষা প্রতিষ্ঠান"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={currentCity}
              onChange={(e) => setCurrentCity(e.target.value)}
              placeholder="বর্তমান শহর (যেমন: ঢাকা)"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={relationshipStatus}
              onChange={(e) => setRelationshipStatus(e.target.value)}
              placeholder="সম্পর্কের অবস্থা"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-bold text-slate-500">সংযুক্ত সোশ্যাল লিঙ্ক</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Instagram লিঙ্ক"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={youtube}
                onChange={(e) => setYoutube(e.target.value)}
                placeholder="YouTube চ্যানেল লিঙ্ক"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="WhatsApp লিঙ্ক/নম্বর"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={tiktok}
                onChange={(e) => setTiktok(e.target.value)}
                placeholder="TikTok লিঙ্ক"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm disabled:opacity-60"
          >
            {saving ? 'সেভ হচ্ছে...' : 'প্রোফাইল সেভ করুন'}
          </button>
        </form>
      </Modal>

      {/* Connections Modal (Followers / Following / Friends) */}
      <Modal
        open={connectionsOpen}
        onClose={() => setConnectionsOpen(false)}
        title={`${profileUser.displayName} · Connections`}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setConnectionsTab('followers')}
              className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap cursor-pointer ${
                connectionsTab === 'followers'
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Followers ({canViewFollowers ? followerUsers.length || profileUser.followersCount || 0 : 'Private'})
            </button>
            <button
              type="button"
              onClick={() => setConnectionsTab('following')}
              className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap cursor-pointer ${
                connectionsTab === 'following'
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Following ({canViewFollowing ? followingUsers.length || profileUser.followingCount || 0 : 'Private'})
            </button>
            <button
              type="button"
              onClick={() => setConnectionsTab('friends')}
              className={`px-3.5 py-1.5 rounded-full font-bold whitespace-nowrap cursor-pointer ${
                connectionsTab === 'friends'
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Friends ({canViewFriends ? (isMe ? profileFriends.length : mutualFriendUsers.length) : 'Private'})
            </button>
          </div>

          {(() => {
            const allowed =
              connectionsTab === 'followers'
                ? canViewFollowers
                : connectionsTab === 'following'
                ? canViewFollowing
                : canViewFriends;

            if (!allowed) {
              return (
                <div className="py-10 text-center space-y-2 text-slate-500">
                  <Lock className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="font-semibold">
                    This {connectionsTab} list is hidden due to privacy settings.
                  </p>
                </div>
              );
            }

            if (connectionsLoading) {
              return <p className="py-8 text-center text-slate-500">Loading connections...</p>;
            }

            const list =
              connectionsTab === 'followers'
                ? followerUsers
                : connectionsTab === 'following'
                ? followingUsers
                : isMe
                ? profileFriends
                : mutualFriendUsers;

            if (list.length === 0) {
              return (
                <p className="py-8 text-center text-slate-500">
                  No users to display in {connectionsTab} yet.
                </p>
              );
            }

            return (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {list.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      setConnectionsOpen(false);
                      onOpenProfile(u.uid);
                    }}
                    className="w-full py-2.5 px-1 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-xl text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar src={u.photoURL} name={u.displayName} size={40} isOnline={u.isOnline} />
                      <div className="min-w-0">
                        <div className="text-sm font-bold flex items-center gap-1 truncate">
                          <span className="truncate">{u.displayName}</span>
                          <UserBadges user={u} size={13} />
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          @{u.username || 'user'} · {u.followersCount || 0} followers
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#0866FF] shrink-0">
                      View Profile
                    </span>
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
      </Modal>
    </div>
  );
}
