## What and why
<!-- What does this change do, and why? Link the issue: Closes #123 -->

## How it was checked
- [ ] `dotnet build Dekovino.sln -c Release` passes (backend changes)
- [ ] `pnpm typecheck && pnpm lint && pnpm build` passes in `src/Frontend` (frontend changes)
- [ ] Tried the change locally (describe what you did)

## Checklist
- [ ] No secrets, tokens or real customer data in the diff
- [ ] Docs updated if setup, configuration, or behavior changed
- [ ] New endpoints are protected by a permission policy and appear in Swagger
- [ ] Schema changes include an EF Core migration (`scripts/migrations.sh check` passes)
- [ ] A fresh database still starts with the sample data (if you changed rules or required fields)
