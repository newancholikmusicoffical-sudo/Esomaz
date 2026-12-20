import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Cake,
  Check,
  Image as ImageIcon,
  MessageCircle,
  Search,
  Send,
  ShieldBan,
  Smile,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db, uploadMediaFile, validateMediaFile } from '../firebase';
import { useFeatureFlags } from '../featureFlags';
import { ChatMessage, ChatThread, FriendshipItem, UserProfile } from '../types';
import { deterministicPairId, formatLastSeen, formatRelativeTime, sortByNewest, toMillis } from '../utils';
import { UserAvatar, UserBadges, VerifiedBadge } from './SharedUI';

const QUICK_EMOJIS = ['😊', '❤️', '👍', '😂', '🎉', '🙏', '🔥', '😍'];

export function FriendsView({
  currentUser,
  allUsers,
  friendships,
  followingIds,
  blockedIds,
  onOpenProfile,
  onStartChat,
  onToggleFollowUser,
  onBlockUser,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  friendships: FriendshipItem[];
  followingIds?: Set<string>;
  blockedIds: Set<string>;
  onOpenProfile: (uid: string) => void;
  onStartChat: (user: UserProfile) => void;
  onToggleFollowUser?: (targetUid: string, targetName: string) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [friendsTab, setFriendsTab] = useState<'all' | 'requests' | 'suggestions' | 'birthdays' | 'following'>('all');

  const incomingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.receiverId === currentUser.uid),
    [friendships, currentUser.uid]
  );

  const sentRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterId === currentUser.uid),
    [friendships, currentUser.uid]
  );

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const connectedUserIds = useMemo(() => {
    const ids = new Set<string>();
    friendships.forEach((f) => f.users.forEach((u) => ids.add(u)));
    return ids;
  }, [friendships]);

  const suggestions = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          u.uid !== currentUser.uid &&
          !connectedUserIds.has(u.uid) &&
          !blockedIds.has(u.uid) &&
          !u.isBanned
      ),
    [allUsers, currentUser.uid, connectedUserIds, blockedIds]
  );

  const followingUsers = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          u.uid !== currentUser.uid &&
          followingIds?.has(u.uid) &&
          !blockedIds.has(u.uid)
      ),
    [allUsers, currentUser.uid, followingIds, blockedIds]
  );

  const birthdayUsers = useMemo(() => {
    const friendSet = new Set<string>();
    acceptedFriends.forEach((f) => {
      const other = f.users.find((id) => id !== currentUser.uid);
      if (other) friendSet.add(other);
    });
    return allUsers.filter((u) => friendSet.has(u.uid) && !blockedIds.has(u.uid)).slice(0, 12);
  }, [allUsers, acceptedFriends, currentUser.uid, blockedIds]);

  const getUser = (uid: string) => allUsers.find((u) => u.uid === uid);

  const sendFriendRequest = async (target: UserProfile) => {
    const pairId = deterministicPairId(currentUser.uid, target.uid);
    try {
      await setDoc(doc(db, 'friendships', pairId), {
        users: [currentUser.uid, target.uid].sort(),
        requesterId: currentUser.uid,
        receiverId: target.uid,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        userId: target.uid,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorPhoto: currentUser.photoURL || '',
        type: 'friend_request',
        message: 'আপনাকে ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছেন',
        targetId: currentUser.uid,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      onToast('success', `${target.displayName}-কে ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে।`);
    } catch {
      onToast('error', 'ফ্রেন্ড রিকোয়েস্ট পাঠানো যায়নি।');
    }
  };

  const acceptRequest = async (f: FriendshipItem) => {
    try {
      await updateDoc(doc(db, 'friendships', f.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', currentUser.uid), {
        friendsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      await updateDoc(doc(db, 'users', f.requesterId), {
        friendsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      await addDoc(collection(db, 'notifications'), {
        userId: f.requesterId,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorPhoto: currentUser.photoURL || '',
        type: 'friend_accept',
        message: 'আপনার ফ্রেন্ড রিকোয়েস্ট গ্রহণ করেছেন',
        targetId: currentUser.uid,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      onToast('success', 'ফ্রেন্ড রিকোয়েস্ট গ্রহণ করা হয়েছে!');
    } catch {
      onToast('error', 'রিকোয়েস্ট গ্রহণ করা যায়নি।');
    }
  };

  const removeFriendship = async (f: FriendshipItem, msg: string) => {
    try {
      await deleteDoc(doc(db, 'friendships', f.id));
      onToast('info', msg);
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    }
  };

  return (
    <div className="space-y-4">
      {/* Friends Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'All Friends' },
            { id: 'requests', label: `Requests (${incomingRequests.length})` },
            { id: 'suggestions', label: `Suggestions (${suggestions.length})` },
            { id: 'birthdays', label: 'Birthdays' },
            { id: 'following', label: `Following (${followingUsers.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFriendsTab(tab.id)}
            className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              friendsTab === tab.id
                ? 'bg-[#0866FF] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#0866FF]/40'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Incoming Requests */}
      {(friendsTab === 'all' || friendsTab === 'requests') && (
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#0866FF]" />
            <span>ফ্রেন্ড রিকোয়েস্ট ({incomingRequests.length})</span>
          </h2>
        </div>
        {incomingRequests.length === 0 ? (
          <p className="text-sm text-slate-500">কোনো নতুন ফ্রেন্ড রিকোয়েস্ট নেই।</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {incomingRequests.map((f) => {
              const user = getUser(f.requesterId);
              if (!user) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar src={user.photoURL} name={user.displayName} size={42} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        {user.displayName}
                        {user.isVerified && <VerifiedBadge size={13} />}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {user.currentCity || 'Esomaz সদস্য'}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => acceptRequest(f)}
                      className="px-3 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold cursor-pointer"
                    >
                      নিশ্চিত করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriendship(f, 'রিকোয়েস্ট মুছে ফেলা হয়েছে।')}
                      className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                      aria-label="মুছে ফেলুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Sent Requests */}
      {(friendsTab === 'all' || friendsTab === 'requests') && sentRequests.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            পাঠানো রিকোয়েস্ট ({sentRequests.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sentRequests.map((f) => {
              const user = getUser(f.receiverId);
              if (!user) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left"
                  >
                    <UserAvatar src={user.photoURL} name={user.displayName} size={40} />
                    <span className="text-sm font-bold truncate">{user.displayName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFriendship(f, 'রিকোয়েস্ট বাতিল করা হয়েছে।')}
                    className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                  >
                    বাতিল করুন
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* All Friends */}
      {friendsTab === 'all' && (
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-emerald-600" />
          <span>All Friends ({acceptedFriends.length})</span>
        </h2>
        {acceptedFriends.length === 0 ? (
          <p className="text-sm text-slate-500">No friends yet. Add people you know below!</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {acceptedFriends.map((f) => {
              const otherId = f.users.find((id) => id !== currentUser.uid) || '';
              const user = getUser(otherId);
              if (!user) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar
                      src={user.photoURL}
                      name={user.displayName}
                      size={42}
                      isOnline={user.isOnline}
                      lastSeen={user.lastSeen}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        <span className="truncate">{user.displayName}</span>
                        <UserBadges user={user} size={13} />
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {formatLastSeen(user.lastSeen, user.isOnline, 'en')}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartChat(user)}
                      className="p-2 rounded-full bg-[#0866FF]/10 text-[#0866FF] hover:bg-[#0866FF]/20 cursor-pointer"
                      title="Message"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriendship(f, 'Friend removed.')}
                      className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-rose-600 cursor-pointer"
                      title="Unfriend"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onBlockUser(user.uid, user.displayName)}
                      className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-rose-600 cursor-pointer"
                      title="Block"
                    >
                      <ShieldBan className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Birthdays */}
      {friendsTab === 'birthdays' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cake className="w-5 h-5 text-pink-500" />
            <span>Birthdays & Wishes</span>
          </h2>
          {birthdayUsers.length === 0 ? (
            <p className="text-sm text-slate-500">No upcoming birthdays right now. Add friends to see their birthdays here.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {birthdayUsers.map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(u.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar src={u.photoURL} name={u.displayName} size={42} isOnline={u.isOnline} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        <span className="truncate">{u.displayName}</span>
                        <UserBadges user={u} size={13} />
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        Send a warm wish or message
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChat(u)}
                    className="px-3 py-1.5 rounded-full bg-pink-500/10 text-pink-600 dark:text-pink-400 text-xs font-bold hover:bg-pink-500/20 cursor-pointer shrink-0"
                  >
                    Send Wish
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Following */}
      {friendsTab === 'following' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#0866FF]" />
            <span>Following ({followingUsers.length})</span>
          </h2>
          {followingUsers.length === 0 ? (
            <p className="text-sm text-slate-500">You are not following anyone yet. Explore Suggestions to follow creators and friends.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {followingUsers.map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(u.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar
                      src={u.photoURL}
                      name={u.displayName}
                      size={42}
                      isOnline={u.isOnline}
                      lastSeen={u.lastSeen}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        <span className="truncate">{u.displayName}</span>
                        <UserBadges user={u} size={13} />
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {formatLastSeen(u.lastSeen, u.isOnline, 'en')}
                      </div>
                    </div>
                  </button>
                  {onToggleFollowUser && (
                    <button
                      type="button"
                      onClick={() => onToggleFollowUser(u.uid, u.displayName)}
                      className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      Following
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* People You May Know */}
      {(friendsTab === 'all' || friendsTab === 'suggestions') && (
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-[#0866FF]" />
          <span>People You May Know ({suggestions.length})</span>
        </h2>
        {suggestions.length === 0 ? (
          <p className="text-sm text-slate-500">No new suggestions right now.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {suggestions.map((u) => {
              const following = followingIds?.has(u.uid) || false;
              return (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(u.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar
                      src={u.photoURL}
                      name={u.displayName}
                      size={42}
                      isOnline={u.isOnline}
                      lastSeen={u.lastSeen}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        <span className="truncate">{u.displayName}</span>
                        <UserBadges user={u} size={13} />
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {formatLastSeen(u.lastSeen, u.isOnline, 'en')}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onToggleFollowUser && (
                      <button
                        type="button"
                        onClick={() => onToggleFollowUser(u.uid, u.displayName)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                          following
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                            : 'border border-[#0866FF] text-[#0866FF] hover:bg-[#0866FF]/10'
                        }`}
                      >
                        {following ? 'Following' : 'Follow'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => sendFriendRequest(u)}
                      className="px-3 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}
    </div>
  );
}

export function ChatView({
  currentUser,
  allUsers,
  selectedPartner,
  onSelectPartner,
  onOpenProfile,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  selectedPartner: UserProfile | null;
  onSelectPartner: (user: UserProfile | null) => void;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const { messengerConfig } = useFeatureFlags();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [inboxSearch, setInboxSearch] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const onToastRef = useRef(onToast);
  const currentUserRef = useRef(currentUser);
  const partnerRef = useRef(selectedPartner);
  const threadsRef = useRef(threads);

  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);
  useEffect(() => {
    partnerRef.current = selectedPartner;
  }, [selectedPartner]);
  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  // Listen to recent conversations for currentUser (client-side sort, no composite index required)
  useEffect(() => {
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatThread, 'id'>),
        }));
        list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setThreads(list);
      },
      (err) => {
        console.error('Inbox load error:', err);
        onToastRef.current('error', 'মেসেজ ইনবক্স লোড করতে সমস্যা হয়েছে।');
      }
    );
    return unsub;
  }, [currentUser.uid]);

  const partnerId =
    selectedPartner && selectedPartner.uid !== currentUser.uid
      ? selectedPartner.uid
      : null;

  const activeChatId = partnerId
    ? deterministicPairId(currentUser.uid, partnerId)
    : null;

  // Listen to real-time messages for activeChatId without re-subscribing on presence heartbeats
  useEffect(() => {
    if (!activeChatId || !partnerId) {
      setMessages([]);
      setChatError(null);
      setLoadingMessages(false);
      return;
    }

    setLoadingMessages(true);
    setChatError(null);
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;

    const unsub = onSnapshot(
      collection(db, 'chats', activeChatId, 'messages'),
      (msgSnap) => {
        const list = msgSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        const sorted = sortByNewest(list).reverse();
        setMessages(sorted);
        setLoadingMessages(false);
        setChatError(null);
        scrollTimer = setTimeout(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      },
      (err) => {
        console.error('Chat messages error:', err);
        setLoadingMessages(false);
        setChatError('চ্যাট লোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      }
    );

    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      unsub();
    };
  }, [activeChatId, partnerId, currentUser.uid]);

  const ensureThreadExists = async (
    chatId: string,
    me: UserProfile,
    partner: UserProfile,
    lastMessageText: string
  ) => {
    const threadRef = doc(db, 'chats', chatId);
    const knownExisting = threadsRef.current.some((t) => t.id === chatId);
    const participantInfo = {
      [me.uid]: {
        displayName: (me.displayName || 'User').slice(0, 100),
        photoURL: (me.photoURL || '').slice(0, 150000),
        isVerified: Boolean(me.isVerified),
      },
      [partner.uid]: {
        displayName: (partner.displayName || 'User').slice(0, 100),
        photoURL: (partner.photoURL || '').slice(0, 150000),
        isVerified: Boolean(partner.isVerified),
      },
    };
    const safeLastMessage = lastMessageText.slice(0, 1000);

    if (knownExisting) {
      await updateDoc(threadRef, {
        participantInfo,
        lastMessage: safeLastMessage,
        lastSenderId: me.uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    let exists = false;
    try {
      const snap = await getDoc(threadRef);
      exists = snap.exists();
    } catch {
      exists = false;
    }

    if (!exists) {
      try {
        await setDoc(threadRef, {
          participants: [me.uid, partner.uid].sort(),
          participantInfo,
          lastMessage: safeLastMessage,
          lastSenderId: me.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Race condition: other user created the thread simultaneously
        await updateDoc(threadRef, {
          participantInfo,
          lastMessage: safeLastMessage,
          lastSenderId: me.uid,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await updateDoc(threadRef, {
        participantInfo,
        lastMessage: safeLastMessage,
        lastSenderId: me.uid,
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const partner = partnerRef.current;
    const me = currentUserRef.current;
    if (!activeChatId || !partner || partner.uid === me.uid || sending) return;
    const trimmed = text.trim().slice(0, 2000);
    if (!trimmed && !imageFile) return;

    setSending(true);
    const draft = trimmed;
    const file = imageFile;
    setText('');
    setImageFile(null);
    setShowEmoji(false);

    try {
      let imageURL = '';
      if (file) {
        imageURL = await uploadMediaFile(file, `chats/${activeChatId}`);
      }

      const previewText = draft || '📷 ছবি পাঠিয়েছেন';
      await ensureThreadExists(activeChatId, me, partner, previewText);

      await addDoc(collection(db, 'chats', activeChatId, 'messages'), {
        chatId: activeChatId,
        senderId: me.uid,
        receiverId: partner.uid,
        text: draft,
        imageURL,
        createdAt: serverTimestamp(),
      });

      // Notify recipient (non-blocking)
      void addDoc(collection(db, 'notifications'), {
        userId: partner.uid,
        actorId: me.uid,
        actorName: (me.displayName || 'User').slice(0, 100),
        actorPhoto: (me.photoURL || '').slice(0, 150000),
        type: 'message',
        message: `${previewText}`.slice(0, 280),
        targetId: me.uid,
        isRead: false,
        createdAt: serverTimestamp(),
      }).catch(() => undefined);

      setChatError(null);
    } catch (err) {
      setText(draft);
      setImageFile(file);
      onToastRef.current(
        'error',
        err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!activeChatId || msg.senderId !== currentUser.uid) return;
    try {
      await deleteDoc(doc(db, 'chats', activeChatId, 'messages', msg.id));
      onToastRef.current('info', 'মেসেজ ডিলিট করা হয়েছে।');
    } catch {
      onToastRef.current('error', 'মেসেজ ডিলিট করা যায়নি।');
    }
  };

  const searchLower = inboxSearch.trim().toLowerCase();

  const visibleThreads = useMemo(() => {
    return threads.filter((th) => {
      if (!searchLower) return true;
      const pid = th.participants.find((id) => id !== currentUser.uid) || '';
      const u = allUsers.find((user) => user.uid === pid);
      const name = (u?.displayName || th.participantInfo?.[pid]?.displayName || '').toLowerCase();
      return name.includes(searchLower) || (th.lastMessage || '').toLowerCase().includes(searchLower);
    });
  }, [threads, allUsers, currentUser.uid, searchLower]);

  const otherUsers = useMemo(
    () =>
      allUsers.filter((u) => {
        if (u.uid === currentUser.uid || u.isBanned) return false;
        if (!searchLower) return true;
        return (
          u.displayName.toLowerCase().includes(searchLower) ||
          (u.username || '').toLowerCase().includes(searchLower)
        );
      }),
    [allUsers, currentUser.uid, searchLower]
  );

  const fileSendAllowed = messengerConfig?.fileSendEnabled !== false;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-8.5rem)] min-h-[520px] max-h-[780px]">
      {/* Inbox List */}
      <div
        className={`md:col-span-4 border-r border-slate-100 dark:border-slate-800 flex flex-col min-h-0 ${
          partnerId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">মেসেজ ইনবক্স</h2>
            <p className="text-[11px] text-slate-500">
              {messengerConfig?.e2eeNoticeText || '১-টু-১ প্রাইভেট মেসেজিং'}
            </p>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={inboxSearch}
              onChange={(e) => setInboxSearch(e.target.value)}
              placeholder="ইউজার বা চ্যাট খুঁজুন..."
              className="w-full h-9 pl-8 pr-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs outline-none focus:ring-2 focus:ring-[#0866FF]/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 min-h-0">
          {visibleThreads.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-[11px] font-bold text-slate-400">সাম্প্রতিক চ্যাট</div>
              {visibleThreads.map((th) => {
                const pid = th.participants.find((id) => id !== currentUser.uid) || '';
                const partner =
                  allUsers.find((u) => u.uid === pid) ||
                  ({
                    uid: pid,
                    displayName: th.participantInfo?.[pid]?.displayName || 'ব্যবহারকারী',
                    nameLower: '',
                    photoURL: th.participantInfo?.[pid]?.photoURL || '',
                    isVerified: th.participantInfo?.[pid]?.isVerified,
                  } as UserProfile);

                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => onSelectPartner(partner)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      partnerId === partner.uid
                        ? 'bg-[#0866FF]/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <UserAvatar
                      src={partner.photoURL}
                      name={partner.displayName}
                      size={40}
                      isOnline={partner.isOnline}
                      lastSeen={partner.lastSeen}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <div className="text-sm font-bold truncate flex items-center gap-1 min-w-0">
                          <span className="truncate">{partner.displayName}</span>
                          {partner.isVerified && <VerifiedBadge size={12} />}
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(th.updatedAt)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {th.lastSenderId === currentUser.uid ? 'আপনি: ' : ''}
                        {th.lastMessage || 'কথোপকথন শুরু করুন'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="p-2 space-y-1">
            <div className="px-2 py-1 text-[11px] font-bold text-slate-400">সকল ব্যবহারকারী</div>
            {otherUsers.length === 0 ? (
              <p className="text-xs text-slate-500 p-3">কোনো ব্যবহারকারী পাওয়া যায়নি।</p>
            ) : (
              otherUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onSelectPartner(u)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    partnerId === u.uid
                      ? 'bg-[#0866FF]/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <UserAvatar
                    src={u.photoURL}
                    name={u.displayName}
                    size={38}
                    isOnline={u.isOnline}
                    lastSeen={u.lastSeen}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate flex items-center gap-1">
                      <span className="truncate">{u.displayName}</span>
                      <UserBadges user={u} size={12} />
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {formatLastSeen(u.lastSeen, u.isOnline, 'en')}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Active Chat Panel */}
      <div
        className={`md:col-span-8 flex flex-col min-h-0 ${
          partnerId ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selectedPartner || !partnerId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <MessageCircle className="w-12 h-12 text-[#0866FF] mb-3 opacity-80" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Select a conversation to start chatting
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Your messages are private between you and the recipient.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectPartner(null)}
                  className="md:hidden p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label="Back to inbox"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(selectedPartner.uid)}
                  className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
                >
                  <UserAvatar
                    src={selectedPartner.photoURL}
                    name={selectedPartner.displayName}
                    size={38}
                    isOnline={selectedPartner.isOnline}
                    lastSeen={selectedPartner.lastSeen}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold flex items-center gap-1">
                      <span className="truncate">{selectedPartner.displayName}</span>
                      <UserBadges user={selectedPartner} size={13} />
                    </div>
                    <div className={`text-[11px] truncate ${selectedPartner.isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {formatLastSeen(selectedPartner.lastSeen, selectedPartner.isOnline, 'en')}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40 min-h-0">
              {loadingMessages ? (
                <div className="text-xs text-slate-400 text-center py-8">
                  মেসেজ লোড হচ্ছে...
                </div>
              ) : chatError ? (
                <div className="text-xs text-rose-500 text-center py-8">
                  {chatError}
                </div>
              ) : messages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  Say hello! This is the start of your conversation.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === currentUser.uid;
                  return (
                    <div
                      key={m.id}
                      className={`group flex items-end gap-1.5 ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      {mine && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteMessage(m)}
                          title="Delete message"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-slate-400 hover:text-rose-500 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                          mine
                            ? 'bg-[#0866FF] text-white rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        {m.imageURL && (
                          <img
                            src={m.imageURL}
                            alt="ছবি"
                            referrerPolicy="no-referrer"
                            className="max-h-56 rounded-xl mb-1.5 object-cover"
                          />
                        )}
                        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                        <div
                          className={`text-[10px] mt-1 ${
                            mine ? 'text-white/75 text-right' : 'text-slate-400'
                          }`}
                        >
                          {formatRelativeTime(m.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {showEmoji && (
              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setText((prev) => prev + em)}
                    className="text-xl hover:scale-125 transition-transform cursor-pointer shrink-0"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {imageFile && (
              <div className="px-4 py-1.5 bg-[#0866FF]/10 text-xs text-[#0866FF] flex items-center justify-between shrink-0">
                <span className="truncate">সংযুক্ত ছবি: {imageFile.name}</span>
                <button
                  type="button"
                  onClick={() => setImageFile(null)}
                  className="font-bold cursor-pointer shrink-0 ml-2"
                >
                  বাদ দিন
                </button>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900 shrink-0"
            >
              {fileSendAllowed && (
                <label className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0866FF] cursor-pointer shrink-0">
                  <ImageIcon className="w-5 h-5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      if (!picked) {
                        setImageFile(null);
                        return;
                      }
                      try {
                        validateMediaFile(picked);
                        setImageFile(picked);
                      } catch (err) {
                        onToastRef.current(
                          'error',
                          err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।'
                        );
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() => setShowEmoji((v) => !v)}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-500 cursor-pointer shrink-0"
                aria-label="Emoji"
              >
                <Smile className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="মেসেজ লিখুন..."
                className="flex-1 h-10 px-4 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0866FF]/30 min-w-0"
              />
              <button
                type="submit"
                disabled={sending || (!text.trim() && !imageFile)}
                className="w-10 h-10 rounded-full bg-[#0866FF] text-white flex items-center justify-center disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Send message"
              >
                {sending ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
