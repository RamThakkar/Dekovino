import { useCart, useCustomerMutation, useCustomerProfile, useWishlist, type CustomerProfile } from "@dekovino/api-client"
import { fieldError, formError, isEmail, isPincode, useApi, useNotify, useSession, useTransient } from "@dekovino/app-shell"
import { createContext, use, useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react"
import { FormError, go, Icon, Sheet } from "./ui"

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
    {(asking || welcome) && <SignInSheet pin={pin} onPin={next => { localStorage.setItem(PIN_KEY, next); setPinState(next) }}
      onClose={() => { endWelcome(); setAsking(false); setPending(null) }}
      onSignedIn={() => { endWelcome(); setAsking(false); const next = pending; setPending(null); next?.() }} />}
  </CustomerContext>
}

/**
 * Sign-in by mobile code: the number, then the 6-digit code (a new number accepts the terms),
 * then the name when the profile isn't complete yet.
 */
/**
 * "Register or continue as guest" (the approved design): mobile, pincode, name, email and
 * address in one form, then the code sent to the mobile signs the customer in and saves the
 * details. "Continue as Guest" closes it; the page and selections stay where they were.
 */
function SignInSheet({ pin, onPin, onClose, onSignedIn }: { pin: string; onPin: (pin: string) => void; onClose: () => void; onSignedIn: () => void }) {
  const api = useApi()
  const notify = useNotify()
  const { signInWithTokens } = useSession()
  const [step, setStep] = useState<"register" | "code">("register")
  const [details, setDetails] = useState({ mobile: "", pincode: pin, name: "", email: "", address: "" })
  const [sentTo, setSentTo] = useState("")
  const [error, setError] = useTransient("", 10000)
  const [busy, setBusy] = useState(false)
  const set = (field: keyof typeof details) => (event: { target: { value: string } }) => setDetails(current => ({ ...current, [field]: event.target.value }))
  const digits = details.mobile.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "")

  async function run(work: () => Promise<void>) {
    setBusy(true); setError("")
    try { await work() } catch (caught) { setError(fieldError(caught, "mobile") ?? fieldError(caught, "code") ?? fieldError(caught, "name") ?? formError(caught)) }
    setBusy(false)
  }

  function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!/^[6-9]\d{9}$/.test(digits)) { setError("Enter your 10-digit mobile number."); return }
    if (!isPincode(details.pincode.trim())) { setError("Enter the 6-digit pincode of your address."); return }
    if (!details.name.trim()) { setError("Enter your name."); return }
    if (details.email.trim() && !isEmail(details.email.trim())) { setError("Enter a valid email, or leave it empty."); return }
    if (form.get("terms") !== "on") { setError("Accept the terms to register."); return }
    void run(async () => {
      const sent = await api.customer.requestCode(`+91${digits}`)
      setSentTo(sent.mobile)
      setStep("code")
    })
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim()
    if (!/^\d{4,10}$/.test(code)) { setError("Enter the code from the message."); return }
    void run(async () => {
      const tokens = await api.customer.verifyCode(sentTo, code, true)
      signInWithTokens(tokens)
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
    })
  }

  return <Sheet title={step === "register" ? "Register or continue as guest" : "Enter the code"} className="auth-sheet" onClose={onClose}>
    {step === "register" && <form className="form auth-form" noValidate onSubmit={register}>
      <p className="auth-intro">Register with your mobile number and pincode. Your current page and selections stay right here.</p>
      <div className="auth-fields">
        <div className="form-field"><label htmlFor="auth-mobile">Mobile number</label><input id="auth-mobile" name="mobile" type="tel" inputMode="numeric" data-digits="mobile" autoComplete="tel-national" value={details.mobile} onChange={set("mobile")} /></div>
        <div className="form-field"><label htmlFor="auth-pin">Address pincode</label><input id="auth-pin" name="pin" data-digits="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={details.pincode} onChange={set("pincode")} /></div>
        <div className="form-field"><label htmlFor="auth-name">Name</label><input id="auth-name" name="name" autoComplete="name" maxLength={200} value={details.name} onChange={set("name")} /></div>
        <div className="form-field"><label htmlFor="auth-email">Email (optional)</label><input id="auth-email" name="email" type="email" autoComplete="email" maxLength={256} value={details.email} onChange={set("email")} /></div>
      </div>
      <div className="form-field"><label htmlFor="auth-address">Address (optional)</label><textarea id="auth-address" name="address" autoComplete="street-address" maxLength={300} value={details.address} onChange={set("address")} /></div>
      <label className="choice-row"><input type="checkbox" name="terms" /><span>I accept the <a className="text-link" href="#help" target="_blank" rel="noopener noreferrer">terms</a></span></label>
      <FormError message={error} />
      <button className="btn auth-submit" type="submit" disabled={busy}>{busy ? "Sending the code…" : "Register"} <Icon name="ArrowRight" /></button>
      <button className="btn-outline auth-guest" type="button" onClick={onClose}>Continue as Guest</button>
    </form>}
    {step === "code" && <form className="form auth-form" noValidate onSubmit={verify}>
      <p className="auth-intro">We sent a code to <strong>{sentTo}</strong>. Enter it to finish registering.</p>
      <div className="form-field"><label htmlFor="auth-code">Code</label><input id="auth-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} /></div>
      <FormError message={error} />
      <button className="btn auth-submit" type="submit" disabled={busy}>{busy ? "Checking…" : "Continue"} <Icon name="ArrowRight" /></button>
      <button className="btn-outline auth-guest" type="button" disabled={busy} onClick={() => { setStep("register"); setError("") }}>Change the details or send a new code</button>
    </form>}
  </Sheet>
}
