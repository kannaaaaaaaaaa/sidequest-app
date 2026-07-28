import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  usersTable,
  questsTable,
  checkpointsTable,
  photosTable,
  scoresTable,
  type Quest,
  type Checkpoint,
  type Photo,
  type Score,
} from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import {
  generateSuggestions,
  generateCheckpoints,
  scoreQuest,
} from "../lib/questEngine";

const router: IRouter = Router();

type AuthedRequest = Request & { userId: number };

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/** Express typings allow params to be string | string[] for wildcard routes; our routes never use those, so this just narrows safely. */
function paramInt(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  return parseInt(raw ?? "", 10);
}

/** Serializes a quest + its checkpoints/photos/score into the QuestDetail API shape. */
function serializeQuest(
  quest: Quest,
  checkpoints: Checkpoint[],
  photosByCheckpoint: Map<number, Photo>,
  score: Score | null,
) {
  const iso = (d: Date | string | null) =>
    d == null ? null : d instanceof Date ? d.toISOString() : d;

  return {
    id: quest.id,
    name: quest.name,
    category: quest.category,
    mode: quest.mode,
    status: quest.status,
    started_at: iso(quest.started_at),
    completed_at: iso(quest.completed_at),
    total_seconds: quest.total_seconds,
    caption: quest.caption ?? null,
    shared: quest.shared,
    checkpoints: checkpoints
      .sort((a, b) => a.order - b.order)
      .map((cp) => ({
        id: cp.id,
        order: cp.order,
        prompt: cp.prompt,
        completed_at: iso(cp.completed_at),
        photo_url: photosByCheckpoint.get(cp.id)?.storage_url ?? null,
      })),
    score: score
      ? {
          value: score.value,
          breakdown_novelty: score.breakdown_novelty,
          breakdown_effort: score.breakdown_effort,
          breakdown_specificity: score.breakdown_specificity,
          breakdown_locality: score.breakdown_locality,
          breakdown_submitted: score.breakdown_submitted,
          badge: score.badge,
          locked_at: iso(score.locked_at) as string,
          locked: new Date(score.locked_at).getTime() <= Date.now(),
        }
      : null,
    created_at: iso(quest.created_at) as string,
  };
}

/** Loads everything needed to serialize a single quest by id. */
async function loadQuestDetail(questId: number) {
  const [quest] = await db
    .select()
    .from(questsTable)
    .where(eq(questsTable.id, questId))
    .limit(1);
  if (!quest) return null;

  const checkpoints = await db
    .select()
    .from(checkpointsTable)
    .where(eq(checkpointsTable.quest_id, questId));

  const checkpointIds = checkpoints.map((c) => c.id);
  const photosByCheckpoint = new Map<number, Photo>();
  if (checkpointIds.length > 0) {
    const photos = await db.select().from(photosTable);
    for (const p of photos) {
      if (checkpointIds.includes(p.checkpoint_id)) {
        photosByCheckpoint.set(p.checkpoint_id, p);
      }
    }
  }

  const [score] = await db
    .select()
    .from(scoresTable)
    .where(eq(scoresTable.quest_id, questId))
    .limit(1);

  return serializeQuest(quest, checkpoints, photosByCheckpoint, score ?? null);
}

/** Fetches a quest and verifies the current user owns it. Returns null if not found/not owned. */
async function getOwnedQuest(questId: number, userId: number): Promise<Quest | null> {
  const [quest] = await db
    .select()
    .from(questsTable)
    .where(and(eq(questsTable.id, questId), eq(questsTable.creator_id, userId)))
    .limit(1);
  return quest ?? null;
}

/**
 * GET /api/quests/suggestions
 * Ephemeral — not persisted. Biased by the user's questionnaire_profile
 * category weights (resolved decision: category-weighted tags).
 */
router.get("/quests/suggestions", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  const suggestions = generateSuggestions(
    (user?.questionnaire_profile as Record<string, unknown>) ?? null,
  );
  res.json(
    suggestions.map((s) => ({
      name: s.name,
      category: s.category,
      checkpoints: s.checkpoints,
      total_seconds: s.total_seconds,
    })),
  );
});

