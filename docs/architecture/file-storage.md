# File storage (S3)

All uploaded files live in one private S3 bucket per environment. Modules use
`IFileStorageService` (`BuildingBlocks.Storage`) and never the AWS SDK. Every
limit, prefix and expiry is configuration.

## Upload purposes

Each kind of upload is a policy under `Storage:UploadPolicies:<purpose>`:

| Purpose | Max | Types | Visibility | Uploader needs one of |
|---|---|---|---|---|
| `product-image` | 12 MB | JPEG, PNG, WebP | public | `SuperAdmin.Products.Add`/`Edit`, `Client.Catalogue.Manage` |
| `banner-image` | 12 MB | JPEG, PNG, WebP | public | `SuperAdmin.Banners.Add`/`Edit` |
| `brand-thumbnail` | 5 MB | JPEG, PNG, WebP | public | `SuperAdmin.Brands.Add` |
| `e-catalogue` | 10 MB | PDF | public | `SuperAdmin.Catalogues.Add`, `Client.Catalogue.Manage` |
| `client-id-proof` | 5 MB | JPEG, PNG, WebP, PDF | private | `SuperAdmin.Clients.Add`/`Edit` |
| `dealer-id-proof` | 5 MB | JPEG, PNG, WebP, PDF | private | `SuperAdmin.Dealers.Add`/`Edit` |

Settings per policy: `MaxBytes`, `AllowedContentTypes`, `Folder`, `IsPublic`,
`RequiredPermissions` (any one of them; empty = any signed-in user). Startup fails if a policy has
no size limit, a bad folder name, or a type without a file signature check
(`FileSignatures`: JPEG, PNG, WebP, PDF). A new purpose is a config entry; a new
file type also needs its signature added.

## Browser upload: two steps

```
1. POST /api/files/uploads { purpose, fileName, contentType, sizeBytes }
     → checks policy + permission → { uploadKey, url, method: "PUT", headers, expiresAtUtc, maxBytes }
2. PUT <url> with exactly <headers> and the file bytes      (browser → S3, the API never sees the bytes)
3. Save the form, sending uploadKey (e.g. { name, ..., idProofUploadKey })
     → the module calls CommitUploadAsync(purpose, uploadKey, userId):
       - the key must be in this user's pending folder for this purpose
       - size, type and the file's first bytes are checked (a renamed .exe is rejected and deleted)
       - the file moves to its permanent key; the module stores StoredFile.Key on the record
```

Files that are uploaded but never saved with a record stay under the temporary
prefix and are deleted after `Storage:S3:TempMaxAgeHours` (worker job) and by the
bucket lifecycle rule (`temp_expiration_days`).

Errors are 400 ProblemDetails with codes `upload.unknown_purpose`,
`upload.type_not_allowed`, `upload.too_large`, `upload.empty`,
`upload.content_mismatch`, `upload.not_found` (expired, upload again) and
`upload.not_owner`.

Server-created files (exports, imports) use `UploadAsync(purpose, stream, ...)`,
which applies the same checks.

## Keys

| Stage | Key |
|---|---|
| Waiting for commit | `tmp/<purpose>/<userId>/<id>.<ext>` |
| Public | `public/<folder>/<yyyy>/<MM>/<id>.<ext>` |
| Private | `private/<folder>/<yyyy>/<MM>/<id>.<ext>` |

`<id>` is a sortable GUID. Client file names never become part of a key; the
original name is kept as object metadata (`original-name`) and returned in `StoredFile`.

## Reading files

`GetDownloadUrlAsync(key, downloadFileName?)`:

- **Public files**: `https://<assets CDN>/<folder>/...` (`Storage:S3:PublicBaseUrl`).
  The CloudFront distribution's origin path is `/public`, so it cannot reach
  private files. Keys never change, so responses cache well.
- **Private files**: a presigned GET valid for `DownloadUrlExpiryMinutes`. The
  module must check the caller may see the file before creating the URL.
- `downloadFileName` adds `Content-Disposition: attachment` so the browser saves
  the file under that name (e.g. an e-catalogue PDF).

## Encryption and access

- Private files: SSE-KMS (`Storage:S3:ServerSideEncryption`, optional `KmsKeyId`).
  Public files: SSE-S3, which CloudFront can read without KMS grants.
- The bucket blocks all public access. Its policy allows CloudFront to read
  `public/*` and denies any request without TLS.
- Bucket CORS allows the frontend origins to `PUT`, `GET` and `HEAD` with the
  signed headers (`cors_allowed_origins` = the CloudFront app domains plus
  `extra_allowed_origins`).
- Versioning keeps overwritten or deleted objects for 30 days; abandoned
  multipart uploads are aborted after a day.
- Presigned URLs are signed with the ECS task role, so they also stop working
  when the role's session expires (hours), whichever comes first.

## Local development

`docker compose -f deploy/local/docker-compose.yml up` starts RustFS, an
S3-compatible server (MinIO is no longer published as a Docker image), on
`http://localhost:9000`. `appsettings.Development.json` points the API there
(`ServiceUrl`, path-style, static local credentials, no encryption), creates the
bucket on start (`CreateBucketIfMissing`), and leaves `PublicBaseUrl` empty so
public files get presigned URLs too. Inside compose the API reaches storage as
`rustfs:9000` and signs browser URLs for `localhost:9000` (`PresignServiceUrl`).

### Without an S3 server (`Storage:Provider=Disk`)

`Storage:Provider` picks the implementation of `IFileStorageService`: `S3` (the
default, used in AWS and by docker compose) or `Disk`. `appsettings.Development.json`
sets `Disk`, so `dotnet run` works with only SQL Server. `DiskFileStorageService`
keeps files under `Storage:Disk:RootPath` (relative to the API's content root) with a
`.meta.json` sidecar holding the content type and original name. It uses the same
upload policies, checks (`UploadRules`) and key layout as S3.

Instead of S3 presigned URLs it returns URLs to `PUT`/`GET /api/files/local/{token}`
on `Storage:Disk:BaseUrl`. The token is a time-limited ASP.NET Core Data Protection
payload naming one key and verb, so, like a presigned URL, it is the only credential.
These endpoints exist only with the `Disk` provider, and the provider refuses to start
outside Development.
