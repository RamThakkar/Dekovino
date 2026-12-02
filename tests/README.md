# Tests

No automated tests exist yet. Test projects were deliberately deferred; this file fixes
the layout so they land in the right place.

```
tests/
  Unit/           Dekovino.<Project>.Tests            one test project per production project
  Integration/    Dekovino.<Area>.IntegrationTests    SQL Server (Testcontainers), Redis, S3
  Architecture/   Dekovino.Architecture.Tests         dependency rules (see docs/guides/project-structure.md)
  EndToEnd/       browser tests (Playwright) against the combined demo bundle or a deployed environment
```

Conventions:

- .NET test projects end in `.Tests` and are added to `Dekovino.sln`.
- Restore the shared test packages in `Directory.Packages.props` when the first test
  project is created (they were removed because nothing used them).
- Frontend unit tests live beside the code they test inside each app or package, using
  `@dekovino/testing`.

The client's original Playwright acceptance scripts for the approved design are not kept in
the tree (they target a layout that is not part of this repo). They remain only in the client's original archive; see
[`docs/design/client-ui-adoption.md`](../docs/design/client-ui-adoption.md#original-client-delivery).
