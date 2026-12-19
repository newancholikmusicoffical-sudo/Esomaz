import React, { useEffect, useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { BadgeCheck, Calendar, Flag, MessageCircle, Search, Trash2, UsersRound } from 'lucide-react';
import { db } from '../../firebase';
import { DEFAULT_MESSENGER_CONFIG } from '../../featureCatalog';
import { logAdminAudit } from '../../featureFlags';
import {
  EventItem,
  GroupItem,
  MessengerControlConfig,
  PageItem,
  UserProfile,
} from '../../types';
import { ConfirmDialog, ToggleSwitch } from './AdminShared';

export function CommunitiesAdminModule({
  pages,
  groups,
  allUsers,
  currentUser,
  onToast,
}: {
  pages: PageItem[];
  groups: GroupItem[];
  allUsers: UserProfile[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [sub, setSub] = useState<'pages' | 'groups'>('pages');
  const [q, setQ] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'pages' | 'groups'; id: string; name: string } | null>(null);

  const filteredPages = useMemo(
    () =>
      pages.filter(
        (p) =>
          !q.trim() ||
          p.name.toLowerCase().includes(q.toLowerCase()) ||
          p.creatorName.toLowerCase().includes(q.toLowerCase())
      ),
    [pages, q]
  );

  const filteredGroups = useMemo(
    () =>
      groups.filter(
        (g) =>
          !q.trim() ||
          g.name.toLowerCase().includes(q.toLowerCase()) ||
          g.creatorName.toLowerCase().includes(q.toLowerCase())
      ),
    [groups, q]
  );

  const togglePageVerify = async (p: PageItem) => {
    try {
      await updateDoc(doc(db, 'pages', p.id), {
        isVerified: !p.isVerified,
        verificationStatus: !p.isVerified ? 'approved' : 'none',
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, `${!p.isVerified ? 'Verified' : 'Unverified'} Page`, 'communities', p.name, { id: p.id, label: p.name });
      onToast('success', `${p.name} ${!p.isVerified ? 'verified' : 'unverified'}.`);
    } catch {
      onToast('error', 'Could not update page verification.');
    }
  };

  const transferOwner = async (type: 'pages' | 'groups', itemId: string, name: string, newOwnerId: string) => {
    const newOwner = allUsers.find((u) => u.uid === newOwnerId);
    if (!newOwner) return;
    try {
      await updateDoc(doc(db, type, itemId), {
        creatorId: newOwner.uid,
        creatorName: newOwner.displayName,
        admins: [newOwner.uid],
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, `Transferred ${type === 'pages' ? 'Page' : 'Group'} Owner`, 'communities', `${name} -> ${newOwner.displayName}`);
      onToast('success', `Ownership transferred to ${newOwner.displayName}.`);
    } catch {
      onToast('error', 'Ownership transfer failed.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, deleteTarget.type, deleteTarget.id));
      await logAdminAudit(currentUser, `Deleted ${deleteTarget.type === 'pages' ? 'Page' : 'Group'}`, 'communities', deleteTarget.name);
      onToast('info', `Deleted "${deleteTarget.name}".`);
    } catch {
      onToast('error', 'Delete failed.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">Groups & Pages Management</h2>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSub('pages')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              sub === 'pages' ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            Pages ({pages.length})
          </button>
          <button
            type="button"
            onClick={() => setSub('groups')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              sub === 'groups' ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            <UsersRound className="w-3.5 h-3.5" />
            Groups ({groups.length})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${sub}...`}
          className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        />
      </div>

      <div className="space-y-2">
        {sub === 'pages' ? (
          filteredPages.length === 0 ? (
            <p className="text-xs text-slate-500">No pages found.</p>
          ) : (
            filteredPages.map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold flex items-center gap-1.5">
                    <span>{p.name}</span>
                    {p.isVerified && <BadgeCheck className="w-4 h-4 text-[#0866FF]" />}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {p.category} · Owner: {p.creatorName} · {p.followersCount || 0} followers
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={p.creatorId}
                    onChange={(e) => void transferOwner('pages', p.id, p.name, e.target.value)}
                    className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                    title="Change owner"
                  >
                    {allUsers.slice(0, 50).map((u) => (
                      <option key={u.uid} value={u.uid}>Owner: {u.displayName}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void togglePageVerify(p)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      p.isVerified ? 'bg-slate-200 dark:bg-slate-800' : 'bg-[#0866FF] text-white'
                    }`}
                  >
                    {p.isVerified ? 'Unverify' : 'Verify'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'pages', id: p.id, name: p.name })}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )
        ) : filteredGroups.length === 0 ? (
          <p className="text-xs text-slate-500">No groups found.</p>
        ) : (
          filteredGroups.map((g) => (
            <div key={g.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold">{g.name}</div>
                <div className="text-[11px] text-slate-500">
                  {g.category} · {g.privacy} · Owner: {g.creatorName} · {g.membersCount || g.members?.length || 0} members
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={g.creatorId}
                  onChange={(e) => void transferOwner('groups', g.id, g.name, e.target.value)}
                  className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                >
                  {allUsers.slice(0, 50).map((u) => (
                    <option key={u.uid} value={u.uid}>Owner: {u.displayName}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ type: 'groups', id: g.id, name: g.name })}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Community?"
        message={`Permanently delete "${deleteTarget?.name}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export function EventsAdminModule({
  events,
  currentUser,
  onToast,
}: {
  events: EventItem[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [q, setQ] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);

  const filtered = useMemo(
    () =>
      events.filter(
        (ev) =>
          !q.trim() ||
          ev.title.toLowerCase().includes(q.toLowerCase()) ||
          ev.hostName.toLowerCase().includes(q.toLowerCase())
      ),
    [events, q]
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'events', deleteTarget.id));
      await logAdminAudit(currentUser, 'Deleted Event', 'events', deleteTarget.title);
      onToast('info', `Deleted event "${deleteTarget.title}".`);
    } catch {
      onToast('error', 'Failed to delete event.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Calendar className="w-4 h-4 text-amber-500" />
          Events Management ({events.length})
        </h2>
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search events..."
          className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        />
      </div>
      {filtered.length === 0 ? (
        <p className="text-xs text-slate-500">No events found.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="font-bold truncate">{ev.title}</div>
                <div className="text-[11px] text-slate-500">
                  {ev.eventType} · {ev.dateTime} · Host: {ev.hostName} · Going: {ev.goingIds?.length || 0} · Interested: {ev.interestedIds?.length || 0}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(ev)}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Event?"
        message={`Permanently delete "${deleteTarget?.title}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export function MessengerControlsModule({
  config,
  currentUser,
  onToast,
}: {
  config: MessengerControlConfig;
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [form, setForm] = useState<MessengerControlConfig>({
    ...DEFAULT_MESSENGER_CONFIG,
    ...config,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({ ...DEFAULT_MESSENGER_CONFIG, ...config });
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'messengerConfig'), {
        ...form,
        maxFileSizeMB: Math.max(1, Number(form.maxFileSizeMB) || 10),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Updated Messenger Controls', 'messenger');
      onToast('success', 'Messenger controls saved live!');
    } catch {
      onToast('error', 'Failed to save Messenger controls.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <h2 className="text-base font-bold flex items-center gap-2">
        <MessageCircle className="w-4 h-4 text-indigo-500" />
        Messenger Controls
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        {[
          { key: 'callsEnabled', label: 'Voice & Video Calls' },
          { key: 'voiceMessagesEnabled', label: 'Voice Messages' },
          { key: 'groupChatEnabled', label: 'Group Chats' },
          { key: 'fileSendEnabled', label: 'Photo / File Sending' },
          { key: 'disappearingMessagesEnabled', label: 'Disappearing Messages' },
          { key: 'vanishModeEnabled', label: 'Vanish Mode' },
        ].map((item) => (
          <div
            key={item.key}
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
          >
            <span className="font-semibold">{item.label}</span>
            <ToggleSwitch
              checked={Boolean(form[item.key as keyof MessengerControlConfig])}
              onChange={(next) =>
                setForm((prev) => ({ ...prev, [item.key]: next }))
              }
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <label className="font-bold block mb-1">Max File Size (MB)</label>
          <input
            type="number"
            min={1}
            max={100}
            value={form.maxFileSizeMB}
            onChange={(e) => setForm({ ...form, maxFileSizeMB: Number(e.target.value) })}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="font-bold block mb-1">Privacy / Encryption Notice</label>
          <input
            type="text"
            value={form.e2eeNoticeText}
            onChange={(e) => setForm({ ...form, e2eeNoticeText: e.target.value })}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2.5 rounded-xl bg-[#0866FF] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
      >
        {saving ? 'Saving...' : 'Save Messenger Controls'}
      </button>
    </form>
  );
}
