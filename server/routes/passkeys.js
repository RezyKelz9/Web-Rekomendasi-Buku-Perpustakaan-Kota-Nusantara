import { Router } from "express";
import { randomBytes } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { pool } from "../db.js";
import { authenticate } from "../auth.js";
import { asyncHandler, fail, input, respond } from "../http.js";
import { generateToken, publicUser } from "../helpers.js";

export const passkeysRouter = Router();

const RP_NAME = "Perpustakaan Kota Nusantara";

// RP ID = hostname halaman (origin browser), bukan host API, agar localhost/127.0.0.1 sama-sama cocok.
function relyingParty(req) {
  const origin = String(req.headers.origin || "").trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0]
    .trim();
  let originHost = "";
  try {
    originHost = origin ? new URL(origin).hostname : "";
  } catch {
    originHost = "";
  }
  const rpID = originHost || host.replace(/:\d+$/, "");
  const local = /^(localhost|127\.0\.0\.1)$/i.test(host.replace(/:\d+$/, ""));
  const expectedOrigin = origin || `${local ? "http" : "https"}://${host}`;
  return { rpID, origin: expectedOrigin };
}

async function saveChallenge(userId, challenge) {
  const id = randomBytes(24).toString("hex");
  await pool.query("DELETE FROM passkey_challenges WHERE expires_at < NOW()");
  await pool.query(
    "INSERT INTO passkey_challenges (id, user_id, challenge, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '5 minutes')",
    [id, userId, challenge]
  );
  return id;
}

async function takeChallenge(id, userId) {
  if (!id) return null;
  const result = await pool.query(
    `DELETE FROM passkey_challenges
     WHERE id = $1 AND expires_at > NOW() AND user_id IS NOT DISTINCT FROM $2
     RETURNING challenge`,
    [id, userId]
  );
  return result.rows[0]?.challenge ?? null;
}

passkeysRouter.post(
  "/passkeys/register-options.php",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.user.role !== "admin") return fail(res, "Akses administrator diperlukan.", 403);

    const existing = await pool.query(
      "SELECT credential_id, transports FROM admin_passkeys WHERE user_id = $1",
      [req.user.id]
    );
    if (existing.rowCount >= 3) {
      return fail(res, "Maksimal 3 passkey per akun admin. Hapus passkey lama dulu.", 409);
    }
    const { rpID } = relyingParty(req);
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID,
      userName: req.user.email,
      userDisplayName: req.user.nama_lengkap,
      userID: new TextEncoder().encode(String(req.user.id)),
      attestationType: "none",
      excludeCredentials: existing.rows.map((row) => ({
        id: row.credential_id,
        transports: row.transports ? JSON.parse(row.transports) : undefined,
      })),
      authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
    });
    const challengeId = await saveChallenge(req.user.id, options.challenge);
    respond(res, { success: true, data: { options, challengeId } });
  })
);

passkeysRouter.post(
  "/passkeys/register.php",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.user.role !== "admin") return fail(res, "Akses administrator diperlukan.", 403);

    // shortcut: cek batas tanpa lock; registrasi paralel bisa lolos sedikit, cukup untuk satu admin.
    const count = await pool.query(
      "SELECT COUNT(*)::int AS total FROM admin_passkeys WHERE user_id = $1",
      [req.user.id]
    );
    if (count.rows[0].total >= 3) {
      return fail(res, "Maksimal 3 passkey per akun admin. Hapus passkey lama dulu.", 409);
    }

    const data = input(req);
    const challenge = await takeChallenge(String(data.challengeId || ""), req.user.id);
    if (!challenge || !data.response) {
      return fail(res, "Sesi pendaftaran passkey tidak valid atau kedaluwarsa.", 422);
    }

    const { rpID, origin } = relyingParty(req);
    try {
      const verification = await verifyRegistrationResponse({
        response: data.response,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: false,
      });
      if (!verification.verified) return fail(res, "Passkey gagal diverifikasi.", 422);

      const { credential } = verification.registrationInfo;
      await pool.query(
        `INSERT INTO admin_passkeys (user_id, credential_id, public_key, counter, transports)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          req.user.id,
          credential.id,
          Buffer.from(credential.publicKey),
          credential.counter,
          JSON.stringify(credential.transports ?? []),
        ]
      );
      respond(res, { success: true, message: "Passkey berhasil didaftarkan di perangkat ini." });
    } catch (error) {
      if (error?.code === "23505") return fail(res, "Passkey ini sudah terdaftar.", 409);
      console.error(error);
      return fail(res, "Passkey gagal diverifikasi.", 422);
    }
  })
);

passkeysRouter.post(
  "/passkeys/login-options.php",
  asyncHandler(async (req, res) => {
    const { rpID } = relyingParty(req);
    const options = await generateAuthenticationOptions({ rpID, userVerification: "preferred" });
    const challengeId = await saveChallenge(null, options.challenge);
    respond(res, { success: true, data: { options, challengeId } });
  })
);

passkeysRouter.post(
  "/passkeys/login.php",
  asyncHandler(async (req, res) => {
    const data = input(req);
    const challenge = await takeChallenge(String(data.challengeId || ""), null);
    if (!challenge || !data.response) {
      return fail(res, "Sesi login passkey tidak valid atau kedaluwarsa.", 422);
    }

    const credentialRow = (
      await pool.query(
        `SELECT p.*, u.status AS user_status, u.role AS user_role
         FROM admin_passkeys p
         JOIN users u ON u.id = p.user_id
         WHERE p.credential_id = $1`,
        [String(data.response.id || "")]
      )
    ).rows[0];
    if (!credentialRow || credentialRow.user_role !== "admin" || credentialRow.user_status !== "active") {
      return fail(res, "Passkey tidak dikenali.", 401);
    }

    const { rpID, origin } = relyingParty(req);
    try {
      const verification = await verifyAuthenticationResponse({
        response: data.response,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: credentialRow.credential_id,
          publicKey: credentialRow.public_key,
          counter: Number(credentialRow.counter),
          transports: credentialRow.transports ? JSON.parse(credentialRow.transports) : undefined,
        },
        requireUserVerification: false,
      });
      if (!verification.verified) return fail(res, "Passkey gagal diverifikasi.", 401);

      await pool.query(
        "UPDATE admin_passkeys SET counter = $1, last_used_at = NOW() WHERE id = $2",
        [verification.authenticationInfo.newCounter, credentialRow.id]
      );

      const user = (await pool.query("SELECT * FROM users WHERE id = $1", [credentialRow.user_id])).rows[0];
      const token = generateToken();
      await pool.query(
        "UPDATE users SET auth_token = $1, auth_token_method = 'passkey' WHERE id = $2",
        [token, user.id]
      );
      const userData = { ...publicUser(user), auth_token: token };
      respond(res, {
        success: true,
        message: "Login passkey berhasil.",
        user: userData,
        data: userData,
      });
    } catch (error) {
      console.error(error);
      return fail(res, "Passkey gagal diverifikasi.", 401);
    }
  })
);
