import { ApiError, useCart, useCustomerMutation, useCustomerProfile, useWishlist, type CustomerProfile, type CustomerSignIn } from "@dekovino/api-client"
import { fieldError, formError, isEmail, isPincode, useApi, useNotify, useSession, useTransient } from "@dekovino/app-shell"
import { createContext, use, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react"
import { FormError, go, Icon, Sheet } from "./ui"

const RESEND_SECONDS = 30
const PIN_KEY = "dk2-pin"
const WELCOME_KEY = "dk2-welcome-seen"

export interface Customer {
  signedIn: boolean
  profile: CustomerProfile | undefined
  /** Runs `action` now when signed in; otherwise asks for the mobile code first, then runs it. */
  whenSignedIn: (action: () => void) => void
  openSignIn: () => void
  signOut: () => Promise<void>
  /** The delivery pincode the customer chose (kept in this browser). */
  pin: string
  setPin: (pin: string) => void
  isSaved: (productId: string) => boolean
  toggleSaved: (productId: string, name: string) => void
  cartQuantity: (productId: string) => number
  /** Adds to (or sets) the cart line; the cart holds one finish per design. */
  setCartLine: (productId: string, quantity: number, finish: string | null, name: string) => Promise<boolean>
  cartCount: number
}

const CustomerContext = createContext<Customer | undefined>(undefined)

export function useCustomer(): Customer {
  const value = use(CustomerContext)
  if (!value) throw new Error("useCustomer needs <CustomerProvider>.")
  return value
}

/** The customer's session, wishlist, cart and pincode, shared by every page. */
export function CustomerProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const notify = useNotify()
  const session = useSession()
  const signedIn = session.status === "signedIn"
  const profile = useCustomerProfile(api.customer, signedIn)
  const wishlist = useWishlist(api.customer, signedIn)
  const cart = useCart(api.customer, signedIn)
  const save = useCustomerMutation(({ id, on }: { id: string; on: boolean }) => (on ? api.customer.save(id) : api.customer.unsave(id)))
  const line = useCustomerMutation(({ id, quantity, finish }: { id: string; quantity: number; finish: string | null }) =>
    quantity > 0 ? api.customer.setCartLine(id, quantity, finish) : api.customer.removeCartLine(id))
  const [pending, setPending] = useState<(() => void) | null>(null)
  const [asking, setAsking] = useState(false)
  const [pin, setPinState] = useState(() => localStorage.getItem(PIN_KEY) ?? "")

  // As in the approved design: the first home-page visit of a browser session offers to register.
  const [welcomeSeen, setWelcomeSeen] = useState(() => {
    const home = location.hash === "" || location.hash === "#" || location.hash.startsWith("#home")
    return !home || sessionStorage.getItem(WELCOME_KEY) !== null
  })
  const welcome = session.status === "signedOut" && !welcomeSeen
  const endWelcome = () => { sessionStorage.setItem(WELCOME_KEY, "1"); setWelcomeSeen(true) }

  const whenSignedIn = useCallback((action: () => void) => {
    if (signedIn) action()
    else { setPending(() => action); setAsking(true) }
  }, [signedIn])

  const value = useMemo<Customer>(() => ({
    signedIn,
    profile: profile.data,
    whenSignedIn,
    openSignIn: () => { setPending(null); setAsking(true) },
    // Back to the home page: the customer's own pages (orders, account) need a sign-in.
    signOut: async () => { await session.signOut(); go("home"); window.scrollTo({ top: 0 }); notify.success("Signed out."); setPending(null); setAsking(true) },
    pin,
    setPin: (next: string) => { localStorage.setItem(PIN_KEY, next); setPinState(next) },
    isSaved: (id: string) => !!wishlist.data?.some(item => item.productId === id),
    toggleSaved: (id: string, name: string) => whenSignedIn(() => {
      const on = !wishlist.data?.some(item => item.productId === id)
      save.mutateAsync({ id, on }).then(() => notify.success(on ? `${name} saved to your wishlist.` : `${name} removed from your wishlist.`), caught => notify.error(caught))
    }),
    cartQuantity: (id: string) => cart.data?.lines.find(item => item.productId === id)?.quantity ?? 0,
    setCartLine: async (id: string, quantity: number, finish: string | null, name: string) => {
      try {
        await line.mutateAsync({ id, quantity, finish })
        if (quantity === 0) notify.success(`${name} removed from your cart.`)
        return true
      } catch (caught) {
        notify.error(fieldError(caught, "quantity") ?? formError(caught))
        return false
      }
    },
    cartCount: cart.data?.itemCount ?? 0,
  }), [signedIn, profile.data, whenSignedIn, session, notify, pin, wishlist.data, save, cart.data, line])

  return <CustomerContext value={value}>
    {children}
    {(asking || welcome) && <SignInSheet pin={pin} onPin={next => { localStorage.setItem(PIN_KEY, next); setPinState(next) }}
      onClose={() => { endWelcome(); setAsking(false); setPending(null) }}
      onSignedIn={() => { endWelcome(); setAsking(false); const next = pending; setPending(null); next?.() }} />}
  </CustomerContext>
}

