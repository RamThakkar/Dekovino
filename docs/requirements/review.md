# Requirements review: scope mastersheet and app flow (December 2026)

**Sources** (both in this folder):
- `Lamination ecommerce Platform - for Developer.xlsx`, called **MS** (mastersheet) below. It has two
  sheets, *Platform Final* and *References*.
- `OD_Lamination ecommerce Platform_Appflow.docx`, called **AF** (app flow) below.

**Not reviewed yet:** the initial design at https://dekovino.vercel.app/. It blocks automated access,
and it may differ from the approved design at `dekovino-1.vercel.app` that is already in this repo.

**Purpose:** confirm our understanding, map the scope against what exists today, and list the decisions
the client must make before development starts.

---

## 1. Platforms per role

| Role | Platform | Dashboard | Current repo |
|---|---|---|---|
| Admin | Web | yes | `super-admin-web` (demo) |
| In-house designer | Web, plus notifications by email/WhatsApp | yes | `designer-web` (demo) |
| Client (company) | Web | yes | `client-web` (demo) |
| Client dealer | **App only** | — | `dealer-web` (a web demo, see Q1) |
| Customer / end user | **Web and app, "no mobile web"** | — | `customer-web` (static demo), `end-user-web` (preview) |
| Delivery partner | **Phase 4** | — | none |

The two mobile apps are therefore the **Dealer app** and the **Customer app**. The four web frontends
are Admin, Designer, Client and Customer.

## 2. Scope summary

### Admin (MS 1.a–1.g, AF modules 1–13)
- **Users:** create platform users with a role, a linked Client/Dealer ID, email, mobile/WhatsApp
  number, password, modules and permission type (default or custom).
  - Roles: Employee, Client Admin, Client Sales, Client Support, Dealer.
- **Client management:** name, admin email (also the login), GST number, Direct Sale mobile number
  (receives direct orders), Support mobile number (receives enquiries).
  - Admin sets the password and emails it to the client.
  - When a client asks for a password reset, the request goes to Admin.
- **Brand management:** brands belong to a client.
  - Fields: thumbnail, product category, onboard date, access validity date, Renew Activation.
  - CSV bulk import.
- **Product management:** each product is tagged company → brand → product category.
  - Fields: design name and ID, texture/finish, full-sheet view, sample image, description,
    length/width/unit, price, available quantity, e-catalogue share/download.
  - CSV bulk import.
- **Dealer management:** a brand-wise view, where dealers are added, and a read-only dealer-wise view.
  - Fields: dealer details, ID proof, pincodes served (keyed per brand), activation status and tenure,
    Renew Activation.
  - When a dealer is activated, the app link and a temporary password go out on WhatsApp.
- **Buy order console:** view orders, nudge the dealer, nudge the customer, escalate to the client.
  - Statuses: Order placed, Order confirmed, Payment Done, Out for Delivery, Delivered.
  - Payment mode: COD or online.
- **Promo codes and discounts:**
  - Offers apply to clients and brands, with a validity date and a code.
  - Discount types: percentage off, fixed amount, BOGO, free shipping, price bundling,
    overstock/clearance.
  - A discount can be applied as a discounted range (several products at once, optionally saved as an
    offer) or manually per product.
- **Banners:**
  - Fixed sequence; each banner links to an offer and hyperlinks to a list of products.
  - Size and dimension validation.
  - Drag to reorder; expiry warnings.
- **Subscription / package price:** premium packages (custom design, room upload) with a price,
  effective and expiry dates, and where they are prompted.
  - Creating a new plan notifies the super admin and the developer.
- **Payment module:**
  - Payment gateway.
  - Custom-design package amounts with validity.
  - Purchase orders.
  - Invoices generated and emailed.
- **Designer access control:** create designer accounts (name, employee ID, password, WhatsApp
  number), grant or revoke modules, send reminders.
- **Dashboard access:** client name, dashboard name, validity date. Its meaning is unclear (Q10).

### In-house designer (MS 2.a–2.d)
- **Shared with Admin:** product, banner, promo and discounted-range consoles; client onboarding;
  dealer console; buy order console (view, nudge, escalate). All of this is limited to the modules
  Admin grants.
