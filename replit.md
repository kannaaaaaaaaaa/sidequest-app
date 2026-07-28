# SideQuest

A private-by-default social mobile app where users complete real-world "sidequests" and share results with friends. Phase 1 covers authentication, user/friendship data models, and the onboarding flow through to an empty-but-functional Home page.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/mobile run dev` — run the Expo app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Required env: `SESSION_SECRET` — Express session secret (present as Replit secret)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Mobile: Expo 54 / React Native with Expo Router
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Auth: In-memory session store with bearer tokens (Phase 1 mock)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec in `lib/api-spec/openapi.yaml`)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — single source of truth for all API contracts
- `lib/db/src/schema/` — Drizzle table definitions (users.ts, friendships.ts)
- `artifacts/api-server/src/routes/` — Express route handlers (auth, users, friendships)
- `artifacts/api-server/src/lib/sessions.ts` — in-memory session store
- `artifacts/mobile/context/AuthContext.tsx` — auth state, session token management
- `artifacts/mobile/app/_layout.tsx` — root layout with auth/onboarding routing guard
- `artifacts/mobile/constants/colors.ts` — SideQuest design tokens

## Architecture decisions

- **Bearer token auth over cookies**: React Native doesn't handle cookies reliably across the proxy. The mock sign-in endpoint returns a `session_token` stored in AsyncStorage and sent as `Authorization: Bearer` on every request.
- **In-memory sessions (Phase 1)**: Sessions live in a Map on the server — cleared on restart. Upgrade path: replace `lib/sessions.ts` with a Redis/DB-backed store behind the same interface.
- **No device GPS**: Hard privacy requirement. Location is captured as free-text city/region only. `expo-location` is never called.
- **Flexible questionnaire JSON**: `questionnaire_profile` is stored as a `jsonb` blob. The mapping to quest-suggestion parameters isn't finalized, so raw answers are captured and the interpretation is deferred.
- **Mock auth structure**: `MOCK_PROVIDER_MAP` in auth.ts clearly marks where real Apple/Google OAuth client IDs and token verification will slot in.

## Product (Phase 1)

- Sign in with mock Apple or Google (placeholder buttons, mock user session)
- Questionnaire onboarding (personality + hobbies, draft questions)
- Home city/region entry (free-text, no GPS)
- Invite friends (copy invite link, search by username, send/accept friend requests)
- Home screen empty state with "+" FAB and bottom tab navigation
- Profile modal (name, location, sign out)

## Product (Phase 2)

- Quest suggestions (3 category-weighted picks from questionnaire profile) or self-authored quest
- Optional "generate checkpoints for me" via the quest engine
- Active quest screen: soft countdown timer (never hard-abandons), ordered checkpoints, camera capture per checkpoint (offline-queued + retried if capture fails)
- Resume-after-kill: elapsed time is derived from the server's `started_at`, not client state
- Completion: required caption, OES score (0–100, equal-weighted novelty/effort/specificity/locality), 24h enrichment window (breakdown text + optional location) that unlocks a badge
- Share (public) or keep private; My Quests feed with stats (count, avg OES, badges) and all/shared/private filters

## Data models

- **User**: id, auth_provider, display_name, home_location, questionnaire_profile (jsonb), streak_count, aggregate_score, phone_number, invite_code, onboarding_completed, created_at/updated_at
- **Friendship**: id, user_a_id (sender), user_b_id (recipient), status (pending/accepted/blocked), created_at
- **Quest**: id, creator_id, name, category, mode (solo/together), status (draft/active/completed/abandoned), started_at, completed_at, total_seconds, caption, shared, created_at
- **Checkpoint**: id, quest_id, order, prompt, type, completed_at
- **Photo**: id, checkpoint_id, participant_id, storage_url (base64 data URL — MVP placeholder, swap for S3/R2 later), uploaded, captured_at
- **Score**: id, quest_id, value, breakdown_novelty/effort/specificity/locality, breakdown_submitted, breakdown_text, enrichment_location, badge, locked_at, created_at

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After any OpenAPI spec change, run `pnpm --filter @workspace/api-spec run codegen` before touching frontend or backend code.
- The DB push may show "no changes" if the schema hasn't drifted — that's fine.
- Sessions reset on API server restart (Phase 1 limitation). Users will need to tap the mock sign-in button again.
- `artifacts/mobile` uses `EXPO_PUBLIC_DOMAIN` env var (injected by the workflow) for API base URL.
- Never use `expo-location` or request any location permissions — hard privacy requirement.
- Quest suggestions/checkpoints/scoring in `artifacts/api-server/src/lib/questEngine.ts` are heuristic placeholders (curated template bank + deterministic scoring), explicitly structured so a real LLM call can be swapped in later without changing call signatures. No API key is wired in yet.
- Photo storage is base64 data URLs in Postgres (`photos.storage_url`) — fine for MVP testing, not meant for production scale. Swap for S3/R2 before real users upload real photos.
- Phase 2 was built locally (outside Replit) after Replit credits ran out; it hasn't been round-tripped through a Replit deploy yet. To resume in Replit, re-import this folder or push it to the connected Replit app once credits are available.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `expo` skill for Expo/React Native patterns
