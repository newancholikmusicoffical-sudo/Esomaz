import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Check,
  Clock,
  CreditCard,
  History,
  Megaphone,
  PlusCircle,
  Sparkles,
  UploadCloud,
  Wallet,
} from 'lucide-react';
import { db, uploadMediaFile, validateMediaFile } from '../firebase';
import {
  AdCampaign,
  AdPackage,
  FundRequest,
  PaymentConfig,
  PaymentMethodType,
  UserPrivateInfo,
  UserProfile,
} from '../types';
import { formatRelativeTime, sortByNewest } from '../utils';

export const ALL_PAYMENT_METHODS: { id: PaymentMethodType; label: string; placeholder: string }[] = [
  { id: 'bkash', label: 'bKash', placeholder: 'Sender bKash number (01XXXXXXXXX)' },
  { id: 'nagad', label: 'Nagad', placeholder: 'Sender Nagad number (01XXXXXXXXX)' },
  { id: 'rocket', label: 'Rocket', placeholder: 'Sender Rocket number (01XXXXXXXXX)' },
  { id: 'upay', label: 'Upay', placeholder: 'Sender Upay number (01XXXXXXXXX)' },
  { id: 'card', label: 'Card (Visa / Mastercard)', placeholder: 'Cardholder name or last 4 digits' },
  { id: 'bank', label: 'Bank Transfer', placeholder: 'Bank name & sender account number' },
  { id: 'sslcommerz', label: 'SSLCommerz', placeholder: 'Sender phone / email / ref ID' },
];

function getAdminInstructionsForMethod(
  paymentConfig: PaymentConfig | null,
  method: PaymentMethodType
): string {
  if (!paymentConfig) return 'Admin payment details have not been configured yet.';
  switch (method) {
    case 'bkash':
      return paymentConfig.bkashNumber || 'Not configured yet';
    case 'nagad':
      return paymentConfig.nagadNumber || 'Not configured yet';
    case 'rocket':
      return paymentConfig.rocketNumber || 'Not configured yet';
    case 'upay':
      return paymentConfig.upayNumber || 'Not configured yet';
    case 'card':
      return (
        paymentConfig.sslInfo ||
        paymentConfig.bankDetails ||
        'Use SSLCommerz / Card gateway details provided by Admin'
      );
    case 'bank':
      return paymentConfig.bankDetails || 'Bank details not configured yet';
    case 'sslcommerz':
    case 'card_bank_ssl':
      return (
        paymentConfig.sslInfo ||
        paymentConfig.bankDetails ||
        'SSLCommerz / Bank details not configured yet'
      );
  }
}

