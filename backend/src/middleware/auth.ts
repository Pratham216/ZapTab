import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { config } from "../config";
import { User } from "../models/User";

export interface GuestAuthPayload {
  guestId: string;
  type: "guest";
}

export interface UserAuthPayload {
  guestId: string;
  userId: string;
  clerkId: string;
  type: "user";
}

export type AuthPayload = GuestAuthPayload | UserAuthPayload;

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

export function signGuestToken(guestId: string): string {
  return jwt.sign({ guestId, type: "guest" }, config.jwtSecret, {
    expiresIn: "7d",
  });
}

export function signUserToken(payload: {
  guestId: string;
  userId: string;
  clerkId: string;
}): string {
  return jwt.sign(
    { ...payload, type: "user" },
    config.jwtSecret,
    { expiresIn: "30d" }
  );
}

export function createGuestSession(): { guestId: string; token: string } {
  const guestId = uuidv4();
  return { guestId, token: signGuestToken(guestId) };
}

/**
 * Verify a bearer token. User tokens are also checked against the database:
 * if the account's identity changed since the token was issued (e.g. it was
 * linked to a verified Clerk login), the old token is rejected.
 */
async function verifyToken(token: string): Promise<AuthPayload | null> {
  let payload: AuthPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret) as AuthPayload;
  } catch {
    return null;
  }
  if (!payload || typeof payload.guestId !== "string") return null;
  if (payload.type === "guest") return payload;
  if (payload.type !== "user") return null;

  const user = await User.findById(payload.userId).select("clerkId participantGuestId").lean();
  if (!user || user.clerkId !== payload.clerkId || user.participantGuestId !== payload.guestId) {
    return null;
  }
  return payload;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    try {
      req.auth = (await verifyToken(header.slice(7))) ?? undefined;
    } catch (error) {
      next(error);
      return;
    }
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const auth = await verifyToken(header.slice(7));
    if (!auth) {
      res.status(401).json({ error: "Invalid or expired token" });
      return;
    }
    req.auth = auth;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  void requireAuth(req, res, () => {
    if (req.auth?.type !== "user") {
      res.status(401).json({ error: "Host account required" });
      return;
    }
    next();
  });
}
