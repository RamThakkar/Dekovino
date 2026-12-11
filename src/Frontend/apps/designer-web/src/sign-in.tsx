import { useSignIn } from "@dekovino/app-shell"
import { LocalIcon } from "@dekovino/portal-kit/LocalIcon"
import { PasswordInput } from "@dekovino/portal-kit/PasswordInput"
import type { FormEvent } from "react"
import { Button } from "./ui"

/** The designer desk's sign-in, in the approved design (index.css: .sign-in-*), with the real sign-in. */
export function DesignerSignIn() {
  const { submit, busy, error, clearError } = useSignIn()

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void submit(String(form.get("email") ?? "").trim(), String(form.get("password") ?? ""))
  }

  return <div className="sign-in-shell">
    <header className="sign-in-top"><img src="./assets/logo.png" alt="DEKOVINO" /><span>DESIGNER WORKSPACE</span></header>
    <main className="sign-in-main">
      <section className="sign-in-story" aria-labelledby="welcome-title">
        <p className="eyebrow">In-house design desk</p>
        <h1 id="welcome-title">Turn a room request into a clear customer handoff.</h1>
        <p>Review the original brief, attach the finished visualisation and return it without leaving the request context.</p>
        <div className="handoff-mini" aria-label="Request handoff">
          <span><LocalIcon name="Image" size={20} /><b>Original</b><small>Customer room</small></span>
          <i></i><span><LocalIcon name="PencilRuler" size={20} /><b>Design</b><small>Your work</small></span>
          <i></i><span><LocalIcon name="Send" size={20} /><b>Return</b><small>Customer notified</small></span>
        </div>
      </section>
      <section className="sign-in-card" aria-labelledby="signin-title">
        <div className="role-chip"><LocalIcon name="ShieldCheck" size={18} /> Admin-granted modules</div>
        <h2 id="signin-title">Sign in to your desk</h2>
        <p>Use the work email your administrator set up. Forgotten your password? Ask your administrator to set a new one.</p>
        <form onSubmit={signIn} onInput={clearError} noValidate>
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="username" required maxLength={256} />
          <label htmlFor="password">Password</label>
          <PasswordInput Icon={LocalIcon} id="password" name="password" autoComplete="current-password" required maxLength={128} />
          {error && <p className="form-error" role="alert"><LocalIcon name="CircleAlert" size={17} />{error.message}</p>}
          <Button icon="LogIn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Open designer workspace"}</Button>
        </form>
      </section>
    </main>
  </div>
}
