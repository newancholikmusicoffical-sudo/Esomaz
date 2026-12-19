import React, { useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Copy,
  Database,
  Eye,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { db } from '../../firebase';
import { FEATURE_CATEGORIES, SEED_FEATURES, seedAdminCatalog } from '../../featureCatalog';
import { DynamicIcon, ICON_NAMES, logAdminAudit } from '../../featureFlags';
import { FeatureFlag, FeatureStatus, FeatureVisibility, UserProfile } from '../../types';
import { Modal } from '../SharedUI';
import { ConfirmDialog, ToggleSwitch } from './AdminShared';

const STATUS_BADGE: Record<FeatureStatus, string> = {
  enabled: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  disabled: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  hidden: 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
  coming_soon: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
};

const STATUS_LABEL: Record<FeatureStatus, string> = {
  enabled: 'Enabled',
  disabled: 'Disabled',
  hidden: 'Hidden',
  coming_soon: 'Coming Soon',
};

export function FeatureManagerModule({
  features,
  currentUser,
  onToast,
}: {
  features: FeatureFlag[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FeatureStatus>('all');
  const [visFilter, setVisFilter] = useState<'all' | FeatureVisibility>('all');
  const [seeding, setSeeding] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeatureFlag | null>(null);
  const [formKey, setFormKey] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formIcon, setFormIcon] = useState('Sparkles');
  const [formCat, setFormCat] = useState(FEATURE_CATEGORIES[0]);
  const [formStatus, setFormStatus] = useState<FeatureStatus>('enabled');
  const [formVis, setFormVis] = useState<FeatureVisibility>('all');
  const [formCountries, setFormCountries] = useState('');
  const [formParent, setFormParent] = useState('');
  const [formRoute, setFormRoute] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<FeatureFlag | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const allCategories = useMemo(() => {
    const custom = features
      .map((f) => f.category)
      .filter((c) => !FEATURE_CATEGORIES.includes(c));
    return ['ALL', ...FEATURE_CATEGORIES, ...Array.from(new Set(custom))];
  }, [features]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return features
      .filter((f) => {
        if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
        if (statusFilter !== 'all' && f.status !== statusFilter) return false;
        if (visFilter !== 'all' && f.visibility !== visFilter) return false;
        if (q) {
          return (
            f.name.toLowerCase().includes(q) ||
            f.key.toLowerCase().includes(q) ||
            (f.description || '').toLowerCase().includes(q) ||
            f.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [features, categoryFilter, statusFilter, visFilter, search]);

  const openAddModal = () => {
    setEditing(null);
    setFormKey('');
    setFormName('');
    setFormDesc('');
    setFormIcon('Sparkles');
    setFormCat(categoryFilter === 'ALL' ? 'Main Navigation' : categoryFilter);
    setFormStatus('enabled');
    setFormVis('all');
    setFormCountries('');
    setFormParent('');
    setFormRoute('');
    setModalOpen(true);
  };

  const openEditModal = (f: FeatureFlag) => {
    setEditing(f);
    setFormKey(f.key);
    setFormName(f.name);
    setFormDesc(f.description || '');
    setFormIcon(f.icon || 'Sparkles');
    setFormCat(f.category);
    setFormStatus(f.status);
    setFormVis(f.visibility);
    setFormCountries((f.targetCountries || []).join(', '));
    setFormParent(f.parentId || '');
    setFormRoute(f.route || '');
    setModalOpen(true);
  };

  const handleSeedAll = async () => {
    setSeeding(true);
    try {
      const res = await seedAdminCatalog(db, {
        includeMenus: true,
        includeRoles: true,
        includeSettings: true,
      });
      await logAdminAudit(
        currentUser,
        'Seeded Full Catalog',
        'features',
        `Seeded ${res.featuresCount} features, ${res.menusCount} nav menus, ${res.rolesCount} roles.`
      );
      onToast(
        'success',
        `Seeded ${res.featuresCount} features across all 19 categories!`
      );
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : 'Failed to seed catalog.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      onToast('error', 'Feature name is required.');
      return;
    }
    const cleanKey = (
      formKey.trim() ||
      `custom_${formName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')}`
    ).slice(0, 120);
    const id = editing ? editing.id : cleanKey.replace(/[^a-zA-Z0-9_-]/g, '_');

    setSaving(true);
    try {
      const countries = formCountries
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);

      await setDoc(
        doc(db, 'featureFlags', id),
        {
          key: cleanKey,
          name: formName.trim(),
          description: formDesc.trim(),
          icon: formIcon,
          category: formCat.trim() || 'Custom',
          status: formStatus,
          visibility: formVis,
          targetCountries: countries,
          order: editing ? editing.order : features.length,
          parentId: formParent,
          route: formRoute.trim(),
          createdAt: editing?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAudit(
        currentUser,
        editing ? 'Updated Feature Flag' : 'Created Feature Flag',
        'features',
        `${formName} (${formStatus}, ${formVis})`,
        { id, label: formName }
      );
      setModalOpen(false);
      onToast('success', editing ? 'Feature updated live!' : 'New feature added live!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not save feature.');
    } finally {
      setSaving(false);
    }
  };

  const toggleFeatureQuick = async (f: FeatureFlag, on: boolean) => {
    try {
      const nextStatus: FeatureStatus = on ? 'enabled' : 'disabled';
      await updateDoc(doc(db, 'featureFlags', f.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(
        currentUser,
        `Toggled Feature ${on ? 'ON' : 'OFF'}`,
        'features',
        `${f.name} -> ${nextStatus}`,
        { id: f.id, label: f.name }
      );
      onToast('success', `${f.name} is now ${on ? 'Enabled' : 'Disabled'}.`);
    } catch {
      onToast('error', 'Failed to toggle feature.');
    }
  };

  const handleDuplicate = async (f: FeatureFlag) => {
    const newId = `${f.id}_copy_${Date.now().toString(36).slice(-4)}`;
    try {
      await setDoc(doc(db, 'featureFlags', newId), {
        key: `${f.key}_copy_${Date.now().toString(36).slice(-3)}`,
        name: `${f.name} (Copy)`,
        description: f.description || '',
        icon: f.icon || 'Sparkles',
        category: f.category,
        status: f.status,
        visibility: f.visibility,
        targetCountries: f.targetCountries || [],
        order: (f.order ?? features.length) + 0.5,
        parentId: f.parentId || '',
        route: f.route || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAudit(currentUser, 'Duplicated Feature', 'features', f.name, {
        id: newId,
        label: `${f.name} (Copy)`,
      });
      onToast('success', `Duplicated "${f.name}".`);
    } catch {
      onToast('error', 'Could not duplicate feature.');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'featureFlags', deleteTarget.id));
      await logAdminAudit(currentUser, 'Deleted Feature', 'features', deleteTarget.name, {
        id: deleteTarget.id,
        label: deleteTarget.name,
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      onToast('info', `Deleted "${deleteTarget.name}".`);
    } catch {
      onToast('error', 'Could not delete feature.');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleBulkStatus = async (status: FeatureStatus) => {
    if (selectedIds.size === 0) return;
    try {
      const batch = writeBatch(db);
      selectedIds.forEach((id) => {
        batch.update(doc(db, 'featureFlags', id), {
          status,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await logAdminAudit(
        currentUser,
        `Bulk Updated ${selectedIds.size} Features`,
        'features',
        `Set status to ${status}`
      );
      onToast('success', `Updated ${selectedIds.size} features to ${STATUS_LABEL[status]}.`);
      setSelectedIds(new Set());
    } catch {
      onToast('error', 'Bulk update failed.');
    }
  };

  const handleBulkDeleteConfirmed = async () => {
    try {
      const batch = writeBatch(db);
      selectedIds.forEach((id) => {
        batch.delete(doc(db, 'featureFlags', id));
      });
      await batch.commit();
      await logAdminAudit(
        currentUser,
        `Bulk Deleted ${selectedIds.size} Features`,
        'features'
      );
      onToast('info', `Deleted ${selectedIds.size} features.`);
      setSelectedIds(new Set());
    } catch {
      onToast('error', 'Bulk delete failed.');
    } finally {
      setBulkDeleteOpen(false);
    }
  };

  const handleDropReorder = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const list = [...filtered];
    const fromIdx = list.findIndex((i) => i.id === dragId);
    const toIdx = list.findIndex((i) => i.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDragId(null);

    try {
      const batch = writeBatch(db);
      list.forEach((item, idx) => {
        batch.update(doc(db, 'featureFlags', item.id), {
          order: idx,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      onToast('success', 'Order updated live!');
    } catch {
      onToast('error', 'Could not reorder features.');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((f) => f.id)));
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Dynamic Feature & Option Manager ({features.length})
          </h2>
          <p className="text-xs text-slate-500">
            Changes sync live to Esomaz with zero code edits. Drag rows to reorder.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showPreview ? 'Hide Preview' : 'Live Preview'}</span>
          </button>
          <button
            type="button"
            onClick={handleSeedAll}
            disabled={seeding}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            <span>Seed All 19 Categories ({SEED_FEATURES.length})</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-3 py-2 rounded-xl bg-[#0866FF] hover:bg-[#0756D6] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Feature</span>
          </button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {allCategories.map((cat) => {
          const count =
            cat === 'ALL'
              ? features.length
              : features.filter((f) => f.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat === 'ALL' ? 'All' : cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Search + Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search feature name, key, description..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | FeatureStatus)}
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="all">All Status</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
          <option value="hidden">Hidden</option>
          <option value="coming_soon">Coming Soon</option>
        </select>
        <select
          value={visFilter}
          onChange={(e) => setVisFilter(e.target.value as 'all' | FeatureVisibility)}
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="all">All Visibility</option>
          <option value="verified">Verified Only</option>
          <option value="admin">Admin Only</option>
          <option value="country">Specific Country</option>
        </select>
      </div>

      {/* Bulk edit toolbar */}
      {selectedIds.size > 0 && (
        <div className="rounded-xl bg-[#0866FF]/10 border border-[#0866FF]/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#0866FF]">
            {selectedIds.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => handleBulkStatus('enabled')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">Enable</button>
            <button type="button" onClick={() => handleBulkStatus('disabled')} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer">Disable</button>
            <button type="button" onClick={() => handleBulkStatus('hidden')} className="px-2.5 py-1 rounded-lg bg-slate-600 text-white text-[11px] font-bold cursor-pointer">Hide</button>
            <button type="button" onClick={() => handleBulkStatus('coming_soon')} className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold cursor-pointer">Coming Soon</button>
            <button type="button" onClick={() => setBulkDeleteOpen(true)} className="px-2.5 py-1 rounded-lg border border-rose-500 text-rose-600 text-[11px] font-bold cursor-pointer">Delete</button>
            <button type="button" onClick={() => setSelectedIds(new Set())} className="px-2 py-1 text-[11px] font-semibold text-slate-600 cursor-pointer">Clear</button>
          </div>
        </div>
      )}

      {/* Optional Live Preview */}
      {showPreview && (
        <div className="rounded-xl border border-dashed border-[#0866FF]/50 bg-[#0866FF]/5 p-3 space-y-2">
          <div className="text-xs font-bold text-[#0866FF]">Live User View Preview ({categoryFilter})</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {filtered
              .filter((f) => f.status !== 'hidden' && f.status !== 'disabled')
              .slice(0, 12)
              .map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 flex items-center gap-2 text-xs"
                >
                  <DynamicIcon name={f.icon} className="w-4 h-4 text-[#0866FF] shrink-0" />
                  <span className="truncate font-semibold">{f.name}</span>
                  {f.status === 'coming_soon' && (
                    <span className="ml-auto text-[9px] font-bold text-amber-600 shrink-0">Soon</span>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Empty prompt */}
      {features.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
          <Database className="w-9 h-9 text-[#0866FF] mx-auto" />
          <h3 className="text-sm font-bold">No feature flags seeded yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click <strong>Seed All 19 Categories</strong> to populate Firestore with all {SEED_FEATURES.length} features, navigation bars, roles, and site defaults.
          </p>
          <button
            type="button"
            onClick={handleSeedAll}
            disabled={seeding}
            className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer"
          >
            {seeding ? 'Seeding...' : `Seed ${SEED_FEATURES.length} Features Now`}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs min-w-[720px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="p-2.5 w-8">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.size === filtered.length}
                    onChange={toggleSelectAllVisible}
                  />
                </th>
                <th className="p-2.5 w-8" />
                <th className="p-2.5">Feature</th>
                <th className="p-2.5">Category</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Visibility</th>
                <th className="p-2.5">ON/OFF</th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((f) => (
                <tr
                  key={f.id}
                  draggable
                  onDragStart={() => setDragId(f.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => void handleDropReorder(f.id)}
                  className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                    dragId === f.id ? 'opacity-50' : ''
                  }`}
                >
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(f.id)}
                      onChange={() => toggleSelect(f.id)}
                    />
                  </td>
                  <td className="p-2.5 text-slate-400 cursor-grab" title="Drag to reorder">
                    <GripVertical className="w-4 h-4" />
                  </td>
                  <td className="p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center shrink-0">
                        <DynamicIcon name={f.icon} className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {f.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono truncate">
                          {f.key}
                          {f.route ? ` · ${f.route}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {f.category}
                  </td>
                  <td className="p-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${STATUS_BADGE[f.status]}`}>
                      {STATUS_LABEL[f.status]}
                    </span>
                  </td>
                  <td className="p-2.5 capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {f.visibility}
                    {f.visibility === 'country' && f.targetCountries?.length
                      ? ` (${f.targetCountries.join(',')})`
                      : ''}
                  </td>
                  <td className="p-2.5">
                    <ToggleSwitch
                      checked={f.status === 'enabled'}
                      onChange={(on) => void toggleFeatureQuick(f, on)}
                      label={`Toggle ${f.name}`}
                    />
                  </td>
                  <td className="p-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(f)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        title="Edit / Rename"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(f)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(f)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Feature Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Feature: ${editing.name}` : 'Add New Feature / Option'}
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Display Name *</label>
              <input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
                placeholder="e.g. Reels Remix"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Unique Key</label>
              <input
                value={formKey}
                onChange={(e) => setFormKey(e.target.value)}
                disabled={Boolean(editing)}
                placeholder="auto-generated if empty"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="font-bold block mb-1">Description</label>
            <textarea
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              rows={2}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold block mb-1">Category</label>
              <input
                list="feature-cats"
                value={formCat}
                onChange={(e) => setFormCat(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <datalist id="feature-cats">
                {FEATURE_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="font-bold block mb-1">Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as FeatureStatus)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
                <option value="hidden">Hidden</option>
                <option value="coming_soon">Coming Soon</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Icon</label>
              <select
                value={formIcon}
                onChange={(e) => setFormIcon(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {ICON_NAMES.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Visibility</label>
              <select
                value={formVis}
                onChange={(e) => setFormVis(e.target.value as FeatureVisibility)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="all">All Users</option>
                <option value="verified">Verified Only</option>
                <option value="admin">Admin Only</option>
                <option value="country">Specific Country</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Target Route (optional)</label>
              <input
                value={formRoute}
                onChange={(e) => setFormRoute(e.target.value)}
                placeholder="/watch"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
          </div>

          {formVis === 'country' && (
            <div>
              <label className="font-bold block mb-1">Country Codes (comma-separated)</label>
              <input
                value={formCountries}
                onChange={(e) => setFormCountries(e.target.value)}
                placeholder="BD, IN, US"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          )}

          <div>
            <label className="font-bold block mb-1">Parent Feature (for sub-options)</label>
            <select
              value={formParent}
              onChange={(e) => setFormParent(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">None (Top-level feature)</option>
              {features
                .filter((f) => f.id !== editing?.id)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.category} → {f.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#0866FF] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Feature'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Feature?"
        message={`Remove "${deleteTarget?.name}" from the database? This updates live across the website immediately.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirmed()}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title="Delete Selected Features?"
        message={`Permanently delete ${selectedIds.size} selected feature records?`}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={() => void handleBulkDeleteConfirmed()}
      />
    </div>
  );
}
