import type { Request } from "express";
import { rateLimit, ipKeyGenerator, type Options } from "express-rate-limit";

/**
 * Client IP for rate limiting. Web traffic reaches us through Netlify's
 * proxy, so req.ip would be a Netlify edge shared by many users; Netlify puts
 * the real client in x-nf-client-connection-ip. A direct caller can fake that
 * header, which is why the costly limits below are keyed per account or per
 * email instead of only per IP.
 */
function clientIp(req: Request): string {
  const netlifyIp = req.headers["x-nf-client-connection-ip"];
  const ip = (typeof netlifyIp === "string" && netlifyIp.trim()) || req.ip || "unknown";
  return ipKeyGenerator(ip);
}

function limiter(options: Partial<Options>) {
  return rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: clientIp,
    message: { error: "Too many requests. Please wait a bit and try again." },
    ...options,
  });
}

/** Broad ceiling for the whole API. */
export const apiLimiter = limiter({ windowMs: 60_000, limit: 600 });

/** Password sign-in: per email (stops brute force on one account) and per IP. */
export const loginEmailLimiter = limiter({
  windowMs: 15 * 60_000,
  limit: 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    return email ? `email:${email}` : clientIp(req);
  },
  message: { error: "Too many sign-in attempts for this email. Try again in 15 minutes." },
});
export const authIpLimiter = limiter({ windowMs: 15 * 60_000, limit: 30 });

/** Guest sessions are free to mint, so cap how fast one client can mint them. */
export const guestSessionLimiter = limiter({ windowMs: 15 * 60_000, limit: 60 });

/** Each upload runs a paid AI vision call: cap per signed-in account and per IP. */
export const uploadUserLimiter = limiter({
  windowMs: 60 * 60_000,
  limit: 20,
  keyGenerator: (req) => (req.auth?.type === "user" ? `user:${req.auth.userId}` : clientIp(req)),
  message: { error: "Upload limit reached (20 bills per hour). Try again later." },
});
export const uploadIpLimiter = limiter({ windowMs: 60 * 60_000, limit: 40 });

/** Room-code lookups and joins: slows down guessing room codes. */
export const roomLookupLimiter = limiter({ windowMs: 60_000, limit: 120 });
