import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// Friendship status values: pending | accepted | blocked
// user_a_id is always the sender of the original friend request
export const friendshipsTable = pgTable("friendships", {
  id: serial("id").primaryKey(),
  user_a_id: integer("user_a_id")
    .notNull()
    .references(() => usersTable.id),
  user_b_id: integer("user_b_id")
    .notNull()
    .references(() => usersTable.id),
  status: text("status").notNull().default("pending"),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertFriendshipSchema = createInsertSchema(friendshipsTable).omit(
  { id: true, created_at: true },
);
export type InsertFriendship = z.infer<typeof insertFriendshipSchema>;
export type Friendship = typeof friendshipsTable.$inferSelect;
