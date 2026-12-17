"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSession, requireUser } from "@/lib/auth";

const MIN_PASSWORD_LEN = 10;

export async function updateProfileAction(data: { name: string; phone: string }) {
  try {
    const me = await requireUser();
    const name = data.name.trim();
    if (!name) return { error: "Nama wajib diisi." };
    await prisma.user.update({ where: { id: me.id }, data: { name, phone: data.phone.trim() || null } });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch {
    return { error: "Gagal memperbarui profil." };
  }
}

export async function changePasswordAction(data: { currentPassword: string; newPassword: string }) {
  try {
    const me = await requireUser();
    if (data.newPassword.length < MIN_PASSWORD_LEN) return { error: `Kata sandi baru minimal ${MIN_PASSWORD_LEN} karakter.` };
    const user = await prisma.user.findUnique({ where: { id: me.id } });
    if (!user || !(await bcrypt.compare(data.currentPassword, user.passwordHash))) return { error: "Kata sandi saat ini salah." };
    const newHash = await bcrypt.hash(data.newPassword, 10);
    await prisma.user.update({ where: { id: me.id }, data: { passwordHash: newHash } });
    // Re-issue session cookie for current device; all other web sessions & 30d mobile tokens are immediately revoked
    await createSession(me.id, newHash);
    return { ok: true as const };
  } catch {
    return { error: "Gagal mengubah kata sandi." };
  }
}
