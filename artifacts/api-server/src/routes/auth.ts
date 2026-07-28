import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { createSession, destroySession } from "../lib/sessions";
import { requireAuth } from "../middlewares/requireAuth";

/**
 * Mock auth provider identifiers.
 *
 * TODO: Replace with real Apple Sign-In and Google Sign-In implementations:
 *   - Apple: Use expo-apple-authentication on the client + verify the identity
 *     token server-side with Apple's public keys (client ID: TBD — configure
 *     in environment as APPLE_CLIENT_ID).
 *   - Google: Use expo-auth-session with Google provider on the client +
 *     verify the ID token server-side (client ID: TBD — configure in
 *     environment as GOOGLE_CLIENT_ID).
 */
const MOCK_PROVIDER_MAP: Record<string, string> = {
  apple: "mock_apple",
  google: "mock_google",
};

const router: IRouter = Router();

/**
 * POST /api/auth/mock-signin
 * Creates or retrieves a user for the mock provider.
 * Returns the user and a session token for bearer auth.
 */
router.post("/auth/mock-signin", async (req, res): Promise<void> => {
  const { provider, display_name } = req.body as {
    provider: string;
    display_name: string;
  };

  if (!provider || !MOCK_PROVIDER_MAP[provider]) {
    res.status(400).json({ error: "Invalid provider. Use 'apple' or 'google'." });
    return;
  }
  if (!display_name || typeof display_name !== "string" || !display_name.trim()) {
    res.status(400).json({ error: "display_name is required." });
    return;
  }

  const authProvider = MOCK_PROVIDER_MAP[provider];
  const trimmedName = display_name.trim();

  // Generate a unique invite code for new users
  const inviteCode =
    "sq_" +
    Math.random().toString(36).slice(2, 10) +
    Math.random().toString(36).slice(2, 6);

  // Create a new user on each mock sign-in.
  // Each tap of the button creates a fresh account (mock behavior only).
  const [user] = await db
    .insert(usersTable)
    .values({
      auth_provider: authProvider,
      display_name: trimmedName,
      invite_code: inviteCode,
    })
    .returning();

  const sessionToken = createSession(user.id);

  req.log.info({ userId: user.id, provider: authProvider }, "Mock sign-in");
  res.json({ user: serializeUser(user), session_token: sessionToken });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user.
 */
router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as { userId: number }).userId;
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  res.json(serializeUser(user));
});

/**
 * POST /api/auth/signout
 * Invalidates the current session.
 */
router.post("/auth/signout", requireAuth, async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization!;
  const token = authHeader.slice(7).trim();
  destroySession(token);
  req.log.info("User signed out");
  res.json({ message: "Signed out successfully" });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeUser(user: any) {
  return {
    id: user.id,
    auth_provider: user.auth_provider,
    display_name: user.display_name,
    home_location: user.home_location ?? null,
    questionnaire_profile: user.questionnaire_profile ?? null,
    streak_count: user.streak_count,
    aggregate_score: user.aggregate_score ?? null,
    phone_number: user.phone_number ?? null,
    invite_code: user.invite_code,
    onboarding_completed: user.onboarding_completed,
    created_at: user.created_at instanceof Date
      ? user.created_at.toISOString()
      : user.created_at,
  };
}

// Export serializeUser for use in other routes
export { serializeUser };
export default router;
