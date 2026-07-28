import crypto from "node:crypto";

/**
 * In-memory session store: bearer token → userId
 *
 * NOTE: Sessions are cleared on server restart, which means users will need
 * to sign in again after a restart. For Phase 1 this is acceptable.
 * To upgrade: replace this Map with a Redis-backed or DB-backed session store
 * and keep the same createSession / getUserIdFromToken / destroySession interface.
 */
const sessions = new Map<string, number>();

/** Generate a new session token and associate it with a userId. */
export function createSession(userId: number): string {
  const token = crypto.randomUUID();
  sessions.set(token, userId);
  return token;
}

/** Look up the userId for a given bearer token. Returns undefined if invalid. */
export function getUserIdFromToken(token: string): number | undefined {
  return sessions.get(token);
}

/** Invalidate a session token. */
export function destroySession(token: string): void {
  sessions.delete(token);
}