/**
 * POST /api/quests/checkpoints/suggest
 * Generates checkpoint prompts for a self-authored quest name/category.
 */
router.post(
  "/quests/checkpoints/suggest",
  requireAuth,
  async (req, res): Promise<void> => {
    const { name, category } = req.body as { name?: string; category?: string };
    if (!name || !category) {
      res.status(400).json({ error: "name and category are required" });
      return;
    }
    res.json({ checkpoints: generateCheckpoints(name, category) });
  },
);

/**
 * GET /api/quests?status=
 * Lists the current user's quests, newest first — powers the My Quests feed.
 */
router.get("/quests", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const statusFilter = req.query["status"] as string | undefined;

  const conditions = statusFilter
    ? and(eq(questsTable.creator_id, userId), eq(questsTable.status, statusFilter))
    : eq(questsTable.creator_id, userId);

  const quests = await db
    .select()
    .from(questsTable)
    .where(conditions)
    .orderBy(desc(questsTable.created_at));

  const details = await Promise.all(
    quests.map((q) => loadQuestDetail(q.id)),
  );
  res.json(details.filter(Boolean));
});

/**
 * POST /api/quests
 * Creates a quest (suggested-and-accepted, or self-authored) in draft status.
 */
router.post("/quests", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const { name, category, checkpoints, total_seconds } = req.body as {
    name?: string;
    category?: string;
    checkpoints?: string[];
    total_seconds?: number;
  };

  if (!name || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  if (!category || typeof category !== "string" || !category.trim()) {
    res.status(400).json({ error: "category is required" });
    return;
  }
  if (!Array.isArray(checkpoints) || checkpoints.length === 0) {
    res.status(400).json({ error: "checkpoints must be a non-empty array" });
    return;
  }

  const [quest] = await db
    .insert(questsTable)
    .values({
      creator_id: userId,
      name: name.trim(),
      category: category.trim(),
      mode: "solo",
      status: "draft",
      total_seconds:
        typeof total_seconds === "number" && total_seconds > 0
          ? total_seconds
          : 2700,
    })
    .returning();

  await db.insert(checkpointsTable).values(
    checkpoints.map((prompt, i) => ({
      quest_id: quest.id,
      order: i,
      prompt: String(prompt),
    })),
  );

  req.log.info({ userId, questId: quest.id }, "Quest created");
  res.status(201).json(await loadQuestDetail(quest.id));
});

/**
 * GET /api/quests/active
 * Returns the current user's in-progress quest, or null. The mobile app
 * calls this on launch to resume state after being killed mid-quest.
 */
router.get("/quests/active", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const [quest] = await db
    .select()
    .from(questsTable)
    .where(and(eq(questsTable.creator_id, userId), eq(questsTable.status, "active")))
    .limit(1);

  if (!quest) {
    res.json(null);
    return;
  }
  res.json(await loadQuestDetail(quest.id));
});

/**
 * GET /api/quests/:id
 */
router.get("/quests/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = paramInt(req.params["id"]);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid quest id" });
    return;
  }
  const quest = await getOwnedQuest(id, userId);
  if (!quest) {
    res.status(404).json({ error: "Quest not found" });
    return;
  }
  res.json(await loadQuestDetail(id));
});

/**
 * POST /api/quests/:id/start
 * draft -> active. Sets started_at = now (used to derive the soft timer
 * display client-side — surviving app kill/restart naturally, since it's
 * computed from a server timestamp rather than client-only countdown state).
 */
router.post("/quests/:id/start", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = paramInt(req.params["id"]);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid quest id" });
    return;
  }
  const quest = await getOwnedQuest(id, userId);
  if (!quest) {
    res.status(404).json({ error: "Quest not found" });
    return;
  }
  if (quest.status !== "draft") {
    res.status(400).json({ error: `Quest is already ${quest.status}` });
    return;
  }

  await db
    .update(questsTable)
    .set({ status: "active", started_at: new Date() })
    .where(eq(questsTable.id, id));

  res.json(await loadQuestDetail(id));
});

