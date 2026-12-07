import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { ClientInvoice, ClientWorkspace, InvoiceStatus } from '../types';
import { sanitizeExternalUrl } from '../utils/url';

interface BillingViewProps {
  isManagerView: boolean;
  workspace: ClientWorkspace | null;
  invoices: ClientInvoice[];
  todayKey: string;
  fetchPdfBytes: (url: string) => Promise<ArrayBuffer>;
  onCreateInvoice: (input: {
    clientId: string;
    invoiceNumber: string;
    title?: string;
    amount: number;
    currency?: string;
    dueDate: string;
    status?: InvoiceStatus;
    paymentLink?: string;
    visibleToClient?: boolean;
    pdfFile?: File | null;
  }) => Promise<string | null>;
  onUpdateInvoice: (
    invoiceId: string,
    updates: Partial<
      Pick<
        ClientInvoice,
        | 'invoiceNumber'
        | 'title'
        | 'amount'
        | 'currency'
        | 'dueDate'
        | 'status'
        | 'paymentLink'
        | 'visibleToClient'
      >
    >,
    pdfFile?: File | null
  ) => Promise<void>;
  onDeleteInvoice: (invoiceId: string) => Promise<void>;
}

const CARD_CLASS =
  'rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 px-3 py-2 text-sm focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-[#FFFFFF] border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';
const SECONDARY_BTN_CLASS =
  'border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] dark:hover:border-[#496987] transition-colors';

const STATUS_STYLE: Record<InvoiceStatus, { label: string; cls: string }> = {
  due: {
    label: 'Due',
    cls: 'bg-[#F7F6F2] border border-[#30465A]/30 text-[#30465A] dark:bg-[#252A32] dark:text-[#7DA1C4]',
  },
  paid: {
    label: 'Paid',
    cls: 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]',
  },
  overdue: {
    label: 'Overdue',
    cls: 'bg-[#B91C1C]/12 text-[#B91C1C] dark:bg-[#B91C1C]/20 dark:text-[#F87171]',
  },
};

function formatCurrencyAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD',
    }).format(amount);
  } catch {
    return `${currency || 'USD'} ${amount.toLocaleString()}`;
  }
}

