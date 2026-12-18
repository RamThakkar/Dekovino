import { useSignIn, useTheme } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { useState, type FormEvent } from "react"

/** Accepts the number the way people type it (9000000001, 09000000001, 91 90000 00001, +91…) and sends it as +91XXXXXXXXXX. */
export function normalizeMobile(value: string): string {
  const compact = value.replace(/[\s-]/g, "")
  if (/^\+/.test(compact)) return compact
  const digits = compact.replace(/\D/g, "")
  if (digits.length === 10) return `+91${digits}`
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`
  return compact
}

/** The dealer app's sign-in: the dealer's mobile number and password (the first login asks for a new password). */
export function DealerSignIn() {
  const { theme, setTheme } = useTheme()
  const { submit, busy, error, clearError } = useSignIn("mobile")
  const [view, setView] = useState<"signin" | "forgot">("signin")

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void submit(normalizeMobile(String(form.get("mobile") ?? "")), String(form.get("password") ?? ""))
  }

  return <main className="auth-shell">
    <header className="auth-top"><img src="./assets/logo.png" alt="DEKOVINO" /><div><span>DEALER</span>
      <button className="icon-button" type="button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button>
    </div></header>
    <div className="auth-layout">
      <section className="auth-thesis">
        <p className="eyebrow">Dealer workspace</p>
        <h1>Confirm what you can supply, then keep paid orders moving.</h1>
        <p>A temporary web version of the Dealer app for testing the dealer flow. The mobile app comes in phase II.</p>
        <div className="ledger-preview"><span><LocalIcon name="ShieldCheck" size={18} />Assigned brands only</span><span><LocalIcon name="Radio" size={18} />Live order requests</span><span><LocalIcon name="Lock" size={18} />Mobile sign-in</span></div>
      </section>
      <section className="auth-card">
        {view === "signin" ? <>
          <p className="eyebrow">Authorized access</p>
          <h2>Sign in to the Dealer workspace</h2>
          <p className="muted">Use the mobile number your Dekovino administrator registered.</p>
          <form onSubmit={signIn} onInput={clearError} noValidate>
            <label htmlFor="mobile">Login ID (Mobile No.)</label>
            <input id="mobile" name="mobile" type="tel" inputMode="tel" autoComplete="username" required maxLength={20} />
            <label htmlFor="password">Password</label>
            <PasswordInput Icon={LocalIcon} id="password" name="password" autoComplete="current-password" required maxLength={128} />
            {error && <p className="form-error" role="alert">{error.message}{error.reference && <small> Reference: {error.reference}</small>}</p>}
            <button className="button primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? "Signing in…" : "Sign in securely"}<LocalIcon name="ArrowRight" size={17} /></button>
          </form>
          <button className="text-button" type="button" onClick={() => setView("forgot")}>Forgot password?</button>
        </> : <>
          <button className="back-button" type="button" onClick={() => setView("signin")}><LocalIcon name="ArrowLeft" size={17} />Back to sign in</button>
          <p className="eyebrow">Password recovery</p>
          <h2>Forgot your password?</h2>
          <p className="muted">Ask your Dekovino administrator to set a new password for your dealer account. You'll choose your own when you next sign in.</p>
        </>}
      </section>
    </div>
  </main>
}
