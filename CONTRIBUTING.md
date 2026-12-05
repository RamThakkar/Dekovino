# Contributing to Dekovino

## Set up

Follow [`docs/guides/getting-started.md`](docs/guides/getting-started.md). The short
version is `./scripts/setup.sh` (macOS, Linux, WSL) or `.\scripts\setup.ps1` (Windows),
with Docker or with your own SQL Server (`-NoData -ConnectionString "..."`). Read
[`docs/guides/project-structure.md`](docs/guides/project-structure.md) before adding code,
so it lands in the right project, and
[`docs/guides/testing-with-swagger.md`](docs/guides/testing-with-swagger.md) to try the API.

## Workflow

1. Create a branch from `main`: `feature/<short-name>`, `fix/<short-name>` or `chore/<short-name>`.
2. Keep changes small and focused. One concern per pull request.
3. Run the checks listed in the getting-started guide.
4. Open a pull request into `main` using the template. A code owner must approve it, and CI must pass.
5. Squash-merge. Delete the branch after merging.

Never push directly to `main`.

## Commit messages

Imperative, present tense, under 72 characters for the first line: `Add pincode export endpoint`.
Reference the issue in the body when there is one.

## Code rules

- **Backend layering** (checked in review): Domain depends only on Abstractions. Application
  never references Infrastructure or Api. Modules never reference each other. Nothing
  references a host.
- **Every endpoint** is protected by a permission policy and appears in Swagger. The only
  exceptions are health checks and sign-in.
- **Every endpoint has API test cases** in `tests/Api` (see its README). New endpoints get the
  generated security and validation cases automatically; add a functional case, or CI fails
  on `COV-001` (every operation must be called successfully).
- **Configuration** goes through typed options with validation. No secrets in code,
  config files or logs.
- **Schema changes** need an EF Core migration in the same pull request:
  `./scripts/migrations.sh add <Name>` (or `.\scripts\migrations.ps1 add <Name>`). CI fails
  when a model change has no migration. Do not edit a migration that is already merged.
- **Sample data** (`src/Backend/Hosts/Dekovino.Api/Database/SampleData/sample-data.json`)
  goes through the real services. When you add a required field or rule, update the sample
  data so a fresh database still starts.
- **Frontend** follows the client-approved design in `docs/design/`. Code two apps need
  goes in a package, never copied into apps: start-up, session, logging and notices in
  `@dekovino/app-shell`, API access in `@dekovino/api-client`, UI in `@dekovino/portal-kit`.
  Log through `logger` from `@dekovino/app-shell` (it reaches the server log), never
  `console.*`.
- **Every wired screen has tests**: unit tests with a mock API and a browser QA case against
  the real API. See [`docs/guides/frontend-qa.md`](docs/guides/frontend-qa.md).
- Follow `.editorconfig`. Do not reformat files you are not changing.

## Dependencies

Add NuGet packages by pinning the version once in `Directory.Packages.props` and
referencing the package without a version in the `.csproj`. Remove pins nothing uses.
Prefer a small, maintained package, and check its license first.

## Reporting security issues

See [`SECURITY.md`](SECURITY.md). Do not open a public issue.
