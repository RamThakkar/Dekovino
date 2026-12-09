# API tests

Automated acceptance tests for every endpoint of the API, written like a QA test case sheet:
each case has an ID, a module, a type, a priority, the requirement it covers, the expected
result, and the steps it ran. A run produces a test report.

They run against a real API (PostgreSQL, Redis, local file storage) with the Development
sample data, so they check the whole stack: routing, authorization, validation, business
rules, persistence, file uploads, payments and notifications.

## Run

Start the API on a fresh database first (sample data loaded), then:

```bash
python3 tests/Api/run_api_tests.py http://127.0.0.1:5080
```

On Windows, `.\scripts\local-check.ps1 -ResetDatabase -OpenReport` builds, starts the API,
runs the tests, opens the report and stops the API.

Options:

| Option | Meaning |
|---|---|
| `--out <dir>` | Where to write the report (default `artifacts/api-tests`) |
| `--only AUTH,CHK-003` | Run only cases whose ID starts with these prefixes (others are reported as not selected) |
| `--config <file>` | A JSON file whose values replace those in `config.json` |
| `--quiet` | Print failures only |

The run exits with 1 if any case failed or was blocked. Python 3.10 or later, standard
library only (nothing to install).

In CI the tests run in the "Backend runs end to end" job on every pull request. The report
is attached to the run as the `api-test-report` artifact, and a summary appears on the run's
summary page.

## The report

| File | What it is |
|---|---|
| `index.html` | The report: environment, summary by module, type and priority, defects, observations, endpoint coverage, response times, and every case with its steps and the request and response of each step |
| `test-cases.csv` | The test case sheet (opens in Excel): ID, module, title, type, priority, requirement, steps, expected, actual, status |
| `coverage.csv` | Every OpenAPI operation, the status codes the run received, and the cases that called it |
| `junit.xml` | For CI test reporting tools |
| `summary.md` | A short summary |
| `results.json` | Everything above, machine-readable |
| `openapi.json` | The OpenAPI document the run was checked against |

Passwords, tokens and signatures are masked in the report.

Statuses: **Passed**; **Failed** (an expectation didn't hold); **Blocked** (a case it depends
on failed, so it couldn't run); **Skipped** (doesn't apply, with the reason). Observations
are findings that don't fail a case, such as documentation gaps.

## What is tested

| Suites | Cases |
|---|---|
| `AUTH` | Sign-in for every role, wrong passwords, refresh-token rotation and reuse detection, sign-out, the dealer's first-sign-in password change, customer one-time codes |
| `PLT` | Health, OpenAPI, Swagger, error format, forged tokens, security headers, correlation ids, CORS, body size limit |
| `SEC`, `LST`, `NF`, `MAL`, `REQ` | Generated from the OpenAPI document, so every endpoint gets them: anonymous callers get 401, other roles get 403, lists answer their owner with the paging envelope, unknown ids give 404, malformed JSON gives 400, empty bodies fail validation |
| `ADM`, `CLP`, `ISO`, `DSG`, `DLR` | Super Admin reads, the client portal, tenant isolation, the designer desk, the dealer app, on the sample data |
| `STO`, `CUS`, `CHK`, `CED` | Storefront, customer account, cart, checkout routing, payment with promo codes and the gateway, GST tax invoices (B2C and B2B, PDF), webhooks, enquiries, design packages, custom designs and photo privacy |
| `ACC`, `PIN`, `PAR`, `CAT`, `FIL`, `DLM`, `MKT`, `BIL`, `ORD`, `ENG`, `NTF` | Every Super Admin screen end to end on records the run creates (named `QA ...`): users and permissions, designers, dashboard access, pincodes, clients, brands, products, banners, e-catalogues, uploads, dealers, promotions, packages, payments, tax invoices (search, gapless numbers, CSV), the order console, design requests, enquiries, notifications |
| `BG` | Background message delivery |
| `ABU` | Hostile input: SQL injection strings, unsigned tokens, mass assignment, script text, account lockout, sign-in rate limit |
| `CON`, `PRF`, `COV` | Checks over every request of the run: no 5xx, one error shape, security headers and correlation ids everywhere, documented status codes, response times, and that every endpoint was called successfully |

`COV-001` fails when an endpoint has no successful call, so a new endpoint without a test
case is caught.

## Layout

```
tests/Api/
  run_api_tests.py   entry point
  config.json        accounts, sample-data values, role areas, public endpoints, thresholds
  qa/                framework: HTTP client, test case model and runner, coverage, report, shared steps
  suites/            the test cases, one module per area; suites/__init__.py sets the order
```

## Add a test case

Add a function to the suite for the area, with the expected result and the priority:

```python
@S.case("An enquiry answer needs at least 20 characters", kind=VALIDATION, priority=P3,
        needs=("tokens",), expected="400 with a field error")
def _(t):
    open_enquiries = t.status(t.get("/api/client/enquiries?openOnly=true", "royal"), 200)
    t.check(open_enquiries.items, "Royal has an open enquiry")
    r = t.status(t.post(f"/api/client/enquiries/{open_enquiries.items[0]['id']}/reply", "royal",
                        {"answer": "Yes."}), 400)
    t.check(r.field("errors"), "the field error is listed", r.json)
```

- `t.get/post/put/delete(path, as_, body)` sends a request as a signed-in role (`"admin"`,
  `"alpha"`, `"dealer"`, `"customer"`, ...) or anonymously (`None`), and records it as a step.
- `t.status(response, 200, 201)` and `t.check(condition, "what should hold", actual)` fail the
  case with a readable message.
- `t.ctx` holds what earlier cases created; `needs=` blocks the case when it's missing.
- `t.observe("...")` records a finding without failing the case.

Case IDs come from the position in the suite, so add new cases at the end of a suite to
keep existing IDs stable. Cases that need fresh sample data belong in the sample-data
suites; anything else should create its own records.

When an endpoint is added, it is picked up by the generated suites automatically. Add its
role area to `config.json` if it is under a new path, and add a functional case so
`COV-001` passes.
