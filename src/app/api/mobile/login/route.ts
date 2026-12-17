import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createMobileToken } from "@/lib/mobile-auth";
import { checkRateLimit, extractClientIp, resetRateLimit } from "@/lib/rate-limit";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) {
      return NextResponse.json({ error: "Email dan kata sandi wajib diisi." }, { status: 400 });
    }

    const ip = extractClientIp(req.headers);
    const ipKey = `mob-login:ip:${ip}`;
    const acctKey = `mob-login:acct:${ip}:${email}`;
    const ipRl = checkRateLimit(ipKey, LOGIN_MAX_ATTEMPTS * 3, LOGIN_WINDOW_MS);
    const acctRl = checkRateLimit(acctKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
    if (!ipRl.allowed || !acctRl.allowed) {
      const wait = Math.max(ipRl.retryAfterSec, acctRl.retryAfterSec);
      return NextResponse.json(
        { error: `Terlalu banyak percobaan login. Coba lagi dalam ${wait} detik.` },
        { status: 429, headers: { "Retry-After": String(wait) } }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
    }
    resetRateLimit(acctKey);
    const token = createMobileToken(user.id, user.passwordHash);
    return NextResponse.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch {
    return NextResponse.json({ error: "Gagal memproses login." }, { status: 500 });
  }
}
