# SideQuest

A social mobile product prototype designed around turning real-world activities into small, shareable quests. The goal is to help friends do more together; the current source is a development foundation, not a verified production release.

## Product walkthrough

- Mock sign-in and onboarding questionnaire, city/region and friend invitations.
- Suggested or self-authored quests, optional checkpoints and a timed active-quest flow.
- Photo capture, completion, a heuristic experience score, and optional sharing.
- Personal quest history and privacy controls designed around user choice.

Quest suggestions and scores currently use curated templates and deterministic rules, **not live LLM inference**. The mobile and API flows have not been independently tested end to end.

## Architecture

| Location | Responsibility |
| --- | --- |
| `artifacts/mobile/` | Expo 54 / React Native app, navigation and session UI |
| `artifacts/api-server/` | Express 5 API, mock authentication and quest engine |
| `lib/db/` | PostgreSQL schema via Drizzle |
| `lib/api-spec/openapi.yaml` | API contract and generated client/validation schemas |

The workspace uses Node.js 24, TypeScript and the pnpm version pinned in root `package.json` (currently a prerelease).

## Local development

Review dependencies and use an isolated PostgreSQL development database with synthetic fixtures, never real user or production data. Set `DATABASE_URL` and `SESSION_SECRET` locally; do not commit values. Configure the mobile API origin for the local environment as described in `replit.md`.

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm --filter @workspace/db run push
pnpm --filter @workspace/api-server run dev
# In a separate terminal:
pnpm --filter @workspace/mobile run dev
```

Run the schema push only against a disposable database. After changing the API contract, regenerate clients with `pnpm --filter @workspace/api-spec run codegen`. These commands follow the repository's existing configuration; a clean install, build and device test still need verification.

## Before production

- Replace mock authentication and ephemeral sessions with verified identity and secure storage.
- Review authorization and privacy boundaries across all routes.
- Verify opt-in sharing, photo consent, retention/deletion and location-minimization behavior.
- Replace prototype photo storage with an appropriately access-controlled storage design.
- Test onboarding, quest completion, sharing, retries, and offline recovery on real devices using synthetic accounts.
- Validate activation and retention hypotheses with consented user research; no adoption or outcome metrics are asserted here.
