import { Router, type IRouter } from "express";
import { and, eq, or } from "drizzle-orm";
import { db, friendshipsTable, usersTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { serializeUser } from "./auth";

const router: IRouter = Router();

type AuthedRequest = Request & { userId: number };

/** Serialize a friendship row with the "other user" (friend) attached. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeFriendship(f: any, friend: any) {
  return {
    id: f.id,
    status: f.status,
    friend: serializeUser(friend),
    created_at:
      f.created_at instanceof Date ? f.created_at.toISOString() : f.created_at,
  };
}

/**
 * GET /api/friendships
 * Returns all friendships involving the current user.
 */
router.get("/friendships", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;

  // Get all rows where user is either side
  const rows = await db
    .select()
    .from(friendshipsTable)
    .where(
      or(
        eq(friendshipsTable.user_a_id, userId),
        eq(friendshipsTable.user_b_id, userId),
      ),
    );

  // Resolve friend user records
  const results = await Promise.all(
    rows.map(async (f) => {
      const friendId = f.user_a_id === userId ? f.user_b_id : f.user_a_id;
      const [friend] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, friendId))
        .limit(1);
      return friend ? serializeFriendship(f, friend) : null;
    }),
  );

  res.json(results.filter(Boolean));
});

/**
 * POST /api/friendships
 * Send a friend request to another user.
 */
router.post("/friendships", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const { target_user_id } = req.body as { target_user_id?: number };

  if (!target_user_id || typeof target_user_id !== "number") {
    res.status(400).json({ error: "target_user_id is required" });
    return;
  }

  if (target_user_id === userId) {
    res.status(400).json({ error: "Cannot send a friend request to yourself" });
    return;
  }

  // Check if a friendship already exists in either direction
  const [existing] = await db
    .select()
    .from(friendshipsTable)
    .where(
      or(
        and(
          eq(friendshipsTable.user_a_id, userId),
          eq(friendshipsTable.user_b_id, target_user_id),
        ),
        and(
          eq(friendshipsTable.user_a_id, target_user_id),
          eq(friendshipsTable.user_b_id, userId),
        ),
      ),
    )
    .limit(1);

  if (existing) {
    res.status(400).json({ error: "Friendship already exists" });
    return;
  }

  const [targetUser] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, target_user_id))
    .limit(1);

  if (!targetUser) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }

  const [friendship] = await db
    .insert(friendshipsTable)
    .values({
      user_a_id: userId,
      user_b_id: target_user_id,
      status: "pending",
    })
    .returning();

  req.log.info({ userId, targetUserId: target_user_id }, "Friend request sent");
  res.status(201).json(serializeFriendship(friendship, targetUser));
});

/**
 * PATCH /api/friendships/:id
 * Accept or block a friendship (only the recipient can accept/block).
 */
router.patch("/friendships/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const rawId = Array.isArray(req.params["id"])
    ? req.params["id"][0]
    : req.params["id"];
  const id = parseInt(rawId ?? "", 10);

  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid friendship id" });
    return;
  }

  const { status } = req.body as { status?: string };
  if (!status || !["accepted", "blocked"].includes(status)) {
    res.status(400).json({ error: "status must be 'accepted' or 'blocked'" });
    return;
  }

  const [existing] = await db
    .select()
    .from(friendshipsTable)
    .where(eq(friendshipsTable.id, id))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Friendship not found" });
    return;
  }

  // Only parties involved can update
  if (existing.user_a_id !== userId && existing.user_b_id !== userId) {
    res.status(403).json({ error: "Not authorized" });
    return;
  }

  const [updated] = await db
    .update(friendshipsTable)
    .set({ status })
    .where(eq(friendshipsTable.id, id))
    .returning();

  const friendId =
    updated.user_a_id === userId ? updated.user_b_id : updated.user_a_id;
  const [friend] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, friendId))
    .limit(1);

  res.json(serializeFriendship(updated, friend));
});

/**
 * DELETE /api/friendships/:id
 * Remove a friendship or cancel a pending request.
 */
router.delete(
  "/friendships/:id",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = (req as unknown as AuthedRequest).userId;
    const rawId = Array.isArray(req.params["id"])
      ? req.params["id"][0]
      : req.params["id"];
    const id = parseInt(rawId ?? "", 10);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid friendship id" });
      return;
    }

    const [existing] = await db
      .select()
      .from(friendshipsTable)
      .where(eq(friendshipsTable.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Friendship not found" });
      return;
    }

    if (existing.user_a_id !== userId && existing.user_b_id !== userId) {
      res.status(403).json({ error: "Not authorized" });
      return;
    }

    await db
      .delete(friendshipsTable)
      .where(eq(friendshipsTable.id, id));

    res.sendStatus(204);
  },
);

export default router;
