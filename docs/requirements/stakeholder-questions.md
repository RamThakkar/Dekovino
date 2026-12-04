# Dekovino: questions for the stakeholder meeting (version 3)

**Meeting date:** ____________  **Attendees:** ____________________________

**How to use this sheet:** each question says what we need to decide, why it matters, and the usual
options. Tick an option or write the answer in the space below it. "Our suggestion" is what we would
build if nobody has a strong view. "**Built for now**" is what the platform does today until you
decide; changing it is usually a setting or one small change. Questions marked **NEW** came up
while building the dealer app and the customer website and app (version 3).

**Already agreed (no need to discuss):**
- Dealers use the mobile app only. Customers get an app and a website.
- The apps are built with React Native for Android and iOS. Apps always get push notifications.
- No Cash on Delivery: customers pay online by card or UPI.
- Only Admin resets passwords and changes a client's or dealer's email or mobile number, on request.
- WhatsApp and email are the main message channels.
- "Dashboard" means an overall view of a client's own data.
- India's data protection law (DPDP) applies.
- The admin activity log (who changed what) is kept for 10 days for now.
- A dealer changes the temporary password at the first sign-in (built).
- **A customer's room photo and the finished custom design are private.** Only that customer
  and the designer working on the request can see them; the customer gets the design once the
  designer has finished it. Nobody else (other customers, other designers, admin staff) can open
  them (built).

---

## A. Running the platform: who manages the admin users? (NEW, important)

The Admin portal will be used by several people from the company (operations, sales, support,
designers). Each of them needs their own login and only the screens they should see.

**What is built today:**
- The system can create admin staff and choose, per screen, whether they can **view**, **add** or
  **edit**.
- The system can show and change one person's access.
- Designers can be switched off and on again.

**What is missing:**
- Switching off or removing any other admin user.
- Creating your own roles (the list of roles is fixed today).
- **The screens** to do any of this. The Admin portal has no page yet to manage admin users,
  roles and permissions.

### 1. Who manages the admin users?
- [ ] The business owner only.
- [ ] One or two named **Super Admins** (for example the owner and an operations head).
- [ ] An IT person or our team, on request.

Name(s): ______________________________________________

*Our suggestion: at least two Super Admins, so the company is never locked out.*

