import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copyright,
  Download,
  ExternalLink,
  Eye,
  FileText,
  KeyRound,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { db } from '../../firebase';
import { logAdminAudit } from '../../featureFlags';
import {
  CopyrightStrike,
  CopyrightStrikeStatus,
  PageItem,
  PrivacyDefaultsConfig,
  PublicCommentScope,
  UserProfile,
  VisibilityScope,
} from '../../types';
import { formatRelativeTime } from '../../utils';
import { Modal, UserAvatar } from '../SharedUI';
import { ConfirmDialog, exportToCsv, StatCard } from './AdminShared';

export const DEFAULT_PRIVACY_CONFIG: PrivacyDefaultsConfig = {
  followersVisibility: 'public',
  followingVisibility: 'public',
  friendsVisibility: 'public',
  whoCanFollow: 'public',
  publicPostComments: 'public',
  publicPostNotifications: 'public',
  publicProfileInfo: 'public',
};

function parseProfileQueryId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/profile\/([A-Za-z0-9_-]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

// =========================================================
// 1. PAGE ACCESS CONTROL (PAGES ONLY)
// =========================================================
export function PageAccessAdminModule({
  pages,
  allUsers,
  currentUser,
  onToast,
}: {
  pages: PageItem[];
  allUsers: UserProfile[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'editor' | 'moderator'>('editor');
  const [transferTarget, setTransferTarget] = useState<UserProfile | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) || null,
    [pages, selectedPageId]
  );

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.creatorName || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [pages, search]);

  const userMatches = useMemo(() => {
    const raw = lookupInput.trim();
    if (!raw) return [];
    const parsedId = parseProfileQueryId(raw).toLowerCase();
    const q = raw.toLowerCase();
    return allUsers
      .filter(
        (u) =>
          u.uid.toLowerCase() === parsedId ||
          u.uid.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [allUsers, lookupInput]);

  const handleAssignRole = async (page: PageItem, target: UserProfile, role: 'admin' | 'editor' | 'moderator') => {
    setBusy(true);
    try {
      const admins = new Set(page.admins || []);
      const editors = new Set(page.editors || []);
      const moderators = new Set(page.moderators || []);
      admins.delete(target.uid);
      editors.delete(target.uid);
      moderators.delete(target.uid);
      if (role === 'admin') admins.add(target.uid);
      else if (role === 'editor') editors.add(target.uid);
      else moderators.add(target.uid);

      await updateDoc(doc(db, 'pages', page.id), {
        admins: Array.from(admins),
        editors: Array.from(editors),
        moderators: Array.from(moderators),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(
        currentUser,
        `Assigned ${role} on Page`,
        'pageAccess',
        `Set ${target.displayName} (${target.uid}) as ${role}`,
        { id: page.id, label: page.name }
      );
      setLookupInput('');
      onToast('success', `${target.displayName} assigned as ${role} on "${page.name}".`);
    } catch {
      onToast('error', 'Failed to update page role.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveRole = async (page: PageItem, targetUid: string, targetName: string) => {
    if (targetUid === page.creatorId) {
      onToast('error', 'Transfer ownership before removing the page owner.');
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'pages', page.id), {
        admins: (page.admins || []).filter((id) => id !== targetUid),
        editors: (page.editors || []).filter((id) => id !== targetUid),
        moderators: (page.moderators || []).filter((id) => id !== targetUid),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(
        currentUser,
        'Removed Page role',
        'pageAccess',
        `Removed ${targetName} (${targetUid})`,
        { id: page.id, label: page.name }
      );
      onToast('success', `Removed ${targetName} from "${page.name}".`);
    } catch {
      onToast('error', 'Failed to remove role.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmTransfer = async () => {
    if (!selectedPage || !transferTarget) return;
    setBusy(true);
    try {
      const nextAdmins = Array.from(new Set([...(selectedPage.admins || []), transferTarget.uid]));
      await updateDoc(doc(db, 'pages', selectedPage.id), {
        creatorId: transferTarget.uid,
        creatorName: transferTarget.displayName,
        admins: nextAdmins,
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(
        currentUser,
        'Transferred Page ownership',
        'pageAccess',
        `New owner: ${transferTarget.displayName} (${transferTarget.uid})`,
        { id: selectedPage.id, label: selectedPage.name }
      );
      onToast('success', `Ownership transferred to ${transferTarget.displayName}.`);
      setTransferTarget(null);
    } catch {
      onToast('error', 'Failed to transfer ownership.');
    } finally {
      setBusy(false);
    }
  };

  const totalAdmins = pages.reduce((sum, p) => sum + (p.admins?.length || 0), 0);
  const totalEditors = pages.reduce((sum, p) => sum + (p.editors?.length || 0), 0);
  const totalMods = pages.reduce((sum, p) => sum + (p.moderators?.length || 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Pages" value={pages.length} icon={<FileText className="w-4 h-4" />} tone="blue" />
        <StatCard label="Page Admins" value={totalAdmins} icon={<UserCog className="w-4 h-4" />} tone="indigo" />
        <StatCard label="Page Editors" value={totalEditors} icon={<Users className="w-4 h-4" />} tone="emerald" />
        <StatCard label="Page Moderators" value={totalMods} icon={<ShieldCheck className="w-4 h-4" />} tone="amber" />
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Page Access Control Audit (Pages Only)
            </h3>
            <p className="text-xs text-slate-500">
              Inspect and manage Owner, Admin, Editor, and Moderator roles for every Page.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pages or owners..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Page</th>
                <th className="py-2 pr-3 font-semibold">Owner</th>
                <th className="py-2 pr-3 font-semibold">Admins</th>
                <th className="py-2 pr-3 font-semibold">Editors</th>
                <th className="py-2 pr-3 font-semibold">Moderators</th>
                <th className="py-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredPages.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{p.id}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{p.creatorName || 'Unknown'}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{p.creatorId}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono-num">{p.admins?.length || 0}</td>
                  <td className="py-2.5 pr-3 font-mono-num">{p.editors?.length || 0}</td>
                  <td className="py-2.5 pr-3 font-mono-num">{p.moderators?.length || 0}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedPageId(p.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0866FF]/10 text-[#0866FF] hover:bg-[#0866FF]/20 font-semibold cursor-pointer"
                    >
                      Manage Access
                    </button>
                  </td>
                </tr>
              ))}
              {filteredPages.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No pages match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(selectedPage)}
        onClose={() => {
          setSelectedPageId(null);
          setLookupInput('');
        }}
        title={`Page Access — ${selectedPage?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {selectedPage && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-slate-500">Current Page Owner</div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {selectedPage.creatorName} <span className="font-mono text-[10px] text-slate-400">({selectedPage.creatorId})</span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-bold text-[11px]">
                Pages Only
              </span>
            </div>

            {/* Current role members */}
            <div className="space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-100">Current Team Members</div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {[
                  ...(selectedPage.admins || []).map((uid) => ({ uid, role: 'admin' as const })),
                  ...(selectedPage.editors || []).map((uid) => ({ uid, role: 'editor' as const })),
                  ...(selectedPage.moderators || []).map((uid) => ({ uid, role: 'moderator' as const })),
                ].map(({ uid, role }) => {
                  const u = allUsers.find((usr) => usr.uid === uid);
                  const isOwner = uid === selectedPage.creatorId;
                  return (
                    <div
                      key={`${role}-${uid}`}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar src={u?.photoURL} name={u?.displayName || uid} size={32} />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{u?.displayName || uid}</div>
                          <div className="text-[10px] text-slate-400 uppercase font-bold">
                            {isOwner ? 'Owner / Admin' : role}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!isOwner && u && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setTransferTarget(u)}
                            className="px-2.5 py-1 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                          >
                            Make Owner
                          </button>
                        )}
                        {!isOwner && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRemoveRole(selectedPage, uid, u?.displayName || uid)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" /> Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Add / search member */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                Add or Update Member by Name, Profile ID, or URL
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Name, UID, or https://.../profile/UID"
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'admin' | 'editor' | 'moderator')}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="admin">Admin</option>
                  <option value="editor">Editor</option>
                  <option value="moderator">Moderator</option>
                </select>
              </div>
              {userMatches.length > 0 && (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {userMatches.map((u) => (
                    <div
                      key={u.uid}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar src={u.photoURL} name={u.displayName} size={32} />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{u.displayName}</div>
                          <div className="text-[10px] text-slate-400 font-mono truncate">{u.uid}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAssignRole(selectedPage, u, newRole)}
                        className="px-2.5 py-1 rounded-lg bg-[#0866FF] text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Assign {newRole}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(transferTarget)}
        title="Transfer Page Ownership?"
        danger={false}
        confirmLabel="Transfer Ownership"
        message={`Transfer ownership of "${selectedPage?.name || ''}" to ${transferTarget?.displayName || ''}? They will become the primary owner and Admin.`}
        onCancel={() => setTransferTarget(null)}
        onConfirm={handleConfirmTransfer}
      />
    </div>
  );
}

// =========================================================
// 2. PRIVACY & PUBLIC CONTENT CONTROLS
// =========================================================
export function PrivacyDefaultsAdminModule({
  privacyDefaults,
  allUsers,
  currentUser,
  onToast,
}: {
  privacyDefaults: PrivacyDefaultsConfig | null;
  allUsers: UserProfile[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [form, setForm] = useState<PrivacyDefaultsConfig>({
    ...DEFAULT_PRIVACY_CONFIG,
    ...(privacyDefaults || {}),
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({ ...DEFAULT_PRIVACY_CONFIG, ...(privacyDefaults || {}) });
  }, [privacyDefaults]);

  const usersWithOverrides = useMemo(
    () =>
      allUsers.filter(
        (u) => Boolean(u.settings?.connectionVisibility) || Boolean(u.settings?.publicContent)
      ),
    [allUsers]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'settings', 'privacyDefaults'),
        {
          ...form,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAudit(
        currentUser,
        'Updated global privacy defaults',
        'privacyControls',
        `followers:${form.followersVisibility}, whoCanFollow:${form.whoCanFollow}, comments:${form.publicPostComments}`
      );
      onToast('success', 'Global privacy defaults saved to settings/privacyDefaults.');
    } catch {
      onToast('error', 'Failed to save privacy defaults.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard label="Users With Custom Privacy" value={usersWithOverrides.length} icon={<Lock className="w-4 h-4" />} tone="blue" />
        <StatCard label="Default Follow Scope" value={form.whoCanFollow.toUpperCase()} icon={<Users className="w-4 h-4" />} tone="emerald" />
        <StatCard label="Default Comment Scope" value={form.publicPostComments.toUpperCase()} icon={<Eye className="w-4 h-4" />} tone="indigo" />
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-4 text-xs"
      >
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Platform Default Privacy & Public Content Settings
          </h3>
          <p className="text-xs text-slate-500">
            Stored in <span className="font-mono">settings/privacyDefaults</span> for baseline privacy behavior across Esomaz.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { key: 'followersVisibility', label: 'Default Followers List Visibility', options: ['public', 'friends', 'only_me'] },
            { key: 'followingVisibility', label: 'Default Following List Visibility', options: ['public', 'friends', 'only_me'] },
            { key: 'friendsVisibility', label: 'Default Friends List Visibility', options: ['public', 'friends', 'only_me'] },
            { key: 'publicProfileInfo', label: 'Default Public Profile Info Visibility', options: ['public', 'friends', 'only_me'] },
            { key: 'whoCanFollow', label: 'Default Who Can Follow Me', options: ['public', 'friends'] },
            { key: 'publicPostNotifications', label: 'Default Public Post Notifications', options: ['public', 'friends'] },
            { key: 'publicPostComments', label: 'Default Public Post Comments', options: ['public', 'friends', 'mentioned'] },
          ].map((field) => (
            <div key={field.key}>
              <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {field.label}
              </label>
              <select
                value={form[field.key as keyof PrivacyDefaultsConfig] as string}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    [field.key]: e.target.value as VisibilityScope | PublicCommentScope,
                  }))
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'only_me'
                      ? 'Only Me'
                      : opt === 'mentioned'
                      ? 'Profiles & Pages You Mention'
                      : opt.charAt(0).toUpperCase() + opt.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 h-10 rounded-lg bg-[#0866FF] hover:bg-[#0756D6] text-white font-bold disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Global Defaults'}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Users With Custom Privacy Overrides ({usersWithOverrides.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-semibold">User</th>
                <th className="py-2 pr-3 font-semibold">Followers</th>
                <th className="py-2 pr-3 font-semibold">Following</th>
                <th className="py-2 pr-3 font-semibold">Friends</th>
                <th className="py-2 pr-3 font-semibold">Who Can Follow</th>
                <th className="py-2 font-semibold">Post Comments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {usersWithOverrides.map((u) => {
                const cv = u.settings?.connectionVisibility;
                const pc = u.settings?.publicContent;
                return (
                  <tr key={u.uid}>
                    <td className="py-2 pr-3">
                      <div className="font-semibold">{u.displayName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{u.uid}</div>
                    </td>
                    <td className="py-2 pr-3 uppercase text-[11px]">{cv?.followers || 'public'}</td>
                    <td className="py-2 pr-3 uppercase text-[11px]">{cv?.following || 'public'}</td>
                    <td className="py-2 pr-3 uppercase text-[11px]">{cv?.friends || 'public'}</td>
                    <td className="py-2 pr-3 uppercase text-[11px]">{pc?.whoCanFollow || 'public'}</td>
                    <td className="py-2 uppercase text-[11px]">{pc?.publicPostComments || 'public'}</td>
                  </tr>
                );
              })}
              {usersWithOverrides.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    All users are currently using default privacy settings.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =========================================================
// 3. ACCOUNTS CENTER & SECURITY
// =========================================================
export function AccountsSecurityAdminModule({
  allUsers,
  pages,
  currentUser,
  onToast,
}: {
  allUsers: UserProfile[];
  pages: PageItem[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | '2fa' | 'passkey' | 'flagged'>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const pageCountsByOwner = useMemo(() => {
    const map: Record<string, number> = {};
    pages.forEach((p) => {
      const owners = new Set([p.creatorId, ...(p.admins || [])]);
      owners.forEach((uid) => {
        map[uid] = (map[uid] || 0) + 1;
      });
    });
    return map;
  }, [pages]);

  const stats = useMemo(() => {
    const twoFa = allUsers.filter((u) => u.twoFactorEnabled).length;
    const passkeys = allUsers.filter((u) => u.passkeyStatus === 'active').length;
    const pendingDel = allUsers.filter(
      (u) => u.accountStatus === 'deactivated' || u.accountStatus === 'deletion_requested'
    ).length;
    return { twoFa, passkeys, pendingDel };
  }, [allUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (filter === '2fa' && !u.twoFactorEnabled) return false;
      if (filter === 'passkey' && u.passkeyStatus !== 'active') return false;
      if (
        filter === 'flagged' &&
        u.accountStatus !== 'deactivated' &&
        u.accountStatus !== 'deletion_requested' &&
        !u.isBanned
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q)
      );
    });
  }, [allUsers, search, filter]);

  const handleSetAccountState = async (u: UserProfile, action: 'restore' | 'ban' | 'unban') => {
    setBusyUid(u.uid);
    try {
      const payload =
        action === 'restore'
          ? { accountStatus: 'active', isBanned: false, updatedAt: serverTimestamp() }
          : action === 'ban'
          ? { isBanned: true, updatedAt: serverTimestamp() }
          : { isBanned: false, updatedAt: serverTimestamp() };
      await updateDoc(doc(db, 'users', u.uid), payload);
      await logAdminAudit(
        currentUser,
        action === 'restore' ? 'Restored account' : action === 'ban' ? 'Banned user' : 'Unbanned user',
        'accountsSecurity',
        `User ${u.displayName} (${u.uid})`,
        { id: u.uid, label: u.displayName }
      );
      onToast(
        'success',
        action === 'restore'
          ? `${u.displayName} restored to Active.`
          : action === 'ban'
          ? `${u.displayName} suspended.`
          : `${u.displayName} unbanned.`
      );
    } catch {
      onToast('error', 'Failed to update account status.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Accounts" value={allUsers.length} icon={<Users className="w-4 h-4" />} tone="blue" />
        <StatCard label="2FA Enabled" value={stats.twoFa} icon={<ShieldCheck className="w-4 h-4" />} tone="emerald" />
        <StatCard label="Passkeys Registered" value={stats.passkeys} icon={<KeyRound className="w-4 h-4" />} tone="indigo" />
        <StatCard label="Deactivated / Del. Req." value={stats.pendingDel} icon={<AlertTriangle className="w-4 h-4" />} tone="rose" />
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Accounts Center & Security Overview
            </h3>
            <p className="text-xs text-slate-500">
              Monitor 2FA adoption, passkey status, linked pages, and deactivation/deletion requests.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            >
              <option value="all">All Users</option>
              <option value="2fa">2FA Enabled</option>
              <option value="passkey">Has Passkey</option>
              <option value="flagged">Deactivated / Banned</option>
            </select>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user..."
                className="h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'esomaz-accounts-security.csv',
                  filteredUsers.map((u) => ({
                    uid: u.uid,
                    name: u.displayName,
                    twoFactorEnabled: Boolean(u.twoFactorEnabled),
                    passkeyStatus: u.passkeyStatus || 'not_configured',
                    accountStatus: u.accountStatus || 'active',
                    isBanned: Boolean(u.isBanned),
                    linkedPages: pageCountsByOwner[u.uid] || 0,
                  }))
                )
              }
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-semibold">User</th>
                <th className="py-2 pr-3 font-semibold">2FA</th>
                <th className="py-2 pr-3 font-semibold">Passkey</th>
                <th className="py-2 pr-3 font-semibold">Linked Pages</th>
                <th className="py-2 pr-3 font-semibold">Account Status</th>
                <th className="py-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredUsers.map((u) => {
                const status = u.accountStatus || 'active';
                return (
                  <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <UserAvatar src={u.photoURL} name={u.displayName} size={32} />
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{u.displayName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{u.uid}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.twoFactorEnabled
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {u.twoFactorEnabled ? 'ON' : 'OFF'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] text-slate-600 dark:text-slate-300">
                      {u.passkeyStatus === 'active' ? 'Active' : 'Not configured'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-num">{pageCountsByOwner[u.uid] || 0}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : status === 'deactivated'
                              ? 'bg-amber-500/15 text-amber-600'
                              : 'bg-rose-500/15 text-rose-600'
                          }`}
                        >
                          {status.replace(/_/g, ' ')}
                        </span>
                        {u.isBanned && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                            BANNED
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      {(status !== 'active' || u.isBanned) && (
                        <button
                          type="button"
                          disabled={busyUid === u.uid}
                          onClick={() => handleSetAccountState(u, 'restore')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Restore Active
                        </button>
                      )}
                      {!u.isBanned && u.uid !== currentUser.uid && (
                        <button
                          type="button"
                          disabled={busyUid === u.uid}
                          onClick={() => handleSetAccountState(u, 'ban')}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 font-semibold cursor-pointer"
                        >
                          Ban
                        </button>
                      )}
                      {u.isBanned && (
                        <button
                          type="button"
                          disabled={busyUid === u.uid}
                          onClick={() => handleSetAccountState(u, 'unban')}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 font-semibold cursor-pointer"
                        >
                          Unban
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =========================================================
// 4. COPYRIGHT STRIKES & TOOLS
// =========================================================
export function CopyrightStrikesAdminModule({
  strikes,
  allUsers,
  currentUser,
  onToast,
}: {
  strikes: CopyrightStrike[];
  allUsers: UserProfile[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | CopyrightStrikeStatus>('all');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return strikes.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.reporterName.toLowerCase().includes(q) ||
        s.targetUserName.toLowerCase().includes(q) ||
        (s.contentTitle || '').toLowerCase().includes(q) ||
        s.contentId.toLowerCase().includes(q)
      );
    });
  }, [strikes, statusFilter, search]);

  const counts = useMemo(() => ({
    pending: strikes.filter((s) => s.status === 'pending').length,
    appeals: strikes.filter((s) => s.status === 'appeal_pending').length,
    issued: strikes.filter((s) => s.status === 'strike_issued' || s.status === 'content_removed').length,
    resolved: strikes.filter((s) => s.status === 'dismissed' || s.status === 'appeal_approved').length,
  }), [strikes]);

  const getStrikeCount = (uid: string) =>
    allUsers.find((u) => u.uid === uid)?.copyrightStrikesCount || 0;

  const runAction = async (
    s: CopyrightStrike,
    action: 'issue_strike' | 'remove_content' | 'dismiss' | 'approve_appeal' | 'reject_appeal' | 'suspend'
  ) => {
    setBusyId(s.id);
    const adminNote = (notes[s.id] ?? s.adminNote ?? '').trim().slice(0, 1000);
    try {
      if (action === 'issue_strike') {
        await updateDoc(doc(db, 'copyrightStrikes', s.id), {
          status: 'strike_issued',
          adminNote,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', s.targetUserId), {
          copyrightStrikesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        await logAdminAudit(currentUser, 'Issued copyright strike', 'copyrightStrikes', adminNote, {
          id: s.id,
          label: s.targetUserName,
        });
        onToast('success', `Strike issued to ${s.targetUserName}.`);
      } else if (action === 'remove_content') {
        const col = s.contentType === 'short' ? 'shorts' : 'posts';
        try {
          await deleteDoc(doc(db, col, s.contentId));
        } catch {
          // Content may already be deleted
        }
        await updateDoc(doc(db, 'copyrightStrikes', s.id), {
          status: 'content_removed',
          adminNote,
          updatedAt: serverTimestamp(),
        });
        await logAdminAudit(currentUser, 'Removed infringing content', 'copyrightStrikes', `${col}/${s.contentId}`, {
          id: s.id,
          label: s.contentTitle || s.contentId,
        });
        onToast('success', `Infringing ${s.contentType} removed.`);
      } else if (action === 'dismiss') {
        await updateDoc(doc(db, 'copyrightStrikes', s.id), {
          status: 'dismissed',
          adminNote,
          updatedAt: serverTimestamp(),
        });
        await logAdminAudit(currentUser, 'Dismissed copyright claim', 'copyrightStrikes', adminNote, {
          id: s.id,
          label: s.contentId,
        });
        onToast('success', 'Claim dismissed.');
      } else if (action === 'approve_appeal') {
        await updateDoc(doc(db, 'copyrightStrikes', s.id), {
          status: 'appeal_approved',
          adminNote,
          updatedAt: serverTimestamp(),
        });
        if (getStrikeCount(s.targetUserId) > 0) {
          await updateDoc(doc(db, 'users', s.targetUserId), {
            copyrightStrikesCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        await logAdminAudit(currentUser, 'Approved copyright appeal', 'copyrightStrikes', adminNote, {
          id: s.id,
          label: s.targetUserName,
        });
        onToast('success', `Appeal approved for ${s.targetUserName}.`);
      } else if (action === 'reject_appeal') {
        await updateDoc(doc(db, 'copyrightStrikes', s.id), {
          status: 'appeal_rejected',
          adminNote,
          updatedAt: serverTimestamp(),
        });
        await logAdminAudit(currentUser, 'Rejected copyright appeal', 'copyrightStrikes', adminNote, {
          id: s.id,
          label: s.targetUserName,
        });
        onToast('success', `Appeal rejected for ${s.targetUserName}.`);
      } else if (action === 'suspend') {
        await updateDoc(doc(db, 'users', s.targetUserId), {
          isBanned: true,
          updatedAt: serverTimestamp(),
        });
        await logAdminAudit(currentUser, 'Suspended repeat copyright offender', 'copyrightStrikes', adminNote, {
          id: s.targetUserId,
          label: s.targetUserName,
        });
        onToast('success', `${s.targetUserName} has been suspended.`);
      }
    } catch {
      onToast('error', 'Action failed. Check permissions or document status.');
    } finally {
      setBusyId(null);
    }
  };

  const statusTone = (status: CopyrightStrikeStatus) => {
    if (status === 'strike_issued' || status === 'content_removed' || status === 'appeal_rejected') {
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-400';
    }
    if (status === 'appeal_approved' || status === 'dismissed') {
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
    }
    if (status === 'appeal_pending') return 'bg-amber-500/15 text-amber-600 dark:text-amber-400';
    return 'bg-sky-500/15 text-sky-600 dark:text-sky-400';
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Pending Claims" value={counts.pending} icon={<Copyright className="w-4 h-4" />} tone="amber" />
        <StatCard label="Pending Appeals" value={counts.appeals} icon={<AlertTriangle className="w-4 h-4" />} tone="blue" />
        <StatCard label="Strikes / Removals" value={counts.issued} icon={<ShieldAlert className="w-4 h-4" />} tone="rose" />
        <StatCard label="Dismissed / Cleared" value={counts.resolved} icon={<CheckCircle2 className="w-4 h-4" />} tone="emerald" />
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Copyright Strikes & Infringement Claims
            </h3>
            <p className="text-xs text-slate-500">
              Review claims, issue strikes, remove infringing posts/shorts, resolve appeals, and suspend repeat offenders.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="appeal_pending">Appeal Pending</option>
              <option value="strike_issued">Strike Issued</option>
              <option value="content_removed">Content Removed</option>
              <option value="dismissed">Dismissed</option>
              <option value="appeal_approved">Appeal Approved</option>
              <option value="appeal_rejected">Appeal Rejected</option>
            </select>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reporter/accused..."
                className="h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {filtered.map((s) => {
            const strikeCount = getStrikeCount(s.targetUserId);
            return (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white uppercase">
                        {s.contentType}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">{s.contentId}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusTone(s.status)}`}>
                        {s.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Claimant: <strong>{s.reporterName}</strong> · Accused:{' '}
                      <strong>{s.targetUserName}</strong>{' '}
                      <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${strikeCount >= 3 ? 'bg-rose-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        {strikeCount} active strike{strikeCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{formatRelativeTime(s.createdAt)}</div>
                  </div>
                  {s.originalProofUrl && (
                    <a
                      href={s.originalProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-[#0866FF]/10 text-[#0866FF] font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Original Proof
                    </a>
                  )}
                </div>

                {s.contentTitle && (
                  <div className="text-slate-700 dark:text-slate-200 font-medium">{s.contentTitle}</div>
                )}
                <div className="text-slate-600 dark:text-slate-300">
                  <strong>Claim Reason:</strong> {s.reason}
                </div>
                {s.appealText && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
                    <strong>User Appeal:</strong> {s.appealText}
                  </div>
                )}

                <input
                  type="text"
                  value={notes[s.id] ?? s.adminNote ?? ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [s.id]: e.target.value }))}
                  placeholder="Optional admin resolution note..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />

                <div className="flex flex-wrap gap-2 pt-1">
                  {s.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => runAction(s, 'issue_strike')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Issue Strike
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => runAction(s, 'remove_content')}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove Content
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => runAction(s, 'dismiss')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                      >
                        Dismiss Claim
                      </button>
                    </>
                  )}
                  {s.status === 'strike_issued' && (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => runAction(s, 'remove_content')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove Content
                    </button>
                  )}
                  {s.status === 'appeal_pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => runAction(s, 'approve_appeal')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Approve Appeal
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => runAction(s, 'reject_appeal')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        Reject Appeal
                      </button>
                    </>
                  )}
                  {strikeCount >= 3 && s.targetUserId !== currentUser.uid && (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => runAction(s, 'suspend')}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-rose-950 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" /> Suspend Repeat Offender
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-500">
              No copyright claims found for the current filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
