"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ALL } from "@/lib/nav";

const MIN_PASSWORD_LEN = 10;

export async function saveEmployeeAction(data: { id?: string; name: string; email: string; phone: string; role: string; password: string; active: boolean }) {
  try {
    const me = await requireUser(["ADMIN"]);
    const name = data.name.trim();
    const email = data.email.trim().toLowerCase();
    if (!name || !email) return { error: "Nama dan email wajib diisi." };
    if (!ALL.includes(data.role)) return { error: "Role karyawan tidak valid." };
    if (data.id === me.id && !data.active) return { error: "Anda tidak dapat menonaktifkan akun sendiri." };

    if (data.id) {
      const update: Record<string, unknown> = { name, email, phone: data.phone.trim() || null, role: data.role, active: data.active };
      if (data.password) {
        if (data.password.length < MIN_PASSWORD_LEN) return { error: `Kata sandi minimal ${MIN_PASSWORD_LEN} karakter.` };
        update.passwordHash = await bcrypt.hash(data.password, 10);
      }
      await prisma.user.update({ where: { id: data.id }, data: update });
    } else {
      if (!data.password || data.password.length < MIN_PASSWORD_LEN) return { error: `Kata sandi minimal ${MIN_PASSWORD_LEN} karakter.` };
      await prisma.user.create({
        data: { name, email, phone: data.phone.trim() || null, role: data.role, active: data.active, passwordHash: await bcrypt.hash(data.password, 10) },
      });
    }
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch {
    return { error: "Email sudah digunakan karyawan lain." };
  }
}

export async function toggleEmployeeAction(id: string, active: boolean) {
  try {
    const me = await requireUser(["ADMIN"]);
    if (id === me.id && !active) return { error: "Tidak dapat menonaktifkan akun sendiri." };
    await prisma.user.update({ where: { id }, data: { active } });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch {
    return { error: "Gagal mengubah status karyawan." };
  }
}

export async function deleteEmployeeAction(id: string) {
  try {
    const me = await requireUser(["ADMIN"]);
    if (id === me.id) return { error: "Tidak dapat menghapus akun sendiri." };
    const orders = await prisma.order.count({ where: { cashierId: id } });
    if (orders > 0) return { error: "Karyawan memiliki riwayat transaksi. Nonaktifkan akunnya saja." };
    await prisma.user.delete({ where: { id } });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch {
    return { error: "Gagal menghapus karyawan." };
  }
}
