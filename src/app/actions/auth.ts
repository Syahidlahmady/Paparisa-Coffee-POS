"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession } from "@/lib/auth";
import { checkRateLimit, extractClientIp, resetRateLimit } from "@/lib/rate-limit";

const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 8;

export async function loginAction(_: unknown, fd: FormData) {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  if (!email || !password) return { error: "Email dan kata sandi wajib diisi." };

  const ip = extractClientIp(await headers());
  const ipKey = `login:ip:${ip}`;
  const acctKey = `login:acct:${ip}:${email}`;

  const ipRl = checkRateLimit(ipKey, LOGIN_MAX_ATTEMPTS * 3, LOGIN_WINDOW_MS);
  const acctRl = checkRateLimit(acctKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
  if (!ipRl.allowed || !acctRl.allowed) {
    const wait = Math.max(ipRl.retryAfterSec, acctRl.retryAfterSec);
    return { error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${wait} detik.` };
  }

  let target = "/dashboard";
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
      return { error: "Email atau kata sandi salah." };
    }
    resetRateLimit(acctKey);
    await createSession(user.id, user.passwordHash);
    target = user.role === "CASHIER" || user.role === "BARISTA" ? "/pos" : "/dashboard";
  } catch (err) {
    console.error("Login error:", err);
    return { error: "Layanan login sedang mengalami gangguan. Silakan coba lagi beberapa saat." };
  }
  redirect(target);
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
