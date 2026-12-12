# Tests

The automated API tests are in [`Api/`](Api/README.md): every endpoint, run against a real
API on every pull request, with a QA test report. .NET test projects were deliberately
deferred; this layout fixes where they land.

```
tests/
  Api/            run_api_tests.py                    API acceptance tests and the test report (in use)
  Unit/           Dekovino.<Project>.Tests            one test project per production project
  Integration/    Dekovino.<Area>.IntegrationTests    PostgreSQL (Testcontainers), Redis, S3
  Architecture/   Dekovino.Architecture.Tests         dependency rules (see docs/guides/project-structure.md)
  EndToEnd/       browser tests (Playwright) against the combined demo bundle or a deployed environment
```

Load tests: `tests/Load` has k6 scripts (`run-load-test.ps1`) and `paced-load.mjs`, a Node runner
that stays under the staging request limit (`node tests/Load/paced-load.mjs`, settings at the top of the file).

Conventions:

- .NET test projects end in `.Tests` and are added to `Dekovino.sln`.
- Restore the shared test packages in `Directory.Packages.props` when the first test
  project is created (they were removed because nothing used them).
- Frontend unit tests live beside the code they test inside each app or package, using
  `@dekovino/testing`.

The client's original Playwright acceptance scripts for the approved design are not kept in
the tree (they target a layout that is not part of this repo). They remain only in the client's original archive; see
[`docs/design/client-ui-adoption.md`](../docs/design/client-ui-adoption.md#original-client-delivery).