### 2. What can the Super Admin do with an admin user?
Tick everything that is needed:
- [ ] Add a user.
- [ ] Change their name, email, mobile number.
- [ ] Change which screens they can see and what they can do there.
- [ ] Reset their password.
- [ ] **Switch off** a user (they can't sign in; their history stays).
- [ ] **Delete** a user completely.

*Our suggestion: switch off instead of delete, so orders and changes still show who did them.*

### 3. Roles
A role is a ready-made set of permissions, for example "Operations" or "Sales support".
- [ ] A **fixed list** of roles that we set up, and you only assign people to them.
- [ ] The Super Admin can **create and edit roles** on a screen.

Roles you need now: ______________________________________________

### 4. Extra safety for admin accounts
- **Two-step sign-in** (a code by email or WhatsApp, or an authenticator app) for admin users?  Yes / No
- Should the owner get a message when a new admin user is added or someone's access changes?  Yes / No
- Sign out automatically after ______ minutes without activity.
- Today a password needs 12+ characters with upper and lower case, a number and a symbol, and the
  account locks for 15 minutes after 5 wrong attempts. Is that OK?  Yes / No

### 5. When an employee leaves
- Who tells the Super Admin, and how fast must their access be switched off? ______________
- Their open work (for example a designer's open design requests) goes to: ______________

### 6. Please confirm the screens we should build
- [ ] Admin users: list, add, edit, switch off and on, reset password.
- [ ] Roles and permissions: see what each role can do (and edit it, if 3 says so).
- [ ] An access history: who gave whom which access, and when.

---

## B. Orders

### 7. Two dealers serve the same area. Who gets the order?
You said the order should go to all of them. We now need to know who **fulfils** it.

- [ ] All of them see it. The **first to confirm** gets it; it disappears for the others.
- [ ] A **fixed priority**: dealer A first; dealer B only if A doesn't respond in time.
- [ ] **Admin or the client** picks the dealer.

*Our suggestion: first to confirm.*

**Built for now:** the order goes to **one** dealer: active, with the brand switched on in its app,
serving the delivery pincode (the oldest dealer code if several qualify). If no dealer qualifies,
it goes to the client company as a direct order.
- Should a dealer that hasn't switched the brand on in its app still get orders?  Yes / No

Answer: ______________________________________________

### 8. A cart has products from two different brands. What happens?
- [ ] Split it automatically into **one order per dealer** (the customer pays for each separately).
- [ ] Allow only **one brand per cart**.

*Our suggestion: split into one order per dealer.*

**Built for now:** one order per design in the cart (each confirmed and paid on its own).
- Is that fine, or should designs going to the same dealer become one order?  One per design / One per dealer

### 9. Please confirm the order steps
You said the steps move automatically once the dealer confirms. Our list, in order:

**Placed → Confirmed (quantity and delivery days) → Customer pays → In transit → Will be delivered today → Delivered**

- Is anything missing or extra (for example "Preparing")? ______________________________
- Who records "Customer pays": only the payment gateway, or can Admin also mark it?  Gateway only / Admin too
- Can Admin change a step by hand when a dealer forgets?  Yes / No
- Can a **customer cancel**? Up to which step? ______________________________
- Can a **dealer or the client reject** an order? What happens then? ______________________________

### 10. Fewer sheets available than ordered (NEW)
The dealer (or the client, for direct orders) can confirm **fewer** sheets than the customer ordered.
- Does the total price change automatically with the quantity?  Yes / No (the confirmer types the total)
- Can the customer still say no at that point?  Yes / No
- Can the customer **pay for fewer** sheets than were confirmed?  Yes / No

**Built for now:** the confirmer types the total; the customer accepts the confirmed quantity and
total, or doesn't pay.

### 11. When does the company see the customer's phone and address? (NEW)
Dealers see the customer's mobile number and address **only after payment**. For **direct orders**
(fulfilled by the client company itself):
- [ ] Same rule: only after payment.
- [ ] Always, so they can check delivery before confirming.

### 12. How long does each party get? (turnaround time)
When the time runs out, the platform reminds the party and then escalates. *The times we use until
you decide are in brackets.*

| Step | Who must act | Time allowed |
|---|---|---|
| Confirm a new order | Dealer or client | ______ hours (24) |
| Pay after confirmation | Customer | ______ hours (48) |
| Dispatch after payment | Dealer or client | ______ hours (48) |
| Deliver after dispatch | Dealer or client | ______ hours (72) |
| Reply to an enquiry | Client | ______ hours |
| Finish a custom design | Designer | ______ days |
| Activate after onboarding | Dealer | ______ days |

- Reminders: **automatically**, or only when someone clicks "Nudge"? ______________
- Who can change these times? Admin only / each client for its own brands

---

## C. Money

### 13. Who receives the customer's money?
- [ ] The **platform** collects it and later pays the client or dealer (minus a fee).
- [ ] It goes **straight to the client** (each client has its own payment account).
- [ ] It goes **straight to the dealer**.

### 14. Does the platform keep a commission?
- Yes / No. If yes, how much (percent or fixed)? ______________
- How often are clients or dealers paid out? Daily / weekly / monthly

### 15. Which payment gateway?
Razorpay, Cashfree, PayU, or one the company already uses? ______________
- Does the company already have a merchant account? Who owns it? ______________

### 16. GST invoice (you said this needs a discussion)
- Who issues the invoice to the customer: the platform, the client or the dealer? ______________
- Whose GST number goes on it? ______________
- Do product prices **include** GST, or is GST added on top? ______________

### 17. Refunds
- When does a customer get a refund (cancelled, damaged, not delivered)? ______________
- Who approves it: Admin, client or dealer? ______________

### 18. Shipping charge
- [ ] Free delivery always.
- [ ] A fixed charge per order: ₹ ______
- [ ] Depends on distance or pincode. Who sets it? ______________

### 19. Discount rules
- Can a promo code be used **on top of** an already discounted price?  Yes / No
- A **maximum discount** per order? ₹ ______ or ______ %
- **Buy one get one:** must the free item be the same design?  Yes / No
- **Free shipping:** per order, or per brand? ______________
- A promo code has a condition text (for example "Minimum 10 sheets"). Must the platform
  **check** it, or is it only shown to the customer?  Check it / Show only
- Is a promo code for **one product** (built for now), a whole brand, or a whole catalogue? ______________
- Can a code be used **more than once** by the same customer? Is there a total limit? ______________

### 20. Renewing a brand or a dealer
- Does the client or dealer **pay** to renew?  Yes / No
- If yes: price ₹ ______ for ______ months. Paid online, or invoiced offline? ______________

### 21. Premium packages (custom design, upload your own room)
- One-time payment per request, or a monthly/yearly subscription? ______________
- Who sets the price: Admin? ______________

---

## D. Custom designs (NEW)

The designer workspace is built: a designer sees the requests assigned to them, starts the work,
uploads the final image and returns it to the customer. These rules are still open:

### 22. How does a customer ask for a custom design?
- From the Visualizer ("Raise custom design") after paying the package price?  Yes / No
  **Built for now:** the customer buys the package, pays online, then raises the request with a
  room photo; each purchase is used once, within the package's validity days.
- What does the customer upload (room photo, notes, measurements)? ______________
- Who assigns the request to a designer: Admin, or automatically (for example the least busy)? ______________

### 23. Rules for the designer
- How many **revisions** does the customer get, and within how many days? ______ revisions, ______ days
- **Acceptance criteria** (what a finished design must show): ______________
- Can a designer ask the customer a question, or reject a request?  Yes / No
- Due date: ______ days after the request (see question 12).

### 24. What the customer receives
- [ ] The image in the app/website only.
- [ ] Also on WhatsApp.
- [ ] Also as a download (high resolution).

---

## E. Client portal (NEW)

### 25. Client user roles
Each client can have users with these roles. Is this split right?

| Role | Can do |
|---|---|
| Client Admin | Everything below |
| Client Sales | Dashboard, dealers (remind to activate), orders (confirm and fulfil direct orders) |
| Client Support | Dashboard, customer enquiries (answer and close), see orders |

Changes: ______________________________________________

### 26. Customer enquiries
- Statuses: "Waiting for reply → Answered → Closed". Is "In review" also needed?  Yes / No
- Can the client **close** an enquiry, or only answer it? ______________

### 27. Dealer details shown to the client
The approved design shows the client its dealers' **ID proof** (for example an Aadhaar or GST copy).
Is that allowed?  Yes / No

---

## F. Messages (WhatsApp, email, SMS, push)

The platform can now send messages through WhatsApp, email, SMS and app notifications. Today they are
only written to a log, until the accounts below exist.

### 28. WhatsApp
- Does the company have a **WhatsApp Business account** (Meta)? Yes / No. Who owns it? ______________
- Provider: Meta direct (built), or Gupshup, Interakt, Twilio? ______________
- Meta must approve every message text. **Who writes and approves them?** ______________
- The messages we need approved today: dealer activation reminder, order follow-up to dealer, client
  escalation, new design request (to designer), designer reminder, design ready (to customer),
  customer follow-up, password changed (dealer).
- **NEW** from the dealer app and customer app: new order request (to dealer), new direct order (to
  client), order confirmed with "please pay" (to customer), payment received (to customer), order
  paid with customer details (to dealer), new customer enquiry (to client), and the sign-in code (if
  codes go by WhatsApp, see 30).

### 29. Email
- Sender address (for example `no-reply@dekovino.com`)? ______________
- Who manages the company's domain (needed to send email that doesn't land in spam)? ______________

### 30. SMS (mainly one-time codes for customer sign-in)
SMS to Indian numbers needs a **DLT registration** (sender ID and approved message texts).
- Who registers it, and under which company name? ______________
- **NEW** Sign-in code by **SMS** or by **WhatsApp**?  SMS / WhatsApp / Both
- **NEW** Please approve the text: "123456 is your Dekovino verification code. It expires in 5
  minutes. Do not share it."  OK / Change to: ______________

### 31. Where do messages for Admin go? (NEW)
Password-reset and contact-change requests from clients go to Admin.
- Admin email: ______________  Admin WhatsApp number: ______________

---

## G. Apps, phases and go-live

### 32. What comes after the Admin portal?
Put in order (1 = first): ___ Client portal ___ Designer portal ___ Customer website
___ Customer app ___ Dealer app ___ Delivery partner (phase 4)

### 33. Visualizer
Our understanding: the platform provides **ready room photos** with walls and furniture already
marked; **uploading your own room photo** is a paid premium feature in the first release.
Correct?  Yes / No. Notes: ______________________________

### 34. Phones we must support
- Android version: ______ (our suggestion: Android 8 and newer)
- iPhone iOS version: ______ (our suggestion: iOS 15 and newer)

### 35. App store accounts (NEW)
- Who creates and owns the **Apple Developer** and **Google Play** accounts? ______________
- App names: ______________

### 36. Dealer's first sign-in
Built: the dealer must change the temporary password at first sign-in (moved to "Already agreed").
- When Admin resets a dealer's password later, must the dealer change it again?  Yes (built) / No

### 37. Hosting and go-live (NEW)
- Whose **AWS account** will run the platform (yours, or ours on your behalf)? ______________
- Website and app domain names (for example `dekovino.com`, `admin.dekovino.com`): ______________
- Who approves going live? ______________

---

## H. Data and design

### 38. How long do we keep records?
| Record | Time to keep |
|---|---|
| Orders and payments | ______ years (GST law usually needs about 8) |
| Invoices | ______ years |
| Messages sent (notification log) | ______ months |
| Admin activity log (who changed what) | 10 days (agreed for now) |

### 39. Customer data privacy (DPDP Act)
- Who in the company is responsible for privacy questions? ______________
- Can a customer ask to **delete their account**? What happens to their past orders? ______________
- Will the company provide the **privacy policy and terms**, or should we draft them? ______________
- **NEW** Customers can already send "a copy of my data" and "delete my account" requests; they go
  to Admin. Who answers them, and within how many days? ______________

### 40. Which design is final?
There are two design websites: `dekovino-1.vercel.app` (approved) and `dekovino.vercel.app` (newer).
- Does the newer one replace the approved one?  Yes / No
- If yes, please share its source files or a zip.

---

## I. Customer website and app (NEW)

The customer side is built: browse and search, sign in with the mobile number and a one-time code,
profile and saved addresses, wishlist, cart, checkout, online payment with promo codes, enquiries,
buying a package and raising a custom design, feedback, data requests. These points are open.

### 41. Private room photos and designs
Agreed: only the customer and the designer working on the request can see them (see the top).
- May **Admin or support** look at a photo when a customer complains?  No (built) / Yes, only with a
  written reason that is logged
- How long do we keep the photo and the design after the request is finished? ______ days, or until
  the customer deletes the account
- Can the customer **delete** a photo or a design themselves?  Yes / No
- May the designer **download** the photo, or only view it in the portal?  Download / View only
- Should the final design carry a **watermark** or the Dekovino logo?  Yes / No
- May the company use a finished design (without the customer's name) in marketing?  Never /
  Only with the customer's consent

### 42. Sign-in and account
**Built for now:** a 6-digit code, valid 5 minutes, 5 wrong tries, up to 5 codes per number per
hour; a new number registers by accepting the terms; name is required before ordering, email is
optional.
- Are these limits right?  Yes / Change: ______________
- Can a customer **change their mobile number**, and how (a code to the new number)? ______________
- Should **email** be required? Verified by a code?  Required / Optional (built)
- **Terms and conditions:** who writes them, and must customers accept again when they change?  Yes / No

### 43. Prices on the website
Today a design shows "Price on request": the dealer or client types the total when confirming, and
the customer pays that. The admin requirement also lists a product **price**.
- [ ] Keep "Price on request" (built).
- [ ] Show a **list price** per sheet; the confirmer can still change the total.
- [ ] Show the list price and **use it** as the total (no typing).
- Does the price differ by **pincode or dealer**? ______________

### 44. Cart and checkout limits
**Built for now:** up to 50 designs in a cart and 999 per design; the quantity is in sheets.
- Is "sheets" right for every category (doors, frames, edge banding are sold by piece or by
  roll)? Unit per category: ______________
- A **minimum order** (quantity or amount)? ______________
- The customer's delivery pincode is **not served**: show a message only (built), or take their
  details so a dealer can call? ______________

### 45. Payment details
**Built for now:** the payment window stays open 30 minutes; card and UPI only; the customer
accepts the terms before paying.
- Is 30 minutes right? ______ minutes
- If the customer doesn't pay within the payment time (question 12), does the order **expire**
  automatically?  Yes / No
- Should the customer get the **invoice** by email, WhatsApp, or in the app? ______________

### 46. Enquiries from customers
**Built for now:** the enquiry is filled in from the profile (name, mobile) and the design; the
customer types the question and agrees to be contacted.
- The approved design also asks for **email, state and city**. Needed?  Yes / No
- Which client number gets the "new enquiry" WhatsApp: the **sales** number (built) or the
  **support** number? ______________

### 47. Features for the first release
Tick what must be in the first customer release:
- [ ] Wishlist (built)
- [ ] Saved visualisations (not built; depends on question 33)
- [ ] Share a design or a visualisation with a link
- [ ] Reorder a past order in one tap
- [ ] Feedback form (built)
- [ ] Help pages: who writes them? ______________

---

**Notes**

______________________________________________________________________________

______________________________________________________________________________
