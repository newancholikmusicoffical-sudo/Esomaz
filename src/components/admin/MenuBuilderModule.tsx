import React, { useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { GripVertical, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { DEFAULT_NAV_MENUS } from '../../featureCatalog';
import { DynamicIcon, ICON_NAMES, logAdminAudit } from '../../featureFlags';
import { FeatureFlag, NavMenuItem, NavPlacement, UserProfile } from '../../types';
import { Modal } from '../SharedUI';
import { ConfirmDialog, ToggleSwitch } from './AdminShared';

export function MenuBuilderModule({
  navMenus,
  features,
  currentUser,
  onToast,
}: {
  navMenus: NavMenuItem[];
  features: FeatureFlag[];
  currentUser: UserProfile;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [placement, setPlacement] = useState<'top' | 'sidebar' | 'bottom'>('sidebar');
  const [dragId, setDragId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NavMenuItem | null>(null);
  const [label, setLabel] = useState('');
  const [icon, setIcon] = useState('Home');
  const [route, setRoute] = useState('/');
  const [formPlacement, setFormPlacement] = useState<NavPlacement>('sidebar');
  const [visible, setVisible] = useState(true);
  const [requiresAdmin, setRequiresAdmin] = useState(false);
  const [featureKey, setFeatureKey] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<NavMenuItem | null>(null);

  const activeSource = navMenus.length > 0 ? navMenus : DEFAULT_NAV_MENUS;

  const items = useMemo(
    () =>
      activeSource
        .filter((m) => m.placement === placement || m.placement === 'all')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [activeSource, placement]
  );

  const openAdd = () => {
    setEditing(null);
    setLabel('');
    setIcon('Sparkles');
    setRoute('/');
    setFormPlacement(placement);
    setVisible(true);
    setRequiresAdmin(false);
    setFeatureKey('');
    setModalOpen(true);
  };

  const openEdit = (m: NavMenuItem) => {
    setEditing(m);
    setLabel(m.label);
    setIcon(m.icon);
    setRoute(m.route);
    setFormPlacement(m.placement);
    setVisible(m.visible);
    setRequiresAdmin(Boolean(m.requiresAdmin));
    setFeatureKey(m.featureKey || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !route.trim()) return;
    const id =
      editing?.id ||
      `${formPlacement}_${label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 40)}_${Date.now().toString(36).slice(-3)}`;

    try {
      await setDoc(
        doc(db, 'navMenus', id),
        {
          label: label.trim(),
          icon,
          route: route.trim(),
          placement: formPlacement,
          order: editing ? editing.order : items.length,
          visible,
          requiresAdmin,
          featureKey,
          createdAt: editing?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logAdminAudit(currentUser, editing ? 'Updated Menu Item' : 'Added Menu Item', 'menus', `${label} (${formPlacement})`);
      setModalOpen(false);
      onToast('success', 'Navigation updated live!');
    } catch {
      onToast('error', 'Failed to save menu item.');
    }
  };

  const handleResetDefaults = async () => {
    try {
      const batch = writeBatch(db);
      DEFAULT_NAV_MENUS.forEach((m) => {
        batch.set(
          doc(db, 'navMenus', m.id),
          {
            label: m.label,
            icon: m.icon,
            route: m.route,
            placement: m.placement,
            order: m.order,
            visible: m.visible,
            requiresAdmin: Boolean(m.requiresAdmin),
            featureKey: m.featureKey || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      });
      await batch.commit();
      await logAdminAudit(currentUser, 'Reset Navigation Menus', 'menus');
      onToast('success', 'Default navigation menus restored!');
    } catch {
      onToast('error', 'Could not reset menus.');
    }
  };

  const handleToggleVisible = async (m: NavMenuItem, next: boolean) => {
    try {
      await setDoc(
        doc(db, 'navMenus', m.id),
        {
          label: m.label,
          icon: m.icon,
          route: m.route,
          placement: m.placement,
          order: m.order,
          visible: next,
          requiresAdmin: Boolean(m.requiresAdmin),
          featureKey: m.featureKey || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      onToast('success', `${m.label} ${next ? 'shown' : 'hidden'} live.`);
    } catch {
      onToast('error', 'Could not update visibility.');
    }
  };

  const handleDrop = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const list = [...items];
    const fromIdx = list.findIndex((i) => i.id === dragId);
    const toIdx = list.findIndex((i) => i.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDragId(null);

    try {
      const batch = writeBatch(db);
      list.forEach((m, idx) => {
        if (navMenus.some((x) => x.id === m.id)) {
          batch.update(doc(db, 'navMenus', m.id), {
            order: idx,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'navMenus', m.id), {
            label: m.label,
            icon: m.icon,
            route: m.route,
            placement: m.placement,
            order: idx,
            visible: m.visible,
            requiresAdmin: Boolean(m.requiresAdmin),
            featureKey: m.featureKey || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
      onToast('success', 'Menu order saved live!');
    } catch {
      onToast('error', 'Could not reorder menu.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'navMenus', deleteTarget.id));
      await logAdminAudit(currentUser, 'Deleted Menu Item', 'menus', deleteTarget.label);
      onToast('info', `Removed "${deleteTarget.label}".`);
    } catch {
      onToast('error', 'Could not delete menu item.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">Menu & Navigation Builder</h2>
          <p className="text-xs text-slate-500">
            Rename, reorder, hide, or add items to the Top Bar, Left Sidebar, and Mobile Bottom Bar.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleResetDefaults()}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Seed / Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="px-3 py-2 rounded-xl bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Menu Item</span>
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {(['sidebar', 'top', 'bottom'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlacement(p)}
            className={`px-4 py-2 rounded-xl text-xs font-bold capitalize cursor-pointer ${
              placement === p
                ? 'bg-[#0866FF] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {p === 'sidebar' ? 'Left Sidebar' : p === 'top' ? 'Top Bar' : 'Bottom Bar'}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {items.map((m) => (
          <div
            key={m.id}
            draggable
            onDragStart={() => setDragId(m.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => void handleDrop(m.id)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
              <span className="w-8 h-8 rounded-lg bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center shrink-0">
                <DynamicIcon name={m.icon} className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate flex items-center gap-2">
                  <span>{m.label}</span>
                  {m.requiresAdmin && (
                    <span className="text-[10px] font-bold text-rose-600 bg-rose-500/10 px-1.5 py-0.5 rounded">
                      Admin
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 font-mono truncate">
                  {m.route}
                  {m.featureKey ? ` · flag: ${m.featureKey}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ToggleSwitch
                checked={m.visible}
                onChange={(next) => void handleToggleVisible(m, next)}
                label={`Toggle ${m.label}`}
              />
              <button
                type="button"
                onClick={() => openEdit(m)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Edit"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(m)}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                title="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Menu: ${editing.label}` : 'Add Menu Item'}
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Label *</label>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Route *</label>
              <input
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                required
                placeholder="/watch"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Icon</label>
              <select
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {ICON_NAMES.map((ic) => (
                  <option key={ic} value={ic}>{ic}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Placement</label>
              <select
                value={formPlacement}
                onChange={(e) => setFormPlacement(e.target.value as NavPlacement)}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="sidebar">Left Sidebar</option>
                <option value="top">Top Bar</option>
                <option value="bottom">Bottom Bar</option>
                <option value="all">All Bars</option>
              </select>
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">Link to Feature Flag (optional)</label>
            <select
              value={featureKey}
              onChange={(e) => setFeatureKey(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">None (Always obey Visible switch)</option>
              {features.map((f) => (
                <option key={f.id} value={f.key}>
                  {f.category} → {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-6 pt-1">
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
              Visible
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={requiresAdmin} onChange={(e) => setRequiresAdmin(e.target.checked)} />
              Admin Only
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0866FF] text-white font-bold cursor-pointer">Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Menu Item?"
        message={`Remove "${deleteTarget?.label}" from navigation?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