export function AdsManagerView({
  currentUser,
  privateInfo,
  adPackages,
  myAds,
  paymentConfig,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo?: UserPrivateInfo | null;
  adPackages: AdPackage[];
  myAds: AdCampaign[];
  paymentConfig: PaymentConfig | null;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<'campaign' | 'wallet' | 'history'>('campaign');

  // Campaign state
  const activePackages = useMemo(
    () => adPackages.filter((p) => p.isActive),
    [adPackages]
  );
  const [selectedPackageId, setSelectedPackageId] = useState<string>('custom');
  const [title, setTitle] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [customBudget, setCustomBudget] = useState('250');
  const [customDays, setCustomDays] = useState('3');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add Fund state
  const [fundAmount, setFundAmount] = useState('500');
  const [fundMethod, setFundMethod] = useState<PaymentMethodType>('bkash');
  const [fundSender, setFundSender] = useState('');
  const [fundTrxId, setFundTrxId] = useState('');
  const [fundSubmitting, setFundSubmitting] = useState(false);
  const [fundRequests, setFundRequests] = useState<FundRequest[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'fundRequests'), where('userId', '==', currentUser.uid));
    return onSnapshot(
      q,
      (snap) => {
        setFundRequests(
          sortByNewest(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<FundRequest, 'id'>),
            }))
          )
        );
      },
      () => undefined
    );
  }, [currentUser.uid]);

  const walletBalance = privateInfo?.walletBalance || 0;

  const selectedPackage = useMemo(
    () => activePackages.find((p) => p.id === selectedPackageId) || null,
    [activePackages, selectedPackageId]
  );

  const effectiveBudget = selectedPackage ? selectedPackage.price : Number(customBudget) || 0;
  const effectiveDays = selectedPackage ? selectedPackage.durationDays : Number(customDays) || 1;
  const allowCustom =
    activePackages.length === 0 || activePackages.some((p) => p.allowCustomBudget !== false);

  const adminNumberForCampaign = useMemo(
    () => getAdminInstructionsForMethod(paymentConfig, paymentMethod),
    [paymentConfig, paymentMethod]
  );

  const adminNumberForFund = useMemo(
    () => getAdminInstructionsForMethod(paymentConfig, fundMethod),
    [paymentConfig, fundMethod]
  );

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!title.trim() || effectiveBudget <= 0 || !senderNumber.trim() || !trxId.trim()) {
      onToast('error', 'Please enter a title, budget, sender number/info, and TrxID.');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    try {
      let resolvedMediaUrl = mediaUrl.trim();
      let resolvedMediaType = mediaType;
      if (bannerFile) {
        resolvedMediaUrl = await uploadMediaFile(
          bannerFile,
          `ads/${currentUser.uid}`,
          (pct) => setUploadProgress(pct)
        );
        resolvedMediaType = bannerFile.type.startsWith('video/') ? 'video' : 'image';
      }

      const adRef = doc(collection(db, 'ads'));
      const payRef = doc(db, 'adPayments', adRef.id);
      const batch = writeBatch(db);

      batch.set(adRef, {
        advertiserId: currentUser.uid,
        advertiserName: currentUser.displayName,
        title: title.trim(),
        targetUrl: targetUrl.trim(),
        description: description.trim(),
        mediaURL: resolvedMediaUrl,
        mediaType: resolvedMediaType,
        packageId: selectedPackage?.id || '',
        packageName: selectedPackage?.name || 'Custom Budget',
        budget: effectiveBudget,
        durationDays: effectiveDays,
        paymentMethod,
        status: 'pending',
        impressions: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(payRef, {
        adId: adRef.id,
        advertiserId: currentUser.uid,
        advertiserName: currentUser.displayName,
        paymentMethod,
        senderNumber: senderNumber.trim(),
        trxId: trxId.trim(),
        amount: effectiveBudget,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      setTitle('');
      setTargetUrl('');
      setDescription('');
      setMediaUrl('');
      setBannerFile(null);
      setUploadProgress(0);
      setSenderNumber('');
      setTrxId('');
      setSubTab('history');
      onToast('success', 'Campaign submitted! Admin will review your payment and approve it shortly.');
    } catch {
      onToast('error', 'Failed to submit campaign. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFundRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fundSubmitting) return;
    const amt = Number(fundAmount);
    if (!amt || amt <= 0 || !fundSender.trim() || !fundTrxId.trim()) {
      onToast('error', 'Please enter a valid amount, sender details, and Transaction ID.');
      return;
    }

    setFundSubmitting(true);
    try {
      await addDoc(collection(db, 'fundRequests'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        amount: amt,
        paymentMethod: fundMethod,
        senderNumber: fundSender.trim(),
        trxId: fundTrxId.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFundSender('');
      setFundTrxId('');
      onToast('success', 'Fund top-up request submitted! Admin will verify and credit your wallet.');
    } catch {
      onToast('error', 'Could not submit fund request. Please try again.');
    } finally {
      setFundSubmitting(false);
    }
  };

  const statusBadge = (status: 'pending' | 'approved' | 'rejected') => {
    if (status === 'approved') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          Approved
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
          Rejected
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        Pending
      </span>
    );
  };

  const sortedMyAds = useMemo(() => sortByNewest(myAds), [myAds]);

  return (
    <div className="space-y-4">
      {/* Header + Ad Wallet Balance Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center shrink-0">
            <Megaphone className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Ad Center & Wallet
            </h1>
            <p className="text-xs text-slate-500">
              Add funds to your ad wallet or launch sponsored campaigns across Esomaz.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-gradient-to-r from-[#0866FF]/10 to-indigo-500/10 border border-[#0866FF]/20 rounded-2xl px-4 py-2.5">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5 text-[#0866FF]" />
              <span>Ad Wallet Balance</span>
            </div>
            <div className="text-xl font-extrabold font-mono-num text-[#0866FF]">
              ৳ {walletBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('wallet')}
            className="px-3.5 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold hover:bg-[#0756D6] cursor-pointer whitespace-nowrap"
          >
            + Add Fund
          </button>
        </div>
      </div>

      {/* Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'campaign', label: 'Create Campaign', icon: <Megaphone className="w-4 h-4" /> },
          { id: 'wallet', label: 'Add Fund / Wallet', icon: <PlusCircle className="w-4 h-4" /> },
          {
            id: 'history',
            label: `Campaigns & History (${sortedMyAds.length + fundRequests.length})`,
            icon: <History className="w-4 h-4" />,
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubTab(item.id as typeof subTab)}
            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === item.id
                ? 'bg-[#0866FF] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#0866FF]/40'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ADD FUND (WALLET TOP-UP) */}
      {subTab === 'wallet' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSubmitFundRequest}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <CreditCard className="w-4 h-4 text-[#0866FF]" />
              <span>Add Fund to Ad Wallet</span>
            </div>

            {/* Quick Amount Presets */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-500">Select or enter amount (BDT ৳)</label>
              <div className="flex flex-wrap gap-2">
                {['200', '500', '1000', '2500', '5000'].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setFundAmount(amt)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold border cursor-pointer font-mono-num ${
                      fundAmount === amt
                        ? 'bg-[#0866FF] text-white border-[#0866FF]'
                        : 'border-slate-200 dark:border-slate-700 hover:border-[#0866FF]'
                    }`}
                  >
                    ৳ {amt}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={50}
                value={fundAmount}
                onChange={(e) => setFundAmount(e.target.value)}
                required
                placeholder="Enter custom amount in BDT"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>

            {/* All 7 Payment Options */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-500">Choose Payment Method</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {ALL_PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setFundMethod(pm.id)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-bold border text-center cursor-pointer transition-colors ${
                      fundMethod === pm.id
                        ? 'bg-[#0866FF] text-white border-[#0866FF]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#0866FF]/50'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#0866FF]/10 border border-[#0866FF]/20 p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#0866FF]">
                Send ৳ {Number(fundAmount) || 0} via {ALL_PAYMENT_METHODS.find((m) => m.id === fundMethod)?.label} to:
              </div>
              <div className="text-sm font-mono-num font-bold text-slate-900 dark:text-white break-words">
                {adminNumberForFund}
              </div>
              {paymentConfig?.instructions && (
                <p className="text-slate-600 dark:text-slate-300 pt-1">
                  {paymentConfig.instructions}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={fundSender}
                onChange={(e) => setFundSender(e.target.value)}
                required
                placeholder={
                  ALL_PAYMENT_METHODS.find((m) => m.id === fundMethod)?.placeholder ||
                  'Sender number / account'
                }
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={fundTrxId}
                onChange={(e) => setFundTrxId(e.target.value)}
                required
                placeholder="Transaction ID (TrxID / Ref ID)"
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={fundSubmitting}
              className="w-full h-11 rounded-full bg-[#0866FF] text-white text-sm font-bold hover:bg-[#0756D6] disabled:opacity-60 cursor-pointer"
            >
              {fundSubmitting ? 'Submitting Request...' : `Submit Add Fund Request (৳ ${Number(fundAmount) || 0})`}
            </button>
          </form>

          {/* Fund Top-Up History */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0866FF]" />
              <span>Fund Top-Up History ({fundRequests.length})</span>
            </h2>
            {fundRequests.length === 0 ? (
              <p className="text-xs text-slate-500">No fund top-up requests yet.</p>
            ) : (
              <div className="space-y-2">
                {fundRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white font-mono-num">
                        ৳ {req.amount} · {req.paymentMethod.toUpperCase()}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        From: {req.senderNumber} · TrxID: <strong className="text-slate-700 dark:text-slate-300">{req.trxId}</strong> · {formatRelativeTime(req.createdAt, 'en')}
                      </div>
                      {req.adminNote && (
                        <div className="text-[#0866FF] mt-0.5">Note: {req.adminNote}</div>
                      )}
                    </div>
                    {statusBadge(req.status)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CREATE CAMPAIGN */}
      {subTab === 'campaign' && (
        <>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0866FF]" />
              <span>Select an Ad Package</span>
            </h2>
            {activePackages.length === 0 ? (
              <p className="text-xs text-slate-500">
                No fixed packages configured yet — enter your custom budget below.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {activePackages.map((pkg) => {
                  const selected = selectedPackageId === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                        selected
                          ? 'border-[#0866FF] bg-[#0866FF]/5 ring-2 ring-[#0866FF]/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-[#0866FF]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold">{pkg.name}</span>
                        {selected && <Check className="w-4 h-4 text-[#0866FF]" />}
                      </div>
                      <div className="text-2xl font-bold text-[#0866FF] mt-1 font-mono-num">
                        ৳ {pkg.price}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {pkg.durationDays} days · {pkg.estimatedReach || 'Feed & Sidebar'}
                      </div>
                      {pkg.features && pkg.features.length > 0 && (
                        <ul className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                          {pkg.features.map((f, i) => (
                            <li key={i}>• {f}</li>
                          ))}
                        </ul>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {allowCustom && (
              <button
                type="button"
                onClick={() => setSelectedPackageId('custom')}
                className={`px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
                  selectedPackageId === 'custom'
                    ? 'bg-[#0866FF] text-white border-[#0866FF]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                Use Custom Budget
              </button>
            )}
          </div>

          <form
            onSubmit={handleSubmitAd}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-4"
          >
            <h2 className="text-sm font-bold flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#0866FF]" />
              <span>Campaign Details & Payment Verification</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Campaign Title *"
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="Target Website / Post URL (optional)"
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Short ad description..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 flex items-center justify-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 hover:border-[#0866FF] text-xs font-semibold cursor-pointer">
                <UploadCloud className="w-4 h-4 text-[#0866FF]" />
                <span className="truncate">
                  {bannerFile ? bannerFile.name : 'Upload Banner Image / Video (optional)'}
                </span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] || null;
                    if (!picked) {
                      setBannerFile(null);
                      return;
                    }
                    try {
                      validateMediaFile(picked);
                      setBannerFile(picked);
                      setMediaType(picked.type.startsWith('video/') ? 'video' : 'image');
                    } catch (err) {
                      onToast('error', err instanceof Error ? err.message : 'Invalid file.');
                      e.target.value = '';
                    }
                  }}
                />
              </label>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as 'image' | 'video')}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="image">Image Banner</option>
                <option value="video">Video Ad</option>
              </select>
            </div>

            {!bannerFile && (
              <input
                type="url"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="Or paste Image / Video URL (optional)"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            )}

            {uploadProgress > 0 && uploadProgress < 100 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[#0866FF]">
                  <span>Uploading media...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-[#0866FF] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {selectedPackageId === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Custom Budget (BDT ৳)</label>
                  <input
                    type="number"
                    min={50}
                    value={customBudget}
                    onChange={(e) => setCustomBudget(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={customDays}
                    onChange={(e) => setCustomDays(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              <label className="block text-xs font-bold">Payment Method</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {ALL_PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      paymentMethod === pm.id
                        ? 'bg-[#0866FF] text-white border-[#0866FF]'
                        : 'border-slate-200 dark:border-slate-700 hover:border-[#0866FF]/50'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#0866FF]/10 border border-[#0866FF]/20 p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#0866FF]">
                Send ৳ {effectiveBudget} via {ALL_PAYMENT_METHODS.find((m) => m.id === paymentMethod)?.label} to:
              </div>
              <div className="text-sm font-mono-num font-bold text-slate-900 dark:text-white break-words">
                {adminNumberForCampaign}
              </div>
              {paymentConfig?.instructions && (
                <p className="text-slate-600 dark:text-slate-300 pt-1">
                  {paymentConfig.instructions}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                required
                placeholder={
                  ALL_PAYMENT_METHODS.find((m) => m.id === paymentMethod)?.placeholder ||
                  'Sender number / account'
                }
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                required
                placeholder="Transaction ID (TrxID / Ref ID)"
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-full bg-[#0866FF] text-white text-sm font-bold hover:bg-[#0756D6] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting Campaign...' : `Submit Ad Campaign (৳ ${effectiveBudget})`}
            </button>
          </form>
        </>
      )}

      {/* TAB 3: CAMPAIGNS & FUND HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-bold">My Ad Campaigns ({sortedMyAds.length})</h2>
            {sortedMyAds.length === 0 ? (
              <p className="text-xs text-slate-500">You have not created any ad campaigns yet.</p>
            ) : (
              <div className="space-y-2.5">
                {sortedMyAds.map((ad) => (
                  <div
                    key={ad.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div>
                      <div className="text-sm font-bold">{ad.title}</div>
                      <div className="text-xs text-slate-500 font-mono-num">
                        ৳ {ad.budget} · {ad.durationDays} days · {ad.paymentMethod.toUpperCase()} · Views: {ad.impressions || 0} · Clicks: {ad.clicks || 0}
                      </div>
                    </div>
                    {statusBadge(ad.status)}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-bold">Fund Top-Up History ({fundRequests.length})</h2>
            {fundRequests.length === 0 ? (
              <p className="text-xs text-slate-500">No fund top-up requests yet.</p>
            ) : (
              <div className="space-y-2">
                {fundRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <div>
                      <div className="font-bold font-mono-num">
                        ৳ {req.amount} · {req.paymentMethod.toUpperCase()}
                      </div>
                      <div className="text-slate-500">
                        From: {req.senderNumber} · TrxID: {req.trxId} · {formatRelativeTime(req.createdAt, 'en')}
                      </div>
                      {req.adminNote && <div className="text-[#0866FF]">Note: {req.adminNote}</div>}
                    </div>
                    {statusBadge(req.status)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
