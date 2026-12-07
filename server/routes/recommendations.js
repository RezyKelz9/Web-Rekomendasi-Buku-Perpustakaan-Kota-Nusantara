import { Router } from "express";
import { pool } from "../db.js";
import { authenticate } from "../auth.js";
import { asyncHandler, handleDatabaseError, respond } from "../http.js";

export const recommendationsRouter = Router();

const NEIGHBORS = 20;
const LIMIT = 10;

function cosine(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Item-Based CF: cosine similarity antar buku dari matriks user-item rating.
export function buildRecommendations({ ratings, books, borrowedBookIds, userId, limit = LIMIT, neighbors = NEIGHBORS }) {
  const bookIds = books.map((b) => b.id);
  const bookIndex = new Map(bookIds.map((id, i) => [id, i]));
  const userIds = [...new Set(ratings.map((r) => r.user_id))];
  const userIndex = new Map(userIds.map((id, i) => [id, i]));

  const matrix = userIds.map(() => bookIds.map(() => 0));
  for (const row of ratings) {
    const u = userIndex.get(row.user_id);
    const b = bookIndex.get(row.book_id);
    if (u !== undefined && b !== undefined) matrix[u][b] = Number(row.rating);
  }

  const me = userIndex.get(userId);
  const ratedByMe = me === undefined ? [] : bookIds.filter((_, b) => matrix[me][b] > 0);
  const seen = new Set([...ratedByMe, ...borrowedBookIds]);
  const scores = bookIds.map(() => 0);

  if (ratedByMe.length >= 2) {
    for (let target = 0; target < bookIds.length; target += 1) {
      if (seen.has(bookIds[target])) continue;
      const matches = [];
      for (const b of ratedByMe) {
        const sim = cosine(
          matrix.map((row) => row[target]),
          matrix.map((row) => row[b])
        );
        if (sim > 0) matches.push({ sim, rating: matrix[me][b] });
      }
      matches.sort((a, b) => b.sim - a.sim);
      const top = matches.slice(0, neighbors);
      const denom = top.reduce((sum, item) => sum + item.sim, 0);
      if (denom > 0) {
        scores[target] = top.reduce((sum, item) => sum + item.sim * item.rating, 0) / denom;
      }
    }
  }

  let ids = bookIds
    .map((id, i) => ({ id, score: scores[i] }))
    .filter((item) => !seen.has(item.id) && item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => String(item.id));

  if (ids.length === 0) {
    // Cold start: urutkan dari rata-rata rating nyata, bukan flag statis.
    const stats = new Map();
    for (const row of ratings) {
      const stat = stats.get(row.book_id) || { sum: 0, count: 0 };
      stat.sum += Number(row.rating);
      stat.count += 1;
      stats.set(row.book_id, stat);
    }
    ids = books
      .filter((b) => !seen.has(b.id) && stats.has(b.id))
      .sort((a, b) => {
        const left = stats.get(a.id);
        const right = stats.get(b.id);
        return right.sum / right.count - left.sum / left.count || right.count - left.count;
      })
      .slice(0, limit)
      .map((b) => String(b.id));
  }
  return ids;
}

recommendationsRouter.get(
  "/recommendations/index.php",
  authenticate,
  asyncHandler(async (req, res) => {
    try {
      const [ratingsResult, booksResult, borrowedResult] = await Promise.all([
        pool.query(
          `SELECT r.user_id, l.book_id, r.rating
           FROM ratings r
           JOIN loans l ON l.id = r.loan_id`
        ),
        pool.query("SELECT id FROM books ORDER BY id"),
        pool.query("SELECT DISTINCT book_id FROM loans WHERE user_id = $1", [req.user.id]),
      ]);

      const ids = buildRecommendations({
        ratings: ratingsResult.rows,
        books: booksResult.rows,
        borrowedBookIds: borrowedResult.rows.map((r) => r.book_id),
        userId: req.user.id,
      });
      respond(res, { success: true, data: ids });
    } catch (error) {
      return handleDatabaseError(res, error);
    }
  })
);
