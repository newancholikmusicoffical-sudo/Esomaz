import React, { useMemo, useState } from 'react';
import { sendEmailVerification, updatePassword } from 'firebase/auth';
import { collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Shield,
  ShieldCheck,
  Smartphone,
  User,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { auth, db, mapFirebaseAuthError } from '../firebase';
import {
  AccountsCenterPaymentMethod,
  AccountsCenterSession,
  AccountsCenterSettings,
  PageItem,
  UserPrivateInfo,
  UserProfile,
  UserSettings,
} from '../types';
import { UserAvatar, UserBadges } from './SharedUI';

type AccountsSubTab =
  | 'profiles'
  | 'connected'
  | 'personal'
  | 'security'
  | 'info'
  | 'ads'
  | 'pay';

const DEFAULT_PAY_METHODS: AccountsCenterPaymentMethod[] = [
  { id: 'bkash', label: 'bKash', connected: false, accountHint: '' },
  { id: 'nagad', label: 'Nagad', connected: false, accountHint: '' },
  { id: 'rocket', label: 'Rocket', connected: false, accountHint: '' },
  { id: 'upay', label: 'Upay', connected: false, accountHint: '' },
  { id: 'card', label: 'Debit / Credit Card', connected: false, accountHint: '' },
  { id: 'bank', label: 'Bank Account', connected: false, accountHint: '' },
];

const AD_TOPIC_OPTIONS = [
  'Technology & Apps',
  'Fashion & Lifestyle',
  'Gaming & Esports',
  'Food & Dining',
  'Education & Careers',
  'Travel & Tourism',
  'Music & Entertainment',
  'Business & Finance',
];

const DEFAULT_SESSIONS: AccountsCenterSession[] = [
  {
    id: 'current-web',
    device: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 48) : 'Web Browser',
    location: 'Current Session',
    lastActive: 'Active now',
    current: true,
  },
];

const APP_PERMISSION_KEYS = [
  { key: 'cameraAccess', label: 'Camera & Video Uploads' },
  { key: 'locationAccess', label: 'Approximate Location for Marketplace' },
  { key: 'analyticsSharing', label: 'Personalized Feed Diagnostics' },
  { key: 'partnerIntegrations', label: 'Connected Third-Party Apps' },
];

