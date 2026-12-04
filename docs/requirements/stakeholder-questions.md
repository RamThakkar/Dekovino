# Dekovino: questions for the stakeholder meeting

**Meeting date:** ____________  **Attendees:** ____________________________

**How to use this sheet:** each question says what we need to decide, why it matters, and the usual
options. Tick an option or write the answer in the space below it. "Our suggestion" is what we would
build if nobody has a strong view.

**Already agreed (no need to discuss):** dealers use the mobile app only; customers get an app and a
website; apps are built with React Native for Android and iOS; no Cash on Delivery, only card or UPI;
only Admin resets passwords and changes a client's or dealer's email or mobile number; apps always get
push notifications; WhatsApp and email are the main channels.

---

## A. Orders

### 1. Two dealers serve the same area. Who gets the order?
A customer in pincode 380015 orders a brand that two dealers deliver there.

- [ ] Both dealers see it. The **first to confirm** gets it; it disappears for the other.
- [ ] A **fixed priority**: dealer A always first; dealer B only if A doesn't respond in time.
- [ ] **Take turns** (round robin): one order to A, the next to B.
- [ ] **Admin or the client** picks the dealer by hand.

*Our suggestion: first to confirm.*

Answer: ______________________________________________

### 2. A cart has products from two different brands. What happens?
Each brand can have different dealers, so one cart may need two dealers.

- [ ] Split it automatically into **one order per dealer** (the customer pays for each separately).
- [ ] Allow only **one brand per cart**.

*Our suggestion: split into one order per dealer.*

Answer: ______________________________________________

### 3. Please confirm the order steps
Our understanding, in order:

**Placed → Confirmed by dealer → Payment done → In transit → Will be delivered today → Delivered**

- Is anything missing or extra? ______________________________________________
- Should **Admin** be able to change a status by hand (for example, when a dealer forgets)?  Yes / No
- Can a **customer cancel**? Up to which step? ______________________________________________
- Can a **dealer reject** an order? What happens then? ______________________________________________

### 4. How long does each party get? (turnaround time)
When the time runs out, the platform reminds the party and then escalates to the client.

| Step | Who must act | Time allowed |
|---|---|---|
| Confirm a new order | Dealer or client | ______ hours |
| Pay after confirmation | Customer | ______ hours |
| Deliver after payment | Dealer | ______ days |
| Reply to an enquiry | Client | ______ hours |
| Finish a custom design | Designer | ______ days |
| Activate after onboarding | Dealer | ______ days |

- Should reminders go **automatically**, or only when Admin clicks "Nudge"? ________________
- Who can change these times? Admin only / each client for its own brands

---

## B. Money

### 5. Who receives the customer's money?
- [ ] The **platform** collects it and later pays the client or dealer (minus a fee).
- [ ] The money goes **straight to the client** (each client has its own payment account).
- [ ] The money goes **straight to the dealer**.

Answer: ______________________________________________

### 6. Does the platform keep a commission on each order?
- Yes / No. If yes, how much (percent or fixed)? ______________
- How often are clients or dealers paid out? Daily / weekly / monthly

### 7. Which payment gateway?
Options: Razorpay, Cashfree, PayU, or one the company already uses.
- Does the company already have an account with one? ______________

### 8. GST invoice
- Who issues the invoice to the customer: the platform, the client or the dealer? ______________
- Whose GST number goes on it? ______________
- Do product prices **include** GST, or is GST added on top? ______________

### 9. Refunds
- When does a customer get a refund (cancelled, damaged, not delivered)? ______________
- Who approves it: Admin, client or dealer? ______________

### 10. Shipping charge
- [ ] Free delivery always.
- [ ] A fixed charge per order: ₹ ______
- [ ] Depends on distance or pincode. Who sets it? ______________

### 11. Discount rules
- Can a customer use a **promo code on top of** an already discounted price?  Yes / No
- Is there a **maximum discount** per order? ₹ ______ or ______ %
- **Buy one get one:** must the free item be the same design, or any design of the brand? ________
- **Free shipping:** per order, or per brand? ______________

### 12. Renewing a brand or a dealer
Each brand and each dealer has an expiry date that Admin can renew.
- Does the client or dealer **pay** to renew?  Yes / No
- If yes: price ₹ ______ for ______ months. Paid online, or invoiced offline? ______________

### 13. Premium packages (custom design, upload your own room)
- One-time payment per request, or a monthly/yearly subscription? ______________
- Who sets the price: Admin? ______________

---

## C. Notifications

### 14. WhatsApp
- Does the company already have a **WhatsApp Business account** (Meta)? Yes / No
- Preferred provider: Meta direct, Gupshup, Interakt, Twilio, or no preference? ______________
- Meta must approve every message text in advance. **Who will write and approve the wording?** ________

### 15. Email
- Which address should emails come from (for example `no-reply@dekovino.com`)? ______________
- Does the company own the domain, and who manages it? ______________

---

## D. Apps and phases

### 16. What comes after the Admin portal?
Please put these in order (1 = first): ___ Client portal ___ Designer portal ___ Customer website
___ Customer app ___ Dealer app ___ Delivery partner (already phase 4)

### 17. Visualizer (customer sees a design applied on a room photo)
Our understanding:
- The platform provides **ready room photos** where walls and furniture are already marked.
- **Uploading your own room photo** is a paid premium feature, included in the first release.

Correct?  Yes / No. Notes: ______________________________________________

### 18. Oldest phones we must support
- Android version: ______ (our suggestion: Android 8 and newer)
- iPhone iOS version: ______ (our suggestion: iOS 15 and newer)

---

## E. Data and design

### 19. How long do we keep records?
| Record | Time to keep |
|---|---|
| Orders and payments | ______ years (GST law usually needs about 8) |
| Invoices | ______ years |
| Admin activity log (who changed what) | ______ (today: 10 days) |

### 20. Customer data privacy (India's DPDP Act)
- Who in the company is responsible for privacy questions? ______________
- Can a customer ask to **delete their account**? What happens to their past orders? ______________
- Will the company provide the **privacy policy and terms** text, or should we draft them? __________

### 21. Which design is final?
There are two design websites: `dekovino-1.vercel.app` (approved) and `dekovino.vercel.app` (newer).
- Does the newer one replace the approved one?  Yes / No
- If yes, please share its source files or a zip.

---

**Notes**

______________________________________________________________________________

______________________________________________________________________________
