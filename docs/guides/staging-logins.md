# Staging: the prototype data and logins

The staging server (**https://staging.dekovino.com**) is filled with the data of the approved
prototype (the demo app on Vercel): its clients, its catalogue with the real product photos,
the e-catalogue PDFs, the visualizer rooms, and its orders, enquiries and design requests. The
photos and PDFs are uploaded to the staging S3 bucket, so every screen looks like the
prototype. This page explains how to load it and lists every login it creates.

> **Staging only.** This data never loads on a Production server. Its clients, orders and
> accounts are the prototype's demo records, so don't copy this database to the live site.

## 1. Load the data

The data loads only into an **empty** database. Two settings in the `TFVARS` secret make it
load (GitHub → repo **Settings** → **Environments** → `starter` → `TFVARS`):

```hcl
app_environment      = "Staging"
sample_data_password = "CHANGE-ME-a-long-Staging-password-2026!"
```

- **Password rules:** at least 12 characters, with an upper-case letter, a lower-case
  letter, a digit and a symbol.
- **Same password for every login below** except the Super Admin. Keep it in a password
  manager; it is not stored anywhere in the code.

### First time, or to replace the data that is there now

1. Actions → **Deploy starter to AWS** → **Run workflow**.
2. Branch `main`. In **Reset staging data**, type `RESET` (in capitals).
3. **Run workflow.** About 15 minutes. The deploy:
   - stops the API, empties both databases and deletes every uploaded file in the assets
     bucket;
   - starts the API on the empty database, which creates the first Super Admin again and
     loads the prototype data, uploading its 192 photos and PDFs (55 MB) to S3.

**Everything on staging is replaced.** Records added by hand, uploaded files and changed
passwords are gone afterwards. The Super Admin's password goes back to the first one
(`SeedAdminPassword` in the `dekovino-starter/providers` secret, `Change-Me-Now-2026!` unless
it was changed there); change it again after signing in.

A normal deploy leaves **Reset staging data** empty and keeps all data.

### Check it loaded

Open the storefront: the home page shows "Find the finish that makes the room.", and
Explore Products shows the 10 categories with their brands. To confirm in the logs:
CloudWatch → Log groups → `/dekovino-starter/api` → search for `Sample data`. You should see

`Sample data loaded (prototype): 5 clients, 231 products, 10 orders, … files uploaded.`

If it says **`Sample data skipped: the database already has clients`**, the database wasn't
empty: run the deploy again with `RESET`.

## 2. Where to sign in

| App | Address | Who |
|---|---|---|
| Storefront (customers) | https://staging.dekovino.com | Customers (mobile + code) |
| Super Admin | https://staging.dekovino.com/admin/ | Platform admin |
| Client portal | https://staging.dekovino.com/client/ | Client companies and their staff |
| Designer | https://staging.dekovino.com/designer/ | Designers |

## 3. Logins

**Password:** the Super Admin uses their own password (see section 1). Every other row uses the
`sample_data_password`.

The email addresses are the prototype's own and end in `.invalid`: they can't receive email,
so emails the app sends them bounce to the no-reply inbox. That's expected.

### Super Admin

| Who | Sign in with | App |
|---|---|---|
| **You: the first Super Admin** | the `seed_admin_email` in `TFVARS` | `/admin/` |

### Clients (client portal `/client/`)

| Client | Sign in with | What it has |
|---|---|---|
| **Sample Surface Co.** | `client@example.invalid` | The prototype's catalogue: 220 products in 33 brands (the 68 supplied samples, Bravia, Greenlam, Merino, Royale Touche and the other brand ranges on Explore Products), the 3 e-catalogue PDFs, Sample Dealer, 2 orders, 1 enquiry |
| **Royal Laminates Pvt. Ltd.** | `royal-laminates-pvt-ltd@example.invalid` | Brands Royale Laminates and Royale Studio; 3 dealers; 5 orders; 3 enquiries; 2 notices |
| **Arbor Surfaces** | `kavya@arbor.example.invalid` | Brands Nordic Living and Arbor Studio; dealer Mitra Decor; 2 orders |
| **Verde Laminates** | `verde-laminates@example.invalid` | Brand Wood Stories; dealer Studio Grain; 1 order |
| **Alpha Design** | `alpha-design@example.invalid` | Brands Catalogue Alpha to Epsilon; 5 draft designs |
| Sample Surface sales (Client Sales) | `sales@sample-surface.example.invalid` | The Sales overview dashboard |
| Verde sales (Client Sales) | `sales@verde.example.invalid` | The Sales overview dashboard |

### Designer (designer app `/designer/`)

| Designer | Sign in with | What they have |
|---|---|---|
| **Sample Designer** (SAMPLE-EMP-01) | `designer@example.invalid` | 4 design requests in progress, each with its room photo |

### Dealers

There is no dealer app yet. Dealer accounts sign in through the API only (Swagger at
https://staging.dekovino.com/swagger → `POST /api/auth/login` with
`{"mobile": "...", "password": "..."}`):

| Dealer | Client | Mobile |
|---|---|---|
| Sample Dealer | Sample Surface Co. | `0000000000` |
| Mahesh Décor Hub | Royal Laminates | `+91 90000 20004` |
| Greenline Surfaces | Royal Laminates | `+91 90000 20188` |
| Woodstory Chennai | Royal Laminates | `+91 90000 20176` |
| Mitra Decor | Arbor Surfaces | `+91 90000 21001` |
| Studio Grain | Verde Laminates | `+91 90000 21002` |

### Customers (storefront)

Customers have no password. They sign in with a mobile number and a 6-digit code:

- **Mobile:** any 10-digit Indian mobile number, for example `9876543210`. New numbers make
  a new customer account.
- **Code:** the `customer_test_otp` from `TFVARS`, while SMS isn't set up.

## 4. What is loaded

| Area | Records |
|---|---|
| Product categories | The prototype's 10: Laminates, PVC Doors, Door Skins, WPC Doors, Door Frames, Plywood & MDF Boards, Decorative Veneers, PVC/WPC Wall Panels, Acrylic Sheets, Edge Banding |
| Products | 231, all with photos. The 68 supplied laminate samples (with their thumbnails), the 150 brand ranges listed on Explore Products, and the designs the prototype's admin, client and designer apps show |
| Brands | 43, the real manufacturers (Bravia, Greenlam, Merino, Royale Touche, CenturyPly, Greenply, Action TESA, …) with their photos, plus the prototype's demo brands |
| E-catalogues | Bravia Acrylic, Acralico marble and stone collection, Acralico wooden collection (the real PDFs). The prototype's other three catalogues (Greenply, Royale Touche, Action TESA) are links to the brands' own websites, not files, so they aren't loaded. |
| Banner | "Find the finish that makes the room." with the living-room photo |
| Visualizer rooms | 7 room photos with their marked surfaces: 2 living rooms, 3 bedrooms, a kitchen and an office |
| Promotions | Sample percentage offer, OAK10 and SAMPLE10 (promo codes); Sample collection and Forest Walnut range (discounted ranges) |
| Design packages | Room visualization (₹499), Professional custom design (₹1,499) |
| Orders | 10 dealer and direct orders, from placed to paid |
| Design requests | 4, with their room photos |
| Enquiries and notices | 5 customer enquiries (one answered) and 3 notices |
| Serviceable pincodes | Chennai (600001, 600004, 600017, 600018, 600020, 600028, 600042), Bengaluru 560038, Ahmedabad 382418 |

**Specifications are the prototype's.** The supplied samples have no price, size or stock yet
("To be confirmed"). Fill them in from the admin, product by product.

**Where the data comes from.** `src/Backend/Hosts/Dekovino.Api/Database/SampleData/prototype/`
(the data and its files), built from the prototype by
`scripts/sample-data/build-prototype-data.mjs`. Development and the automated tests use a
different, smaller data set (`sample-data.json`).
