import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  MessageSquare,
  RotateCcw,
  X,
} from 'lucide-react';
import { DeliverableStatus, ProjectDeliverable } from '../types';
import { sanitizeExternalUrl } from '../utils/url';

interface DeliverableReviewModalProps {
  deliverable: ProjectDeliverable | null;
  isPreviewMode: boolean;
  onClose: () => void;
  onRespondDeliverable: (
    deliverable: ProjectDeliverable,
    decision: 'approved' | 'changes_requested' | 'comment',
    comment: string
  ) => Promise<void>;
}

const STATUS_BADGE: Record<DeliverableStatus, { label: string; cls: string }> = {
  draft: {
    label: 'Internal Draft',
    cls: 'bg-[#F7F6F2] text-[#5A626D] border border-[#E1E4E7] dark:bg-[#252A32] dark:text-[#A3ACB8] dark:border-[#2D333C]',
  },
  ready_for_review: {
    label: 'Ready for Review',
    cls: 'bg-[#30465A]/10 text-[#30465A] border border-[#30465A]/25 dark:bg-[#496987]/20 dark:text-[#9DB6CE] dark:border-[#496987]/40',
  },
  changes_requested: {
    label: 'Changes Requested',
    cls: 'bg-[#B45309]/10 text-[#B45309] border border-[#B45309]/25 dark:bg-[#F59E0B]/15 dark:text-[#FBBF24] dark:border-[#F59E0B]/30',
  },
  approved: {
    label: 'Approved',
    cls: 'bg-[#3B7A57]/12 text-[#3B7A57] border border-[#3B7A57]/25 dark:bg-[#66B588]/15 dark:text-[#66B588] dark:border-[#66B588]/30',
  },
};

export const DeliverableReviewModal: React.FC<DeliverableReviewModalProps> = ({
  deliverable,
  isPreviewMode,
  onClose,
  onRespondDeliverable,
}) => {
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!deliverable) return null;

  const badge = STATUS_BADGE[deliverable.status];
  const safeUrl = sanitizeExternalUrl(deliverable.url || '');

  const handleDecision = async (decision: 'approved' | 'changes_requested' | 'comment') => {
    if (isPreviewMode) return;
    if ((decision === 'changes_requested' || decision === 'comment') && !comment.trim()) {
      setErrorMsg('Please enter a short note explaining your feedback or comment.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onRespondDeliverable(deliverable, decision, comment.trim());
      setComment('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Review ${deliverable.title}`}
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 shadow-[0_12px_36px_rgba(35,39,45,0.16)] space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${badge.cls}`}>
                {badge.label}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-mono-tabular text-[#5A626D] dark:text-[#A3ACB8]">
                v{deliverable.currentVersion}
              </span>
              <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                {deliverable.projectName}
              </span>
            </div>
            <h3 className="text-xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              {deliverable.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="p-1.5 rounded-xl text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {deliverable.description && (
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed">
            {deliverable.description}
          </p>
        )}

        {(safeUrl || deliverable.fileLabel) && (
          <div className="rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#23272D] dark:text-[#ECEFF2] min-w-0">
              <FileText className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE] shrink-0" />
              <span className="truncate font-medium">
                {deliverable.fileLabel || 'Shared Deliverable Link'}
              </span>
            </div>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#30465A] text-white text-xs font-medium hover:bg-[#253747] dark:bg-[#496987] dark:hover:bg-[#3B5771]"
              >
                <span>Open file / link</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Approval & Feedback Form */}
        <div className="space-y-3 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
              Feedback or approval note
            </span>
            <textarea
              rows={3}
              disabled={isPreviewMode}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isPreviewMode
                  ? 'Exit client preview mode to submit review responses.'
                  : 'Share feedback, revision notes, or confirmation...'
              }
              className="w-full rounded-xl border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#15181C] px-3 py-2 text-sm text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A] disabled:opacity-60"
            />
          </label>

          {errorMsg && (
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{errorMsg}</p>
          )}

          {isPreviewMode ? (
            <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] rounded-xl px-3 py-2">
              Client preview mode is read-only. Exit preview to approve or request changes.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('approved')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3B7A57] text-white text-xs font-medium hover:bg-[#316649] disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('changes_requested')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#B45309]/40 bg-[#B45309]/10 text-[#B45309] dark:text-[#FBBF24] text-xs font-medium hover:bg-[#B45309]/15 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Request changes</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDecision('comment')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] disabled:opacity-50"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Post comment</span>
              </button>
            </div>
          )}
        </div>

        {/* Version History & Approval Log */}
        {(deliverable.versions.length > 0 || deliverable.approvals.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E1E4E7] dark:border-[#2D333C] text-xs">
            {deliverable.versions.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#5A626D] dark:text-[#A3ACB8] flex items-center gap-1">
                  <History className="w-3.5 h-3.5" />
                  <span>Versions</span>
                </p>
                <ul className="space-y-1.5">
                  {deliverable.versions.map((v) => (
                    <li
                      key={v.version}
                      className="rounded-lg bg-[#F7F6F2] dark:bg-[#252A32] px-2.5 py-1.5 border border-[#E1E4E7] dark:border-[#2D333C]"
                    >
                      <span className="font-mono-tabular font-semibold text-[#30465A] dark:text-[#9DB6CE]">
                        v{v.version}
                      </span>
                      {v.note ? ` — ${v.note}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {deliverable.approvals.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#5A626D] dark:text-[#A3ACB8]">Activity log</p>
                <ul className="space-y-1.5">
                  {deliverable.approvals.map((a, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg bg-[#F7F6F2] dark:bg-[#252A32] px-2.5 py-1.5 border border-[#E1E4E7] dark:border-[#2D333C]"
                    >
                      <span className="font-medium text-[#23272D] dark:text-[#ECEFF2]">
                        {a.actorName}:
                      </span>{' '}
                      <span className="uppercase text-[10px] font-semibold text-[#30465A] dark:text-[#9DB6CE]">
                        {a.decision.replace(/_/g, ' ')}
                      </span>
                      {a.comment && <p className="text-[#5A626D] dark:text-[#A3ACB8] mt-0.5">{a.comment}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
