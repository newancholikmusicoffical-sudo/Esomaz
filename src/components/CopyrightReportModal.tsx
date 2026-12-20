import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { AlertTriangle, Copyright, Link2, ShieldAlert } from 'lucide-react';
import { db } from '../firebase';
import { CopyrightContentType, UserProfile } from '../types';
import { Modal } from './SharedUI';

export interface CopyrightReportTarget {
  contentType: CopyrightContentType;
  contentId: string;
  targetUserId: string;
  targetUserName: string;
  contentTitle?: string;
  contentPreviewURL?: string;
}

export function CopyrightReportModal({
  open,
  target,
  currentUser,
  onClose,
  onSubmitted,
  onToast,
}: {
  open: boolean;
  target: CopyrightReportTarget | null;
  currentUser: UserProfile;
  onClose: () => void;
  onSubmitted?: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [originalProofUrl, setOriginalProofUrl] = useState('');
  const [reason, setReason] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetAndClose = () => {
    setOriginalProofUrl('');
    setReason('');
    setDeclarationAccepted(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || submitting) return;
    if (!originalProofUrl.trim() || !reason.trim()) {
      onToast('error', 'Please provide the original content link/proof and reason.');
      return;
    }
    if (!declarationAccepted) {
      onToast('error', 'Please confirm the ownership declaration before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'copyrightStrikes'), {
        reporterId: currentUser.uid,
        reporterName: currentUser.displayName,
        targetUserId: target.targetUserId,
        targetUserName: target.targetUserName,
        contentType: target.contentType,
        contentId: target.contentId,
        contentPreviewURL: (target.contentPreviewURL || '').slice(0, 350000),
        contentTitle: (target.contentTitle || '').slice(0, 300),
        originalProofUrl: originalProofUrl.trim().slice(0, 2000),
        reason: reason.trim().slice(0, 2000),
        declarationAccepted: true,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'Copyright infringement claim submitted for review.');
      onSubmitted?.();
      resetAndClose();
    } catch {
      onToast('error', 'Could not submit copyright claim. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open && Boolean(target)}
      onClose={resetAndClose}
      title="Report Copyright Infringement"
      maxWidth="max-w-lg"
    >
      {target && (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3 flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              Only submit a copyright claim if you are the rights owner or authorized to act on
              their behalf. False claims may result in account restrictions.
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-800/50 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <Copyright className="w-3.5 h-3.5 text-[#0866FF]" />
                <span className="uppercase">{target.contentType}</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">ID: {target.contentId}</span>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Uploaded by: <strong>{target.targetUserName}</strong>
            </div>
            {target.contentTitle && (
              <div className="text-slate-500 line-clamp-2">{target.contentTitle}</div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Original Content URL / Proof Link <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={originalProofUrl}
                onChange={(e) => setOriginalProofUrl(e.target.value)}
                required
                placeholder="https://... link to your original upload, website, or proof"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Reason & Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              maxLength={2000}
              placeholder="Describe how this content infringes your copyright (timestamps, original upload date, etc.)"
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs resize-y"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={declarationAccepted}
              onChange={(e) => setDeclarationAccepted(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
              I declare in good faith that I am the rightful owner (or authorized agent) of the
              original work referenced above, and that the information in this claim is accurate.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetAndClose}
              className="px-4 h-10 rounded-full border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !declarationAccepted}
              className="px-5 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Copyright Claim'}</span>
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
