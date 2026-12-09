# Staging: sample data and logins

The staging server (**https://staging.dekovino.com**) can be filled with the project's sample
data. That gives every screen something to show and test. This page explains how to load it,
and lists every login it creates.

> **Staging only.** The sample data never loads on a Production server. It contains demo
> orders, enquiries and accounts, so don't copy this database to the live site.

## 1. Load the sample data (once)

The sample data loads only into an **empty** database: no client and no product category yet.

1. **Dad: add one line to the `TFVARS` secret.** GitHub → repo **Settings** → **Environments**
   → `starter` → `TFVARS` → **Update**. Paste the same text as before, with this line added
   (choose your own password):

   ```hcl
   sample_data_password = "CHANGE-ME-a-long-Staging-password-2026!"
   ```

   - **Password rules:** at least 12 characters, with an upper-case letter, a lower-case
     letter, a digit and a symbol.
   - **Same password for all sample accounts.** Every sample login in the tables below uses
     it. Keep it in a password manager; it is not stored anywhere in the code.
   - **Staging must stay staging.** `app_environment` must stay `"Staging"`.
2. **Deploy.** Actions → **Deploy starter to AWS** → **Run workflow** → `main`. About 10
   minutes.
3. **Check it loaded.** Open the site: the storefront now shows categories, brands and
   designs. To confirm in the logs: CloudWatch → Log groups → `/dekovino-starter/api` →
   search for `Sample data`. You should see
   `Sample data loaded: 3 clients, 7 products, 6 orders.`

If the log says **`Sample data skipped: the database already has clients`**, something was
added by hand before the load. See section 5.

## 2. Where to sign in

| App | Address | Who |
|---|---|---|
| Storefront (customers) | https://staging.dekovino.com | Customers (mobile + code) |
| Super Admin | https://staging.dekovino.com/admin/ | Platform admin and employees |
| Client portal | https://staging.dekovino.com/client/ | Client companies and their staff |
| Designer | https://staging.dekovino.com/designer/ | Designers |

## 3. Logins

**Password:** your own admin password for the first row. Every other row uses the
`sample_data_password` from step 1.

### Super Admin and staff

| Who | Sign in with | App | What they can do |
|---|---|---|---|
| **You: the first Super Admin** | the `seed_admin_email` in `TFVARS`, and the password you set in Part G of the deploy guide | `/admin/` | Everything |
| Anil Kumar, employee (EMP-1001) | `anil.ops@sample.dekovino.local` | `/admin/` | Overview; client management (view, edit); dealer management (view, add, edit); order console (view, edit) |

### Clients (client portal `/client/`)

| Client | Sign in with | Notes |
|---|---|---|
| **Alpha Design Surfaces** (client admin) | `alpha.admin@sample.dekovino.local` | Brands Bravia, Greenlam (active) and Royale Touche (pending activation); 5 products; 2 e-catalogues; 2 dealers; access for 1 year |
| **Royal Laminates Pvt. Ltd.** (client admin) | `royal.admin@sample.dekovino.local` | Brands Merino and Virgo; 2 products; 1 dealer; access for 200 days |
| **Nova Surfaces (pending)** (client admin) | `nova.admin@sample.dekovino.local` | A client with no brands yet and no end date, for testing activation |
| Priya Shah, Client Sales at Alpha | `priya.sales@sample.dekovino.local` | Can view products, and the Sales overview dashboard for 90 days |
| Rohit Mehta, Client Support at Royal | `rohit.support@sample.dekovino.local` | Can view and answer enquiries, and the Enquiry overview dashboard for 30 days |

### Designers (designer app `/designer/`)

| Designer | Sign in with | Notes |
|---|---|---|
| **Meera Iyer** (DSN-2001) | `meera.design@sample.dekovino.local` | Has the "Living room feature wall" request in progress |
| Kabir Rao (DSN-2002) | (no login) | No email, so he can't sign in. He shows in lists and has a design request assigned. |

### Dealers

There is **no dealer app yet**; it's the planned mobile app. Dealer accounts exist and can sign
in through the API, for example on the Swagger page at https://staging.dekovino.com/swagger
→ `POST /api/auth/login` with `{"mobile": "...", "password": "..."}`. On first sign-in a dealer
must change the password.

| Dealer | Client | Mobile | Email |
|---|---|---|---|
| Shree Laminates Mumbai | Alpha | `+919820011001` | shree@sample.dekovino.local |
| Gujarat Decor Hub | Alpha | `+919825022002` | — |
| Delhi Plywood Centre | Royal | `+919811033003` | delhiply@sample.dekovino.local |

### Customers (storefront)

Customers have no password. They sign in with a mobile number and a 6-digit code:

- **Mobile:** any 10-digit Indian mobile number, for example `9876543210`. New numbers make
  a new customer account.
- **Code:** the `customer_test_otp` from `TFVARS`, while SMS isn't set up.

## 4. What the sample data contains

| Area | Records |
|---|---|
| Product categories | Laminates, PVC Doors, Door Skins, WPC Doors, Door Frames, Plywood & MDF Boards, Decorative Veneers, PVC/WPC Wall Panels, Acrylic Sheets, Edge Banding. The storefront shows its own photo for each. |
| Serviceable pincodes | 400001, 400050 (Mumbai), 380015 (Ahmedabad), 110001 (Delhi), 560001 (Bengaluru) |
| Products | Alpha: BRV-1001 Walnut Grain, BRV-1002 Ivory Gloss, BRV-1003 Slate Stone (draft), GRL-2001 Teak Veneer, GRL-2002 Concrete Grey. Royal: MER-3001 Oak Natural, VRG-4001 Door Skin Classic. |
| Banners | Monsoon surfaces sale, Try the room visualizer (both published), New veneer collection (draft) |
| E-catalogues | Bravia Acrylic Collection, Greenlam Natural Veneers |
| Design packages | Room visualization (₹499), Professional custom design (₹1,499) |
| Promotions | IVORY10 and DOORSKIN5 (promo codes), Bravia acrylic range (discounted range) |
| Orders | 6 orders in different steps: placed, confirmed, paid, out for delivery and delivered; dealer and direct orders |
| Design requests | Living room feature wall (in progress), Kitchen cabinets refresh (assigned to Kabir), Bedroom wardrobe (new) |
| Enquiries and notices | 3 customer enquiries (some answered) and 4 notices |

**Pictures and PDFs are placeholders.** Product images, brand logos and banners are plain
coloured squares with a white stripe; each e-catalogue is a one-page PDF. To use real files,
open the record in the admin and upload the real image or PDF. It replaces the placeholder.

**Emails to sample accounts don't arrive.** The `@sample.dekovino.local` addresses don't exist.
Emails the app sends to them (for example "Account created") bounce back to the
no-reply@dekovino.com inbox; that's expected. To test emails, add a client or user with a
real address of yours.

## 5. Start again with fresh sample data

The sample data loads only into an **empty** database, so reloading it means emptying the
database first. There is no reset button, on purpose. On staging, the clean way is to restore
the database to its state right after the first (empty) deploy:

1. **Find the point in time.** RDS → Databases → `dekovino-starter-postgres` → **Maintenance &
   backups**. Automatic backups are kept for 7 days, so any minute in that time can be
   restored.
2. **Ask first.** Restoring creates a new database instance, which then has to replace the old
   one in the settings. That's a short guided task; ask for the steps when you need it, and
   don't improvise it.

Simpler, if you only need a few records back: change or re-add them in the admin.