- **Custom design requests:**
  - A new request arrives on the designer's WhatsApp.
  - The designer moves its status Design WIP → Completed and uploads the designed image.
  - The designer can nudge the end user.

### Client (MS 3.a–3.e)
- Can reset their own password in the web interface. This conflicts with AF, where reset requests go
  to Admin (Q8).
- **Dealer view:** see dealers and nudge them to activate.
- **Enquiry console:** view enquiries and update their status (close them).
- **Buy orders:** a dealer order console (view, nudge the dealer) and a direct order console.
- **Notifications:**
  - Pending orders after the TAT (turnaround time).
  - A verification mail at onboarding.
  - "Password changed by others".

### Dealer app (MS 4)
- **Login:**
  - The app link arrives by WhatsApp.
  - Login ID is the mobile number, with a password.
  - The password must be reset on first login.
  - The dealer then activates the brand.
- **Order requests:** see the brand, items, quantity, amount and delivery pincode. Enter the
  confirmed quantity and delivery days.
- **Pending orders:** the customer's mobile number and address appear **only after payment**. Update
  the status to "Delivered today" and upload the delivery challan.
- **Completed orders:** view the challan. Notifications cover pending orders over the TAT.

### Customer (MS 5, AF Marketplace)
- **Access:** web link, app store, or QR code to the app store.
- **Guest users:**
  - Browse, filter, search and sort along category → brand/catalogue (featured, then alphabetical) →
    design → texture.
  - View the design detail page (full-sheet view, sample, textures, details, price, discount).
  - Use the Visualizer.
  - Enquiring or adding to the cart forces registration.
- **Registration:** mobile number → OTP → terms and conditions → complete the profile (name, mobile,
  email, address).
- **Visualizer:**
  - Room image library; uploading your own room is a premium package.
  - Opened from a design, it preselects that catalogue and product. Opened from the platform, the
    customer picks catalogue → design library → product.
  - Apply the texture, then download, share, add to wishlist or add to cart.
  - "Raise custom design" shows the package price, and the customer must pay to submit.
- **Enquiry:** prefilled with the customer's name, mobile, brand, design name and ID; the customer
  types the query. It gets an Enquiry ID with status "Awaiting update".
- **Ordering:**
  1. Cart → quantity → delivery for self or someone else → confirm contact details → full address
     (saved) → terms and conditions → place order. An Order ID is created.
  2. Routing:
     - If a dealer for that brand serves the customer's pincode, the order goes to that dealer.
     - If no dealer does, it becomes a **direct order** to the client.
  3. The dealer or client confirms the quantity and delivery date.
  4. The customer gets a notification, and the status becomes "Make Payment".
  5. The customer confirms the quantity (no more than the dealer confirmed), sees the offers, applies
     a promo code, accepts the terms, then pays online or chooses COD.
  6. The status becomes Payment Done → In transit/Out for delivery → Delivered.
- **Other:** wishlist, order status view, help, module feedback, data protection.

### Nudges, escalations, notifications (AF)
- **Nudges** (Admin → party): dealer activation pending; dealer action on an order pending after the
  TAT; customer payment pending; client enquiry pending after the TAT; designer custom-design
  request pending.
- **Escalations** (Admin → client or designer): dealer activation; order TAT exceeded; custom-design
  TAT exceeded.
- **Notification matrix:** about 25 events over four channels: in-app ("Platform"), WhatsApp,
  "Mobile No." (SMS or WhatsApp, Q12) and email. Examples:
  - Dealer confirmed the order, to the customer.
  - Payment done with invoice, to the customer.
  - Payment done with customer contact details, to the dealer.
  - New enquiry, to the client on WhatsApp.
  - Brand validity expiring, to Admin and the client.
  - Promo or banner expiring, to Admin.

## 3. Gap against the current repository