/**
 * POST /api/quests/:id/abandon
 * No score is ever created for an abandoned quest.
 */
router.post("/quests/:id/abandon", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = paramInt(req.params["id"]);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid quest id" });
    return;
  }
  const quest = await getOwnedQuest(id, userId);
  if (!quest) {
    res.status(404).json({ error: "Quest not found" });
    return;
  }
  if (quest.status === "completed" || quest.status === "abandoned") {
    res.status(400).json({ error: `Quest is already ${quest.status}` });
    return;
  }

  await db
    .update(questsTable)
    .set({ status: "abandoned" })
    .where(eq(questsTable.id, id));

  req.log.info({ userId, questId: id }, "Quest abandoned");
  res.json(await loadQuestDetail(id));
});

/**
 * POST /api/quests/:id/checkpoints/:checkpointId/capture
 * Stores the photo and marks the checkpoint complete. Safe to retry: a
 * checkpoint that was captured offline and retried after reconnecting just
 * overwrites the same row rather than erroring or duplicating.
 */
router.post(
  "/quests/:id/checkpoints/:checkpointId/capture",
  requireAuth,
  async (req, res): Promise<void> => {
    const userId = (req as unknown as AuthedRequest).userId;
    const id = paramInt(req.params["id"]);
    const checkpointId = paramInt(req.params["checkpointId"]);
    if (isNaN(id) || isNaN(checkpointId)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const { photo_base64 } = req.body as { photo_base64?: string };
    if (!photo_base64 || typeof photo_base64 !== "string") {
      res.status(400).json({ error: "photo_base64 is required" });
      return;
    }

    const quest = await getOwnedQuest(id, userId);
    if (!quest) {
      res.status(404).json({ error: "Quest not found" });
      return;
    }
    if (quest.status !== "active") {
      res.status(400).json({ error: "Quest is not active" });
      return;
    }

    const [checkpoint] = await db
      .select()
      .from(checkpointsTable)
      .where(
        and(
          eq(checkpointsTable.id, checkpointId),
          eq(checkpointsTable.quest_id, id),
        ),
      )
      .limit(1);
    if (!checkpoint) {
      res.status(404).json({ error: "Checkpoint not found" });
      return;
    }

    const [existingPhoto] = await db
      .select()
      .from(photosTable)
      .where(eq(photosTable.checkpoint_id, checkpointId))
      .limit(1);

    if (existingPhoto) {
      await db
        .update(photosTable)
        .set({ storage_url: photo_base64, uploaded: true, captured_at: new Date() })
        .where(eq(photosTable.id, existingPhoto.id));
    } else {
      await db.insert(photosTable).values({
        checkpoint_id: checkpointId,
        participant_id: userId,
        storage_url: photo_base64,
        uploaded: true,
      });
    }

    await db
      .update(checkpointsTable)
      .set({ completed_at: new Date() })
      .where(eq(checkpointsTable.id, checkpointId));

    res.json(await loadQuestDetail(id));
  },
);

/**
 * POST /api/quests/:id/complete
 * Requires every checkpoint to be captured. Computes the OES via the quest
 * engine's scorer and locks it 24h from now.
 */
router.post("/quests/:id/complete", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = paramInt(req.params["id"]);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid quest id" });
    return;
  }
  const { caption } = req.body as { caption?: string };
  if (!caption || typeof caption !== "string" || !caption.trim()) {
    res.status(400).json({ error: "caption is required" });
    return;
  }

  const quest = await getOwnedQuest(id, userId);
  if (!quest) {
    res.status(404).json({ error: "Quest not found" });
    return;
  }
  if (quest.status !== "active") {
    res.status(400).json({ error: "Quest is not active" });
    return;
  }

  const checkpoints = await db
    .select()
    .from(checkpointsTable)
    .where(eq(checkpointsTable.quest_id, id));
  const allCaptured = checkpoints.every((c) => c.completed_at != null);
  if (!allCaptured) {
    res.status(400).json({ error: "All checkpoints must be captured before completing" });
    return;
  }

  const breakdown = scoreQuest({
    category: quest.category,
    checkpointCount: checkpoints.length,
    caption: caption.trim(),
  });

  const now = new Date();
  await db.insert(scoresTable).values({
    quest_id: id,
    value: breakdown.value,
    breakdown_novelty: breakdown.novelty,
    breakdown_effort: breakdown.effort,
    breakdown_specificity: breakdown.specificity,
    breakdown_locality: breakdown.locality,
    locked_at: new Date(now.getTime() + TWENTY_FOUR_HOURS_MS),
  });

  await db
    .update(questsTable)
    .set({ status: "completed", completed_at: now, caption: caption.trim() })
    .where(eq(questsTable.id, id));

  req.log.info({ userId, questId: id, score: breakdown.value }, "Quest completed");
  res.json(await loadQuestDetail(id));
});

