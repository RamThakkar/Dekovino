import { useSignIn, useTheme } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import { useState, type FormEvent } from "react"

/** The client portal's sign-in, in the approved design (index.css: .auth-*), with the real sign-in. */
export function ClientSignIn() {
  const { theme, setTheme } = useTheme()
  const { submit, busy, error, clearError } = useSignIn()
  const [view, setView] = useState<"signin" | "forgot">("signin")

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void submit(String(form.get("email") ?? "").trim(), String(form.get("password") ?? ""))
  }

  return <main className="auth-shell">
    <header className="auth-top"><img src="./assets/logo.png" alt="DEKOVINO" /><div><span>CLIENT</span>
      <button className="icon-button" type="button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}><LocalIcon name={theme === "dark" ? "Sun" : "Moon"} size={19} /></button>
    </div></header>
    <div className="auth-layout">
      <section className="auth-thesis">
        <p className="eyebrow">Company operations desk</p>
        <h1>Your brand, from first question to final delivery.</h1>
        <p>One scoped view for assigned Dealers, Customer enquiries, and orders that need your company’s attention.</p>
        <div className="ledger-preview"><span><LocalIcon name="ShieldCheck" size={18} />Assigned brands only</span><span><LocalIcon name="Radio" size={18} />Live enquiries and orders</span><span><LocalIcon name="Lock" size={18} />Company sign-in</span></div>
      </section>
      <section className="auth-card">
        {view === "signin" ? <>
          <p className="eyebrow">Authorized access</p>
          <h2>Sign in to the Client workspace</h2>
          <p className="muted">Use the assigned company representative credentials.</p>
          <form onSubmit={signIn} onInput={clearError} noValidate>
            <label htmlFor="email">Company email</label>
            <input id="email" name="email" type="email" autoComplete="username" required maxLength={256} />
            <label htmlFor="password">Password</label>
            <PasswordInput Icon={LocalIcon} id="password" name="password" autoComplete="current-password" required maxLength={128} />
            {error && <p className="form-error" role="alert">{error.message}{error.reference && <small> Reference: {error.reference}</small>}</p>}
            <button className="button primary" type="submit" disabled={busy} aria-busy={busy}>{busy ? "Signing in…" : "Sign in"}<LocalIcon name="ArrowRight" size={17} /></button>
          </form>
          <button className="text-button" type="button" onClick={() => setView("forgot")}>Forgot password?</button>
        </> : <>
          <button className="back-button" type="button" onClick={() => setView("signin")}><LocalIcon name="ArrowLeft" size={17} />Back to sign in</button>
          <p className="eyebrow">Password recovery</p>
          <h2>Forgot your password?</h2>
          <p className="muted">Ask your Dekovino administrator to set a new password for your company account. You'll choose your own when you next sign in.</p>
        </>}
      </section>
    </div>
  </main>
}