| Area | Exists today | Needed |
|---|---|---|
| Identity | Email/password, JWT and refresh tokens, roles and permissions, one optional tenant per user | Customer mobile-number + OTP login; dealer mobile-number login with first-login reset; designer employee ID; client sub-roles; **dealers linked to many clients and brands**; per-app token separation; device sessions (see `docs/reports/backend-audit.md`) |
| Clients, brands, products, categories | Only in the frontend demo (browser storage) | Backend modules: CRUD, CSV import, image and PDF uploads (S3 presigned), validity and renewal |
| Dealers and pincode coverage | Platform pincode master list only | Dealer ↔ brand ↔ pincodes mapping; activation lifecycle; WhatsApp onboarding |
| Marketplace catalogue API | None | Public read API with category → brand → design → texture, search, filter, sort, featured order |
| Cart, orders, routing | None | Cart, order with the dealer/direct routing rule, an explicit order **state machine**, quantity confirmation, challan upload, contact release after payment |
| Payments and invoicing | None | Gateway, COD, refunds, GST invoices, emailed invoices, purchase orders, idempotency |
| Discounts and promos | Frontend demo only | Pricing engine for all six discount types, promo codes, stacking rules |
| Subscriptions and packages | Frontend demo only | Package catalogue, purchase, entitlement checks (custom design, room upload) |
| Custom design requests | Frontend demo only | Requests, payment gate, designer workflow, file uploads |
| Visualizer | Static demo only | Room library, texture application, user uploads (premium); **a technical approach is needed** (Q15) |
| Enquiries | Frontend demo only | Enquiry module with statuses and the TAT |
| Nudges, escalations, TAT | None | A configurable SLA engine (Hangfire jobs) plus an action log |
| Notifications | Worker stub | Outbox, plus WhatsApp Business, SMS (OTP), email (SES) and push (dealer and customer apps); templates; opt-in |
| Banners | Frontend demo only | Banner module with sequence, links, expiry, image validation |
| Audit and reports | Audit trail (10 days) | Retention for orders and payments must be much longer (Q20) |
| Mobile apps | None | Dealer and customer apps; the stack decision is still open (Q2) |

## 4. Questions for the client (decide before development)

**Product and scope**
1. **Dealer web portal.** Scope says dealers use the **app only**, but the approved design includes a
   dealer web portal (`dealer-web`). Should we drop the portal, keep it as well, or treat it as the
   design reference for the app?
2. **Mobile apps.** Which technology: React Native/Expo (shares TypeScript with the web apps), Flutter,
   or native? Do the dealer and customer apps ship in phase 1? What is the minimum Android/iOS
   version?
3. **"No mobile web" for customers.** Should a customer opening the site on a phone be sent to the app
   store, or should the site just not be optimised for phones?
4. **Phases.** Delivery partner is phase 4. What are phases 1–3, and which modules belong to each?

**Orders and money**
5. **Multi-brand carts.** If the cart holds products from several brands or clients, or the pincode is
   served by different dealers, do we split it into one order per dealer, or allow only one brand per
   cart?
6. **Several dealers for one pincode and brand.** Who gets the order: first to confirm, round robin,
   or a priority?
7. **Money flow.**
   - Who is the merchant of record: the platform, the client or the dealer?
   - Is there a marketplace split or settlement?
   - Which gateway (for example Razorpay or Cashfree)?
   - Who issues the GST invoice, and in whose name?
   - How are COD collection and reconciliation done?
   - How do refunds and cancellations work, and up to which status can a customer cancel?
8. **Password resets.** AF says client reset requests go to Admin; MS says clients reset in the web
   interface. Which is it? We recommend self-service reset by emailed code everywhere, with Admin
   override.
9. **Order statuses.** Lists differ between the documents: "Order confirmed", "Ready for Dispatch",
   "In transit", "Order will be delivered today". Please confirm one list, plus who can move each
   status and when.
10. **Dashboard Access (MS 1.c.d / 2.b.d).** What is a "dashboard" here: a paid analytics view for the
    client, or access to the client web app?
11. **Renew Activation.** Is renewing brand validity or dealer activation tenure a paid subscription
    for clients and dealers? If so, how is it priced and paid?

**Notifications and integrations**
12. **"Mobile No." channel.** Does it mean SMS or WhatsApp?
    - Which WhatsApp Business provider: Meta Cloud API, Gupshup, Twilio or Interakt?
    - Which SMS/OTP provider?
    - Templates must be pre-approved by Meta, so we need the final wording early.
