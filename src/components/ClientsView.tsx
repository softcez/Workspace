import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Building2,
  Edit3,
  FolderKanban,
  KeyRound,
  Mail,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ClientAccountSummary, ClientProject, ClientRecord } from '../types';

interface ClientsViewProps {
  clients: ClientRecord[];
  projects: ClientProject[];
  clientUsers: ClientAccountSummary[];
  onCreateClient: (input: {
    name: string;
    company?: string;
    contactName?: string;
    contactEmail?: string;
    notes?: string;
    onboardingIntro?: string;
    onboardingActive?: boolean;
    contentHubUrl?: string;
    billingEnabled?: boolean;
    paymentLink?: string;
  }) => Promise<string | null>;
  onUpdateClient: (
    clientId: string,
    updates: Partial<
      Pick<
        ClientRecord,
        | 'name'
        | 'company'
        | 'contactName'
        | 'contactEmail'
        | 'notes'
        | 'status'
        | 'onboardingIntro'
        | 'onboardingActive'
        | 'contentHubUrl'
        | 'billingEnabled'
        | 'paymentLink'
      >
    >
  ) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onCreateClientLogin: (input: {
    clientId: string;
    username: string;
    password: string;
    displayName?: string;
  }) => Promise<ClientAccountSummary>;
  onResetClientUserPassword: (userId: string, password: string) => Promise<void>;
  onSetClientUserActive: (userId: string, active: boolean) => Promise<void>;
  onOpenWorkspaceItems: (clientId: string) => void;
}

const CARD_CLASS =
  'rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-5 shadow-[0_1px_3px_rgba(35,39,45,0.04)] dark:shadow-none';
const INPUT_CLASS =
  'w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 px-3 py-2 text-sm focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20';
const PRIMARY_BTN_CLASS =
  'bg-[#30465A] text-[#FFFFFF] border border-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:border-[#496987] dark:hover:bg-[#3B5771] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30465A]';
