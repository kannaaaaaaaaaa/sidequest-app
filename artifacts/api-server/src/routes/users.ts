import { Router, type IRouter } from "express";
import { eq, ilike } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { serializeUser } from "./auth";

const router: IRouter = Router();

type AuthedRequest = Request & { userId: number };

/**
 * PATCH /api/users/me
 * Update the current user's profile (display_name, home_location,
 * questionnaire_profile, onboarding_completed).
 */
router.patch("/users/me", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const { display_name, home_location, questionnaire_profile, onboarding_completed } =
    req.body as {
      display_name?: string;
      home_location?: string;
      questionnaire_profile?: Record<string, unknown>;
      onboarding_completed?: boolean;
    };

  // Build a partial update from only the fields that were sent
  const updates: Partial<typeof usersTable.$inferInsert> = {};
  if (display_name !== undefined) {
    if (typeof display_name !== "string" || !display_name.trim()) {
      res.status(400).json({ error: "display_name must be a non-empty string" });
      return;
    }
    updates.display_name = display_name.trim();
  }
  if (home_location !== undefined) updates.home_location = home_location;
  if (questionnaire_profile !== undefined)
    updates.questionnaire_profile = questionnaire_profile;
  if (onboarding_completed !== undefined)
    updates.onboarding_completed = onboarding_completed;

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: "No fields to update" });
    return;
  }

  const [user] = await db
    .update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, userId))
    .returning();

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(serializeUser(user));
});

/**
 * GET /api/users/search?q=...
 * Search users by display_name (case-insensitive prefix match).
 * Excludes the current user from results.
 */
router.get("/users/search", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const q = req.query["q"];

  if (typeof q !== "string" || q.trim().length < 1) {
    res.status(400).json({ error: "Query parameter q is required" });
    return;
  }

  const users = await db
    .select()
    .from(usersTable)
    .where(ilike(usersTable.display_name, `%${q.trim()}%`))
    .limit(20);

  // Exclude the searching user from results
  const filtered = users
    .filter((u) => u.id !== userId)
    .map(serializeUser);

  res.json(filtered);
});

/**
 * GET /api/users/me/invite-link
 * Returns a shareable invite link for the current user.
 */
router.get(
  "/users/me/invite-link",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = (req as unknown as AuthedRequest).userId;

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const baseUrl =
      process.env["REPLIT_DOMAINS"]?.split(",")[0] ??
      process.env["REPLIT_DEV_DOMAIN"] ??
      "localhost";

    res.json({
      url: `https://${baseUrl}/invite/${user.invite_code}`,
      code: user.invite_code,
    });
  },
);

export default router;