13. **TAT values.** What is the TAT for dealer confirmation, payment, delivery challan, enquiry and
    custom design? Who can configure them? Are nudges manual (Admin clicks) or automatic?
14. **Push notifications.** Should the apps also get push notifications? The matrix lists only
    "Platform", WhatsApp, Mobile No. and Mail.

**Visualizer and design**
15. **Visualizer approach.**
    - Options: pre-masked room images (each surface marked by hand, simplest and most reliable),
      AI segmentation of uploaded rooms (the references are Tilesview AI, axilam and Saket), or a
      third-party SDK.
    - Is uploading your own room phase 1, and is it premium-only?
16. **Discount types.** BOGO, bundling and free shipping need rules. Can discounts stack with promo
    codes? Is there a cap? Are free-shipping rules per order or per brand?
17. **Shipping.** Is there a shipping charge? Who sets it, and does it depend on pincode or distance?

**Data and compliance**
18. **Customer contact details.** The rule is that dealers see contact details only after payment.
    Does the same apply to COD orders, and at which point?
19. **Data protection.** Is India's DPDP Act in scope (consent, data deletion requests, data
    retention)? What does "Data Protection" in the customer menu need to contain?
20. **Retention.** How long must orders, invoices and audit logs be kept? GST records usually need
    about 8 years. The current audit trail keeps 10 days.
21. **Designs.** Is https://dekovino.vercel.app/ a new design that replaces the approved
    `dekovino-1.vercel.app`? Please share its source or a zip so we can compare them.

## 4a. Client answers (October 2026)

| Q | Answer | Status |
|---|---|---|
| 1 | Dealers use the mobile app only. `dealer-web` is not built as a product. | Answered |
| 2 | React Native/Expo for Android and iOS. Phase and minimum OS versions not given. | Partly answered |
| 3 | Customers get both a mobile app and a web portal. | Answered |
| 4 | Focus on the Admin portal for now. Phases 1–3 not defined. | Partly answered |
| 5 | Not answered. | Open |
| 6 | The enquiry/order goes to every party that serves the pincode and brand (client's tentative view). Who fulfils it is not yet decided. | Needs confirmation |
| 7 | No COD. Online payment only, by card or UPI. Gateway, merchant of record, settlement, refunds and GST invoicing need a stakeholder discussion. | Partly answered |
| 8 | No self-service reset. The platform owner (Admin) changes or resets a client's or dealer's password at their request, and also changes their mobile number or email on request. | Answered |
| 9 | Status changes are automatic. Once the dealer confirms, the order is Order confirmed, then dispatched / In transit, or "Order will be delivered today". | Needs confirmation |
| 10 | Dashboard means an overall view for a client. | Answered |
| 11 | Not answered. | Open |
| 12 | Mostly WhatsApp and email. Providers not chosen. | Partly answered |
| 13 | Not answered. | Open |
| 14 | Yes, the apps always get push notifications. | Answered |
| 15 | "Yes you are right." | Needs confirmation |
| 16 | Not answered. | Open |
| 17 | Not answered ("yes" was given under the Data and compliance heading). | Needs confirmation |
| 18 | Not applicable: there is no COD. Contact details are released after online payment. | Answered |
| 19 | Yes, DPDP is in scope. The details are not known yet. | Partly answered |
| 20 | Audit logs: 10 days for now. Retention for orders and invoices not given. | Partly answered |
| 21 | Not answered. | Open |

## 5. Recommended next steps
1. Get answers to Q1, Q2, Q5–Q9, Q12 and Q15 first. They change the data model and the architecture.
2. Write a **domain model**: Client, Brand, Category, Product/Design, Texture, Dealer, coverage
   (brand × pincode), Customer, Cart, Order with its state machine, Payment, Invoice, Offer/Promo,
   Package/Subscription, Custom Design Request, Enquiry, Banner, Notification, SLA/TAT rule.
3. Fix the P0 items from the backend audit, and design identity for multiple apps around these roles
   and login methods.
4. Build module by module, in an order that unblocks the customer journey: catalogue (admin plus the
   public API) → dealers and coverage → enquiries → cart and orders → payments → notifications and
   SLA → discounts → banners → subscriptions and custom design → visualizer.
