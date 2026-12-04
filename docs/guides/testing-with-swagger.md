# Testing the API with Swagger

How to start the backend with sample data and try every Super Admin endpoint
before the frontend is wired.

## Start

```bash
docker compose -f deploy/local/docker-compose.yml up --build
# API + Swagger: http://localhost:8080/swagger
```

### Without Docker (your own SQL Server)

Needs the .NET 10 SDK and a SQL Server you can sign in to. Redis and RustFS are
not needed: without Redis the API runs without a cache, and in Development files
are kept on disk (`Storage:Provider=Disk`, folder `src/Backend/Hosts/Dekovino.Api/.local-storage`).

1. Set the connection string with user secrets (kept out of Git; overrides
   `appsettings.Development.json`). Windows login, or a SQL login:

   ```powershell
   cd src\Backend\Hosts\Dekovino.Api
   dotnet user-secrets set "ConnectionStrings:Default" "Server=localhost;Database=Dekovino;Trusted_Connection=True;TrustServerCertificate=True;"
   # dotnet user-secrets set "ConnectionStrings:Default" "Server=localhost;Database=Dekovino;User Id=sa;Password=...;TrustServerCertificate=True;"
   cd ..\..\..\..
   ```

   SQL Server Express: `Server=localhost\SQLEXPRESS`. The login must be allowed to create databases.
2. Build and run:

   ```powershell
   dotnet build Dekovino.sln
   dotnet dev-certs https --trust
   dotnet run --project src\Backend\Hosts\Dekovino.Api --launch-profile https
   ```

3. Swagger: `https://localhost:7443/swagger`. Upload and download URLs point to
   `Storage:Disk:BaseUrl` (`https://localhost:7443`); change it if you use another address.

To start over, stop the API, drop the `Dekovino` database and delete the `.local-storage` folder.

### Docker for SQL Server, Redis and RustFS; the API from your machine

```bash
docker compose -f deploy/local/docker-compose.yml up -d --wait sqlserver redis rustfs
dotnet run --project src/Backend/Hosts/Dekovino.Api --launch-profile https -- --Storage:Provider=S3
```

In Development the API creates the database tables, syncs permissions, creates
the admin, then loads `src/Backend/Hosts/Dekovino.Api/Database/SampleData/sample-data.json`
(`Database:SeedSampleData`). Sample data loads only into a database with no
clients. To start over: `docker compose -f deploy/local/docker-compose.yml down -v`.

If the database came from an earlier build, tables added since then are missing
(the development bootstrap only creates tables for an empty schema). Reset it as above.

## Sign in

1. `POST /api/auth/login` with `{ "email": "admin@dekovino.local", "password": "ChangeMe!Dev12345" }`.
2. Copy `accessToken`, click **Authorize** in Swagger, paste it.
3. Tokens last 15 minutes; `POST /api/auth/refresh` with the `refreshToken` gives a new pair.

## Sample accounts (password `ChangeMe!Dev12345`, from `SampleData:Password`)

| Who | Sign in with | Role |
|---|---|---|
| Super Admin | `admin@dekovino.local` | Super Administrator (everything) |
| Alpha Design Surfaces | `alpha.admin@sample.dekovino.local` | Client Admin |
| Royal Laminates | `royal.admin@sample.dekovino.local` | Client Admin |
| Shree Laminates Mumbai (dealer) | `{ "mobile": "+919820011001" }` | Dealer |
| Delhi Plywood Centre (dealer) | `{ "mobile": "+919811033003" }` | Dealer |
| Priya Shah (client sales) | `priya.sales@sample.dekovino.local` | Client Sales, Products view, sales dashboard |
| Anil Kumar (employee) | `anil.ops@sample.dekovino.local` | Employee: overview, clients, dealers, orders |
| Meera Iyer (designer) | `meera.design@sample.dekovino.local` | Designer: products, custom designs |

Client and dealer roles have no permissions on the Super Admin API yet; use them
to check that sign-in works and that a 403 comes back. Anil's account shows the
User Management matrix in action: try an endpoint outside his modules.

## What's loaded

- 10 product categories, 5 serviceable pincodes.
- 3 clients: Alpha (3 brands, 2 dealers, 5 products, 2 e-catalogues), Royal
  (2 brands, 1 dealer, 2 products) and Nova (pending activation, nothing else).
- 3 banners, 2 packages, 2 promo codes, 1 discounted range.
- 3 users, 2 designers, 2 dashboard grants.
- 5 orders in different states (quote pending, confirmed, out for delivery,
  delivered, direct), 3 design requests, 3 enquiries, 3 logged notices.
- Images and PDFs are generated and stored in local storage (the `.local-storage` folder, or RustFS under docker compose).

## A first pass, in order

| Area | Try |
|---|---|
| Overview | `GET /api/overview`: counts and the needs-attention list |
| Clients | `GET /api/partners/clients`, open one, `POST .../{id}/renew` on Nova, try `DELETE` on Alpha (409: it has dealers) |
| Dealers | `GET /api/partners/clients/{alphaId}/dealers`, `POST .../{id}/renew` on Gujarat Decor Hub |
| Brands | `GET /api/catalogue/clients/{alphaId}/brands`, activate Royale Touche, `GET /api/catalogue/brands/{id}/catalogues` |
| Products | `GET /api/catalogue/clients/{alphaId}/products?status=Published&sort=Newest` |
| Uploads | `POST /api/files/uploads` (purpose `product-image`), PUT the file to the returned URL, then create a product with `imageUploadKey` |
| Promotions | `GET /api/marketing/promo-codes`, `GET /api/marketing/discounted-ranges` |
| Packages | `GET /api/billing/packages` |
| Users | `GET /api/access/user-management/options`, `GET /api/access/user-management` |
| Designers | `GET /api/access/designers`, revoke and restore Kabir Rao |
| Dashboard access | `GET /api/access/dashboard-access` |
| Orders | `GET /api/ordering/orders?awaiting=Customer`, `PUT .../{id}/quote` on Neha Joshi's order, then `POST .../{id}/status` `{ "status": "Confirmed" }` |
| Payments | `GET /api/billing/queue?filter=QuotesPending` |
| Custom designs | `GET /api/engagement/design-requests?unassigned=true`, assign Meera to the wardrobe request |
| Enquiries | `GET /api/engagement/enquiries?openOnly=true` |
| Notifications | `GET /api/notifications/kinds`, `POST /api/notifications/requests` |

Errors come back as ProblemDetails with an `errorCode` and a `traceId`; the API
log line for the request has the same `traceId`.

## Please send back

Startup errors (the first lines of the stack trace), and for any failing request:
the endpoint, the request body, the response body and the log lines with its `traceId`.
