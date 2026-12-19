import React, { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Bell, Megaphone, Send, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { DEFAULT_BANNER_CONFIG } from '../../featureCatalog';
import { logAdminAudit } from '../../featureFlags';
import { BroadcastRecord, SiteBannerConfig, UserProfile } from '../../types';
import { formatRelativeTime } from '../../utils';
import { ToggleSwitch } from './AdminShared';

export function BroadcastModule({
  allUsers,
  broadcasts,
  currentUser,
  onToast,
}: {
  allUsers: UserProfile[];
  broadcasts: BroadcastRecord[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [channel, setChannel] = useState<BroadcastRecord['channel']>('in_app');
  const [audience, setAudience] = useState<BroadcastRecord['audience']>('all');
  const [scheduledAt, setScheduledAt] = useState('');
  const [sending, setSending] = useState(false);

  const templates = [
    { label: 'Maintenance Notice', title: 'Scheduled Maintenance', message: 'Esomaz will undergo brief maintenance shortly. Thank you for your patience.' },
    { label: 'New Feature', title: 'New Feature Released!', message: 'Check out our newest updates in the Menu Hub and Feed.' },
    { label: 'Creator Program', title: 'Monetization Update', message: 'Eligible creators can apply for verification badges and monetization in the Creator Dashboard.' },
  ];

  const getRecipients = () => {
    if (audience === 'verified') return allUsers.filter((u) => u.isVerified);
    if (audience === 'creators') return allUsers.filter((u) => u.monetizationStatus === 'approved' || u.badgeType === 'creator' || u.badgeType === 'short_creator');
    if (audience === 'admins') return allUsers.filter((u) => u.isAdmin || u.role === 'admin' || u.role === 'moderator');
    return allUsers;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      const recipients = getRecipients();
      const isScheduled = Boolean(scheduledAt);

      if (!isScheduled && channel === 'in_app') {
        // Send real Firestore notifications in safe batches (cap per broadcast at 250)
        const targets = recipients.slice(0, 250);
        const batch = writeBatch(db);
        targets.forEach((u) => {
          const nRef = doc(collection(db, 'notifications'));
          batch.set(nRef, {
            userId: u.uid,
            actorId: currentUser.uid,
            actorName: currentUser.displayName,
            actorPhoto: currentUser.photoURL || '',
            type: 'broadcast',
            message: `${title.trim()}: ${message.trim()}`.slice(0, 300),
            targetId: 'broadcast',
            isRead: false,
            createdAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }

      await addDoc(collection(db, 'broadcasts'), {
        title: title.trim(),
        message: message.trim(),
        channel,
        audience,
        sentBy: currentUser.uid,
        sentByName: currentUser.displayName,
        recipientCount: recipients.length,
        status: isScheduled ? 'scheduled' : 'sent',
        scheduledAt: scheduledAt || '',
        createdAt: serverTimestamp(),
      });

      await logAdminAudit(currentUser, isScheduled ? 'Scheduled Broadcast' : 'Sent Broadcast', 'broadcast', `${title} -> ${audience} (${recipients.length} users)`);
      setTitle('');
      setMessage('');
      setScheduledAt('');
      onToast('success', isScheduled ? 'Broadcast scheduled!' : `Sent to ${recipients.length} users!`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to send broadcast.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold flex items-center gap-2">
        <Bell className="w-4 h-4 text-[#0866FF]" />
        Notifications & Broadcast
      </h2>

      <div className="flex flex-wrap gap-1.5">
        {templates.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => {
              setTitle(tpl.title);
              setMessage(tpl.message);
            }}
            className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer hover:bg-[#0866FF]/10 hover:text-[#0866FF]"
          >
            Template: {tpl.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSend} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as BroadcastRecord['channel'])}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="in_app">In-App Notification</option>
            <option value="email">Email (Logged)</option>
            <option value="push">Push (Logged)</option>
          </select>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as BroadcastRecord['audience'])}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="all">All Users ({allUsers.length})</option>
            <option value="verified">Verified Only</option>
            <option value="creators">Monetized / Creators</option>
            <option value="admins">Admins & Moderators</option>
          </select>
          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            title="Optional schedule time"
          />
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="Broadcast title..."
          className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          rows={3}
          placeholder="Write your message to users..."
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <button
          type="submit"
          disabled={sending}
          className="px-4 py-2 rounded-xl bg-[#0866FF] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sending ? 'Sending...' : scheduledAt ? 'Schedule Broadcast' : 'Send Broadcast'}</span>
        </button>
      </form>

      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-500">Broadcast History ({broadcasts.length})</h3>
        {broadcasts.length === 0 ? (
          <p className="text-xs text-slate-400">No broadcasts sent yet.</p>
        ) : (
          broadcasts.map((b) => (
            <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold flex items-center gap-2">
                  <span>{b.title}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 capitalize">
                    {b.channel} · {b.audience} · {b.status}
                  </span>
                </div>
                <p className="text-slate-500 mt-0.5">{b.message}</p>
                <div className="text-[10px] text-slate-400 mt-1">
                  Sent to {b.recipientCount} users by {b.sentByName} · {formatRelativeTime(b.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void deleteDoc(doc(db, 'broadcasts', b.id))}
                className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function BannerAnnouncementModule({
  banner,
  currentUser,
  onToast,
}: {
  banner: SiteBannerConfig;
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [form, setForm] = useState<SiteBannerConfig>({ ...DEFAULT_BANNER_CONFIG, ...banner });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({ ...DEFAULT_BANNER_CONFIG, ...banner });
  }, [banner]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'siteBanner'), {
        ...form,
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Updated Site Banner', 'announcement', `${form.enabled ? 'ON' : 'OFF'} · ${form.title}`);
      onToast('success', 'Site-wide banner updated live!');
    } catch {
      onToast('error', 'Failed to save site banner.');
    } finally {
      setSaving(false);
    }
  };

  const toneStyle = {
    info: 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300',
    warning: 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300',
    success: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    danger: 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300',
  }[form.tone];

  return (
    <form onSubmit={handleSave} className="space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#0866FF]" />
          Site-Wide Banner / Popup
        </h2>
        <div className="flex items-center gap-2">
          <span className="font-semibold">{form.enabled ? 'Active' : 'Off'}</span>
          <ToggleSwitch checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} />
        </div>
      </div>

      {/* Live Preview */}
      {form.message && (
        <div className={`rounded-xl border p-3 ${toneStyle}`}>
          <div className="font-bold">{form.title || 'Announcement'}</div>
          <p className="mt-0.5">{form.message}</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="font-bold block mb-1">Display Type</label>
          <select
            value={form.displayType}
            onChange={(e) => setForm({ ...form, displayType: e.target.value as SiteBannerConfig['displayType'] })}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="banner">Top Site Banner</option>
            <option value="popup">Popup Modal</option>
          </select>
        </div>
        <div>
          <label className="font-bold block mb-1">Color Tone</label>
          <select
            value={form.tone}
            onChange={(e) => setForm({ ...form, tone: e.target.value as SiteBannerConfig['tone'] })}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="info">Info (Blue)</option>
            <option value="success">Success (Green)</option>
            <option value="warning">Warning (Amber)</option>
            <option value="danger">Alert (Red)</option>
          </select>
        </div>
      </div>

      <input
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        placeholder="Banner title"
        className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
      />
      <textarea
        value={form.message}
        onChange={(e) => setForm({ ...form, message: e.target.value })}
        rows={3}
        placeholder="Banner or popup message..."
        className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          value={form.ctaLabel}
          onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
          placeholder="CTA Button Label (optional)"
          className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <input
          value={form.ctaUrl}
          onChange={(e) => setForm({ ...form, ctaUrl: e.target.value })}
          placeholder="CTA Route or URL (e.g. /events)"
          className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
      </div>
      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2.5 rounded-xl bg-[#0866FF] text-white font-bold cursor-pointer disabled:opacity-60"
      >
        {saving ? 'Saving...' : 'Save Banner Live'}
      </button>
    </form>
  );
}