const SECONDARY_BTN_CLASS =
  'border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A] dark:hover:border-[#496987] transition-colors';

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  projects,
  clientUsers,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
  onCreateClientLogin,
  onResetClientUserPassword,
  onSetClientUserActive,
  onOpenWorkspaceItems,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Per-client create login drawer
  const [newLoginClientId, setNewLoginClientId] = useState<string | null>(null);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginDisplayName, setLoginDisplayName] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Per-user reset password drawer
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Explicit Permanent Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<ClientRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    company: '',
    contactName: '',
    contactEmail: '',
    onboardingIntro: '',
    onboardingActive: true,
    contentHubUrl: '',
    billingEnabled: false,
    paymentLink: '',
    notes: '',
  });

  const resetForm = () => {
    setForm({
      name: '',
      company: '',
      contactName: '',
      contactEmail: '',
      onboardingIntro: '',
      onboardingActive: true,
      contentHubUrl: '',
      billingEnabled: false,
      paymentLink: '',
      notes: '',
    });
    setEditingId(null);
    setFormError(null);
    setShowForm(false);
  };

  const startEdit = (c: ClientRecord) => {
    setEditingId(c.id);
    setFormError(null);
    setForm({
      name: c.name,
      company: c.company,
      contactName: c.contactName,
      contactEmail: c.contactEmail,
      onboardingIntro: c.onboardingIntro || '',
      onboardingActive: c.onboardingActive ?? true,
      contentHubUrl: c.contentHubUrl || '',
      billingEnabled: Boolean(c.billingEnabled),
      paymentLink: c.paymentLink || '',
      notes: c.notes,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        company: form.company,
        contactName: form.contactName,
        contactEmail: form.contactEmail,
        onboardingIntro: form.onboardingIntro,
        onboardingActive: form.onboardingActive,
        contentHubUrl: form.contentHubUrl,
        billingEnabled: form.billingEnabled,
        paymentLink: form.paymentLink,
        notes: form.notes,
      };
      if (editingId) {
        await onUpdateClient(editingId, payload);
      } else {
        await onCreateClient(payload);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save client workspace.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLogin = async (e: React.FormEvent, clientId: string) => {
    e.preventDefault();
    setFormError(null);
    setActionMsg(null);
    setLoginBusy(true);
    try {
      await onCreateClientLogin({
        clientId,
        username: loginUsername.trim().toLowerCase(),
        password: loginPassword,
        displayName: loginDisplayName.trim() || undefined,
      });
      setActionMsg(`Created login @${loginUsername.trim().toLowerCase()}.`);
      setLoginUsername('');
      setLoginPassword('');
      setLoginDisplayName('');
      setNewLoginClientId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create client login.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, account: ClientAccountSummary) => {
    e.preventDefault();
    setFormError(null);
    setActionMsg(null);
    setResetBusy(true);
    try {
      await onResetClientUserPassword(account.id, resetPassword);
      setResetPassword('');
      setResetUserId(null);
      setActionMsg(`Password updated for @${account.username}; active sessions were signed out.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFormError(null);
    try {
      const deletedName = deleteTarget.name;
      await onDeleteClient(deleteTarget.id);
      setDeleteTarget(null);
      setActionMsg(`Permanently deleted "${deletedName}" and its workspace files.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not delete workspace.');
    } finally {
      setDeleting(false);
    }
  };

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            Manage Clients
          </h2>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8]">
            Create client workspaces, issue client login accounts, manage deliverables &amp; items, or archive/delete workspaces.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm && !editingId) {
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium ${PRIMARY_BTN_CLASS}`}
        >
          <Plus className="w-4 h-4" />
          <span>New client</span>
        </button>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-[#3B7A57]/30 bg-[#3B7A57]/10 px-4 py-2.5 text-xs font-medium text-[#3B7A57] dark:text-[#66B588]">
          {actionMsg}
        </div>
      )}

      {formError && !showForm && (
        <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] dark:bg-[#2B1919] px-4 py-2.5 text-xs text-[#B91C1C] dark:text-[#F87171]">
          {formError}
        </div>
      )}

      {showForm && (
        <form onSubmit={(e) => void handleSubmit(e)} className={`${CARD_CLASS} space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
              {editingId ? 'Edit client & workspace' : 'Add client workspace'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
            >
              Cancel
            </button>
          </div>

          {formError && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] dark:bg-[#2B1919] border border-[#B91C1C]/25 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Client name *
              </span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Atelier Nusa"
                maxLength={120}
                className={INPUT_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Company / Brand
              </span>
              <input
                type="text"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Optional studio or company"
                maxLength={120}
                className={INPUT_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Primary contact
              </span>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                placeholder="e.g. Maya Putri"
                maxLength={120}
                className={INPUT_CLASS}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Contact email (optional)
              </span>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                placeholder="client@example.com"
                maxLength={200}
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Content Hub URL (optional)
              </span>
              <input
                type="url"
                value={form.contentHubUrl}
                onChange={(e) => setForm({ ...form, contentHubUrl: e.target.value })}
                placeholder="https://drive.google.com/..."
                className={INPUT_CLASS}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                Default payment portal URL (optional)
              </span>
              <input
                type="url"
                value={form.paymentLink}
                onChange={(e) => setForm({ ...form, paymentLink: e.target.value })}
                placeholder="https://billing.stripe.com/..."
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
              Onboarding Start Here introduction
            </span>
            <textarea
              rows={2}
              value={form.onboardingIntro}
              onChange={(e) => setForm({ ...form, onboardingIntro: e.target.value })}
              placeholder="Welcome! Review the onboarding packet, agreement, and project scope below..."
              maxLength={600}
              className={INPUT_CLASS}
            />
          </label>

          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.onboardingActive}
                onChange={(e) => setForm({ ...form, onboardingActive: e.target.checked })}
                className="accent-[#30465A]"
              />
              <span>Onboarding active (lead Client Overview with Start Here first)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#23272D] dark:text-[#ECEFF2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.billingEnabled}
                onChange={(e) => setForm({ ...form, billingEnabled: e.target.checked })}
                className="accent-[#30465A]"
              />
              <span>Billing portal active</span>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#5A626D] dark:text-[#A3ACB8]">
              Private manager notes (never visible to client)
            </span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Retainer details, communication preferences, billing cadence..."
              maxLength={2000}
              className={INPUT_CLASS}
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className={`px-4 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
            >
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create client'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#5A626D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients, contacts, or email..."
            className="w-full rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#1D2127] pl-9 pr-3 py-2 text-sm text-[#23272D] dark:text-[#ECEFF2] placeholder:text-[#5A626D]/70 focus:outline-none focus:border-[#30465A] focus:ring-2 focus:ring-[#30465A]/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C]">
          {(['active', 'archived', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-[#30465A] text-[#FFFFFF] dark:bg-[#496987]'
                  : 'text-[#5A626D] dark:text-[#A3ACB8] hover:text-[#23272D] dark:hover:text-[#ECEFF2]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {filteredClients.length === 0 ? (
        <div className={`${CARD_CLASS} py-10 text-center space-y-2`}>
          <Users className="w-6 h-6 text-[#30465A] dark:text-[#7DA1C4] mx-auto" />
          <p className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
            {clients.length === 0 ? 'No clients added yet' : 'No matching clients'}
          </p>
          <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] max-w-md mx-auto">
            {clients.length === 0
              ? 'Add your first client workspace, then create a username and password login for them.'
              : 'Try clearing your search or switching the status filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredClients.map((client) => {
            const clientProjects = projects.filter((p) => p.clientId === client.id);
            const accounts = clientUsers.filter((u) => u.clientId === client.id);
            const isAddingLogin = newLoginClientId === client.id;

            return (
              <div key={client.id} className={`${CARD_CLASS} flex flex-col justify-between gap-4`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                          {client.name}
                        </h3>
                        {client.status === 'archived' && (
                          <span className="px-2 py-0.5 rounded-md bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] text-[11px] font-medium text-[#5A626D] dark:text-[#A3ACB8]">
                            Archived
                          </span>
                        )}
                        {client.onboardingActive && (
                          <span className="px-2 py-0.5 rounded-md bg-[#30465A]/10 dark:bg-[#496987]/20 text-[11px] font-medium text-[#30465A] dark:text-[#7DA1C4]">
                            Onboarding active
                          </span>
                        )}
                      </div>
                      {client.company && (
                        <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3.5 h-3.5" />
                          <span>{client.company}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenWorkspaceItems(client.id)}
                        title="Manage deliverables, tasks, and projects"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                      >
                        <FolderKanban className="w-3.5 h-3.5" />
                        <span>Manage items</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(client)}
                        title="Edit client"
                        className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateClient(client.id, {
                            status: client.status === 'active' ? 'archived' : 'active',
                          })
                        }
                        title={client.status === 'active' ? 'Archive client' : 'Restore client'}
                        className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                      >
                        {client.status === 'active' ? (
                          <Archive className="w-3.5 h-3.5" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(client)}
                        title="Permanently delete client workspace"
                        className="p-1.5 rounded-lg text-[#5A626D] hover:text-[#B91C1C] dark:hover:text-[#F87171]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {(client.contactName || client.contactEmail) && (
                    <div className="text-xs text-[#5A626D] dark:text-[#A3ACB8] flex flex-wrap items-center gap-x-3 gap-y-1">
                      {client.contactName && <span>Contact: {client.contactName}</span>}
                      {client.contactEmail && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {client.contactEmail}
                        </span>
                      )}
                    </div>
                  )}

                  {client.notes && (
                    <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8] bg-[#F7F6F2] dark:bg-[#252A32] border border-[#E1E4E7] dark:border-[#2D333C] rounded-lg px-3 py-2">
                      {client.notes}
                    </p>
                  )}

                  {/* Client Login Accounts Section */}
                  <div className="pt-3 border-t border-[#E1E4E7] dark:border-[#2D333C] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[#5A626D] dark:text-[#A3ACB8]">
                        Client logins ({accounts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (isAddingLogin) {
                            setNewLoginClientId(null);
                          } else {
                            setNewLoginClientId(client.id);
                            setLoginUsername('');
                            setLoginPassword('');
                            setLoginDisplayName(client.contactName || client.name);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{isAddingLogin ? 'Close' : 'Create login'}</span>
                      </button>
                    </div>

                    {isAddingLogin && (
                      <form
                        onSubmit={(e) => void handleCreateLogin(e, client.id)}
                        className="rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] p-3 space-y-2.5"
                      >
                        <p className="text-[11px] text-[#5A626D] dark:text-[#A3ACB8]">
                          Set a username and password for this client. Passwords are stored securely and not shown again after saving.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            value={loginUsername}
                            onChange={(e) => setLoginUsername(e.target.value)}
                            placeholder="username"
                            autoComplete="off"
                            className={INPUT_CLASS}
                          />
                          <input
                            type="text"
                            value={loginDisplayName}
                            onChange={(e) => setLoginDisplayName(e.target.value)}
                            placeholder="Display name"
                            className={INPUT_CLASS}
                          />
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Password (8+ chars)"
                            autoComplete="new-password"
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setNewLoginClientId(null)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={loginBusy}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
                          >
                            {loginBusy ? 'Creating...' : 'Save login'}
                          </button>
                        </div>
                      </form>
                    )}

                    {accounts.length === 0 && !isAddingLogin ? (
                      <p className="text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                        No login created yet. Click &ldquo;Create login&rdquo; to issue credentials.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {accounts.map((acc) => {
                          const isResetting = resetUserId === acc.id;
                          return (
                            <div
                              key={acc.id}
                              className="rounded-lg border border-[#E1E4E7] dark:border-[#2D333C] bg-[#F7F6F2] dark:bg-[#252A32] px-3 py-2 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="font-mono-tabular text-xs font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                                    @{acc.username}
                                  </span>
                                  {acc.displayName && (
                                    <span className="text-xs text-[#5A626D] dark:text-[#A3ACB8] truncate">
                                      · {acc.displayName}
                                    </span>
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                      acc.active
                                        ? 'bg-[#3B7A57]/12 text-[#3B7A57] dark:bg-[#3B7A57]/20 dark:text-[#66B588]'
                                        : 'bg-[#B91C1C]/12 text-[#B91C1C] dark:bg-[#B91C1C]/20 dark:text-[#F87171]'
                                    }`}
                                  >
                                    {acc.active ? 'Active' : 'Inactive'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isResetting) {
                                        setResetUserId(null);
                                        setResetPassword('');
                                      } else {
                                        setResetUserId(acc.id);
                                        setResetPassword('');
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-[11px] font-medium text-[#23272D] dark:text-[#ECEFF2] hover:border-[#30465A]"
                                  >
                                    <KeyRound className="w-3 h-3" />
                                    <span>Reset password</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void onSetClientUserActive(acc.id, !acc.active)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium ${
                                      acc.active
                                        ? 'border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-[#B91C1C] dark:text-[#F87171] hover:border-[#B91C1C]'
                                        : 'border-[#3B7A57]/40 bg-[#3B7A57]/10 text-[#3B7A57] dark:text-[#66B588]'
                                    }`}
                                  >
                                    {acc.active ? (
                                      <>
                                        <ShieldOff className="w-3 h-3" />
                                        <span>Deactivate</span>
                                      </>
                                    ) : (
                                      <>
                                        <ShieldCheck className="w-3 h-3" />
                                        <span>Restore</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>

                              {isResetting && (
                                <form
                                  onSubmit={(e) => void handleResetPassword(e, acc)}
                                  className="flex flex-wrap items-center gap-2 pt-1"
                                >
                                  <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={resetPassword}
                                    onChange={(e) => setResetPassword(e.target.value)}
                                    placeholder="New password (8+ chars)"
                                    autoComplete="new-password"
                                    className="flex-1 min-w-[160px] rounded-lg border border-[#D4D8DD] dark:border-[#373E49] bg-[#FFFFFF] dark:bg-[#15181C] px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="submit"
                                    disabled={resetBusy}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 ${PRIMARY_BTN_CLASS}`}
                                  >
                                    {resetBusy ? 'Updating...' : 'Set new password'}
                                  </button>
                                </form>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E1E4E7] dark:border-[#2D333C] flex items-center justify-between gap-2 text-xs text-[#5A626D] dark:text-[#A3ACB8]">
                  <span>
                    {clientProjects.length} active item group{clientProjects.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspaceItems(client.id)}
                    className="font-medium text-[#30465A] dark:text-[#7DA1C4] hover:underline"
                  >
                    Manage workspace items →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Explicit Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-client-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#B91C1C] dark:text-[#F87171]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 id="delete-client-title" className="text-lg font-semibold text-[#23272D] dark:text-[#ECEFF2]">
                  Delete &ldquo;{deleteTarget.name}&rdquo;?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 rounded-lg text-[#5A626D] hover:text-[#23272D] dark:hover:text-[#ECEFF2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#5A626D] dark:text-[#A3ACB8] leading-relaxed">
              This will permanently remove the <strong className="text-[#23272D] dark:text-[#ECEFF2]">{deleteTarget.name}</strong> workspace, along with its login accounts, onboarding documents and PDFs, projects, deliverables, tasks, meetings, reports, and invoices. Consider archiving instead if you want to retain history.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className={`px-4 py-2 rounded-lg text-xs font-medium ${SECONDARY_BTN_CLASS}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#B91C1C] text-[#FFFFFF] hover:bg-[#991B1B] disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : `Delete ${deleteTarget.name}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
