import { useEffect, useState, type ComponentType, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '@dekovino/api-client';
import { describeError, fieldError, type ErrorDescription } from '../errors/describeError';
import { ErrorPage } from '../errors/ErrorPage';
import { useNotify } from '../notifications/Notifications';
import { useTransient } from '../notifications/useTransient';
import { PASSWORD_RULE, isEmail, passwordProblem } from '../validation/rules';
import { useApi } from '../api/ApiProvider';
import { useSession } from './SessionProvider';

export interface SessionScreenOptions {
  /** Product name on the sign-in card, e.g. "Dekovino Admin". */
  title: string;
  /** Logo shown above the title. */
  logoSrc?: string;
  /** What the user signs in with: an email (default) or a mobile number (dealers). */
  identifier?: 'email' | 'mobile';
  /** The app's own designed sign-in screen (it uses useSignIn); the shared card otherwise. */
  SignInScreen?: ComponentType;
}

function Card({ options, heading, children }: { options: SessionScreenOptions; heading: string; children: ReactNode }): ReactNode {
  return (
    <main className="dk-session">
      <section className="dk-session-card" aria-labelledby="dk-session-heading">
        {options.logoSrc && <img className="dk-session-logo" src={options.logoSrc} alt="" />}
        <p className="dk-session-product">{options.title}</p>
        <h1 id="dk-session-heading">{heading}</h1>
        {children}
      </section>
    </main>
  );
}

/** A password box with a Show / Hide button (the eye), so people can check what they typed. */
function PasswordField({ label, ...props }: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>): ReactNode {
  const [shown, setShown] = useState(false);
  return (
    <span className="dk-password">
      <input {...props} type={shown ? 'text' : 'password'} />
      <button type="button" aria-label={`${shown ? 'Hide' : 'Show'} ${label}`} aria-pressed={shown} onClick={() => setShown(!shown)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {shown ? (
            <>
              <path d="M9.9 4.2A10.6 10.6 0 0 1 12 4c6.5 0 10 8 10 8a17.9 17.9 0 0 1-2.2 3.2M6.6 6.6A17.7 17.7 0 0 0 2 12s3.5 8 10 8a10.4 10.4 0 0 0 5.4-1.6" />
              <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
              <path d="m2 2 20 20" />
            </>
          ) : (
            <>
              <path d="M2 12s3.5-8 10-8 10 8 10 8-3.5 8-10 8S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </span>
  );
}

function ErrorText({ error }: { error: ErrorDescription | undefined }): ReactNode {
  if (!error) {
    return null;
  }
  return (
    <div className="dk-session-error" role="alert">
      <p>{error.message}</p>
      {error.reference && <small>Reference: {error.reference}</small>}
    </div>
  );
}

function signInError(error: unknown, identifier: 'email' | 'mobile' = 'email'): ErrorDescription {
  // The API answers 401 for every failed sign-in, so nobody can probe which accounts exist.
  if (error instanceof ApiError && error.errorCode === 'auth.locked_out') {
    return { message: error.message };
  }
  if (error instanceof ApiError && error.status === 401) {
    return { message: `The ${identifier === 'mobile' ? 'mobile number' : 'email'} or password is incorrect.` };
  }
  const field = fieldError(error, identifier) ?? fieldError(error, 'password');
  if (field && /valid email/i.test(field)) {
    return { message: 'Enter a valid email address, like name@company.com.' };
  }
  return field ? { message: field } : describeError(error);
}

/**
 * What was last sent from a sign-in form. Kept outside the component: after a sign-in that worked but was turned away
 * the form is built again, empty, and the browser fills the same saved login into it; that must not wipe the message.
 */
let lastSubmitted: string[] = [];

/**
 * Signing in, for any sign-in screen: `submit(identifier, password)`, whether it's `busy`,
 * and the `error` to show (one wording for a wrong email or password).
 */
export function useSignIn(identifier: 'email' | 'mobile' = 'email'): {
  submit: (login: string, password: string) => Promise<void>;
  busy: boolean;
  error: ErrorDescription | undefined;
  /**
   * Hides the error when the person changes what they typed. Pass the input event: a browser re-filling
   * the same saved sign-in after the failure is not a change, so the message stays.
   */
  clearError: (event?: { target: EventTarget | null }) => void;
} {
  const { signIn, accessNotice, clearAccessNotice } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTransient<ErrorDescription | undefined>(undefined, 10000);
  async function submit(login: string, password: string): Promise<void> {
    lastSubmitted = [login, password];
    setBusy(true);
    setError(undefined);
    try {
      await signIn(identifier === 'mobile' ? { mobile: login } : login, password);
    } catch (caught) {
      setError(signInError(caught, identifier));
      setBusy(false);
    }
  }
  return {
    submit,
    busy,
    error: error ?? (accessNotice ? { message: accessNotice } : undefined),
    clearError: (event) => {
      const box = event?.target;
      if (box instanceof HTMLInputElement && lastSubmitted.includes(box.value)) {
        return;
      }
      setError(undefined);
      clearAccessNotice();
    },
  };
}

function SignInForm({ options, onForgot }: { options: SessionScreenOptions; onForgot?: (() => void) | undefined }): ReactNode {
  const byMobile = options.identifier === 'mobile';
  const { submit: signIn, busy, error, clearError } = useSignIn(byMobile ? 'mobile' : 'email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useTransient(false, 10000);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    // Read the boxes themselves: a browser can fill a saved sign-in without telling the page.
    const form = new FormData(event.currentTarget);
    const login = String(form.get(byMobile ? 'mobile' : 'email') ?? email).trim();
    const secret = String(form.get('password') ?? password);
    if (!login || !secret) {
      setMissing(true);
      return;
    }
    await signIn(login, secret);
  }

  return (
    <Card options={options} heading="Sign in">
      <form className="dk-session-form" onSubmit={(event) => void submit(event)} noValidate>
        <label>
          {byMobile ? 'Mobile number' : 'Email'}
          <input type={byMobile ? 'tel' : 'email'} name={byMobile ? 'mobile' : 'email'} autoComplete="username" required maxLength={256} value={email} onChange={(e) => { setEmail(e.target.value); clearError(e); setMissing(false); }} />
        </label>
        <label>
          Password
          <PasswordField
            label="password"
            name="password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError(e); setMissing(false); }}
          />
        </label>
        {onForgot && (
          <button type="button" className="dk-session-link" onClick={onForgot}>
            Forgot password?
          </button>
        )}
        <ErrorText error={error ?? (missing ? { message: byMobile ? 'Enter your mobile number and password.' : 'Enter your email and password.' } : undefined)} />
        <button type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </Card>
  );
}

/**
 * The three password boxes and the Save button, shared by the first-sign-in screen and the account menu's
 * "Change password". Nothing cuts a long password short: one over the limit is refused with the rules.
 */
function ChangePasswordForm({ onSaved, extraActions }: { onSaved?: () => void; extraActions?: ReactNode }): ReactNode {
  const { changePassword } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTransient<ErrorDescription | undefined>(undefined, 10000);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const current = String(form.get('current') ?? '');
    const next = String(form.get('next') ?? '');
    const confirm = String(form.get('confirm') ?? '');
    if (!current || !next || !confirm) {
      setError({ message: 'Fill in all three password boxes.' });
      return;
    }
    if (next !== confirm) {
      setError({ message: 'The new passwords do not match.' });
      return;
    }
    const weak = passwordProblem(next);
    if (weak) {
      setError({ message: weak });
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await changePassword(current, next);
      setBusy(false);
      onSaved?.();
    } catch (caught) {
      const field = fieldError(caught, 'currentPassword') ?? fieldError(caught, 'newPassword');
      setError(field ? { message: field } : describeError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="dk-session-form" onSubmit={(event) => void submit(event)} noValidate>
      <label>
        Current password
        <PasswordField label="password" name="current" autoComplete="current-password" onChange={() => setError(undefined)} />
      </label>
      <label>
        New password
        <PasswordField label="password" name="next" autoComplete="new-password" onChange={() => setError(undefined)} />
      </label>
      <label>
        Confirm the new password
        <PasswordField label="password" name="confirm" autoComplete="new-password" onChange={() => setError(undefined)} />
      </label>
      <ErrorText error={error} />
      <button type="submit" disabled={busy} aria-busy={busy}>
        {busy ? 'Saving…' : 'Save password'}
      </button>
      {extraActions}
    </form>
  );
}

/** The reset link's email and token, read from the address (#reset-password?email=...&token=...), or null. */
function resetLink(): { email: string; token: string } | null {
  const hash = window.location.hash;
  if (!hash.startsWith('#reset-password')) {
    return null;
  }
  const params = new URLSearchParams(hash.slice(hash.indexOf('?') + 1));
  const email = params.get('email');
  const token = params.get('token');
  return email && token ? { email, token } : null;
}

function leaveResetLink(): void {
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

type SignedOutView = 'signin' | 'forgot' | 'sent' | 'reset' | 'expired' | 'done';

/**
 * The signed-out screens of the shared sign-in: sign in (with "Forgot password?"), ask for a reset email, the page the
 * emailed link opens, and its outcomes.
 */
export function SignInPage({ options }: { options: SessionScreenOptions }): ReactNode {
  const link = resetLink();
  const [view, setView] = useState<SignedOutView>(link ? 'reset' : 'signin');
  const [email, setEmail] = useState('');
  const toSignIn = (): void => {
    leaveResetLink();
    setView('signin');
  };
  if (view === 'forgot' || view === 'sent') {
    return <ForgotPassword options={options} sent={view === 'sent'} email={email} setEmail={setEmail} onSent={() => setView('sent')} onBack={toSignIn} />;
  }
  if (view === 'reset' && link) {
    return <ResetPassword options={options} link={link} onDone={() => setView('done')} onExpired={() => { setEmail(link.email); leaveResetLink(); setView('expired'); }} />;
  }
  if (view === 'done') {
    return (
      <Card options={options} heading="Password changed">
        <p className="dk-session-text">Your password has been changed. For safety, you were signed out on every device. Sign in with your new password.</p>
        <form className="dk-session-form" onSubmit={(event) => { event.preventDefault(); toSignIn(); }}>
          <button type="submit">Go to sign in</button>
        </form>
      </Card>
    );
  }
  if (view === 'expired') {
    return (
      <Card options={options} heading="This link has expired">
        <p className="dk-session-text">Reset links work once and last 30 minutes. Request a new one to continue.</p>
        <form className="dk-session-form" onSubmit={(event) => { event.preventDefault(); setView('forgot'); }}>
          <button type="submit">Send a new link</button>
          <button type="button" className="dk-session-secondary" onClick={toSignIn}>
            Back to sign in
          </button>
        </form>
      </Card>
    );
  }
  return <SignInForm options={options} onForgot={options.identifier === 'mobile' ? undefined : () => setView('forgot')} />;
}

function ForgotPassword({ options, sent, email, setEmail, onSent, onBack }: {
  options: SessionScreenOptions; sent: boolean; email: string; setEmail: (value: string) => void; onSent: () => void; onBack: () => void;
}): ReactNode {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTransient<ErrorDescription | undefined>(undefined, 10000);
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const value = email.trim();
    if (!isEmail(value)) {
      setError({ message: 'Enter a valid email address, like name@company.com.' });
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await api.auth.forgotPassword(value, window.location.origin + window.location.pathname);
      onSent();
    } catch (caught) {
      setError(describeError(caught));
    }
    setBusy(false);
  }
  if (sent) {
    return (
      <Card options={options} heading="Check your email">
        <p className="dk-session-text">
          If an account exists for <strong>{email.trim()}</strong>, we have sent a link to reset the password. The link works once and expires in 30 minutes.
        </p>
        <p className="dk-session-text">Nothing arrived? Check your spam folder, or ask the platform owner.</p>
        <form className="dk-session-form" onSubmit={(event) => { event.preventDefault(); onBack(); }}>
          <button type="submit" className="dk-session-secondary">
            Back to sign in
          </button>
        </form>
      </Card>
    );
  }
  return (
    <Card options={options} heading="Forgot your password?">
      <p className="dk-session-text">Enter the email you sign in with. We will email you a link to choose a new password.</p>
      <form className="dk-session-form" onSubmit={(event) => void submit(event)} noValidate>
        <label>
          Email
          <input type="email" name="email" autoComplete="username" maxLength={256} value={email} onChange={(e) => { setEmail(e.target.value); setError(undefined); }} />
        </label>
        <ErrorText error={error} />
        <button type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
        <button type="button" className="dk-session-secondary" onClick={onBack}>
          Back to sign in
        </button>
      </form>
    </Card>
  );
}

function ResetPassword({ options, link, onDone, onExpired }: {
  options: SessionScreenOptions; link: { email: string; token: string }; onDone: () => void; onExpired: () => void;
}): ReactNode {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useTransient<ErrorDescription | undefined>(undefined, 10000);
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = String(form.get('next') ?? '');
    const confirm = String(form.get('confirm') ?? '');
    if (!next || !confirm) {
      setError({ message: 'Fill in both password boxes.' });
      return;
    }
    if (next !== confirm) {
      setError({ message: 'The new passwords do not match.' });
      return;
    }
    const weak = passwordProblem(next);
    if (weak) {
      setError({ message: weak });
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await api.auth.resetPassword(link.email, link.token, next);
      leaveResetLink();
      onDone();
    } catch (caught) {
      if (caught instanceof ApiError && caught.errorCode === 'auth.reset_link_invalid') {
        onExpired();
        return;
      }
      const field = fieldError(caught, 'newPassword');
      setError(field ? { message: field } : describeError(caught));
      setBusy(false);
    }
  }
  return (
    <Card options={options} heading="Choose a new password">
      <p className="dk-session-text">{PASSWORD_RULE}</p>
      <form className="dk-session-form" onSubmit={(event) => void submit(event)} noValidate>
        <label>
          New password
          <PasswordField label="password" name="next" autoComplete="new-password" onChange={() => setError(undefined)} />
        </label>
        <label>
          Confirm the new password
          <PasswordField label="password" name="confirm" autoComplete="new-password" onChange={() => setError(undefined)} />
        </label>
        <ErrorText error={error} />
        <button type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </Card>
  );
}

export function ChangePasswordPage({ options }: { options: SessionScreenOptions }): ReactNode {
  const { signOut } = useSession();
  return (
    <Card options={options} heading="Set a new password">
      <p className="dk-session-text">Your password was set by someone else. Choose your own to continue.</p>
      <ChangePasswordForm
        extraActions={
          <button type="button" className="dk-session-secondary" onClick={() => void signOut()}>
            Sign out
          </button>
        }
      />
    </Card>
  );
}

/** "Change password" from the account menu: a window over the page; closes when saved or cancelled (Escape too). */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }): ReactNode {
  const notify = useNotify();
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="dk-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dk-dialog" role="dialog" aria-modal="true" aria-labelledby="dk-change-password-title">
        <h2 id="dk-change-password-title">Change password</h2>
        <p className="dk-session-text">{PASSWORD_RULE} Other devices will be signed out.</p>
        <ChangePasswordForm
          onSaved={() => {
            notify.success('Password changed.');
            onClose();
          }}
          extraActions={
            <button type="button" className="dk-session-secondary" onClick={onClose}>
              Cancel
            </button>
          }
        />
      </section>
    </div>,
    document.body,
  );
}

export function SessionLoading({ options }: { options: SessionScreenOptions }): ReactNode {
  return (
    <Card options={options} heading="Signing you in">
      <p className="dk-session-text" role="status">
        One moment…
      </p>
    </Card>
  );
}

/** The account couldn't load: the server is down or being updated (503), or failed (500). */
export function SessionProblem({ error, retry }: { options: SessionScreenOptions; error: unknown; retry: () => void }): ReactNode {
  const { signOut } = useSession();
  const unreachable = error instanceof ApiError && (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504);
  return (
    <ErrorPage
      code={unreachable ? 503 : 500}
      primary={{ label: 'Try Again', onClick: retry }}
      secondary={{ label: 'Sign Out', onClick: () => void signOut() }}
    />
  );
}

/** Signed in, but this account has no access to this app (403). */
export function NoAccessPage({ options }: { options: SessionScreenOptions }): ReactNode {
  const { user, signOut } = useSession();
  return (
    <ErrorPage
      code={403}
      primary={{ label: 'Sign In with Another Account', onClick: () => void signOut() }}
      secondary={{ label: 'Go to the Storefront', href: '/' }}
      links={[{ label: `Signed in as ${user?.email ?? 'this account'}, which can't use ${options.title}` }]}
    />
  );
}
