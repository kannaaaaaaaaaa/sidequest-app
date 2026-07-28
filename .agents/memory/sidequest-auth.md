---
name: SideQuest auth pattern
description: How auth works in SideQuest — bearer tokens, session store, and upgrade path
---

React Native clients don't reliably send/receive cookies through the Replit proxy.
The mock sign-in endpoint returns `{ user, session_token }`. The client stores `session_token` in AsyncStorage under key `sidequest_session_token` and supplies it via `setAuthTokenGetter` from `@workspace/api-client-react`.

**Server side:** `artifacts/api-server/src/lib/sessions.ts` — in-memory `Map<token, userId>`. Sessions are lost on server restart (Phase 1 accepted limitation).

**Why:** Cookie-based sessions (express-session) would silently break on the native Expo client going through the Replit proxy. Bearer tokens work reliably.

**How to apply:** To upgrade to persistent sessions, replace `createSession / getUserIdFromToken / destroySession` in `sessions.ts` with a Redis or DB-backed store — the interface stays identical, nothing else changes. The `requireAuth` middleware in `middlewares/requireAuth.ts` reads `Authorization: Bearer <token>` and is auth-store-agnostic.

**Real OAuth TODO locations:** `artifacts/api-server/src/routes/auth.ts` — `MOCK_PROVIDER_MAP` and the `mock-signin` handler have TODO comments marking where Apple Sign-In (APPLE_CLIENT_ID env) and Google Sign-In (GOOGLE_CLIENT_ID env) slot in.
