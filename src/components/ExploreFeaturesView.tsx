import React, { useMemo, useState } from 'react';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Bookmark,
  Calendar,
  CalendarPlus,
  Clock,
  Droplets,
  Film,
  Gamepad2,
  Globe,
  HeartHandshake,
  Leaf,
  Lock,
  MapPin,
  Play,
  Plus,
  Radio,
  ShieldAlert,
  Sparkles,
  Trash2,
  Tv,
  Users,
  Video,
} from 'lucide-react';
import { db } from '../firebase';
import {
  AdCampaign,
  AdNetworksConfig,
  AdRevenueConfig,
  EventItem,
  FundraiserItem,
  GroupItem,
  PostItem,
  SavedItem,
  ShortItem,
  UserPrivateInfo,
  UserProfile,
} from '../types';
import { extractYouTubeId, formatRelativeTime, toMillis } from '../utils';
import { PostCard } from './PostCard';
import { Modal, UserAvatar } from './SharedUI';

/* =========================================================
   1. WATCH / VIDEO HUB (/watch)
   ========================================================= */
export function WatchView({
  currentUser,
  allUsers,
  posts,
  shorts,
  savedItems,
  privateInfo,
  isAdmin,
  followingIds,
  approvedAds,
  adNetworksConfig,
  adRevenueConfig,
  onOpenProfile,
  onOpenShorts,
  onToggleSave,
  onToggleFollowUser,
  onBlockUser,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  savedItems: SavedItem[];
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  followingIds: Set<string>;
  approvedAds: AdCampaign[];
  adNetworksConfig?: AdNetworksConfig | null;
  adRevenueConfig?: AdRevenueConfig | null;
  onOpenProfile: (uid: string) => void;
  onOpenShorts: () => void;
  onToggleSave: (post: PostItem) => void;
  onToggleFollowUser: (targetUid: string, targetName: string) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [tab, setTab] = useState<'videos' | 'live' | 'shows' | 'saved'>('videos');
  const autoplay = privateInfo?.settings?.autoplayVideos ?? true;
  const quality = privateInfo?.settings?.videoQuality || 'auto';

  const videoPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.mediaType === 'video' ||
          p.mediaType === 'short' ||
          p.linkType === 'youtube' ||
          p.linkType === 'video'
      ),
    [posts]
  );

  const livePosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          /(\blive\b|লাইভ|streaming)/i.test(p.text || '') &&
          (p.mediaType === 'video' || p.linkType === 'youtube' || p.linkType === 'video')
      ),
    [posts]
  );

  const savedIds = useMemo(() => new Set(savedItems.map((s) => s.itemId)), [savedItems]);
  const savedVideoPosts = useMemo(
    () => videoPosts.filter((p) => savedIds.has(p.id)),
    [videoPosts, savedIds]
  );

  const updateWatchPref = async (patch: Record<string, unknown>) => {
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        settings: {
          ...(privateInfo?.settings || {}),
          ...patch,
        },
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'Playback settings updated.');
    } catch {
      onToast('error', 'Could not update playback settings.');
    }
  };

  const displayedPosts =
    tab === 'live' ? livePosts : tab === 'saved' ? savedVideoPosts : videoPosts;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Watch / Video</h2>
              <p className="text-xs text-slate-500">Videos, Live streams, Shows & Saved videos</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={quality}
              onChange={(e) => void updateWatchPref({ videoQuality: e.target.value })}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              aria-label="Video quality"
            >
              <option value="auto">Quality: Auto</option>
              <option value="high">Quality: HD</option>
              <option value="data_saver">Data Saver</option>
            </select>
            <button
              type="button"
              onClick={() => void updateWatchPref({ autoplayVideos: !autoplay })}
              className={`h-8 px-3 rounded-lg font-semibold cursor-pointer border ${
                autoplay
                  ? 'bg-[#0866FF]/10 text-[#0866FF] border-[#0866FF]/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              Autoplay: {autoplay ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { id: 'videos', label: `Videos (${videoPosts.length})`, icon: <Video className="w-3.5 h-3.5" /> },
            { id: 'live', label: `Live (${livePosts.length})`, icon: <Radio className="w-3.5 h-3.5" /> },
            { id: 'shows', label: `Reels & Shows (${shorts.length})`, icon: <Film className="w-3.5 h-3.5" /> },
            { id: 'saved', label: `Saved Videos (${savedVideoPosts.length})`, icon: <Bookmark className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === 'shows' ? (
        shorts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
            No reels or shows uploaded yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {shorts.map((s) => {
              const ytId = extractYouTubeId(s.videoURL);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={onOpenShorts}
                  className="group relative aspect-[9/14] rounded-2xl overflow-hidden bg-slate-900 text-left cursor-pointer"
                >
                  {ytId ? (
                    <img
                      src={`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                      alt={s.title || s.authorName}
                      className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <video
                      src={s.videoURL}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover opacity-90"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-3 text-white">
                    <div className="flex items-center gap-1 text-[11px] font-semibold opacity-90">
                      <Play className="w-3 h-3 fill-current" />
                      <span>{s.viewsCount || 1} views</span>
                    </div>
                    <div className="text-xs font-bold line-clamp-2 mt-0.5">
                      {s.title || s.authorName}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : displayedPosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          {tab === 'live'
            ? 'No live video posts right now. Share a video post with #Live to appear here.'
            : tab === 'saved'
            ? 'No saved videos yet. Save any video post to watch later.'
            : 'No videos published yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {displayedPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              allUsers={allUsers}
              isAdmin={isAdmin}
              isSaved={savedIds.has(post.id)}
              isFollowing={followingIds.has(post.authorId)}
              hideReactionCounts={privateInfo?.settings?.hideReactionCounts}
              moderationBadWords={privateInfo?.settings?.moderationBadWords}
              approvedAds={approvedAds}
              adNetworksConfig={adNetworksConfig}
              adRevenueConfig={adRevenueConfig}
              onOpenProfile={onOpenProfile}
              onToggleSave={onToggleSave}
              onToggleFollowUser={onToggleFollowUser}
              onBlockUser={onBlockUser}
              onToast={onToast}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   2. EVENTS HUB (/events)
   ========================================================= */
export function EventsView({
  events,
  currentUser,
  allUsers,
  isAdmin,
  onOpenProfile,
  onToast,
}: {
  events: EventItem[];
  currentUser: UserProfile;
  allUsers: UserProfile[];
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [tab, setTab] = useState<'discover' | 'mine' | 'online' | 'birthdays'>('discover');
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<'public' | 'private' | 'online'>('public');
  const [category, setCategory] = useState('Community');
  const [location, setLocation] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateTime.trim() || saving) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'events'), {
        title: title.trim(),
        description: description.trim(),
        hostId: currentUser.uid,
        hostName: currentUser.displayName,
        hostPhoto: currentUser.photoURL || '',
        eventType,
        category,
        location: location.trim(),
        dateTime: dateTime.trim(),
        coverURL: '',
        goingIds: [currentUser.uid],
        interestedIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setLocation('');
      setDateTime('');
      setCreateOpen(false);
      onToast('success', 'Event created successfully!');
    } catch {
      onToast('error', 'Could not create event.');
    } finally {
      setSaving(false);
    }
  };

  const toggleRsvp = async (ev: EventItem, type: 'going' | 'interested') => {
    const ref = doc(db, 'events', ev.id);
    const isGoing = ev.goingIds.includes(currentUser.uid);
    const isInterested = ev.interestedIds.includes(currentUser.uid);
    try {
      if (type === 'going') {
        await updateDoc(ref, {
          goingIds: isGoing ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid),
          interestedIds: arrayRemove(currentUser.uid),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          interestedIds: isInterested ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid),
          goingIds: arrayRemove(currentUser.uid),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      onToast('error', 'Could not update RSVP.');
    }
  };

  const filtered = useMemo(() => {
    if (tab === 'mine') {
      return events.filter(
        (e) =>
          e.hostId === currentUser.uid ||
          e.goingIds.includes(currentUser.uid) ||
          e.interestedIds.includes(currentUser.uid)
      );
    }
    if (tab === 'online') return events.filter((e) => e.eventType === 'online');
    return events;
  }, [events, tab, currentUser.uid]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Events</h2>
              <p className="text-xs text-slate-500">Discover nearby, online events, RSVPs & Birthdays</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'discover', label: `Discover (${events.length})` },
            { id: 'mine', label: 'Your Events' },
            { id: 'online', label: 'Online' },
            { id: 'birthdays', label: 'Birthdays' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'birthdays' ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-3">
          <h3 className="text-sm font-bold">Community Birthdays & Wishes</h3>
          <p className="text-xs text-slate-500">
            Send a quick greeting or check out friends celebrating soon.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {allUsers
              .filter((u) => u.uid !== currentUser.uid)
              .slice(0, 6)
              .map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                >
                  <UserAvatar src={u.photoURL} name={u.displayName} size={38} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{u.displayName}</div>
                    <div className="text-[11px] text-slate-500">Visit profile to send wishes</div>
                  </div>
                </button>
              ))}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-3">
          <p className="text-sm text-slate-500">No events found here yet.</p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer"
          >
            Host the First Event
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ev) => {
            const isGoing = ev.goingIds.includes(currentUser.uid);
            const isInterested = ev.interestedIds.includes(currentUser.uid);
            return (
              <div
                key={ev.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="text-amber-600 uppercase tracking-wide">
                        {ev.dateTime}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                        {ev.eventType === 'private' ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                        {ev.eventType}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{ev.title}</h3>
                    {ev.location && (
                      <div className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{ev.location}</span>
                      </div>
                    )}
                    {ev.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{ev.description}</p>
                    )}
                    <div className="text-[11px] text-slate-500 pt-1">
                      Hosted by <strong>{ev.hostName}</strong> · {ev.goingIds.length} Going ·{' '}
                      {ev.interestedIds.length} Interested
                    </div>
                  </div>

                  {(ev.hostId === currentUser.uid || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => void deleteDoc(doc(db, 'events', ev.id))}
                      className="p-2 rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                      aria-label="Delete event"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void toggleRsvp(ev, 'going')}
                    className={`px-4 h-8 rounded-full text-xs font-bold cursor-pointer ${
                      isGoing
                        ? 'bg-[#0866FF] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isGoing ? 'Going ✓' : 'Going'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleRsvp(ev, 'interested')}
                    className={`px-4 h-8 rounded-full text-xs font-bold cursor-pointer ${
                      isInterested
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isInterested ? 'Interested ★' : 'Interested'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Event">
        <form onSubmit={handleCreateEvent} className="space-y-3 text-xs">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value as typeof eventType)}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="public">Public</option>
              <option value="private">Private</option>
              <option value="online">Online</option>
            </select>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <input
            type="datetime-local"
            required
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={eventType === 'online' ? 'Stream / meeting link' : 'Venue location'}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Event details..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full h-10 rounded-full bg-[#0866FF] text-white font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Creating...' : 'Publish Event'}
          </button>
        </form>
      </Modal>
    </div>
  );
}

/* =========================================================
   3. FUNDRAISERS & SOCIAL GOOD (/fundraisers)
   ========================================================= */
const FUND_CATEGORIES: { id: FundraiserItem['category']; label: string; icon: React.ReactNode }[] = [
  { id: 'charity', label: 'Charity', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
  { id: 'medical', label: 'Medical', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
  { id: 'blood_donation', label: 'Blood Donations', icon: <Droplets className="w-3.5 h-3.5" /> },
  { id: 'crisis', label: 'Crisis Response', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  { id: 'community', label: 'Community Help', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'climate', label: 'Climate Center', icon: <Leaf className="w-3.5 h-3.5" /> },
];

export function FundraisersView({
  fundraisers,
  currentUser,
  isAdmin,
  onToast,
}: {
  fundraisers: FundraiserItem[];
  currentUser: UserProfile;
  isAdmin: boolean;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | FundraiserItem['category']>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [donateItem, setDonateItem] = useState<FundraiserItem | null>(null);
  const [donateAmount, setDonateAmount] = useState('100');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<FundraiserItem['category']>('charity');
  const [goalAmount, setGoalAmount] = useState('5000');
  const [contactInfo, setContactInfo] = useState('');
  const [saving, setSaving] = useState(false);

  const visible = useMemo(
    () => (filter === 'all' ? fundraisers : fundraisers.filter((f) => f.category === filter)),
    [fundraisers, filter]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const goal = Math.max(0, Number(goalAmount) || 0);
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'fundraisers'), {
        title: title.trim(),
        description: description.trim(),
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        creatorPhoto: currentUser.photoURL || '',
        category,
        goalAmount: goal,
        raisedAmount: 0,
        supportersCount: 0,
        contactInfo: contactInfo.trim(),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setContactInfo('');
      setCreateOpen(false);
      onToast('success', 'Fundraiser published!');
    } catch {
      onToast('error', 'Could not create fundraiser.');
    } finally {
      setSaving(false);
    }
  };

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(donateAmount);
    if (!donateItem || !amt || amt <= 0) return;
    try {
      await updateDoc(doc(db, 'fundraisers', donateItem.id), {
        raisedAmount: increment(amt),
        supportersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setDonateItem(null);
      onToast('success', `Recorded your ৳${amt} pledge for ${donateItem.title}!`);
    } catch {
      onToast('error', 'Could not record donation.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-500/12 text-rose-600 flex items-center justify-center">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Fundraisers & Social Good
              </h2>
              <p className="text-xs text-slate-500">
                Crisis Response, Blood Donations, Community Help & Climate Science Center
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 h-9 rounded-full bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Fundraiser</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${
              filter === 'all' ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            All ({fundraisers.length})
          </button>
          {FUND_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${
                filter === c.id ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {c.icon}
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          No active causes in this category yet. Start a community fundraiser or blood donation call!
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((f) => {
            const pct = f.goalAmount > 0 ? Math.min(100, Math.round((f.raisedAmount / f.goalAmount) * 100)) : 0;
            return (
              <div
                key={f.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/12 text-rose-600 dark:text-rose-400">
                      {f.category.replace('_', ' ')}
                    </span>
                    <h3 className="text-base font-bold mt-1">{f.title}</h3>
                    <div className="text-[11px] text-slate-500">by {f.creatorName}</div>
                  </div>
                  {(f.creatorId === currentUser.uid || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => void deleteDoc(doc(db, 'fundraisers', f.id))}
                      className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-full cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {f.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{f.description}</p>
                )}
                {f.goalAmount > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold font-mono-num">
                      <span>৳ {f.raisedAmount} raised</span>
                      <span className="text-slate-500">Goal: ৳ {f.goalAmount} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-rose-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    {f.supportersCount} supporters {f.contactInfo ? `· Contact: ${f.contactInfo}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDonateItem(f)}
                    className="px-4 h-8 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Donate / Pledge
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Fundraiser">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Campaign or blood donation title"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as FundraiserItem['category'])}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {FUND_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={goalAmount}
              onChange={(e) => setGoalAmount(e.target.value)}
              placeholder="Goal (BDT ৳)"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <input
            type="text"
            value={contactInfo}
            onChange={(e) => setContactInfo(e.target.value)}
            placeholder="Contact phone / bKash / location (optional)"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain how funds or help will be used..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full h-10 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
          >
            {saving ? 'Publishing...' : 'Launch Fundraiser'}
          </button>
        </form>
      </Modal>

      <Modal open={Boolean(donateItem)} onClose={() => setDonateItem(null)} title="Record Pledge / Donation">
        {donateItem && (
          <form onSubmit={handleDonate} className="space-y-3 text-xs">
            <div className="font-bold text-sm">{donateItem.title}</div>
            <p className="text-slate-500">
              {donateItem.contactInfo
                ? `Coordinator contact: ${donateItem.contactInfo}`
                : 'Coordinate directly with the organizer to complete your transfer.'}
            </p>
            <input
              type="number"
              min={1}
              required
              value={donateAmount}
              onChange={(e) => setDonateAmount(e.target.value)}
              placeholder="Pledge amount (৳)"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
            >
              Confirm Pledge
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}

/* =========================================================
   4. GAMING HUB (/gaming)
   ========================================================= */
export function GamingView({
  posts,
  groups,
  currentUser,
  allUsers,
  isAdmin,
  savedItems,
  followingIds,
  onOpenProfile,
  onOpenGroup,
  onOpenCreator,
  onToggleSave,
  onToggleFollowUser,
  onBlockUser,
  onToast,
}: {
  posts: PostItem[];
  groups: GroupItem[];
  currentUser: UserProfile;
  allUsers: UserProfile[];
  isAdmin: boolean;
  savedItems: SavedItem[];
  followingIds: Set<string>;
  onOpenProfile: (uid: string) => void;
  onOpenGroup: (id: string) => void;
  onOpenCreator: () => void;
  onToggleSave: (post: PostItem) => void;
  onToggleFollowUser: (targetUid: string, targetName: string) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const gamingPosts = useMemo(
    () =>
      posts.filter((p) =>
        /(game|gaming|esports|pubg|free fire|valorant|minecraft|stream|গেমিং|গেম)/i.test(
          `${p.text || ''} ${p.feeling || ''}`
        )
      ),
    [posts]
  );
  const gamingGroups = useMemo(
    () =>
      groups.filter((g) =>
        /(game|gaming|esports|গেমিং)/i.test(`${g.name} ${g.category} ${g.description || ''}`)
      ),
    [groups]
  );
  const savedIds = useMemo(() => new Set(savedItems.map((s) => s.itemId)), [savedItems]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>Esomaz Gaming</span>
          </div>
          <h2 className="text-lg font-extrabold">Gaming Videos, Live & Communities</h2>
          <p className="text-xs text-white/85">
            Share clips, join gaming groups, or apply for the official Gaming Verified Badge.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreator}
          className="px-4 h-9 rounded-full bg-white text-emerald-700 text-xs font-bold cursor-pointer shrink-0"
        >
          Apply for Gaming Badge
        </button>
      </div>

      {gamingGroups.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
          <h3 className="text-sm font-bold">Gaming Groups ({gamingGroups.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {gamingGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onOpenGroup(g.id)}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
              >
                <UserAvatar src={g.profileImage} name={g.name} size={38} />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{g.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {g.membersCount || g.members.length} members
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {gamingPosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          No gaming posts yet. Post with the "🎮 Gaming" feeling to show up in the Gaming Hub!
        </div>
      ) : (
        <div className="space-y-4">
          {gamingPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              allUsers={allUsers}
              isAdmin={isAdmin}
              isSaved={savedIds.has(post.id)}
              isFollowing={followingIds.has(post.authorId)}
              onOpenProfile={onOpenProfile}
              onToggleSave={onToggleSave}
              onToggleFollowUser={onToggleFollowUser}
              onBlockUser={onBlockUser}
              onToast={onToast}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   5. MEMORIES / ON THIS DAY (/memories)
   ========================================================= */
export function MemoriesView({
  posts,
  currentUser,
  allUsers,
  isAdmin,
  savedItems,
  onOpenProfile,
  onToggleSave,
  onBlockUser,
  onToast,
}: {
  posts: PostItem[];
  currentUser: UserProfile;
  allUsers: UserProfile[];
  isAdmin: boolean;
  savedItems: SavedItem[];
  onOpenProfile: (uid: string) => void;
  onToggleSave: (post: PostItem) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const myPosts = useMemo(
    () => posts.filter((p) => p.authorId === currentUser.uid),
    [posts, currentUser.uid]
  );

  const onThisDay = useMemo(() => {
    const today = new Date();
    return myPosts.filter((p) => {
      const ms = toMillis(p.createdAt);
      if (!ms) return false;
      const d = new Date(ms);
      return (
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate() &&
        d.getFullYear() < today.getFullYear()
      );
    });
  }, [myPosts]);

  const savedIds = useMemo(() => new Set(savedItems.map((s) => s.itemId)), [savedItems]);
  const list = onThisDay.length > 0 ? onThisDay : myPosts.slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-600 text-white p-5 space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
          <Clock className="w-3.5 h-3.5" />
          <span>On This Day</span>
        </div>
        <h2 className="text-lg font-extrabold">Memories</h2>
        <p className="text-xs text-white/85">
          {onThisDay.length > 0
            ? `You have ${onThisDay.length} memories from this day in previous years.`
            : 'Look back at your recent posts and highlights on Esomaz.'}
        </p>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          Share posts and photos to start building your Esomaz Memories timeline.
        </div>
      ) : (
        <div className="space-y-4">
          {list.map((post) => (
            <div key={post.id} className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 px-1 flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-indigo-500" />
                <span>{formatRelativeTime(post.createdAt)}</span>
              </div>
              <PostCard
                post={post}
                currentUser={currentUser}
                allUsers={allUsers}
                isAdmin={isAdmin}
                isSaved={savedIds.has(post.id)}
                onOpenProfile={onOpenProfile}
                onToggleSave={onToggleSave}
                onBlockUser={onBlockUser}
                onToast={onToast}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   6. FEEDS FILTER VIEW (/feeds)
   ========================================================= */
export function FeedsFilterView({
  posts,
  currentUser,
  allUsers,
  friendIds,
  followingIds,
  blockedIds,
  savedItems,
  isAdmin,
  onOpenProfile,
  onToggleSave,
  onToggleFollowUser,
  onBlockUser,
  onToast,
}: {
  posts: PostItem[];
  currentUser: UserProfile;
  allUsers: UserProfile[];
  friendIds: Set<string>;
  followingIds: Set<string>;
  blockedIds: Set<string>;
  savedItems: SavedItem[];
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onToggleSave: (post: PostItem) => void;
  onToggleFollowUser: (targetUid: string, targetName: string) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'favorites' | 'friends' | 'groups' | 'pages'>('all');
  const savedIds = useMemo(() => new Set(savedItems.map((s) => s.itemId)), [savedItems]);

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (blockedIds.has(p.authorId)) return false;
      if (filter === 'favorites') return followingIds.has(p.authorId) || p.isAnnouncement;
      if (filter === 'friends') return friendIds.has(p.authorId);
      if (filter === 'groups') return p.communityType === 'group';
      if (filter === 'pages') return p.communityType === 'page';
      return true;
    });
  }, [posts, blockedIds, friendIds, followingIds, filter]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Feeds</h2>
          <p className="text-xs text-slate-500">Most Recent, Favorites, Friends, Groups & Pages</p>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'Most Recent' },
            { id: 'favorites', label: 'Favorites / Following' },
            { id: 'friends', label: 'Friends' },
            { id: 'groups', label: 'Groups' },
            { id: 'pages', label: 'Pages' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id as typeof filter)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                filter === t.id
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          No posts found in this feed filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={currentUser}
              allUsers={allUsers}
              isAdmin={isAdmin}
              isSaved={savedIds.has(post.id)}
              isFollowing={followingIds.has(post.authorId)}
              onOpenProfile={onOpenProfile}
              onToggleSave={onToggleSave}
              onToggleFollowUser={onToggleFollowUser}
              onBlockUser={onBlockUser}
              onToast={onToast}
            />
          ))}
        </div>
      )}
    </div>
  );
}
