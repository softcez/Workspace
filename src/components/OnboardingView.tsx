import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ClientWorkspace,
  OnboardingDocType,
  OnboardingDocument,
} from '../types';
import { PdfInlineViewer } from './PdfInlineViewer';

interface OnboardingViewProps {
  isManagerView: boolean;
  workspace: ClientWorkspace | null;
  workspaces: ClientWorkspace[];
  selectedClientId: string | null;
  onSelectClientId: (clientId: string) => void;
  docs: OnboardingDocument[];
  fetchPdfBytes: (url: string) => Promise<ArrayBuffer>;
  onUploadPdf: (input: {
    clientId: string;
    title: string;
    docType: OnboardingDocType;
    file: File;
    publishNow?: boolean;
  }) => Promise<string | null>;
  onReplacePdf: (docItem: OnboardingDocument, file: File) => Promise<void>;
  onUpdateDoc: (
    docId: string,
    updates: Partial<
      Pick<
        OnboardingDocument,
        'title' | 'docType' | 'sortOrder' | 'published' | 'draftTitle' | 'draftDocType'
      >
    >
  ) => Promise<void>;
  onPublishDoc: (docId: string) => Promise<void>;
  onReorderDocs: (orderedIds: string[]) => Promise<void>;
  onDeleteDoc: (docId: string) => Promise<void>;
  onUpdateWorkspace: (
    clientId: string,
    updates: {
      onboardingIntro?: string;
      onboardingIntroDraft?: string;
      onboardingIntroHasDraft?: boolean;
      onboardingActive?: boolean;
    }
  ) => Promise<void>;
  onPublishIntro: (clientId: string) => Promise<void>;
}

const DOC_TYPES: OnboardingDocType[] = [
  'Welcome Packet',
  'Service Agreement',
  'Project Scope',
  'Other',
];