/**
 * "Register or sign in": two tabs, Sign in first. Sign in asks only for the mobile number and
 * the code, and never changes what is saved. Register collects mobile, pincode, name, email and
 * address once. A number that is already registered is only signed in (nothing is overwritten,
 * no address is added). Sign in with a number that is not registered is told so (no code is sent).
 * "Continue as Guest" closes it; the page and selections stay where they were.
 */
type AuthTab = "signin" | "register"
type Details = { mobile: string; pincode: string; name: string; email: string; address: string }
function SignInSheet({ pin, onPin, onClose, onSignedIn }: { pin: string; onPin: (pin: string) => void; onClose: () => void; onSignedIn: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const { signInWithTokens } = useSession()
  const [tab, setTab] = useState<AuthTab>("signin")
  const [step, setStep] = useState<"form" | "code">("form")
  const [details, setDetails] = useState<Details>({ mobile: "", pincode: pin, name: "", email: "", address: "" })
  const [sentTo, setSentTo] = useState("")
  const [wait, setWait] = useState(0)
  const [resent, setResent] = useState(false)
  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait(seconds => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])
  const [error, setError] = useTransient("", 10000)
  const [busy, setBusy] = useState(false)
  // Mobile, pincode and name are mandatory: an empty or wrong one is outlined in red with its message.
  const [problems, setProblems] = useState<Partial<Record<"mobile" | "pincode" | "name" | "email" | "terms", string>>>({})
  const set = (field: keyof Details) => (event: { target: { value: string } }) => {
    setDetails(current => ({ ...current, [field]: event.target.value }))
    setProblems(current => ({ ...current, [field]: undefined }))
  }
  const digits = details.mobile.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "")

  async function run(work: () => Promise<void>) {
    setBusy(true); setError("")
    try { await work() } catch (caught) { setError(fieldError(caught, "mobile") ?? fieldError(caught, "code") ?? fieldError(caught, "name") ?? formError(caught)) }
    setBusy(false)
  }

  function choose(next: AuthTab) { setTab(next); setProblems({}); setError("") }

  /** Checks the boxes the current step needs; returns true when they are fine (else outlines them). */
  function check(form: FormData, needs: { mobile: boolean; rest: boolean; terms: boolean }): boolean {
    const found: typeof problems = {}
    if (needs.mobile) {
      if (!details.mobile.trim()) found.mobile = "Mobile number is required."
      else if (!/^[6-9]\d{9}$/.test(digits)) found.mobile = "Enter your 10-digit mobile number."
    }
    if (needs.rest) {
      if (!details.pincode.trim()) found.pincode = "Address pincode is required."
      else if (!isPincode(details.pincode.trim())) found.pincode = "Enter the 6-digit pincode of your address."
      if (!details.name.trim()) found.name = "Name is required."
      if (details.email.trim() && !isEmail(details.email.trim())) found.email = "Enter a valid email, or leave it empty."
    }
    if (needs.terms && form.get("terms") !== "on") found.terms = "Accept the terms to register."
    setProblems(found)
    if (Object.keys(found).length) {
      setError("")
      const first = (["mobile", "pincode", "name", "email", "terms"] as const).find(key => found[key])
      document.querySelector<HTMLElement>(first === "pincode" ? "#auth-pin" : first === "terms" ? "[name=terms]" : `#auth-${first}`)?.focus()
      return false
    }
    return true
  }

  function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!check(new FormData(event.currentTarget), { mobile: true, rest: tab === "register", terms: tab === "register" })) return
    void run(async () => {
      const sent = await api.customer.requestCode(`+91${digits}`, tab === "signin")
      setSentTo(sent.mobile)
      setWait(sent.resendAfterSeconds || RESEND_SECONDS); setResent(false)
      setStep("code")
    })
  }

  /** Asks for a new code for the same number (the server allows one every 30 seconds, 5 an hour). */
  function resend() {
    void run(async () => {
      const sent = await api.customer.requestCode(`+91${digits}`, tab === "signin")
      setSentTo(sent.mobile)
      setWait(sent.resendAfterSeconds || RESEND_SECONDS); setResent(true)
    })
  }

  /** Saves the name, email and (optional) address, once, for a customer who has none yet. */
  async function saveDetails() {
    const name = details.name.trim(), pincode = details.pincode.trim(), address = details.address.trim()
    onPin(pincode)
    await api.customer.updateProfile(name, details.email.trim() || null)
    if (address) {
      // The delivery address is a convenience: a problem saving it doesn't undo the sign-in.
      await api.customer.addAddress({ label: null, recipientName: name, recipientMobile: digits, line: address, city: null, state: null, pincode, isDefault: true })
        .catch(() => notify.info("Signed in. Add your address in Account details."))
    }
    notify.success(`Welcome, ${name}. Continue where you left off.`)
    onSignedIn()
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim()
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code from the message."); return }
    void run(async () => {
      let tokens: CustomerSignIn
      try {
        // Register accepts the terms; Sign in does not, so a number that turns out to be new is refused.
        tokens = await api.customer.verifyCode(sentTo, code, tab === "register")
      } catch (caught) {
        if (tab === "signin" && caught instanceof ApiError && caught.errorCode === "customers.terms_required") {
          setStep("form"); setError("This mobile number is not registered. Please register first."); return
        }
        throw caught
      }
      signInWithTokens(tokens)
      if (tab === "register" && (tokens.isNewCustomer || !tokens.profileComplete)) {
        await saveDetails()
        return
      }
      // Already registered: just signed in. What is saved (name, pincode, email, addresses) stays as it is.
      notify.success(tab === "register" ? "This number is already registered, so you are signed in. Your saved details were kept." : "Welcome back. Continue where you left off.")
      onSignedIn()
    })
  }

  const title = step === "code" ? "Enter the code" : "Register or sign in"
  // Register: mobile and name on the first row, pincode and email on the second, then the address (no scrolling).
  const pinField = (
      <div className="form-field"><label htmlFor="auth-pin">Address pincode</label><input id="auth-pin" name="pin" required aria-invalid={problems.pincode ? true : undefined} aria-describedby={problems.pincode ? "auth-pin-error" : undefined} data-digits="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={details.pincode} onChange={set("pincode")} />{problems.pincode && <small id="auth-pin-error" className="field-error" role="alert">{problems.pincode}</small>}</div>
  )
  const nameField = (
      <div className="form-field"><label htmlFor="auth-name">Name</label><input id="auth-name" name="name" required aria-invalid={problems.name ? true : undefined} aria-describedby={problems.name ? "auth-name-error" : undefined} autoComplete="name" maxLength={200} value={details.name} onChange={set("name")} />{problems.name && <small id="auth-name-error" className="field-error" role="alert">{problems.name}</small>}</div>
  )
  const emailField = (
      <div className="form-field"><label htmlFor="auth-email">Email (optional)</label><input id="auth-email" name="email" type="email" aria-invalid={problems.email ? true : undefined} autoComplete="email" maxLength={256} value={details.email} onChange={set("email")} />{problems.email && <small className="field-error" role="alert">{problems.email}</small>}</div>
  )
  const addressField = (
    <div className="form-field"><label htmlFor="auth-address">Address (optional)</label><textarea id="auth-address" name="address" autoComplete="street-address" maxLength={300} value={details.address} onChange={set("address")} /></div>
  )
  const terms = <>
    <label className="choice-row"><input type="checkbox" name="terms" aria-invalid={problems.terms ? true : undefined} onChange={() => setProblems(current => ({ ...current, terms: undefined }))} /><span>I accept the <a className="text-link" href="#help" target="_blank" rel="noopener noreferrer">terms</a></span></label>
    {problems.terms && <small className="field-error" role="alert">{problems.terms}</small>}
  </>
  const mobileField = <div className="form-field"><label htmlFor="auth-mobile">Mobile number</label><input id="auth-mobile" name="mobile" required aria-invalid={problems.mobile ? true : undefined} aria-describedby={problems.mobile ? "auth-mobile-error" : undefined} type="tel" inputMode="numeric" data-digits="mobile" autoComplete="tel-national" placeholder="10-digit mobile" value={details.mobile} onChange={set("mobile")} />{problems.mobile && <small id="auth-mobile-error" className="field-error" role="alert">{problems.mobile}</small>}</div>

  return <Sheet title={title} className="auth-sheet" onClose={onClose}>
    {step === "form" && <form className="form auth-form" noValidate onSubmit={sendCode}>
      <div className="auth-tabs" role="tablist" aria-label="Register or sign in">
        <button type="button" role="tab" id="auth-tab-register" aria-selected={tab === "register"} onClick={() => choose("register")}>Register</button>
        <button type="button" role="tab" id="auth-tab-signin" aria-selected={tab === "signin"} onClick={() => choose("signin")}>Sign in</button>
      </div>
      <p className="auth-intro">{tab === "signin" ? "Welcome back. Enter your mobile number and we'll send a code." : "Register with your mobile number and pincode. Your current page and selections stay right here."}</p>
      {tab === "signin" ? mobileField : <>
        <div className="auth-fields">{mobileField}{nameField}{pinField}{emailField}</div>
        {addressField}
        {terms}
      </>}
      <FormError message={error} />
      <div className="auth-actions">
        <button className="btn auth-submit" type="submit" disabled={busy} aria-busy={busy}>{busy ? "Sending the code…" : tab === "signin" ? "Send code" : "Register"} <Icon name="ArrowRight" /></button>
        <button className="btn-outline auth-guest" type="button" onClick={onClose}>Continue as Guest</button>
      </div>
      <p className="auth-switch">{tab === "signin" ? <>New here? <a className="text-link" href="#register" onClick={event => { event.preventDefault(); choose("register") }}>Register</a></> : <>Already registered? <a className="text-link" href="#signin" onClick={event => { event.preventDefault(); choose("signin") }}>Sign in</a></>}</p>
    </form>}
    {step === "code" && <form className="form auth-form" noValidate onSubmit={verify}>
      <p className="auth-intro">We sent a code to <strong>{sentTo}</strong>. Enter it to {tab === "signin" ? "sign in" : "finish registering"}. The code is valid for 5 minutes.</p>
      <div className="form-field"><label htmlFor="auth-code">Code</label><input id="auth-code" name="code" data-digits="otp" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={6} /></div>
      <FormError message={error} />
      {resent && !error && <p className="auth-intro" role="status">A new code is on its way.</p>}
      <button className="btn auth-submit" type="submit" disabled={busy} aria-busy={busy}>{busy ? "Checking…" : "Continue"} <Icon name="ArrowRight" /></button>
      <button className="btn-outline auth-guest" type="button" disabled={busy || wait > 0} onClick={resend}>{wait > 0 ? `Resend code in ${wait}s` : "Resend code"}</button>
      <button className="btn-outline auth-guest" type="button" disabled={busy} aria-busy={busy} onClick={() => { setStep("form"); setError("") }}>Change the number</button>
    </form>}
  </Sheet>
}
