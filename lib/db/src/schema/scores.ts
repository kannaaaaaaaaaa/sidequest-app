import { pgTable, text, serial, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { questsTable } from "./quests";

// One score per quest, created at completion.
// Resolved decision: novelty/effort/specificity/locality are weighted
// EQUALLY into `value` (0-100) — no tier label, number + breakdown bars only.
// `locked_at` = completed_at + 24h; no edits accepted after that (framework
// section 5.5). `badge` is binary in MVP: true once breakdown_submitted
// AND a location has been attached during the 24h enrichment window.
export const scoresTable = pgTable("scores", {
  id: serial("id").primaryKey(),
  quest_id: integer("quest_id")
    .notNull()
    .unique()
    .references(() => questsTable.id),
  value: integer("value").notNull(),
  breakdown_novelty: integer("breakdown_novelty").notNull(),
  breakdown_effort: integer("breakdown_effort").notNull(),
  breakdown_specificity: integer("breakdown_specificity").notNull(),
  breakdown_locality: integer("breakdown_locality").notNull(),
  breakdown_submitted: boolean("breakdown_submitted").notNull().default(false),
  breakdown_text: text("breakdown_text"),
  enrichment_location: text("enrichment_location"),
  badge: boolean("badge").notNull().default(false),
  locked_at: timestamp("locked_at", { withTimezone: true }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertScoreSchema = createInsertSchema(scoresTable).omit({
  id: true,
  created_at: true,
});
export type InsertScore = z.infer<typeof insertScoreSchema>;
export type Score = typeof scoresTable.$inferSelect;
