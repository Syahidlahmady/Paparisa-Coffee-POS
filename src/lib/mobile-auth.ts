import crypto from "crypto";
import { prisma } from "./prisma";
import { getSessionUser, passwordTag } from "./auth";
import { getSessionSecret } from "./session-secret";

const MAX_AGE = 60 * 60 * 24 * 30; // 30 days for POS tablet token

const sign = (v: string) => crypto.createHmac("sha256", getSessionSecret()).update(v).digest("base64url");

export function createMobileToken(userId: string, passwordHash: string) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const tag = passwordTag(passwordHash);
  const payload = `mob.${userId}.${exp}.${tag}`;
  return `${payload}.${sign(payload)}`;
}

export async function verifyMobileToken(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "mob") return null;
  const [, id, exp, tag, sig] = parts;
  if (!id || !exp || !tag || !sig) return null;
  const expected = sign(`mob.${id}.${exp}.${tag}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (!Number.isFinite(Number(exp)) || Number(exp) * 1000 < Date.now()) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, active: true, passwordHash: true },
  });
  if (!user || !user.active) return null;
  const expectedTag = passwordTag(user.passwordHash);
  if (tag.length !== expectedTag.length || !crypto.timingSafeEqual(Buffer.from(tag), Buffer.from(expectedTag))) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active };
}

/** Accept either mobile Bearer token or web session cookie (for PWA hybrid sync). */
export async function getApiUser(req: Request) {
  const mobile = await verifyMobileToken(req);
  if (mobile) return mobile;
  return getSessionUser();
}
