import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { verifyGoogleForMigration } from '../firebase';
import { Wordmark } from './Wordmark';

interface AuthScreenProps {
  ownerInitialized: boolean;
  onLogin: (username: string, password: string) => Promise<unknown>;
  onOwnerSetup: (input: {
    setupCode?: string;
    idToken?: string;
    password: string;
    displayName?: string;
  }) => Promise<unknown>;
  onMigrateGoogle: (input: {
    idToken: string;
    username: string;
    password: string;
  }) => Promise<unknown>;
}

type AuthPanelMode = 'login' | 'owner_setup' | 'migrate';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  ownerInitialized,
  onLogin,
  onOwnerSetup,
  onMigrateGoogle,
}) => {
  const [mode, setMode] = useState<AuthPanelMode>('login');

  // Sign-in form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Owner setup form (private verification code OR verified Owner Google proof)
  const [setupMethod, setSetupMethod] = useState<'code' | 'google'>('code');
  const [setupCode, setSetupCode] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerPasswordConfirm, setOwnerPasswordConfirm] = useState('');
  const [ownerGoogleIdToken, setOwnerGoogleIdToken] = useState('');
  const [ownerGoogleEmail, setOwnerGoogleEmail] = useState('');

  // Existing user migration form
  const [migrateIdToken, setMigrateIdToken] = useState('');
  const [migrateEmail, setMigrateEmail] = useState('');
  const [migrateUsername, setMigrateUsername] = useState('');
  const [migratePassword, setMigratePassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const switchMode = (next: AuthPanelMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMsg('Enter your username and password.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onLogin(username.trim().toLowerCase(), password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOwnerGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const outcome = await verifyGoogleForMigration();
      if (outcome.cancelled || !outcome.idToken || !outcome.user) {
        setErrorMsg(outcome.errorMessage || 'Google verification was cancelled.');
        return;
      }
      setOwnerGoogleIdToken(outcome.idToken);
      setOwnerGoogleEmail(outcome.user.email || '');
      setInfoMsg(`Verified Google account: ${outcome.user.email}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleOwnerSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (ownerPassword !== ownerPasswordConfirm) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (setupMethod === 'code' && !setupCode.trim()) {
      setErrorMsg('Enter the verification code from private_storage/.owner-setup-code.');
      return;
    }
    if (setupMethod === 'google' && !ownerGoogleIdToken) {
      setErrorMsg('Verify keziayunda3@gmail.com with Google first.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      await onOwnerSetup({
        setupCode: setupMethod === 'code' ? setupCode.trim() : undefined,
        idToken: setupMethod === 'google' ? ownerGoogleIdToken : undefined,
        password: ownerPassword,
        displayName: 'Kezia',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Owner setup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMigrateGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const outcome = await verifyGoogleForMigration();
      if (outcome.cancelled || !outcome.idToken || !outcome.user) {
        setErrorMsg(outcome.errorMessage || 'Google verification was cancelled.');
        return;
      }
      setMigrateIdToken(outcome.idToken);
      const email = (outcome.user.email || '').toLowerCase();
      setMigrateEmail(email);
      if (email === 'keziayunda3@gmail.com') {
        setMigrateUsername('kezia');
      } else if (!migrateUsername) {
        setMigrateUsername(email.split('@')[0]?.replace(/[^a-z0-9._-]/g, '') || '');
      }
      setInfoMsg(`Verified ${outcome.user.email}. Choose your username and password below.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleMigrateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!migrateIdToken) {
      setErrorMsg('Verify your existing Google account first.');
      return;
    }
    if (!migrateUsername.trim() || migratePassword.length < 8) {
      setErrorMsg('Enter a valid username and a password of at least 8 characters.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onMigrateGoogle({
        idToken: migrateIdToken,
        username: migrateUsername.trim().toLowerCase(),
        password: migratePassword,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Migration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] dark:bg-[#15181C] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#1D2127] border border-[#E1E4E7] dark:border-[#2D333C] rounded-2xl shadow-[0_8px_30px_rgba(35,39,45,0.06)] p-7 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <Wordmark />
          {!ownerInitialized && (
            <span className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-[#EEF2F5] dark:bg-[#252A32] text-[#30465A] dark:text-[#9DB6CE]">
              Setup required
            </span>
          )}
        </div>

        {mode === 'login' && (
          <>
            <h1 className="text-[22px] font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
              Sign in to your workspace
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5A626D] dark:text-[#A3ACB8]">
              Enter your Workspace username and password to open your dashboard and shared client deliverables.
            </p>

            {errorMsg && (
              <div className="mt-4 rounded-xl bg-[#FBF0EC] dark:bg-[#2D1F1B] border border-[#B85C38]/30 px-3.5 py-2.5 text-[13px] text-[#B85C38] dark:text-[#E5987E]">
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1.5"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[14px] text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[14px] text-[#23272D] dark:text-[#ECEFF2] focus:outline-none focus:border-[#30465A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#5A626D] hover:text-[#23272D] dark:text-[#A3ACB8] dark:hover:text-[#ECEFF2]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#30465A] hover:bg-[#253747] dark:bg-[#496987] dark:hover:bg-[#3A5670] text-white text-[14px] font-medium transition-colors disabled:opacity-60"
              >
                <span>{busy ? 'Signing in...' : 'Sign in'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-[#E1E4E7] dark:border-[#2D333C] space-y-2.5">
              {!ownerInitialized && (
                <button
                  type="button"
                  onClick={() => switchMode('owner_setup')}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-[#30465A]/25 bg-[#EEF2F5] dark:bg-[#252A32] text-[#30465A] dark:text-[#9DB6CE] text-[13px] font-medium hover:bg-[#E4EBF1] dark:hover:bg-[#2D333C] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Initial Owner setup (kezia)
                </button>
              )}

              <button
                type="button"
                onClick={() => switchMode('migrate')}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-[#5A626D] dark:text-[#A3ACB8] text-[13px] font-medium hover:text-[#23272D] dark:hover:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32] transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                Migrate existing Google account to password login
              </button>
            </div>
          </>
        )}

        {mode === 'owner_setup' && !ownerInitialized && (
          <>
            <h1 className="text-[20px] font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
              Set up Owner account (kezia)
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A626D] dark:text-[#A3ACB8]">
              Verify ownership with the private server code in <code className="font-mono-tabular text-[12px]">private_storage/.owner-setup-code</code> or your verified Owner Google account, then set your password.
            </p>

            {errorMsg && (
              <div className="mt-4 rounded-xl bg-[#FBF0EC] dark:bg-[#2D1F1B] border border-[#B85C38]/30 px-3.5 py-2.5 text-[13px] text-[#B85C38] dark:text-[#E5987E]">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="mt-4 rounded-xl bg-[#EAF3EE] dark:bg-[#1B2B23] border border-[#2E6F4E]/30 px-3.5 py-2.5 text-[13px] text-[#2E6F4E] dark:text-[#84C6A3]">
                {infoMsg}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C]">
              <button
                type="button"
                onClick={() => setSetupMethod('code')}
                className={`py-1.5 rounded-lg text-[12.5px] font-medium transition-colors ${
                  setupMethod === 'code'
                    ? 'bg-[#FFFFFF] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] shadow-xs'
                    : 'text-[#5A626D] dark:text-[#A3ACB8]'
                }`}
              >
                Verification code
              </button>
              <button
                type="button"
                onClick={() => setSetupMethod('google')}
                className={`py-1.5 rounded-lg text-[12.5px] font-medium transition-colors ${
                  setupMethod === 'google'
                    ? 'bg-[#FFFFFF] dark:bg-[#252A32] text-[#23272D] dark:text-[#ECEFF2] shadow-xs'
                    : 'text-[#5A626D] dark:text-[#A3ACB8]'
                }`}
              >
                Google Owner proof
              </button>
            </div>

            <form onSubmit={(e) => void handleOwnerSetupSubmit(e)} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1">
                  Owner username
                </label>
                <input
                  type="text"
                  value="kezia"
                  readOnly
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[13.5px] font-mono-tabular text-[#5A626D] dark:text-[#A3ACB8]"
                />
              </div>

              {setupMethod === 'code' ? (
                <div>
                  <label className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1">
                    One-time setup code
                  </label>
                  <input
                    type="text"
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value)}
                    placeholder="Paste code from server log / .owner-setup-code"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[13.5px] font-mono-tabular text-[#23272D] dark:text-[#ECEFF2]"
                  />
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyOwnerGoogle()}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-[13px] font-medium text-[#23272D] dark:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
                  >
                    {ownerGoogleEmail
                      ? `Verified: ${ownerGoogleEmail}`
                      : 'Verify Owner Google account (keziayunda3@gmail.com)'}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1">
                  New password (8+ characters)
                </label>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Choose a strong password"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[13.5px] text-[#23272D] dark:text-[#ECEFF2]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1">
                  Confirm password
                </label>
                <input
                  type="password"
                  value={ownerPasswordConfirm}
                  onChange={(e) => setOwnerPasswordConfirm(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[13.5px] text-[#23272D] dark:text-[#ECEFF2]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="px-4 py-2.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] text-[13px] font-medium text-[#5A626D] dark:text-[#A3ACB8]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#30465A] hover:bg-[#253747] dark:bg-[#496987] text-white text-[13px] font-medium disabled:opacity-60"
                >
                  {busy ? 'Setting up...' : 'Complete setup & sign in'}
                </button>
              </div>
            </form>
          </>
        )}

        {mode === 'migrate' && (
          <>
            <h1 className="text-[20px] font-semibold tracking-tight text-[#23272D] dark:text-[#ECEFF2]">
              Migrate existing Google account
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A626D] dark:text-[#A3ACB8]">
              Verify your previous Google sign-in once to add username-and-password access and bring your saved planner, Garden, and client records forward.
            </p>

            {errorMsg && (
              <div className="mt-4 rounded-xl bg-[#FBF0EC] dark:bg-[#2D1F1B] border border-[#B85C38]/30 px-3.5 py-2.5 text-[13px] text-[#B85C38] dark:text-[#E5987E]">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="mt-4 rounded-xl bg-[#EAF3EE] dark:bg-[#1B2B23] border border-[#2E6F4E]/30 px-3.5 py-2.5 text-[13px] text-[#2E6F4E] dark:text-[#84C6A3]">
                {infoMsg}
              </div>
            )}

            <div className="mt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleVerifyMigrateGoogle()}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] bg-[#FFFFFF] dark:bg-[#1D2127] text-[13px] font-medium text-[#23272D] dark:text-[#ECEFF2] hover:bg-[#F7F6F2] dark:hover:bg-[#252A32]"
              >
                {migrateEmail
                  ? `Verified: ${migrateEmail}`
                  : 'Step 1: Verify existing Google sign-in'}
              </button>
            </div>

            <form onSubmit={(e) => void handleMigrateSubmit(e)} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={migrateUsername}
                  readOnly={migrateEmail === 'keziayunda3@gmail.com'}
                  onChange={(e) => setMigrateUsername(e.target.value)}
                  placeholder="Choose username (e.g. client_name)"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[13.5px] text-[#23272D] dark:text-[#ECEFF2]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5A626D] dark:text-[#A3ACB8] mb-1">
                  Set password (8+ characters)
                </label>
                <input
                  type="password"
                  value={migratePassword}
                  onChange={(e) => setMigratePassword(e.target.value)}
                  placeholder="Create password"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F7F6F2] dark:bg-[#15181C] border border-[#E1E4E7] dark:border-[#2D333C] text-[13.5px] text-[#23272D] dark:text-[#ECEFF2]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="px-4 py-2.5 rounded-xl border border-[#E1E4E7] dark:border-[#2D333C] text-[13px] font-medium text-[#5A626D] dark:text-[#A3ACB8]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy || !migrateIdToken}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#30465A] hover:bg-[#253747] dark:bg-[#496987] text-white text-[13px] font-medium disabled:opacity-60"
                >
                  {busy ? 'Migrating...' : 'Migrate & sign in'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
