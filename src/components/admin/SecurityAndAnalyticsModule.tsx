import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Activity, BarChart3, Download, History, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { db } from '../../firebase';
import { DEFAULT_SITE_SETTINGS } from '../../featureCatalog';
import { logAdminAudit } from '../../featureFlags';
import {
  AdminAuditLog,
  FeatureFlag,
  IpBlockEntry,
  NavMenuItem,
  PostItem,
  SecurityLogEntry,
  ShortItem,
  SiteSettingsConfig,
  UserProfile,
} from '../../types';
import { formatRelativeTime, toMillis } from '../../utils';
import { exportToCsv, PaginationBar, SimpleBarChart, StatCard } from './AdminShared';

export function SecurityCenterModule({
  siteConfig,
  securityLogs,
  ipBlocks,
  features,
  navMenus,
  currentUser,
  onToast,
}: {
  siteConfig: SiteSettingsConfig;
  securityLogs: SecurityLogEntry[];
  ipBlocks: IpBlockEntry[];
  features: FeatureFlag[];
  navMenus: NavMenuItem[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [ipInput, setIpInput] = useState('');
  const [ipReason, setIpReason] = useState('');
  const [spamText, setSpamText] = useState((siteConfig.spamWords || []).join(', '));
  const [rateLimit, setRateLimit] = useState(siteConfig.rateLimitPerMinute || 60);
  const [alertThreshold, setAlertThreshold] = useState(siteConfig.failedLoginAlertThreshold || 5);

  const handleAddIpBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipInput.trim()) return;
    try {
      await addDoc(collection(db, 'ipBlocks'), {
        ip: ipInput.trim(),
        reason: ipReason.trim() || 'Admin security block',
        blockedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'securityLogs'), {
        eventType: 'IP_BLOCKED',
        ip: ipInput.trim(),
        detail: `Blocked by ${currentUser.displayName}: ${ipReason.trim() || 'Manual block'}`,
        severity: 'warning',
        createdAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Blocked IP', 'security', `${ipInput.trim()} (${ipReason})`);
      setIpInput('');
      setIpReason('');
      onToast('success', 'IP added to block list.');
    } catch {
      onToast('error', 'Failed to block IP.');
    }
  };

  const handleSaveProtections = async () => {
    try {
      const words = spamText.split(',').map((w) => w.trim()).filter(Boolean);
      await setDoc(
        doc(db, 'settings', 'siteConfig'),
        {
          ...DEFAULT_SITE_SETTINGS,
          ...siteConfig,
          spamWords: words,
          rateLimitPerMinute: Number(rateLimit) || 60,
          failedLoginAlertThreshold: Number(alertThreshold) || 5,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAudit(currentUser, 'Updated Security Rules Config', 'security', `Spam words: ${words.length}, Rate: ${rateLimit}/min`);
      onToast('success', 'Security thresholds saved!');
    } catch {
      onToast('error', 'Failed to save security config.');
    }
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      siteConfig,
      features,
      navMenus,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `esomaz-admin-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', 'Config backup downloaded!');
  };

  const handleRestoreBackup = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        siteConfig?: SiteSettingsConfig;
        features?: FeatureFlag[];
        navMenus?: NavMenuItem[];
      };
      const batch = writeBatch(db);
      if (parsed.siteConfig) {
        batch.set(doc(db, 'settings', 'siteConfig'), {
          ...parsed.siteConfig,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
      if (Array.isArray(parsed.features)) {
        parsed.features.slice(0, 250).forEach((f) => {
          batch.set(doc(db, 'featureFlags', f.id), {
            ...f,
            updatedAt: serverTimestamp(),
          }, { merge: true });
        });
      }
      if (Array.isArray(parsed.navMenus)) {
        parsed.navMenus.slice(0, 100).forEach((m) => {
          batch.set(doc(db, 'navMenus', m.id), {
            ...m,
            updatedAt: serverTimestamp(),
          }, { merge: true });
        });
      }
      await batch.commit();
      await logAdminAudit(currentUser, 'Restored JSON Backup', 'security', file.name);
      onToast('success', 'Backup restored live!');
    } catch {
      onToast('error', 'Invalid backup JSON file.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-500" />
          Security Center
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Backup JSON
          </button>
          <label className="px-3 py-1.5 rounded-xl bg-[#0866FF] text-white font-bold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Restore JSON
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => void handleRestoreBackup(e.target.files?.[0] || null)}
            />
          </label>
        </div>
      </div>

      {/* Spam & Rate Limits */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
        <h3 className="font-bold">Spam Control & Rate Limits</h3>
        <textarea
          value={spamText}
          onChange={(e) => setSpamText(e.target.value)}
          rows={2}
          placeholder="Banned / spam words (comma-separated)"
          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold block mb-1">Rate Limit (requests / min)</label>
            <input type="number" value={rateLimit} onChange={(e) => setRateLimit(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
          <div>
            <label className="font-semibold block mb-1">Failed Login Alert Threshold</label>
            <input type="number" value={alertThreshold} onChange={(e) => setAlertThreshold(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
        </div>
        <button type="button" onClick={() => void handleSaveProtections()} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">
          Save Security Controls
        </button>
      </div>

      {/* IP Block List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
        <h3 className="font-bold">IP Block List ({ipBlocks.length})</h3>
        <form onSubmit={handleAddIpBlock} className="flex flex-wrap gap-2">
          <input value={ipInput} onChange={(e) => setIpInput(e.target.value)} placeholder="IP Address (e.g. 203.0.113.5)" className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
          <input value={ipReason} onChange={(e) => setIpReason(e.target.value)} placeholder="Reason" className="flex-1 min-w-[140px] h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
          <button type="submit" className="h-9 px-4 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">Block IP</button>
        </form>
        {ipBlocks.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ipBlocks.map((b) => (
              <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold">{b.ip}</span>
                  <span className="text-slate-500 ml-2">{b.reason}</span>
                </div>
                <button type="button" onClick={() => void deleteDoc(doc(db, 'ipBlocks', b.id))} className="p-1 text-rose-500 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security Event Logs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
        <h3 className="font-bold">Security & Login Logs ({securityLogs.length})</h3>
        {securityLogs.length === 0 ? (
          <p className="text-slate-400">No security alerts recorded yet.</p>
        ) : (
          securityLogs.slice(0, 20).map((s) => (
            <div key={s.id} className="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0 flex items-center justify-between gap-2">
              <div>
                <span className="font-bold">{s.eventType}</span> — {s.detail}
              </div>
              <span className="text-[10px] text-slate-400 shrink-0">{formatRelativeTime(s.createdAt)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AuditLogModule({
  auditLogs,
}: {
  auditLogs: AdminAuditLog[];
}) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const filtered = useMemo(
    () =>
      auditLogs.filter(
        (a) =>
          !q.trim() ||
          a.action.toLowerCase().includes(q.toLowerCase()) ||
          a.actorName.toLowerCase().includes(q.toLowerCase()) ||
          a.module.toLowerCase().includes(q.toLowerCase()) ||
          (a.details || '').toLowerCase().includes(q.toLowerCase())
      ),
    [auditLogs, q]
  );

  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-500" />
          Admin Audit Log ({auditLogs.length})
        </h2>
        <button
          type="button"
          onClick={() =>
            exportToCsv(
              'esomaz-audit-logs.csv',
              filtered.map((a) => ({
                actor: a.actorName,
                action: a.action,
                module: a.module,
                details: a.details || '',
                when: new Date(toMillis(a.createdAt)).toISOString(),
              }))
            )
          }
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
        placeholder="Filter by admin, action, module..."
        className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
      />
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left min-w-[560px]">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase text-slate-500">
            <tr>
              <th className="p-2.5">Who</th>
              <th className="p-2.5">Action</th>
              <th className="p-2.5">Module</th>
              <th className="p-2.5">Details</th>
              <th className="p-2.5">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {paged.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4 text-center text-slate-400">
                  No audit entries yet.
                </td>
              </tr>
            ) : (
              paged.map((a) => (
                <tr key={a.id}>
                  <td className="p-2.5 font-bold whitespace-nowrap">{a.actorName}</td>
                  <td className="p-2.5 font-semibold text-[#0866FF] whitespace-nowrap">{a.action}</td>
                  <td className="p-2.5 capitalize">{a.module}</td>
                  <td className="p-2.5 text-slate-500 max-w-xs truncate">{a.details || '-'}</td>
                  <td className="p-2.5 text-slate-400 whitespace-nowrap">{formatRelativeTime(a.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <PaginationBar page={page} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
    </div>
  );
}

export function AnalyticsModule({
  allUsers,
  posts,
  shorts,
}: {
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
}) {
  const verifiedCount = allUsers.filter((u) => u.isVerified).length;
  const onlineCount = allUsers.filter((u) => u.isOnline).length;
  const totalEngagement = posts.reduce(
    (s, p) => s + (p.likesCount || 0) + (p.commentsCount || 0) + (p.shareCount || 0),
    0
  );

  const last7Days = useMemo(() => {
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

  const userGrowth7d = useMemo(() => {
    const out: { label: string; value: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const count = allUsers.filter((u) => {
        const ms = toMillis(u.createdAt);
        return ms > 0 && new Date(ms).toISOString().slice(0, 10) === dayKey;
      }).length;
      out.push({ label, value: count });
    }
    return out;
  }, [allUsers]);

  const topPosts = useMemo(
    () =>
      [...posts]
        .sort(
          (a, b) =>
            (b.viewsCount || 0) + (b.likesCount || 0) * 3 - ((a.viewsCount || 0) + (a.likesCount || 0) * 3)
        )
        .slice(0, 5),
    [posts]
  );

  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-[#0866FF]" />
        Platform Analytics
      </h2>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Total Users" value={allUsers.length} icon={<Activity className="w-4 h-4" />} />
        <StatCard label="Online Now" value={onlineCount} tone="emerald" />
        <StatCard label="Verified Accounts" value={verifiedCount} tone="indigo" />
        <StatCard label="Total Engagement" value={totalEngagement} hint={`Across ${posts.length} posts & ${shorts.length} reels`} tone="amber" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <SimpleBarChart title="Posts Published (Last 7 Days)" data={last7Days} color="bg-[#0866FF]" />
        <SimpleBarChart title="New User Signups (Last 7 Days)" data={userGrowth7d} color="bg-emerald-500" />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
        <h3 className="font-bold">Top Performing Posts</h3>
        {topPosts.length === 0 ? (
          <p className="text-slate-400">No posts yet.</p>
        ) : (
          topPosts.map((p, i) => (
            <div key={p.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
              <div className="min-w-0 truncate">
                <span className="font-bold text-[#0866FF] mr-2">#{i + 1}</span>
                <span className="font-semibold">{p.authorName}:</span>{' '}
                <span className="text-slate-500">{p.text || `[${p.mediaType}]`}</span>
              </div>
              <div className="font-mono-num text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                {p.viewsCount || 0} views · {p.likesCount || 0} likes
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
