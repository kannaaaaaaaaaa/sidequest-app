import type { Request, Response, NextFunction } from "express";
import { getUserIdFromToken } from "../lib/sessions";

/** Express middleware that validates the Authorization: Bearer <token> header. */
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const token = authHeader.slice(7).trim();
  const userId = getUserIdFromToken(token);
  if (!userId) {
    res.status(401).json({ error: "Invalid or expired session" });
    return;
  }
  // Attach userId to the request for downstream handlers.
  // Using (req as any) to avoid extending the Express Request type for Phase 1.
  (req as Request & { userId: number }).userId = userId;
  next();
}
