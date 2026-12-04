import { Router } from "express";
import { pool } from "../db.js";
import { authenticate } from "../auth.js";
import { asyncHandler, fail, handleDatabaseError, input, respond } from "../http.js";
import { susScore } from "../helpers.js";

export const surveyRouter = Router();

surveyRouter.get(
  "/survey/index.php",
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await pool.query(
      "SELECT answers, score, created_at FROM sus_responses WHERE user_id = $1",
      [req.user.id]
    );
    const row = result.rows[0];
    respond(res, {
      success: true,
      data: {
        tourCompleted: Boolean(req.user.tour_completed_at),
        responded: Boolean(row),
        ...(row ? { answers: row.answers, score: Number(row.score), createdAt: row.created_at } : {}),
      },
    });
  })
);

surveyRouter.post(
  "/survey/tour-complete.php",
  authenticate,
  asyncHandler(async (req, res) => {
    if (!req.user.tour_completed_at) {
      const returned = await pool.query(
        "SELECT 1 FROM loans WHERE user_id = $1 AND status IN ('Dikembalikan', 'Selesai') LIMIT 1",
        [req.user.id]
      );
      if (returned.rowCount === 0) {
        return fail(res, "Selesaikan peminjaman dan pengembalian buku terlebih dahulu.", 422);
      }
    }
    await pool.query(
      "UPDATE users SET tour_completed_at = COALESCE(tour_completed_at, NOW()) WHERE id = $1",
      [req.user.id]
    );
    respond(res, { success: true, message: "Tur ditandai selesai." });
  })
);

surveyRouter.post(
  "/survey/index.php",
  authenticate,
  asyncHandler(async (req, res) => {
    if (!req.user.tour_completed_at) {
      return fail(res, "Selesaikan tur dan pengembalian buku terlebih dahulu.", 422);
    }
    const data = input(req);
    const answers = Array.isArray(data.answers) ? data.answers : [];
    if (answers.length !== 10 || !answers.every((value) => Number.isInteger(value) && value >= 1 && value <= 5)) {
      return fail(res, "Jawaban survei harus 10 pernyataan dengan nilai 1 sampai 5.", 422);
    }

    try {
      const score = susScore(answers);
      const result = await pool.query(
        `INSERT INTO sus_responses (user_id, answers, score)
         VALUES ($1, $2::smallint[], $3)
         ON CONFLICT (user_id) DO NOTHING
         RETURNING score`,
        [req.user.id, answers, score]
      );
      if (result.rowCount === 0) {
        return fail(res, "Survei ini sudah pernah kamu isi.", 409);
      }
      respond(res, {
        success: true,
        message: "Terima kasih atas penilaianmu.",
        data: { score: Number(result.rows[0].score) },
      });
    } catch (error) {
      return handleDatabaseError(res, error);
    }
  })
);
