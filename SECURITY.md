# Security policy

## Reporting a vulnerability

Do not open a public issue. Email the maintainers privately (add the security contact
address here) or use GitHub's "Report a vulnerability" button on the Security tab.
Include the affected component, steps to reproduce, and the impact. We acknowledge
reports within 3 working days.

## Ground rules for contributors

- Never commit secrets, tokens, keys, `.env` files or real customer data. Use user-secrets
  locally and AWS Secrets Manager in deployed environments.
- The values in `appsettings.Development.json` and `deploy/local/` are throwaway local
  defaults. They must never be reused anywhere else.
- Every endpoint except health checks and sign-in needs an authorization policy.
- Frontend errors go to `POST /api/client-logs`. Do not log tokens, passwords or personal data.
