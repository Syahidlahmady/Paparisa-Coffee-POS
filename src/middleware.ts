import { NextResponse, type NextRequest } from "next/server";
import { getSessionSecret } from "@/lib/session-secret";

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifySessionCookieEdge(raw: string): Promise<boolean> {
  const parts = raw.split(".");
  if (parts.length !== 4) return false;
  const [id, exp, tag, sig] = parts;
  if (!id || !exp || !tag || !sig) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum * 1000 < Date.now()) return false;

  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(getSessionSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`${id}.${exp}.${tag}`));
    const expected = toBase64Url(mac);
    return constantTimeEqual(sig, expected);
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic =
    pathname === "/login" ||
    pathname === "/menu" ||
    pathname.startsWith("/menu/") ||
    pathname.startsWith("/api/mobile/") ||
    pathname.startsWith("/api/sync/") ||
    pathname === "/api/health";

  if (isPublic) return NextResponse.next();

  const raw = req.cookies.get("ppr_session")?.value;
  if (!raw || !(await verifySessionCookieEdge(raw))) {
    const res = NextResponse.redirect(new URL("/login", req.url));
    if (raw) res.cookies.delete("ppr_session");
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|products/|uploads/|icons/|sw\\.js|manifest\\.webmanifest|favicon|.*\\.(?:png|jpg|jpeg|svg|webp|ico)).*)"],
};
