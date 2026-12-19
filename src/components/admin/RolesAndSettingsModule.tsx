import React, { useEffect, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Globe, HardDrive, Plus, Shield, SlidersHorizontal, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import {
  ADMIN_PERMISSION_MODULES,
  DEFAULT_SITE_SETTINGS,
  SEED_ROLES,
} from '../../featureCatalog';
import { logAdminAudit } from '../../featureFlags';
import {
  AdminRoleDefinition,
  LanguageCode,
  LanguagePack,
  SiteSettingsConfig,
  UserProfile,
} from '../../types';
import { ConfirmDialog, ToggleSwitch } from './AdminShared';

export function RolesPermissionsModule({
  roles,
  currentUser,
  onToast,
}: {
  roles: AdminRoleDefinition[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminRoleDefinition | null>(null);

  const displayRoles: AdminRoleDefinition[] =
    roles.length > 0 ? roles : (SEED_ROLES as AdminRoleDefinition[]);

  const handleSeedRoles = async () => {
    try {
      const batch = writeBatch(db);
      SEED_ROLES.forEach((r) => {
        batch.set(doc(db, 'adminRoles', r.id), {
          name: r.name,
          description: r.description || '',
          permissions: r.permissions,
          isSystem: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await logAdminAudit(currentUser, 'Seeded Admin Roles', 'roles');
      onToast('success', 'Default roles seeded!');
    } catch {
      onToast('error', 'Failed to seed roles.');
    }
  };

  const togglePerm = async (role: AdminRoleDefinition, perm: string) => {
    const nextPerms = { ...(role.permissions || {}), [perm]: !role.permissions?.[perm] };
    try {
      await setDoc(
        doc(db, 'adminRoles', role.id),
        {
          name: role.name,
          description: role.description || '',
          permissions: nextPerms,
          isSystem: Boolean(role.isSystem),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAudit(currentUser, 'Updated Role Permission', 'roles', `${role.name}: ${perm}=${nextPerms[perm]}`);
    } catch {
      onToast('error', 'Could not update permission.');
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    const id = newRoleName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);
    try {
      await setDoc(doc(db, 'adminRoles', id), {
        name: newRoleName.trim(),
        description: newRoleDesc.trim(),
        permissions: { dashboard: true },
        isSystem: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Created Role', 'roles', newRoleName.trim());
      setNewRoleName('');
      setNewRoleDesc('');
      onToast('success', `Role "${newRoleName}" created!`);
    } catch {
      onToast('error', 'Failed to create role.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#0866FF]" />
          Roles & Permissions
        </h2>
        <button
          type="button"
          onClick={() => void handleSeedRoles()}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
        >
          Seed Default Roles
        </button>
      </div>

      <form onSubmit={handleAddRole} className="flex flex-wrap gap-2 text-xs">
        <input
          value={newRoleName}
          onChange={(e) => setNewRoleName(e.target.value)}
          placeholder="New role name..."
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <input
          value={newRoleDesc}
          onChange={(e) => setNewRoleDesc(e.target.value)}
          placeholder="Role description"
          className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <button type="submit" className="px-3.5 h-9 rounded-xl bg-[#0866FF] text-white font-bold flex items-center gap-1 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Add Role
        </button>
      </form>

      <div className="space-y-3">
        {displayRoles.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-sm">{r.name}</div>
                <div className="text-[11px] text-slate-500">{r.description}</div>
              </div>
              {!r.isSystem && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(r)}
                  className="p-1.5 text-rose-500 rounded-lg hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ADMIN_PERMISSION_MODULES.map((m) => {
                const checked = Boolean(r.permissions?.[m]);
                return (
                  <label
                    key={m}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer capitalize ${
                      checked
                        ? 'border-[#0866FF]/40 bg-[#0866FF]/10 text-[#0866FF]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => void togglePerm(r, m)}
                    />
                    <span>{m}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Role?"
        message={`Delete custom role "${deleteTarget?.name}"?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteDoc(doc(db, 'adminRoles', deleteTarget.id));
          setDeleteTarget(null);
          onToast('info', 'Role deleted.');
        }}
      />
    </div>
  );
}

export function SiteSettingsModule({
  siteConfig,
  currentUser,
  onToast,
}: {
  siteConfig: SiteSettingsConfig;
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [form, setForm] = useState<SiteSettingsConfig>({ ...DEFAULT_SITE_SETTINGS, ...siteConfig });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({ ...DEFAULT_SITE_SETTINGS, ...siteConfig });
  }, [siteConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'siteConfig'), {
        ...form,
        minAge: Math.max(13, Number(form.minAge) || 13),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Updated Site Settings', 'settings', `Site: ${form.siteName}, Maintenance: ${form.maintenanceMode}`);
      onToast('success', 'Site settings saved live!');
    } catch {
      onToast('error', 'Failed to save site settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 text-xs">
      <h2 className="text-base font-bold flex items-center gap-2">
        <SlidersHorizontal className="w-4 h-4 text-[#0866FF]" />
        Site Settings
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="font-bold block mb-1">Site Name</label>
          <input value={form.siteName} onChange={(e) => setForm({ ...form, siteName: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Tagline</label>
          <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Logo URL</label>
          <input value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Favicon URL</label>
          <input value={form.faviconUrl} onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Primary Theme Color</label>
          <input type="color" value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} className="w-full h-9 px-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Default Language</label>
          <select value={form.defaultLanguage} onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value as LanguageCode })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
            <option value="en">English (Global)</option>
            <option value="bn">Bengali (বাংলা)</option>
            <option value="hi">Hindi</option>
            <option value="ur">Urdu</option>
            <option value="ar">Arabic</option>
          </select>
        </div>
        <div>
          <label className="font-bold block mb-1">Minimum Age Limit</label>
          <input type="number" min={13} max={25} value={form.minAge} onChange={(e) => setForm({ ...form, minAge: Number(e.target.value) })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">SEO Title</label>
          <input value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Terms URL</label>
          <input value={form.termsUrl} onChange={(e) => setForm({ ...form, termsUrl: e.target.value })} placeholder="https://..." className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Privacy Policy URL</label>
          <input value={form.privacyUrl} onChange={(e) => setForm({ ...form, privacyUrl: e.target.value })} placeholder="https://..." className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">SMTP Host (reference)</label>
          <input value={form.smtpHost} onChange={(e) => setForm({ ...form, smtpHost: e.target.value })} placeholder="smtp.example.com" className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">SMTP From Email</label>
          <input value={form.smtpFrom} onChange={(e) => setForm({ ...form, smtpFrom: e.target.value })} placeholder="noreply@esomaz.com" className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
      </div>

      <div>
        <label className="font-bold block mb-1">SEO Description</label>
        <textarea value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} rows={2} className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          { key: 'maintenanceMode', label: 'Maintenance Mode (Locks non-admins)' },
          { key: 'registrationEnabled', label: 'User Registration Enabled' },
          { key: 'googleLoginEnabled', label: 'Google Sign-In Enabled' },
          { key: 'phoneLoginEnabled', label: 'Phone OTP Sign-In Enabled' },
        ].map((item) => (
          <div key={item.key} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2">
            <span className="font-semibold">{item.label}</span>
            <ToggleSwitch
              checked={Boolean(form[item.key as keyof SiteSettingsConfig])}
              onChange={(v) => setForm((prev) => ({ ...prev, [item.key]: v }))}
            />
          </div>
        ))}
      </div>

      {form.maintenanceMode && (
        <div>
          <label className="font-bold block mb-1 text-rose-600">Maintenance Message</label>
          <textarea value={form.maintenanceMessage} onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })} rows={2} className="w-full p-2.5 rounded-xl border border-rose-300 bg-rose-50/40 dark:bg-rose-950/20" />
        </div>
      )}

      <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#0866FF] text-white font-bold cursor-pointer disabled:opacity-60">
        {saving ? 'Saving...' : 'Save Site Settings Live'}
      </button>
    </form>
  );
}

export function LanguageManagerModule({
  languagePacks,
  currentUser,
  onToast,
}: {
  languagePacks: LanguagePack[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nativeName, setNativeName] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [entryKey, setEntryKey] = useState('');
  const [entryVal, setEntryVal] = useState('');

  const selected = languagePacks.find((p) => p.id === selectedId) || languagePacks[0];

  const handleAddLang = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toLowerCase().replace(/[^a-z-]/g, '');
    if (!clean || !name.trim()) return;
    try {
      await setDoc(doc(db, 'languages', clean), {
        code: clean,
        name: name.trim(),
        nativeName: nativeName.trim() || name.trim(),
        isDefault: clean === 'en',
        enabled: true,
        entries: {
          brand: 'Esomaz',
          home: clean === 'bn' ? 'হোম' : 'Home',
          reels: clean === 'bn' ? 'রিলস' : 'Reels',
        },
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Added Language Pack', 'languages', clean);
      setCode('');
      setName('');
      setNativeName('');
      setSelectedId(clean);
      onToast('success', `Language "${name}" saved!`);
    } catch {
      onToast('error', 'Failed to add language.');
    }
  };

  const handleAddTranslation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !entryKey.trim()) return;
    try {
      await setDoc(
        doc(db, 'languages', selected.id),
        {
          code: selected.code,
          name: selected.name,
          nativeName: selected.nativeName,
          isDefault: selected.isDefault,
          enabled: selected.enabled,
          entries: { ...(selected.entries || {}), [entryKey.trim()]: entryVal },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setEntryKey('');
      setEntryVal('');
      onToast('success', 'Translation updated!');
    } catch {
      onToast('error', 'Could not save translation.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <h2 className="text-base font-bold flex items-center gap-2">
        <Globe className="w-4 h-4 text-emerald-600" />
        Language Manager
      </h2>

      <form onSubmit={handleAddLang} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. en, bn, es)" className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Bengali)" className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <input value={nativeName} onChange={(e) => setNativeName(e.target.value)} placeholder="Native (e.g. বাংলা)" className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        <button type="submit" className="h-9 px-4 rounded-xl bg-[#0866FF] text-white font-bold cursor-pointer">Add / Update Pack</button>
      </form>

      <div className="flex flex-wrap gap-2">
        {languagePacks.map((lp) => (
          <button
            key={lp.id}
            type="button"
            onClick={() => setSelectedId(lp.id)}
            className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
              selected?.id === lp.id ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
            }`}
          >
            {lp.name} ({lp.code})
          </button>
        ))}
      </div>

      {selected ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold">{selected.name} — {selected.nativeName}</span>
            <ToggleSwitch
              checked={selected.enabled}
              onChange={(next) =>
                void setDoc(
                  doc(db, 'languages', selected.id),
                  { ...selected, enabled: next, updatedAt: serverTimestamp() },
                  { merge: true }
                )
              }
            />
          </div>
          <form onSubmit={handleAddTranslation} className="flex flex-wrap gap-2">
            <input value={entryKey} onChange={(e) => setEntryKey(e.target.value)} placeholder="Key (e.g. home)" className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
            <input value={entryVal} onChange={(e) => setEntryVal(e.target.value)} placeholder="Translation value" className="flex-1 min-w-[160px] h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
            <button type="submit" className="h-9 px-4 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">Save Key</button>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {Object.entries(selected.entries || {}).map(([k, v]) => (
              <div key={k} className="py-1.5 flex items-center justify-between gap-2">
                <span className="font-mono text-slate-500">{k}</span>
                <span className="font-semibold">{v}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-slate-500">Add a language pack (e.g. <code>en</code> or <code>bn</code>) to start editing custom translation overrides.</p>
      )}
    </div>
  );
}

export function StorageMediaModule({
  siteConfig,
  postsCount,
  shortsCount,
  storiesCount,
  currentUser,
  onToast,
}: {
  siteConfig: SiteSettingsConfig;
  postsCount: number;
  shortsCount: number;
  storiesCount: number;
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [maxImg, setMaxImg] = useState(siteConfig.maxImageSizeMB || 10);
  const [maxVid, setMaxVid] = useState(siteConfig.maxVideoSizeMB || 50);
  const [types, setTypes] = useState(siteConfig.allowedFileTypes || 'image/jpeg,image/png,image/webp,video/mp4,video/webm');

  useEffect(() => {
    setMaxImg(siteConfig.maxImageSizeMB || 10);
    setMaxVid(siteConfig.maxVideoSizeMB || 50);
    setTypes(siteConfig.allowedFileTypes || 'image/jpeg,image/png,image/webp,video/mp4,video/webm');
  }, [siteConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(
        doc(db, 'settings', 'siteConfig'),
        {
          ...DEFAULT_SITE_SETTINGS,
          ...siteConfig,
          maxImageSizeMB: Number(maxImg) || 10,
          maxVideoSizeMB: Number(maxVid) || 50,
          allowedFileTypes: types.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAudit(currentUser, 'Updated Media Limits', 'storage', `Img: ${maxImg}MB, Vid: ${maxVid}MB`);
      onToast('success', 'Storage & media limits updated!');
    } catch {
      onToast('error', 'Failed to save media limits.');
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 text-xs">
      <h2 className="text-base font-bold flex items-center gap-2">
        <HardDrive className="w-4 h-4 text-cyan-600" />
        Storage & Media Controls
      </h2>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-slate-500">Post Records</div>
          <div className="text-lg font-extrabold font-mono-num">{postsCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-slate-500">Reels / Shorts</div>
          <div className="text-lg font-extrabold font-mono-num">{shortsCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="text-slate-500">Stories</div>
          <div className="text-lg font-extrabold font-mono-num">{storiesCount}</div>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="font-bold block mb-1">Max Image Upload (MB)</label>
          <input type="number" min={1} max={50} value={maxImg} onChange={(e) => setMaxImg(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
        <div>
          <label className="font-bold block mb-1">Max Video Upload (MB)</label>
          <input type="number" min={1} max={500} value={maxVid} onChange={(e) => setMaxVid(Number(e.target.value))} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
        </div>
      </div>
      <div>
        <label className="font-bold block mb-1">Allowed MIME Types (comma-separated)</label>
        <input value={types} onChange={(e) => setTypes(e.target.value)} className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
      </div>
      <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0866FF] text-white font-bold cursor-pointer">
        Save Media Settings
      </button>
    </form>
  );
}