const CARD_CLASS =
  'rounded-2xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'w-full rounded-xl border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/75 px-3 py-2 text-sm focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-white border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  isManagerView,
  workspace,
  workspaces,
  selectedClientId,
  onSelectClientId,
  docs,
  fetchPdfBytes,
  onUploadPdf,
  onReplacePdf,
  onUpdateDoc,
  onPublishDoc,
  onReorderDocs,
  onDeleteDoc,
  onUpdateWorkspace,
  onPublishIntro,
}) => {
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const headingRefs = useRef<Record<string, HTMLHeadingElement | null>>({});
  const activeBlobUrlsRef = useRef<string[]>([]);

  // Closed by default; explicit Draft Preview separate from header "Preview as client"
  const [showManagePanel, setShowManagePanel] = useState(false);
  const [previewDraft, setPreviewDraft] = useState(false);

  const [introDraft, setIntroDraft] = useState(
    workspace?.onboardingIntroDraft ?? workspace?.onboardingIntro ?? ''
  );
  const [savingIntro, setSavingIntro] = useState(false);
  const [introNotice, setIntroNotice] = useState<string | null>(null);

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadType, setUploadType] = useState<OnboardingDocType>('Welcome Packet');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [publishNow, setPublishNow] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingType, setEditingType] = useState<OnboardingDocType>('Other');
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [openBlobUrls, setOpenBlobUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    setIntroDraft(workspace?.onboardingIntroDraft ?? workspace?.onboardingIntro ?? '');
    setIntroNotice(null);
  }, [workspace?.clientId, workspace?.onboardingIntroDraft, workspace?.onboardingIntro]);

  useEffect(() => {
    if (!isManagerView) {
      setShowManagePanel(false);
      setPreviewDraft(false);
    }
  }, [isManagerView]);

  useEffect(() => {
    return () => {
      for (const u of activeBlobUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      activeBlobUrlsRef.current = [];
    };
  }, []);

  const scopedDocs = useMemo(() => {
    const cid = selectedClientId || workspace?.clientId;
    const filtered = cid ? docs.filter((d) => d.clientId === cid) : docs;
    return [...filtered].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [docs, selectedClientId, workspace?.clientId]);

  const effectivePreviewDraft = isManagerView && previewDraft;

  const displayedDocs = useMemo(() => {
    if (effectivePreviewDraft) {
      return scopedDocs.filter((d) => d.published || d.hasDraft || Boolean(d.draftStorageKey));
    }
    return scopedDocs.filter((d) => d.published);
  }, [scopedDocs, effectivePreviewDraft]);

  const jumpToDoc = (docId: string) => {
    const sec = sectionRefs.current[docId];
    const heading = headingRefs.current[docId];
    if (sec) {
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (heading) {
      heading.focus({ preventScroll: true });
    }
  };

  const resolveDocView = (docItem: OnboardingDocument) => {
    const useDraft =
      effectivePreviewDraft && (!docItem.published || Boolean(docItem.hasDraft));
    const title = useDraft ? docItem.draftTitle || docItem.title : docItem.title;
    const docType = useDraft ? docItem.draftDocType || docItem.docType : docItem.docType;
    const fileName = useDraft ? docItem.draftFileName || docItem.fileName : docItem.fileName;
    const fileSize = useDraft ? docItem.draftFileSize || docItem.fileSize : docItem.fileSize;
    const version = useDraft ? docItem.draftVersion || docItem.fileVersion : docItem.fileVersion;
    const baseUrl = `/api/onboarding/pdfs/${encodeURIComponent(docItem.id)}/file`;
    const fileUrl = useDraft
      ? `${baseUrl}?variant=draft&v=${version}`
      : `${baseUrl}?v=${version}`;
    return { useDraft, title, docType, fileName, fileSize, version, fileUrl, baseUrl };
  };

  const handleDownloadPdf = async (docItem: OnboardingDocument) => {
    const resolved = resolveDocView(docItem);
    setErrorMsg(null);
    setBusyDocId(docItem.id);
    try {
      const qs = resolved.useDraft ? '?variant=draft&download=1' : '?download=1';
      const bytes = await fetchPdfBytes(`${resolved.baseUrl}${qs}`);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      activeBlobUrlsRef.current.push(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = resolved.fileName || `${resolved.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to download PDF.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handlePrepareOpenLink = async (docItem: OnboardingDocument) => {
    const resolved = resolveDocView(docItem);
    setErrorMsg(null);
    setBusyDocId(docItem.id);
    try {
      const bytes = await fetchPdfBytes(resolved.fileUrl);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      activeBlobUrlsRef.current.push(url);
      setOpenBlobUrls((prev) => ({
        ...prev,
        [`${docItem.id}:${resolved.useDraft ? 'draft' : 'live'}`]: url,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClientId = selectedClientId || workspace?.clientId;
    if (!targetClientId) {
      setErrorMsg('Select or create a client workspace first.');
      return;
    }
    if (!uploadFile) {
      setErrorMsg('Please choose a PDF file to upload.');
      return;
    }
    setErrorMsg(null);
    setUploading(true);
    try {
      await onUploadPdf({
        clientId: targetClientId,
        title: uploadTitle.trim() || uploadFile.name.replace(/\.pdf$/i, ''),
        docType: uploadType,
        file: uploadFile,
        publishNow,
      });
      setUploadTitle('');
      setUploadFile(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleMove = async (docId: string, direction: -1 | 1) => {
    const idx = scopedDocs.findIndex((d) => d.id === docId);
    const nextIdx = idx + direction;
    if (idx < 0 || nextIdx < 0 || nextIdx >= scopedDocs.length) return;
    const ids = scopedDocs.map((d) => d.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, moved);
    await onReorderDocs(ids);
  };

  const clientLabel = workspace?.name || 'Client';
  const displayedIntro = effectivePreviewDraft
    ? workspace?.onboardingIntroDraft ?? workspace?.onboardingIntro ?? ''
    : workspace?.onboardingIntro ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Onboarding
          </h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            {workspace
              ? `${workspace.name} — welcome packet, agreements, and scope documents.`
              : 'Welcome packet, agreements, and scope documents for your workspace.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 1 && (
            <select
              aria-label="Select client workspace"
              value={selectedClientId || workspace?.clientId || ''}
              onChange={(e) => onSelectClientId(e.target.value)}
              className="rounded-xl border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#1D2127] px-3 py-2 text-xs font-medium text-[#23272D] dark:text-[#ECEFF2]"
            >
              {workspaces.map((ws) => (
                <option key={ws.clientId} value={ws.clientId}>
                  {ws.name}
                </option>
              ))}
            </select>
          )}

          {isManagerView && workspace && (
            <>
              <button
                type="button"
                aria-pressed={effectivePreviewDraft}
                onClick={() => setPreviewDraft((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                  effectivePreviewDraft
                    ? 'bg-[#30465A] text-white border-[#30465A] dark:bg-[#496987] dark:border-[#496987]'
                    : 'bg-[#FFFFFF] dark:bg-[#1D2127] border-[#E1E4E7] dark:border-[#2D333C] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{effectivePreviewDraft ? 'Viewing Draft' : 'Preview Draft'}</span>
              </button>

              <button
                type="button"
                aria-expanded={showManagePanel}
                onClick={() => setShowManagePanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                  showManagePanel
                    ? 'bg-[#30465A] text-white border-[#30465A] dark:bg-[#496987] dark:border-[#496987]'
                    : 'bg-[#FFFFFF] dark:bg-[#1D2127] border-[#E1E4E7] dark:border-[#2D333C] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A]'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Manage Onboarding</span>
              </button>
            </>
          )}
        </div>
      </div>

      {effectivePreviewDraft && (
        <div className="rounded-xl border border-[#30465A]/30 bg-[#FFFFFF] dark:bg-[#1D2127] px-4 py-2.5 text-xs text-[#23272D] dark:text-[#ECEFF2] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Draft Preview Active:</strong> Showing unpublished draft intro and draft PDF
            versions (Owner-only). Clients only see published versions.
          </span>
          <button
            type="button"
            onClick={() => setPreviewDraft(false)}
            className="text-xs font-medium text-[#30465A] dark:text-[#9DB6CE] hover:underline"
          >
            Return to published view
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#B91C1C]/10 px-4 py-2.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
          {errorMsg}
        </div>
      )}

      {/* Owner-only Manage Onboarding Drawer (closed by default) */}
      {isManagerView && workspace && showManagePanel && (
        <div className={`${CARD_CLASS} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E4E7] dark:border-[#2D333C] pb-4">
            <div>
              <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                Manage Onboarding ({workspace.name})
              </h3>
              <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                Edits save as private drafts first. Use Preview Draft to review before publishing to{' '}
                {clientLabel}.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-xs font-medium cursor-pointer text-[#23272D] dark:text-[#ECEFF2]">
              <input
                type="checkbox"
                checked={workspace.onboardingActive}
                onChange={(e) =>
                  void onUpdateWorkspace(workspace.clientId, {
                    onboardingActive: e.target.checked,
                  })
                }
                className="accent-[#30465A]"
              />
              <span>Onboarding active (lead with Start Here on Dashboard)</span>
            </label>
          </div>

          {/* Onboarding Intro Draft & Publish */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Start Here introduction shown to {clientLabel}
              </label>
              {workspace.onboardingIntroHasDraft && (
                <span className="px-2 py-0.5 rounded-md bg-[#B45309]/10 text-[#B45309] dark:text-[#FBBF24] text-[11px] font-medium">
                  Unpublished intro changes
                </span>
              )}
            </div>
            <textarea
              rows={2}
              value={introDraft}
              onChange={(e) => setIntroDraft(e.target.value)}
              placeholder="Welcome to our shared workspace! Please review the documents below..."
              maxLength={600}
              className={INPUT_CLASS}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingIntro}
                onClick={async () => {
                  setSavingIntro(true);
                  setIntroNotice(null);
                  try {
                    await onUpdateWorkspace(workspace.clientId, {
                      onboardingIntroDraft: introDraft,
                      onboardingIntroHasDraft: true,
                    });
                    setIntroNotice('Intro draft saved.');
                  } finally {
                    setSavingIntro(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A]"
              >
                {savingIntro ? 'Saving...' : 'Save Draft'}
              </button>

              <button
                type="button"
                disabled={savingIntro}
                onClick={async () => {
                  setSavingIntro(true);
                  setIntroNotice(null);
                  try {
                    await onUpdateWorkspace(workspace.clientId, {
                      onboardingIntroDraft: introDraft,
                    });
                    await onPublishIntro(workspace.clientId);
                    setIntroNotice(`Intro published to ${clientLabel}.`);
                  } finally {
                    setSavingIntro(false);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium ${PRIMARY_BTN_CLASS}`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Publish to {clientLabel}</span>
              </button>

              {introNotice && (
                <span className="inline-flex items-center gap-1 text-xs text-[#3B7A57] dark:text-[#66B588]">
                  <Check className="w-3.5 h-3.5" />
                  {introNotice}
                </span>
              )}
            </div>
          </div>

          {/* Upload PDF Form */}
          <form
            onSubmit={(e) => void handleUploadSubmit(e)}
            className="rounded-xl bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] p-4 space-y-3"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#30465A] dark:text-[#9DB6CE]">
              Upload Onboarding PDF
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Document title (e.g. Welcome Packet)"
                maxLength={180}
                className={INPUT_CLASS}
              />
              <select
                value={uploadType}
                onChange={(e) => setUploadType(e.target.value as OnboardingDocType)}
                className={INPUT_CLASS}
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="w-full rounded-xl border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#15181C] px-3 py-1.5 text-xs text-[#23272D] dark:text-[#ECEFF2] file:mr-2 file:rounded-lg file:border-0 file:bg-[#F7F6F2] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-[#23272D]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#23272D] dark:text-[#ECEFF2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishNow}
                  onChange={(e) => setPublishNow(e.target.checked)}
                  className="accent-[#30465A]"
                />
                <span>Also publish immediately to {clientLabel}</span>
              </label>
              <button
                type="submit"
                disabled={uploading}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? 'Uploading PDF...'
                    : publishNow
                      ? `Upload & Publish to ${clientLabel}`
                      : 'Upload as Draft'}
                </span>
              </button>
            </div>
          </form>

          {/* Document Library Table (Drafts + Published) */}
          {scopedDocs.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5A626D] dark:text-[#A3ACB8]">
                All documents ({scopedDocs.length})
              </p>
              <ul className="divide-y divide-[#E1E4E7] dark:divide-[#2D333C]">
                {scopedDocs.map((d, index) => {
                  const isEditing = editingDocId === d.id;
                  const canPublish = !d.published || Boolean(d.hasDraft);
                  const displayTitle = d.hasDraft ? d.draftTitle || d.title : d.title;
                  const displayType = d.hasDraft ? d.draftDocType || d.docType : d.docType;

                  return (
                    <li key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            className="flex-1 min-w-[160px] rounded-lg border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#15181C] px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={editingType}
                            onChange={(e) => setEditingType(e.target.value as OnboardingDocType)}
                            className="rounded-lg border border-[#D4D8DD] dark:border-[#343B46] bg-[#FFFFFF] dark:bg-[#15181C] px-2.5 py-1.5 text-xs"
                          >
                            {DOC_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateDoc(d.id, {
                                draftTitle: editingTitle,
                                draftDocType: editingType,
                              });
                              setEditingDocId(null);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                          >
                            Save Draft
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDocId(null)}
                            className="px-2.5 py-1.5 rounded-lg text-xs text-[#5A626D]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-[#23272D] dark:text-[#ECEFF2]">
                              {displayTitle}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                              {displayType}
                            </span>
                            {d.published && !d.hasDraft && (
                              <span className="px-2 py-0.5 rounded-md bg-[#3B7A57]/12 text-[#3B7A57] dark:text-[#66B588] text-[11px] font-medium">
                                Published to {clientLabel}
                              </span>
                            )}
                            {d.published && d.hasDraft && (
                              <span className="px-2 py-0.5 rounded-md bg-[#B45309]/10 text-[#B45309] dark:text-[#FBBF24] text-[11px] font-medium">
                                Published (v{d.fileVersion}) · Draft update pending (v{d.draftVersion})
                              </span>
                            )}
                            {!d.published && (
                              <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] text-[#5A626D] dark:text-[#A3ACB8] text-[11px] font-medium">
                                Draft
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] mt-0.5">
                            {d.published && (
                              <>
                                Live: {d.fileName} · v{d.fileVersion} ({formatBytes(d.fileSize)})
                              </>
                            )}
                            {d.hasDraft && d.draftFileName && (
                              <>
                                {d.published ? ' · ' : ''}Draft: {d.draftFileName} · v
                                {d.draftVersion || 1} ({formatBytes(d.draftFileSize || 0)})
                              </>
                            )}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => void handleMove(d.id, -1)}
                          aria-label={`Move ${displayTitle} up`}
                          className="p-1.5 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] hover:text-[#23272D] disabled:opacity-35"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === scopedDocs.length - 1}
                          onClick={() => void handleMove(d.id, 1)}
                          aria-label={`Move ${displayTitle} down`}
                          className="p-1.5 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] hover:text-[#23272D] disabled:opacity-35"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingDocId(d.id);
                            setEditingTitle(displayTitle);
                            setEditingType(displayType);
                          }}
                          className="p-1.5 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] text-[#5A626D] hover:text-[#23272D]"
                          title="Edit draft title & type"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <label
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] cursor-pointer hover:border-[#30465A]"
                          title="Upload replacement PDF as draft (keeps published file live until published)"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Replace PDF</span>
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setErrorMsg(null);
                              try {
                                await onReplacePdf(d, file);
                              } catch (err) {
                                setErrorMsg(
                                  err instanceof Error ? err.message : 'Could not replace PDF.'
                                );
                              }
                            }}
                          />
                        </label>

                        {canPublish && (
                          <button
                            type="button"
                            onClick={() => void onPublishDoc(d.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                          >
                            <Send className="w-3 h-3" />
                            <span>Publish to {clientLabel}</span>
                          </button>
                        )}

                        {d.published && (
                          <button
                            type="button"
                            onClick={() => void onUpdateDoc(d.id, { published: false })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#5A626D] hover:text-[#23272D]"
                          >
                            <span>Move to Draft</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void onDeleteDoc(d.id)}
                          aria-label={`Delete ${displayTitle}`}
                          className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Client-Facing Onboarding Reading Experience */}
      {displayedIntro && (
        <div className={`${CARD_CLASS}`}>
          <p className="text-sm text-[#23272D] dark:text-[#ECEFF2] leading-relaxed">
            {displayedIntro}
          </p>
        </div>
      )}

      {displayedDocs.length === 0 ? (
        <div className={`${CARD_CLASS} py-12 text-center space-y-2`}>
          <BookOpen className="w-6 h-6 text-[#30465A] dark:text-[#9DB6CE] mx-auto" />
          <p className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            {effectivePreviewDraft
              ? 'No onboarding documents or drafts yet'
              : 'No onboarding documents published yet'}
          </p>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] max-w-md mx-auto">
            {isManagerView
              ? 'Click Manage Onboarding to upload PDFs, save drafts, preview, and publish to this workspace.'
              : 'Your welcome packet, service agreement, and scope PDFs will appear here once published.'}
          </p>
        </div>
      ) : (
        <>
          {/* Clickable Table of Contents */}
          <nav aria-label="Onboarding documents" className={CARD_CLASS}>
            <div className="flex items-center gap-2 mb-3">
              <FileText className="w-4 h-4 text-[#30465A] dark:text-[#9DB6CE]" />
              <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                Onboarding documents ({displayedDocs.length})
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {displayedDocs.map((d, idx) => {
                const resolved = resolveDocView(d);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => jumpToDoc(d.id)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] hover:border-[#30465A] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]"
                  >
                    <span className="text-[#30465A] dark:text-[#9DB6CE] font-mono-tabular">
                      {idx + 1}.
                    </span>
                    <span>{resolved.title}</span>
                    <span className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                      ({resolved.docType})
                    </span>
                    {resolved.useDraft && (
                      <span className="px-1.5 py-0.5 rounded bg-[#B45309]/10 text-[#B45309] dark:text-[#FBBF24] text-[10px]">
                        Draft
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Document Sections */}
          <div className="space-y-6">
            {displayedDocs.map((docItem) => {
              const resolved = resolveDocView(docItem);
              const blobKey = `${docItem.id}:${resolved.useDraft ? 'draft' : 'live'}`;
              const preparedBlobUrl = openBlobUrls[blobKey];
              const isBusy = busyDocId === docItem.id;

              return (
                <section
                  key={docItem.id}
                  ref={(el) => {
                    sectionRefs.current[docItem.id] = el;
                  }}
                  aria-labelledby={`ob-heading-${docItem.id}`}
                  className={`${CARD_CLASS} space-y-4 scroll-mt-6`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-medium text-[#30465A] dark:text-[#9DB6CE]">
                          {resolved.docType}
                        </span>
                        {resolved.useDraft && (
                          <span className="px-2 py-0.5 rounded-md bg-[#B45309]/10 text-[#B45309] dark:text-[#FBBF24] text-[11px] font-medium">
                            Draft Preview
                          </span>
                        )}
                      </div>
                      <h3
                        id={`ob-heading-${docItem.id}`}
                        ref={(el) => {
                          headingRefs.current[docItem.id] = el;
                        }}
                        tabIndex={-1}
                        className="text-xl font-semibold text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A] rounded"
                      >
                        {resolved.title}
                      </h3>
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        {resolved.fileName} · v{resolved.version} · {formatBytes(resolved.fileSize)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDownloadPdf(docItem)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>

                      {preparedBlobUrl ? (
                        <a
                          href={preparedBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A]"
                        >
                          <span>Open PDF</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handlePrepareOpenLink(docItem)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5 rotate-90" />
                          <span>Prepare Open PDF</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <PdfInlineViewer
                    fileUrl={resolved.fileUrl}
                    fileName={resolved.fileName}
                    versionKey={`${resolved.useDraft ? 'draft' : 'live'}-v${resolved.version}`}
                    fetchPdfBytes={fetchPdfBytes}
                  />
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
