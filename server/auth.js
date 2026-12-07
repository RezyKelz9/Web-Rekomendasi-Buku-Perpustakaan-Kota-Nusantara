import { pool } from "./db.js";
import { fail } from "./http.js";

// shortcut: env kosong berarti pembatasan perangkat mati (untuk dev); isi di produksi.
const adminDeviceTokens = () =>
  String(process.env.ADMIN_DEVICE_TOKENS || "")
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean);

export function isAdminDeviceAllowed(req) {
  const allowed = adminDeviceTokens();
  if (allowed.length === 0) return true;
  const token = String(req.headers["x-admin-device"] || "").trim();
  return token.length > 0 && allowed.includes(token);
}

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return fail(res, "Autentikasi diperlukan.", 401);

  const result = await pool.query(
    "SELECT * FROM users WHERE auth_token = $1 AND status = 'active' LIMIT 1",
    [match[1]]
  );
  const user = result.rows[0];
  if (!user) return fail(res, "Token tidak valid atau sesi telah berakhir.", 401);
  // Sesi hasil passkey sudah terikat ke kredensial perangkat, jadi tidak butuh token perangkat.
  if (user.role === "admin" && user.auth_token_method !== "passkey" && !isAdminDeviceAllowed(req)) {
    return fail(res, "Perangkat ini belum terdaftar untuk akses admin.", 403);
  }
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return fail(res, "Akses administrator diperlukan.", 403);
  }
  next();
}
