const PLACEHOLDER_SECRETS = new Set([
  "dev-secret",
  "ganti-dengan-secret-random-minimal-32-karakter",
  "changeme",
  "secret",
]);

let ephemeralDevSecret: string | null = null;

function generateEphemeralSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Return the validated SESSION_SECRET for signing cookies and mobile tokens.
 * In production, refuses to start/sign with missing, short (<32 chars), or placeholder secrets.
 * In local development, falls back to an ephemeral per-process random secret (never a static hardcoded string).
 */
export function getSessionSecret(): string {
  const raw = (process.env.SESSION_SECRET || "").trim();
  const isWeak = !raw || raw.length < 32 || PLACEHOLDER_SECRETS.has(raw);

  if (!isWeak) return raw;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET wajib diisi dengan string acak minimal 32 karakter (bukan nilai placeholder) di lingkungan produksi."
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = generateEphemeralSecret();
    console.warn(
      "[SECURITY] SESSION_SECRET belum diset atau masih memakai placeholder. Menggunakan secret acak sementara untuk sesi dev ini — segera isi SESSION_SECRET (>=32 karakter acak) di .env."
    );
  }
  return ephemeralDevSecret;
}
