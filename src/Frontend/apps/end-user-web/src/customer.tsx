import { useCart, useCustomerMutation, useCustomerProfile, useWishlist, type CustomerProfile } from "@dekovino/api-client"
import { fieldError, formError, isEmail, useApi, useNotify, useSession } from "@dekovino/app-shell"
import { createContext, use, useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react"
import { FormError, go, Icon, Sheet } from "./ui"

const PIN_KEY = "dk2-pin"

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
    signOut: async () => { await session.signOut(); go("home"); window.scrollTo({ top: 0 }); notify.success("Signed out.") },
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
    {asking && <SignInSheet onClose={() => { setAsking(false); setPending(null) }} onSignedIn={() => { setAsking(false); const next = pending; setPending(null); next?.() }} />}
  </CustomerContext>
}

/**
 * Sign-in by mobile code: the number, then the 6-digit code (a new number accepts the terms),
 * then the name when the profile isn't complete yet.
 */
function SignInSheet({ onClose, onSignedIn }: { onClose: () => void; onSignedIn: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const { signInWithTokens } = useSession()
  const [step, setStep] = useState<"mobile" | "code" | "profile">("mobile")
  const [mobile, setMobile] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function run(work: () => Promise<void>) {
    setBusy(true); setError("")
    try { await work() } catch (caught) { setError(fieldError(caught, "mobile") ?? fieldError(caught, "code") ?? fieldError(caught, "name") ?? formError(caught)) }
    setBusy(false)
  }

  function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const digits = mobile.replace(/\D/g, "")
    if (!/^\d{10}$/.test(digits.slice(-10)) || digits.length < 10) { setError("Enter your 10-digit mobile number."); return }
    void run(async () => {
      const sent = await api.customer.requestCode(digits.length === 10 ? `+91${digits}` : `+${digits}`)
      setMobile(sent.mobile)
      setStep("code")
    })
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = String(form.get("code") ?? "").trim()
    if (!/^\d{4,10}$/.test(code)) { setError("Enter the code from the message."); return }
    void run(async () => {
      const tokens = await api.customer.verifyCode(mobile, code, form.get("terms") === "on")
      signInWithTokens(tokens)
      if (tokens.profileComplete) { notify.success("Signed in. Continue where you left off."); onSignedIn() }
      else setStep("profile")
    })
  }

  function completeProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") ?? "").trim()
    const email = String(form.get("email") ?? "").trim()
    if (!name) { setError("Enter your name."); return }
    if (email && !isEmail(email)) { setError("Enter a valid email, or leave it empty."); return }
    void run(async () => {
      await api.customer.updateProfile(name, email || null)
      notify.success(`Welcome, ${name}.`)
      onSignedIn()
    })
  }

  return <Sheet title={step === "profile" ? "Tell us your name" : "Sign in or register"} className="auth-sheet" onClose={onClose}>
    {step === "mobile" && <form className="form auth-form" noValidate onSubmit={sendCode}>
      <p className="auth-intro">Enter your mobile number. We send a code to sign you in; your page and selections stay right here.</p>
      <div className="form-field"><label htmlFor="auth-mobile">Mobile number</label><input id="auth-mobile" name="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={mobile} onChange={event => setMobile(event.target.value)} /></div>
      <FormError message={error} />
      <button className="btn auth-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send code"} <Icon name="ArrowRight" /></button>
      <button className="btn-outline auth-guest" type="button" onClick={onClose}>Continue as guest</button>
    </form>}
    {step === "code" && <form className="form auth-form" noValidate onSubmit={verify}>
      <p className="auth-intro">We sent a code to <strong>{mobile}</strong>.</p>
      <div className="form-field"><label htmlFor="auth-code">Code</label><input id="auth-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} /></div>
      <label className="choice-row"><input type="checkbox" name="terms" /><span>I accept the terms and conditions (needed the first time)</span></label>
      <FormError message={error} />
      <button className="btn auth-submit" type="submit" disabled={busy}>{busy ? "Checking…" : "Sign in"} <Icon name="ArrowRight" /></button>
      <button className="text-link" type="button" disabled={busy} onClick={() => { setStep("mobile"); setError("") }}>Use another number or send a new code</button>
    </form>}
    {step === "profile" && <form className="form auth-form" noValidate onSubmit={completeProfile}>
      <p className="auth-intro">You're signed in. Add your name so dealers know who the order is for.</p>
      <div className="form-field"><label htmlFor="auth-name">Name</label><input id="auth-name" name="name" autoComplete="name" maxLength={200} /></div>
      <div className="form-field"><label htmlFor="auth-email">Email (optional)</label><input id="auth-email" name="email" type="email" autoComplete="email" maxLength={256} /></div>
      <FormError message={error} />
      <button className="btn auth-submit" type="submit" disabled={busy}>Continue <Icon name="ArrowRight" /></button>
    </form>}
  </Sheet>
}
