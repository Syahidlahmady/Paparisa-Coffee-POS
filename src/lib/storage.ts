import { mkdir, writeFile } from "fs/promises";
import path from "path";

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB

type VerifiedImageFormat = { ext: "jpg" | "png" | "webp"; mime: "image/jpeg" | "image/png" | "image/webp" };

/**
 * Inspect file magic bytes to allow ONLY safe raster image formats (JPEG, PNG, WebP).
 * Explicitly rejects SVG, HTML, scripts, and disguised payloads regardless of filename or Content-Type.
 */
function detectSafeImageFormat(buf: Buffer): VerifiedImageFormat | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

/**
 * Upload a verified raster image (JPEG/PNG/WebP) to Supabase Storage if configured;
 * otherwise store safely in local public/uploads.
 */
export async function saveUploadedImage(file: File, prefix = "img"): Promise<string> {
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran gambar harus antara 1 byte dan 3 MB.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const format = detectSafeImageFormat(buffer);
  if (!format) {
    throw new Error("Format file tidak didukung. Hanya gambar JPG, PNG, atau WebP yang diperbolehkan.");
  }

  const safePrefix = prefix.toLowerCase().replace(/[^a-z0-9_-]/g, "") || "img";
  const filename = `${safePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${format.ext}`;

  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "paparisa-media";

  if (supabaseUrl && serviceKey && !serviceKey.startsWith("[")) {
    const objectPath = `${safePrefix}/${filename}`;
    const headers: Record<string, string> = {
      apikey: serviceKey,
      "Content-Type": format.mime,
      "x-upsert": "true",
    };
    if (!serviceKey.startsWith("sb_secret_")) {
      headers.Authorization = `Bearer ${serviceKey}`;
    }
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, {
      method: "POST",
      headers,
      body: new Uint8Array(buffer),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Upload Supabase Storage gagal (${res.status}): ${detail}`);
    }
    return `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
  }

  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), buffer);
  return `/uploads/${filename}`;
}
