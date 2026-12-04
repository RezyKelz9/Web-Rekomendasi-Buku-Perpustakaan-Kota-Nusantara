import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import pg from "pg";

const OUT = path.resolve("scripts/output");
const SIM_PREFIX = "sim_";

function readCsv(file) {
  return fs
    .readFileSync(path.join(OUT, file), "utf8")
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(","))
    .filter((cols) => cols.length > 1);
}

const accounts = readCsv("akun_simulasi.csv");
const transactions = readCsv("transaksi_simulasi.csv");

if (accounts.length !== 70 || transactions.length !== 840) {
  throw new Error(`Data simulasi tidak lengkap: ${accounts.length} akun, ${transactions.length} transaksi`);
}

const connectionString = process.env.DATABASE_URL;
const pool = new pg.Pool(
  connectionString
    ? { connectionString, ssl: { rejectUnauthorized: false }, max: 10 }
    : {
        host: process.env.DB_HOST || "127.0.0.1",
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME || "db_perpus_digital",
        user: process.env.DB_USER || "postgres",
        password: process.env.DB_PASSWORD || "",
        max: 10,
      }
);

const membership = { mahasiswa: "Pelajar", umum: "Umum", dosen: "Premium" };
const passwordHash = bcrypt.hashSync("simulasi123", 8);
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // Hapus hanya data simulasi sebelumnya; data nyata tidak disentuh.
  await client.query(
    `DELETE FROM ratings WHERE user_id IN (SELECT id FROM users WHERE left(username, 4) = $1)`,
    [SIM_PREFIX]
  );
  await client.query(
    `DELETE FROM loans WHERE user_id IN (SELECT id FROM users WHERE left(username, 4) = $1)`,
    [SIM_PREFIX]
  );
  await client.query(`DELETE FROM users WHERE left(username, 4) = $1`, [SIM_PREFIX]);

  const bookRows = await client.query("SELECT id FROM books");
  const bookIds = new Set(bookRows.rows.map((r) => Number(r.id)));

  const userIds = new Map();
  for (const [username, email, jenisAnggota] of accounts) {
    const result = await client.query(
      `INSERT INTO users
         (nama_lengkap, email, username, password_hash, jenis_anggota, membership_type,
          role, status, member_code, alamat)
       VALUES ($1, $2, $3, $4, $5, $6, 'member', 'active', $7, $8)
       RETURNING id`,
      [
        `Pengguna Simulasi ${username}`,
        email,
        username,
        passwordHash,
        jenisAnggota,
        membership[jenisAnggota] || "Umum",
        username.toUpperCase(),
        "DATA SIMULASI - bukan pengguna nyata",
      ]
    );
    userIds.set(username, result.rows[0].id);
  }

  let loanCount = 0;
  let ratingCount = 0;
  for (const columns of transactions) {
    const username = columns[0];
    const bookId = columns[2];
    // Judul buku bisa mengandung koma, jadi ambil kolom dari belakang.
    const rating = columns[columns.length - 4];
    const borrowedAt = columns[columns.length - 3];
    const returnedAt = columns[columns.length - 2];
    const userId = userIds.get(username);
    const numericBookId = Number(bookId);
    if (!userId || !bookIds.has(numericBookId)) continue;

    const loan = await client.query(
      `INSERT INTO loans
         (user_id, book_id, borrowed_at, due_at, returned_at, duration, fine,
          is_favorite, payment_status, status, transaction_code)
       VALUES ($1, $2, $3, $4, $5, 7, 0, false, 'paid', 'Selesai', $6)
       RETURNING id`,
      [userId, numericBookId, borrowedAt, returnedAt, returnedAt, `SIM-${loanCount + 1}`]
    );
    loanCount += 1;

    await client.query(
      `INSERT INTO ratings (loan_id, user_id, rating, created_at)
       VALUES ($1, $2, $3, $4)`,
      [loan.rows[0].id, userId, Number(rating), borrowedAt]
    );
    ratingCount += 1;
  }

  await client.query("COMMIT");
  console.log(`Simulasi diimpor: ${userIds.size} akun, ${loanCount} pinjaman, ${ratingCount} rating.`);
  console.log("Password akun simulasi: simulasi123 (semua akun sim_)");
} catch (error) {
  await client.query("ROLLBACK");
  console.error("Gagal import simulasi:", error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
