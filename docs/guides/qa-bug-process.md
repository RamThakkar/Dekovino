# QA bug process

How QA reports and tracks defects found on staging (`https://staging.dekovino.com`).

## Report
1. Fail the case in the QA workbook (Status = Fail, fill Actual Result).
2. Open a new issue in GitHub: **Issues > New issue > QA bug (staging test)**. One issue per defect.
3. Fill every field. Add a screenshot or recording. Never include passwords, OTPs or real customer data.
4. Write the issue number (for example `#210`) in the workbook's **Defect ID** column and in the Defect Log.

## Labels
| Group | Labels |
|---|---|
| Type | `bug`, `qa` |
| Severity | `severity: S1 blocker`, `severity: S2 major`, `severity: S3 minor`, `severity: S4 trivial` |
| App | `app: storefront`, `app: admin`, `app: designer`, `app: client`, `app: dealer`, `app: api`, `app: hotspot` |
| Status | `status: new`, `status: in progress`, `status: fixed - retest`, `status: needs info`, `status: deferred` |

## Life cycle
New > In progress > Fixed - retest > Closed. QA retests on staging after the deploy and closes the issue, or reopens it with a comment and new evidence.

- The project owner sets priority and decides Deferred or Rejected.
- A developer links the fixing pull request (`Fixes #210`) and says which deploy contains it.
- S1 and S2 defects must be closed before sign-off (see the workbook, sheet "Entry-Exit & Defects").

## Comments
Questions and extra evidence go as comments on the issue, not in chat or email, so the history stays in one place.