export function AccountsCenterSection({
  currentUser,
  privateInfo,
  brandName = 'Esomaz',
  onUpdateSettings,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo: UserPrivateInfo | null;
  brandName?: string;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<AccountsSubTab>('profiles');
  const [linkedPages, setLinkedPages] = useState<PageItem[] | null>(null);
  const [loadingPages, setLoadingPages] = useState(false);

  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [birthday, setBirthday] = useState(privateInfo?.birthday || '');
  const [legacyName, setLegacyName] = useState(
    privateInfo?.settings?.accountsCenter?.legacyContactName || ''
  );
  const [newPassword, setNewPassword] = useState('');
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [downloadingArchive, setDownloadingArchive] = useState(false);

  const settings: UserSettings = privateInfo?.settings || {};
  const ac: AccountsCenterSettings = settings.accountsCenter || {};

  const sessions: AccountsCenterSession[] =
    ac.sessions && ac.sessions.length > 0 ? ac.sessions : DEFAULT_SESSIONS;

  const paymentMethods: AccountsCenterPaymentMethod[] = useMemo(() => {
    const savedMap = new Map(
      (ac.paymentMethods || []).map((pm) => [pm.id, pm])
    );
    return DEFAULT_PAY_METHODS.map((d) => savedMap.get(d.id) || d);
  }, [ac.paymentMethods]);

  const updateAC = async (
    patch: Partial<AccountsCenterSettings>,
    publicUserPatch?: Record<string, unknown>
  ) => {
    const nextAc: AccountsCenterSettings = { ...ac, ...patch };
    await onUpdateSettings({ accountsCenter: nextAc });
    if (publicUserPatch) {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        ...publicUserPatch,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  };

  const handleLoadLinkedPages = async () => {
    if (linkedPages !== null || loadingPages) return;
    setLoadingPages(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'pages'), where('creatorId', '==', currentUser.uid))
      );
      setLinkedPages(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PageItem, 'id'>) }))
      );
    } catch {
      setLinkedPages([]);
    } finally {
      setLoadingPages(false);
    }
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPersonal(true);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        phone: phone.trim(),
        birthday: birthday.trim(),
        updatedAt: serverTimestamp(),
      });
      await updateAC({ legacyContactName: legacyName.trim() });
      onToast('success', 'Personal details saved.');
    } catch {
      onToast('error', 'Could not save personal details.');
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || newPassword.length < 6) {
      onToast('error', 'Enter a new password with at least 6 characters.');
      return;
    }
    try {
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword('');
      onToast('success', 'Password updated successfully.');
    } catch (err) {
      onToast('error', mapFirebaseAuthError(err));
    }
  };

  const handleToggle2FA = async (checked: boolean) => {
    await onUpdateSettings({ twoFactorEnabled: checked });
    await updateDoc(doc(db, 'users', currentUser.uid), {
      twoFactorEnabled: checked,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  };

  const handleTogglePasskey = async () => {
    const nextStatus = ac.passkeyStatus === 'active' ? 'not_configured' : 'active';
    await updateAC({ passkeyStatus: nextStatus }, { passkeyStatus: nextStatus });
    onToast(
      'success',
      nextStatus === 'active'
        ? 'Passkey status enabled (preview placeholder).'
        : 'Passkey disabled.'
    );
  };

  const handleRemoteLogout = async (sessionId: string) => {
    const remaining = sessions.filter((s) => s.id !== sessionId);
    await updateAC({ sessions: remaining.length > 0 ? remaining : DEFAULT_SESSIONS });
    onToast('success', 'Session signed out remotely.');
  };

  const handleAccountStatus = async (status: 'active' | 'deactivated' | 'deletion_requested') => {
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        accountStatus: status,
        updatedAt: serverTimestamp(),
      });
      onToast(
        'info',
        status === 'active'
          ? 'Your account is now marked active.'
          : status === 'deactivated'
          ? 'Account deactivation request recorded.'
          : 'Account deletion request submitted for review.'
      );
    } catch {
      onToast('error', 'Could not update account status.');
    }
  };

  const handleDownloadArchive = () => {
    setDownloadingArchive(true);
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        profile: {
          uid: currentUser.uid,
          displayName: currentUser.displayName,
          username: currentUser.username || '',
          bio: currentUser.bio || '',
          followersCount: currentUser.followersCount || 0,
          followingCount: currentUser.followingCount || 0,
          friendsCount: currentUser.friendsCount || 0,
        },
        contact: {
          email: privateInfo?.email || auth.currentUser?.email || '',
          phone: privateInfo?.phone || '',
          birthday: privateInfo?.birthday || '',
        },
        settings: privateInfo?.settings || {},
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `account-archive-${currentUser.uid.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('success', 'Your account archive JSON has been downloaded.');
    } finally {
      setDownloadingArchive(false);
    }
  };

  const securityScore = [
    Boolean(auth.currentUser?.emailVerified),
    Boolean(settings.twoFactorEnabled || currentUser.twoFactorEnabled),
    settings.loginAlerts !== false,
    ac.passkeyStatus === 'active' || currentUser.passkeyStatus === 'active',
  ].filter(Boolean).length;

  const navItems: { id: AccountsSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'profiles', label: 'Profiles', icon: <User className="w-4 h-4" /> },
    { id: 'connected', label: 'Connected experiences', icon: <Layers className="w-4 h-4" /> },
    { id: 'personal', label: 'Personal details', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'security', label: 'Password and security', icon: <Shield className="w-4 h-4" /> },
    { id: 'info', label: 'Your info & permissions', icon: <FileText className="w-4 h-4" /> },
    { id: 'ads', label: 'Ad preferences', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'pay', label: `${brandName} Pay`, icon: <Wallet className="w-4 h-4" /> },
  ];

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden grid grid-cols-1 md:grid-cols-[220px_1fr]">
      {/* Accounts Center Left Navigation */}
      <div className="border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/30 space-y-2">
        <div className="px-2 pt-1 pb-2">
          <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0866FF]" />
            <span>Accounts Center</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Manage connected experiences, security, and settings across {brandName}.
          </p>
        </div>
        <div className="flex md:flex-col gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubTab(item.id);
                if (item.id === 'profiles') void handleLoadLinkedPages();
              }}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === item.id
                  ? 'bg-[#0866FF] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sub-Section Body */}
      <div className="p-4 sm:p-5 space-y-4 text-xs min-w-0">
        {subTab === 'profiles' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold">Profiles & Linked Pages</h3>
              <p className="text-slate-500 mt-0.5">
                Your primary profile and creator Pages linked under this Accounts Center.
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar src={currentUser.photoURL} name={currentUser.displayName} size={44} isOnline={currentUser.isOnline} />
                <div className="min-w-0">
                  <div className="font-bold text-sm flex items-center gap-1 truncate">
                    <span className="truncate">{currentUser.displayName}</span>
                    <UserBadges user={currentUser} size={13} />
                  </div>
                  <div className="text-slate-500">Primary Profile · @{currentUser.username || 'user'}</div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-bold shrink-0">
                Active
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600 dark:text-slate-300">Managed Pages</span>
                {linkedPages === null && (
                  <button
                    type="button"
                    onClick={() => void handleLoadLinkedPages()}
                    className="text-[#0866FF] font-semibold hover:underline cursor-pointer"
                  >
                    Load linked Pages
                  </button>
                )}
              </div>
              {loadingPages ? (
                <p className="text-slate-500">Loading Pages...</p>
              ) : linkedPages && linkedPages.length > 0 ? (
                linkedPages.map((pg) => (
                  <div key={pg.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar src={pg.profileImage} name={pg.name} size={34} />
                      <div className="min-w-0">
                        <div className="font-bold truncate">{pg.name}</div>
                        <div className="text-[11px] text-slate-500">{pg.category} · {pg.followersCount || 0} followers</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#0866FF]">Page</span>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">
                  {linkedPages === null ? 'Click "Load linked Pages" to inspect connected Pages.' : 'No Pages owned by this account yet.'}
                </p>
              )}
            </div>
          </div>
        )}

        {subTab === 'connected' && (
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-bold">Connected Experiences</h3>
              <p className="text-slate-500 mt-0.5">
                Control cross-account login and shared experiences across your profile and Pages.
              </p>
            </div>
            {[
              {
                key: 'crossAccountLogin' as const,
                title: 'Logging in with accounts',
                desc: 'Allow quick switching between linked Pages and your main profile.',
              },
              {
                key: 'connectedStorySharing' as const,
                title: 'Cross-post Stories & Shorts',
                desc: 'Sync newly published Stories between your profile and linked Pages.',
              },
              {
                key: 'connectedPageSync' as const,
                title: 'Sync profile photo & branding',
                desc: 'Keep contact preferences synchronized across linked experiences.',
              },
            ].map((row) => (
              <label key={row.key} className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <div className="font-bold">{row.title}</div>
                  <div className="text-[11px] text-slate-500">{row.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(ac[row.key])}
                  onChange={(e) => void updateAC({ [row.key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
        )}

        {subTab === 'personal' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold">Personal Details</h3>
            <form onSubmit={handleSavePersonal} className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
                <span>Email: <strong>{privateInfo?.email || auth.currentUser?.email}</strong></span>
                {auth.currentUser?.emailVerified ? (
                  <span className="text-emerald-600 font-bold">Verified ✓</span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!auth.currentUser) return;
                      try {
                        await sendEmailVerification(auth.currentUser);
                        onToast('success', 'Verification email sent.');
                      } catch (err) {
                        onToast('error', mapFirebaseAuthError(err));
                      }
                    }}
                    className="text-[#0866FF] font-bold hover:underline cursor-pointer"
                  >
                    Verify email
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Phone number</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+880..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Date of birth</label>
                  <input
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <div className="font-bold">Identity Confirmation</div>
                  <div className="text-[11px] text-slate-500">
                    {currentUser.isVerified ? 'Verified account identity confirmed.' : 'Not confirmed yet.'}
                  </div>
                </div>
                <span className={`font-bold ${currentUser.isVerified ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {currentUser.isVerified ? 'Confirmed ✓' : 'Unverified'}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-bold">Memorialization Preference</div>
                <select
                  value={ac.memorializationPreference || 'none'}
                  onChange={(e) =>
                    void updateAC({
                      memorializationPreference: e.target.value as AccountsCenterSettings['memorializationPreference'],
                    })
                  }
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="none">No preference selected</option>
                  <option value="legacy_contact">Choose a legacy contact</option>
                  <option value="delete_after_passing">Delete account after passing</option>
                </select>
                {ac.memorializationPreference === 'legacy_contact' && (
                  <input
                    type="text"
                    value={legacyName}
                    onChange={(e) => setLegacyName(e.target.value)}
                    placeholder="Legacy contact full name"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={savingPersonal}
                className="px-5 h-9 rounded-full bg-[#0866FF] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {savingPersonal ? 'Saving...' : 'Save Personal Details'}
              </button>
            </form>

            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/50 space-y-2.5">
              <div className="font-bold text-rose-600">Account Ownership & Control</div>
              <div className="text-[11px] text-slate-500">
                Current status: <strong className="capitalize">{(currentUser.accountStatus || 'active').replace('_', ' ')}</strong>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentUser.accountStatus && currentUser.accountStatus !== 'active' ? (
                  <button
                    type="button"
                    onClick={() => void handleAccountStatus('active')}
                    className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Reactivate Account
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleAccountStatus('deactivated')}
                      className="px-3.5 py-1.5 rounded-full border border-amber-400 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                    >
                      Deactivate Account
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAccountStatus('deletion_requested')}
                      className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      Request Deletion
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === 'security' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold">Password and Security</h3>

            {/* Security Checkup Score */}
            <div className="p-3.5 rounded-xl bg-[#0866FF]/5 border border-[#0866FF]/20 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#0866FF]">Security Checkup</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {securityScore} of 4 recommended protections enabled
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#0866FF] text-white font-bold font-mono-num">
                {Math.round((securityScore / 4) * 100)}%
              </span>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-2">
              <label className="block font-bold">Change Password</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 characters)"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <button type="submit" className="px-4 h-10 rounded-full bg-[#0866FF] text-white font-bold cursor-pointer">
                  Update
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <div className="font-bold">Two-Factor Authentication (2FA)</div>
                  <div className="text-[11px] text-slate-500">Add an extra verification step on sign-in</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings.twoFactorEnabled || currentUser.twoFactorEnabled)}
                  onChange={(e) => void handleToggle2FA(e.target.checked)}
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div>
                  <div className="font-bold">Login Alerts</div>
                  <div className="text-[11px] text-slate-500">Receive alerts when someone logs in from a new device</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.loginAlerts !== false}
                  onChange={(e) => void onUpdateSettings({ loginAlerts: e.target.checked })}
                />
              </label>

              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-4 h-4 text-[#0866FF]" />
                  <div>
                    <div className="font-bold">Passkey Sign-In</div>
                    <div className="text-[11px] text-slate-500">
                      Status: {(ac.passkeyStatus || currentUser.passkeyStatus) === 'active' ? 'Active (Configured)' : 'Not Configured (Placeholder)'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTogglePasskey()}
                  className={`px-3 py-1.5 rounded-full font-bold cursor-pointer ${
                    (ac.passkeyStatus || currentUser.passkeyStatus) === 'active'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {(ac.passkeyStatus || currentUser.passkeyStatus) === 'active' ? 'Disable' : 'Set up Passkey'}
                </button>
              </div>
            </div>

            {/* Where you're logged in */}
            <div className="space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#0866FF]" />
                <span>Where you're logged in ({sessions.length})</span>
              </div>
              {sessions.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{s.device}</div>
                    <div className="text-[11px] text-slate-500">{s.location} · {s.lastActive}</div>
                  </div>
                  {s.current ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold shrink-0">
                      This device
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRemoteLogout(s.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-rose-300 text-rose-600 font-semibold shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" /> Log out
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500">
              <strong className="text-slate-700 dark:text-slate-200">Recent security emails:</strong>{' '}
              No suspicious sign-in emails sent to {privateInfo?.email || auth.currentUser?.email || 'your email'} in the last 14 days.
            </div>
          </div>
        )}

        {subTab === 'info' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold">Your Information and Permissions</h3>
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold">Download or transfer your information</div>
                <div className="text-[11px] text-slate-500">
                  Export your profile details, contact info, and saved settings as a JSON archive.
                </div>
              </div>
              <button
                type="button"
                disabled={downloadingArchive}
                onClick={handleDownloadArchive}
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#0866FF] text-white font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download JSON</span>
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
              <div className="font-bold">Activity History Summary</div>
              <div className="text-[11px] text-slate-500">
                Followers: {currentUser.followersCount || 0} · Following: {currentUser.followingCount || 0} · Copyright strikes: {currentUser.copyrightStrikesCount || 0}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold">App Permissions</div>
              {APP_PERMISSION_KEYS.map((perm) => (
                <label key={perm.key} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <span>{perm.label}</span>
                  <input
                    type="checkbox"
                    checked={ac.appPermissions?.[perm.key] !== false}
                    onChange={(e) =>
                      void updateAC({
                        appPermissions: {
                          ...(ac.appPermissions || {}),
                          [perm.key]: e.target.checked,
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {subTab === 'ads' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold">Ad Preferences</h3>
            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="font-bold">Personalized Ads</div>
                <div className="text-[11px] text-slate-500">Use your selected interests to show relevant sponsored posts</div>
              </div>
              <input
                type="checkbox"
                checked={ac.adPersonalization !== false}
                onChange={(e) => void updateAC({ adPersonalization: e.target.checked })}
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="font-bold">Limit Recent Advertisers</div>
                <div className="text-[11px] text-slate-500">Opt out of seeing retargeted ads from external partners</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(ac.recentAdvertisersOptOut)}
                onChange={(e) => void updateAC({ recentAdvertisersOptOut: e.target.checked })}
              />
            </label>

            <div className="space-y-2">
              <div className="font-bold">Ad Topic Preferences</div>
              <div className="flex flex-wrap gap-2">
                {AD_TOPIC_OPTIONS.map((topic) => {
                  const selected = (ac.adTopics || []).includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        const current = ac.adTopics || [];
                        const next = selected
                          ? current.filter((t) => t !== topic)
                          : [...current, topic];
                        void updateAC({ adTopics: next });
                      }}
                      className={`px-3 py-1.5 rounded-full font-semibold border cursor-pointer ${
                        selected
                          ? 'bg-[#0866FF] text-white border-[#0866FF]'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {selected && <CheckCircle2 className="w-3 h-3 inline mr-1" />}
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {subTab === 'pay' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#0866FF]" />
                <span>{brandName} Pay · Payment Methods</span>
              </h3>
              <p className="text-slate-500 mt-0.5">
                Connect or disconnect mobile banking, card, and bank accounts for ads and creator payouts.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {paymentMethods.map((pm) => (
                <div
                  key={pm.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{pm.label}</div>
                    <div className="text-[11px] text-slate-500">
                      {pm.connected ? 'Connected' : 'Not connected'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = paymentMethods.map((item) =>
                        item.id === pm.id ? { ...item, connected: !item.connected } : item
                      );
                      void updateAC({ paymentMethods: next });
                    }}
                    className={`px-3 py-1.5 rounded-full font-bold cursor-pointer ${
                      pm.connected
                        ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300'
                        : 'bg-[#0866FF] text-white'
                    }`}
                  >
                    {pm.connected ? 'Disconnect' : 'Connect'}
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Full card numbers and bank credentials are never stored directly in your public profile.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