/**
 * PATCH /api/quests/:id/share
 * Sets whether the quest is shared to the circle feed (Phase 3) or kept
 * private (aggregate-stats-only visibility). The flag is stored/respected
 * now even though the friends' feed itself isn't rendered until Phase 3.
 */
router.patch("/quests/:id/share", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = paramInt(req.params["id"]);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid quest id" });
    return;
  }
  const { shared } = req.body as { shared?: boolean };
  if (typeof shared !== "boolean") {
    res.status(400).json({ error: "shared must be a boolean" });
    return;
  }

  const quest = await getOwnedQuest(id, userId);
  if (!quest) {
    res.status(404).json({ error: "Quest not found" });
    return;
  }
  if (quest.status !== "completed") {
    res.status(400).json({ error: "Only completed quests can be shared" });
    return;
  }

  await db.update(questsTable).set({ shared }).where(eq(questsTable.id, id));
  res.json(await loadQuestDetail(id));
});

/**
 * POST /api/quests/:id/enrich
 * Within the 24h window, attach a breakdown + manually-typed location
 * (never device GPS) to earn the Authenticity Badge and refine the score.
 */
router.post("/quests/:id/enrich", requireAuth, async (req, res): Promise<void> => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = paramInt(req.params["id"]);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid quest id" });
    return;
  }
  const { breakdown_text, location } = req.body as {
    breakdown_text?: string;
    location?: string;
  };
  if (!breakdown_text?.trim() || !location?.trim()) {
    res.status(400).json({ error: "breakdown_text and location are required" });
    return;
  }

  const quest = await getOwnedQuest(id, userId);
  if (!quest) {
    res.status(404).json({ error: "Quest not found" });
    return;
  }

  const [score] = await db
    .select()
    .from(scoresTable)
    .where(eq(scoresTable.quest_id, id))
    .limit(1);
  if (!score) {
    res.status(400).json({ error: "Quest has not been scored yet" });
    return;
  }
  if (new Date(score.locked_at).getTime() <= Date.now()) {
    res.status(400).json({ error: "Score is locked and can no longer be edited" });
    return;
  }

  const checkpoints = await db
    .select()
    .from(checkpointsTable)
    .where(eq(checkpointsTable.quest_id, id));

  const breakdown = scoreQuest({
    category: quest.category,
    checkpointCount: checkpoints.length,
    caption: quest.caption ?? "",
    breakdownText: breakdown_text.trim(),
    location: location.trim(),
  });

  await db
    .update(scoresTable)
    .set({
      value: breakdown.value,
      breakdown_novelty: breakdown.novelty,
      breakdown_effort: breakdown.effort,
      breakdown_specificity: breakdown.specificity,
      breakdown_locality: breakdown.locality,
      breakdown_submitted: true,
      breakdown_text: breakdown_text.trim(),
      enrichment_location: location.trim(),
      badge: true,
    })
    .where(eq(scoresTable.quest_id, id));

  res.json(await loadQuestDetail(id));
});

export default router;
