import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { questsTable } from "./quests";

// A single step within a quest. MVP ships staggered-only (each participant
// completes independently) — synced checkpoints are a Phase 4 concept and
// the `type` column exists now to avoid a later migration.
export const checkpointsTable = pgTable("checkpoints", {
  id: serial("id").primaryKey(),
  quest_id: integer("quest_id")
    .notNull()
    .references(() => questsTable.id),
  order: integer("order").notNull(),
  prompt: text("prompt").notNull(),
  type: text("type").notNull().default("staggered"),
  completed_at: timestamp("completed_at", { withTimezone: true }),
});

export const insertCheckpointSchema = createInsertSchema(
  checkpointsTable,
).omit({ id: true });
export type InsertCheckpoint = z.infer<typeof insertCheckpointSchema>;
export type Checkpoint = typeof checkpointsTable.$inferSelect;