export const BillingView: React.FC<BillingViewProps> = ({
  isManagerView,
  workspace,
  invoices,
  todayKey,
  fetchPdfBytes,
  onCreateInvoice,
  onUpdateInvoice,
  onDeleteInvoice,
}) => {
  const activeBlobUrlsRef = useRef<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openBlobUrls, setOpenBlobUrls] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    invoiceNumber: '',
    title: '',
    amount: '',
    currency: 'USD',
    dueDate: todayKey,
    status: 'due' as InvoiceStatus,
    paymentLink: workspace?.paymentLink || '',
    visibleToClient: true,
    pdfFile: null as File | null,
  });

  useEffect(() => {
    return () => {
      for (const u of activeBlobUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      activeBlobUrlsRef.current = [];
    };
  }, []);

  const scopedInvoices = useMemo(() => {
    if (!workspace) return invoices;
    return invoices.filter((i) => i.clientId === workspace.clientId);
  }, [invoices, workspace]);

  const handleDownloadPdf = async (inv: ClientInvoice) => {
    setErrorMsg(null);
    setBusyId(inv.id);
    try {
      const bytes = await fetchPdfBytes(
        `/api/invoices/${encodeURIComponent(inv.id)}/file?download=1`
      );
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      activeBlobUrlsRef.current.push(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = inv.fileName || `invoice-${inv.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to download invoice PDF.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePrepareOpenPdf = async (inv: ClientInvoice) => {
    setErrorMsg(null);
    setBusyId(inv.id);
    try {
      const bytes = await fetchPdfBytes(`/api/invoices/${encodeURIComponent(inv.id)}/file`);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      activeBlobUrlsRef.current.push(url);
      setOpenBlobUrls((prev) => ({ ...prev, [inv.id]: url }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open invoice PDF.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) {
      setErrorMsg('Select a client workspace first.');
      return;
    }
    if (!form.invoiceNumber.trim()) {
      setErrorMsg('Invoice number is required.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await onCreateInvoice({
        clientId: workspace.clientId,
        invoiceNumber: form.invoiceNumber,
        title: form.title,
        amount: Number(form.amount) || 0,
        currency: form.currency || 'USD',
        dueDate: form.dueDate || todayKey,
        status: form.status,
        paymentLink: form.paymentLink,
        visibleToClient: form.visibleToClient,
        pdfFile: form.pdfFile,
      });
      setShowForm(false);
      setForm({
        invoiceNumber: '',
        title: '',
        amount: '',
        currency: 'USD',
        dueDate: todayKey,
        status: 'due',
        paymentLink: workspace.paymentLink || '',
        visibleToClient: true,
        pdfFile: null,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create invoice.');
    } finally {
      setSaving(false);
    }
  };

  const safeWorkspacePayLink = sanitizeExternalUrl(workspace?.paymentLink || '');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">Billing</h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            {workspace
              ? `${workspace.name} — invoices, status, downloadable PDFs, and payment links.`
              : 'Invoices, status, downloadable PDFs, and payment links.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {safeWorkspacePayLink && (
            <a
              href={safeWorkspacePayLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
            >
              <CreditCard className="w-3.5 h-3.5 text-[#30465A] dark:text-[#7DA1C4]" />
              <span>Workspace payment portal</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {isManagerView && workspace && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium ${PRIMARY_BTN_CLASS}`}
            >
              <Plus className="w-4 h-4" />
              <span>Add invoice</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] dark:bg-[#2B1919] px-4 py-2.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
          {errorMsg}
        </div>
      )}

      {isManagerView && showForm && workspace && (
        <form onSubmit={(e) => void handleCreate(e)} className={`${CARD_CLASS} space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              Create invoice for {workspace.name}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-medium text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Invoice number *
              </span>
              <input
                type="text"
                required
                value={form.invoiceNumber}
                onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                placeholder="INV-2026-001"
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Title / Description
              </span>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="May Creative Retainer"
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Due date
              </span>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Amount
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="1500"
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Currency
              </span>
              <input
                type="text"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
                placeholder="USD"
                maxLength={10}
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Status
              </span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as InvoiceStatus })}
                className={INPUT_CLASS}
              >
                <option value="due">Due</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Attach PDF (optional)
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setForm({ ...form, pdfFile: e.target.files?.[0] || null })}
                className="w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] px-2.5 py-1.5 text-xs file:mr-2 file:rounded-md file:border-0 file:bg-[#F7F6F2] file:px-2 file:py-1 file:text-xs"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
              External payment link (optional — overrides workspace default)
            </span>
            <input
              type="url"
              value={form.paymentLink}
              onChange={(e) => setForm({ ...form, paymentLink: e.target.value })}
              placeholder="https://buy.stripe.com/..."
              className={INPUT_CLASS}
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E1E4E7] dark:border-[#2D333C]">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.visibleToClient}
                onChange={(e) => setForm({ ...form, visibleToClient: e.target.checked })}
                className="accent-[#30465A]"
              />
              <span>Publish to {workspace.name}</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className={`px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
            >
              {saving ? 'Saving...' : 'Create invoice'}
            </button>
          </div>
        </form>
      )}

      {scopedInvoices.length === 0 ? (
        <div className={`${CARD_CLASS} py-12 text-center space-y-2`}>
          <CreditCard className="w-6 h-6 text-[#30465A] dark:text-[#7DA1C4] mx-auto" />
          <p className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            No invoices listed yet
          </p>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] max-w-md mx-auto">
            {isManagerView
              ? 'Add an invoice above with status, optional PDF copy, and payment link.'
              : 'Invoices shared with your workspace will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {scopedInvoices.map((inv) => {
            const badge = STATUS_STYLE[inv.status];
            const safePay = sanitizeExternalUrl(inv.paymentLink || workspace?.paymentLink || '');
            const preparedBlobUrl = openBlobUrls[inv.id];
            const isBusy = busyId === inv.id;

            return (
              <div
                key={inv.id}
                className={`${CARD_CLASS} flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#30465A] dark:text-[#7DA1C4]">
                      {inv.invoiceNumber}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {isManagerView && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                          inv.visibleToClient
                            ? 'bg-[#3B7A57]/12 text-[#3B7A57] dark:text-[#66B588]'
                            : 'bg-[#F7F6F2] dark:bg-[#252A32] text-[#5A626D] dark:text-[#A3ACB8]'
                        }`}
                      >
                        {inv.visibleToClient
                          ? `Published to ${workspace?.name || 'client'}`
                          : 'Draft / Hidden'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                    {inv.title || `Invoice ${inv.invoiceNumber}`}
                  </h3>
                  <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                    Amount:{' '}
                    <span className="font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                      {formatCurrencyAmount(inv.amount, inv.currency)}
                    </span>{' '}
                    · Due {inv.dueDate}
                    {inv.fileName ? ` · ${inv.fileName}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {inv.storageKey && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDownloadPdf(inv)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 ${SECONDARY_BTN_CLASS}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>

                      {preparedBlobUrl ? (
                        <a
                          href={preparedBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Open PDF</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handlePrepareOpenPdf(inv)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View PDF</span>
                        </button>
                      )}
                    </>
                  )}

                  {safePay && inv.status !== 'paid' && (
                    <a
                      href={safePay}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium ${PRIMARY_BTN_CLASS}`}
                    >
                      <span>Pay invoice</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  {isManagerView && (
                    <>
                      <select
                        aria-label={`Status for ${inv.invoiceNumber}`}
                        value={inv.status}
                        onChange={(e) =>
                          void onUpdateInvoice(inv.id, {
                            status: e.target.value as InvoiceStatus,
                          })
                        }
                        className="rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] px-2 py-1 text-xs font-medium"
                      >
                        <option value="due">Due</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                      </select>

                      <label
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#15181C] text-xs cursor-pointer hover:border-[#30465A]"
                        title="Attach or replace invoice PDF"
                      >
                        <Upload className="w-3 h-3" />
                        <span>{inv.storageKey ? 'Replace PDF' : 'Attach PDF'}</span>
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              await onUpdateInvoice(inv.id, {}, file);
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error ? err.message : 'Unable to upload PDF.'
                              );
                            }
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateInvoice(inv.id, { visibleToClient: !inv.visibleToClient })
                        }
                        title={inv.visibleToClient ? 'Move to draft' : 'Publish to client'}
                        className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#30465A]"
                      >
                        {inv.visibleToClient ? (
                          <Eye className="w-3.5 h-3.5 text-[#3B7A57]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void onDeleteInvoice(inv.id)}
                        title="Delete invoice"
                        className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
