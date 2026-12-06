import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  Book,
  BookCopy,
  BorrowRecord,
  Reservation,
  Shelf,
  User,
  WaitlistEntry,
} from "./types";
import {
  SEED_BOOKS,
  SEED_COPIES,
  SEED_SEARCH_LOGS,
  SEED_SHELVES,
  SEED_USERS,
} from "./seed-data";
import { hashPassword, isPasswordHashed, verifyPassword } from "./auth";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "librarymate.db");

declare global {
  // eslint-disable-next-line no-var
  var __libraryMateDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __libraryMateSchemaV2: boolean | undefined;
  // eslint-disable-next-line no-var
  var __libraryMateAuthV3: boolean | undefined;
  // eslint-disable-next-line no-var
  var __libraryMateBorrowCountV4: boolean | undefined;
  // eslint-disable-next-line no-var
  var __libraryMateOptV5: boolean | undefined;
  // eslint-disable-next-line no-var
  var __libraryMateLastSweepAt: number | undefined;
}

export function normalizeText(str: string): string {
  return (str || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s+.#-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getDb(): DatabaseSync {
  if (!global.__libraryMateDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    global.__libraryMateDb = db;
  }

  if (!global.__libraryMateSchemaV2) {
    ensureSchemaV2AndSeed(global.__libraryMateDb);
    global.__libraryMateSchemaV2 = true;
  }

  if (!global.__libraryMateAuthV3) {
    ensureAuthSchemaV3(global.__libraryMateDb);
    global.__libraryMateAuthV3 = true;
  }

  if (!global.__libraryMateBorrowCountV4) {
    ensureBorrowCountSchemaV4(global.__libraryMateDb);
    global.__libraryMateBorrowCountV4 = true;
  }

  if (!global.__libraryMateOptV5) {
    ensureOptimizationSchemaV5(global.__libraryMateDb);
    global.__libraryMateOptV5 = true;
  }

  const nowMs = Date.now();
  if (!global.__libraryMateLastSweepAt || nowMs - global.__libraryMateLastSweepAt > 15_000) {
    sweepExpiredReservations(global.__libraryMateDb);
    global.__libraryMateLastSweepAt = nowMs;
  }
  return global.__libraryMateDb;
}

function ensureOptimizationSchemaV5(db: DatabaseSync) {
  // 1. Add SQLite indexes & AI Observability traces table
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_book_copies_book_status ON book_copies(book_id, status);
    CREATE INDEX IF NOT EXISTS idx_books_borrow_count ON books(borrow_count DESC);
    CREATE INDEX IF NOT EXISTS idx_books_category ON books(category);
    CREATE INDEX IF NOT EXISTS idx_reservations_status_expires ON reservations(status, expires_at);
    CREATE INDEX IF NOT EXISTS idx_borrow_user_status ON borrow_records(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_waitlists_book_status ON waitlists(book_id, status);
    CREATE INDEX IF NOT EXISTS idx_search_logs_zero_stock ON search_logs(zero_stock_hit, query);

    CREATE TABLE IF NOT EXISTS ai_traces (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      query TEXT NOT NULL,
      engine TEXT NOT NULL,
      model_used TEXT,
      tools_called TEXT NOT NULL DEFAULT '[]',
      rag_sources TEXT NOT NULL DEFAULT '[]',
      guardrail_status TEXT NOT NULL DEFAULT 'PASS',
      latency_ms INTEGER NOT NULL DEFAULT 0,
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ai_traces_created ON ai_traces(created_at DESC);
  `);

  // 2. Migrate any legacy plaintext passwords to scrypt hashes
  const users = db
    .prepare(`SELECT id, password FROM users`)
    .all() as { id: string; password?: string | null }[];
  const updPw = db.prepare(`UPDATE users SET password = ? WHERE id = ?`);
  for (const u of users) {
    const raw = u.password || "123456";
    if (!isPasswordHashed(raw)) {
      updPw.run(hashPassword(raw), u.id);
    }
  }
}

function ensureBorrowCountSchemaV4(db: DatabaseSync) {
  const bookCols = db.prepare(`PRAGMA table_info(books)`).all() as {
    name: string;
  }[];
  const hasBorrowCount = bookCols.some((c) => c.name === "borrow_count");
  if (!hasBorrowCount) {
    db.exec(
      `ALTER TABLE books ADD COLUMN borrow_count INTEGER NOT NULL DEFAULT 0;`
    );
  }
  // Seed random borrow_count in [20, 200] for any books still at 0
  const zeroRows = db
    .prepare(`SELECT id FROM books WHERE borrow_count IS NULL OR borrow_count = 0`)
    .all() as { id: string }[];
  if (zeroRows.length > 0) {
    const upd = db.prepare(`UPDATE books SET borrow_count = ? WHERE id = ?`);
    for (const row of zeroRows) {
      const randCount = Math.floor(20 + Math.random() * 181); // 20..200 inclusive
      upd.run(randCount, row.id);
    }
  }
}

function ensureAuthSchemaV3(db: DatabaseSync) {
  const userCols = db.prepare(`PRAGMA table_info(users)`).all() as {
    name: string;
  }[];
  const hasPassword = userCols.some((c) => c.name === "password");
  if (!hasPassword) {
    db.exec(
      `ALTER TABLE users ADD COLUMN password TEXT NOT NULL DEFAULT '123456';`
    );
    db.prepare(
      `UPDATE users SET password = ?, email = ? WHERE role = 'LIBRARIAN'`
    ).run("admin123", "admin@library.vn");
    db.prepare(`UPDATE users SET email = ? WHERE id = 'u-sv-01'`).run(
      "khoi@library.vn"
    );
    db.prepare(`UPDATE users SET email = ? WHERE id = 'u-sv-02'`).run(
      "vy@library.vn"
    );
  }
}

function ensureSchemaV2AndSeed(db: DatabaseSync) {
  // Check if books table already has cover_url column (v2 multi-genre catalog)
  const cols = db.prepare(`PRAGMA table_info(books)`).all() as { name: string }[];
  const hasCoverUrl = cols.some((c) => c.name === "cover_url");

  if (!hasCoverUrl) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DROP TABLE IF EXISTS search_logs;
      DROP TABLE IF EXISTS saved_books;
      DROP TABLE IF EXISTS waitlists;
      DROP TABLE IF EXISTS borrow_records;
      DROP TABLE IF EXISTS reservations;
      DROP TABLE IF EXISTS book_copies;
      DROP TABLE IF EXISTS books;
      DROP TABLE IF EXISTS shelves;
      DROP TABLE IF EXISTS users;
      PRAGMA foreign_keys = ON;
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      student_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      major TEXT NOT NULL,
      role TEXT NOT NULL,
      avatar_color TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shelves (
      id TEXT PRIMARY KEY,
      floor INTEGER NOT NULL,
      zone_name TEXT NOT NULL,
      shelf_code TEXT NOT NULL,
      campus TEXT NOT NULL,
      x INTEGER NOT NULL,
      y INTEGER NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      category_hint TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      isbn TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      publisher TEXT NOT NULL,
      publish_year INTEGER NOT NULL,
      language TEXT NOT NULL,
      pages INTEGER NOT NULL,
      category TEXT NOT NULL,
      course_codes TEXT NOT NULL,
      cover_url TEXT,
      cover_gradient TEXT NOT NULL,
      cover_emoji TEXT NOT NULL,
      rating REAL NOT NULL,
      difficulty TEXT NOT NULL,
      summary TEXT NOT NULL,
      table_of_contents TEXT NOT NULL,
      keywords TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_copies (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      barcode TEXT UNIQUE NOT NULL,
      campus TEXT NOT NULL,
      shelf_id TEXT NOT NULL REFERENCES shelves(id),
      copy_type TEXT NOT NULL,
      condition TEXT NOT NULL,
      status TEXT NOT NULL,
      due_date TEXT
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      reservation_code TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id),
      book_id TEXT NOT NULL REFERENCES books(id),
      copy_id TEXT NOT NULL REFERENCES book_copies(id),
      qr_token TEXT UNIQUE NOT NULL,
      pickup_campus TEXT NOT NULL,
      shelf_id TEXT NOT NULL REFERENCES shelves(id),
      reserved_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS borrow_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      book_id TEXT NOT NULL REFERENCES books(id),
      copy_id TEXT NOT NULL REFERENCES book_copies(id),
      borrowed_at TEXT NOT NULL,
      due_date TEXT NOT NULL,
      returned_at TEXT,
      renewal_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS waitlists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      book_id TEXT NOT NULL REFERENCES books(id),
      created_at TEXT NOT NULL,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_books (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      book_id TEXT NOT NULL REFERENCES books(id),
      created_at TEXT NOT NULL,
      UNIQUE(user_id, book_id)
    );

    CREATE TABLE IF NOT EXISTS search_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      query TEXT NOT NULL,
      source TEXT NOT NULL,
      matched_count INTEGER NOT NULL,
      zero_stock_hit INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM books").get() as {
    cnt: number;
  };
  if (countRow.cnt > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (id, student_code, full_name, email, major, role, avatar_color)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const u of SEED_USERS) {
    insertUser.run(
      u.id,
      u.student_code,
      u.full_name,
      u.email,
      u.major,
      u.role,
      u.avatar_color
    );
  }

  const insertShelf = db.prepare(
    `INSERT INTO shelves (id, floor, zone_name, shelf_code, campus, x, y, width, height, category_hint)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of SEED_SHELVES) {
    insertShelf.run(
      s.id,
      s.floor,
      s.zone_name,
      s.shelf_code,
      s.campus,
      s.x,
      s.y,
      s.width,
      s.height,
      s.category_hint
    );
  }

  const insertBook = db.prepare(
    `INSERT INTO books (id, isbn, title, author, publisher, publish_year, language, pages, category, course_codes, cover_url, cover_gradient, cover_emoji, rating, difficulty, summary, table_of_contents, keywords)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const b of SEED_BOOKS) {
    insertBook.run(
      b.id,
      b.isbn,
      b.title,
      b.author,
      b.publisher,
      b.publish_year,
      b.language,
      b.pages,
      b.category,
      b.course_codes,
      b.cover_url || null,
      b.cover_gradient,
      b.cover_emoji,
      b.rating,
      b.difficulty,
      b.summary,
      JSON.stringify(b.table_of_contents),
      b.keywords
    );
  }

  const insertCopy = db.prepare(
    `INSERT INTO book_copies (id, book_id, barcode, campus, shelf_id, copy_type, condition, status, due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of SEED_COPIES) {
    insertCopy.run(
      c.id,
      c.book_id,
      c.barcode,
      c.campus,
      c.shelf_id,
      c.copy_type,
      c.condition,
      c.status,
      c.due_date
    );
  }

  const now = new Date();
  const in20h = new Date(now.getTime() + 20 * 3600 * 1000).toISOString();

  // Seed 1 active reservation on bk-01 (Nhà Giả Kim) for u-sv-02
  db.prepare(
    `INSERT INTO reservations (id, reservation_code, user_id, book_id, copy_id, qr_token, pickup_campus, shelf_id, reserved_at, expires_at, status, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    "rsv-seed-01",
    "RSV-204819",
    "u-sv-02",
    "bk-01",
    "cp-bk-01-2",
    "LMQR:RSV-204819:DG-202688",
    "Chi nhánh Trung tâm",
    "F1-A1",
    now.toISOString(),
    in20h,
    "PENDING_PICKUP",
    "Ghé nhận sách sau giờ làm"
  );

  // Seed active borrow records
  const fiveDaysAgo = new Date(now.getTime() - 5 * 86400 * 1000).toISOString();
  const in9Days = new Date(now.getTime() + 9 * 86400 * 1000).toISOString();
  const in3Days = new Date(now.getTime() + 3 * 86400 * 1000).toISOString();

  db.prepare(
    `INSERT INTO borrow_records (id, user_id, book_id, copy_id, borrowed_at, due_date, returned_at, renewal_count, status)
     VALUES (?, ?, ?, ?, ?, ?, NULL, 0, 'BORROWED')`
  ).run("brw-seed-01", "u-sv-01", "bk-26", "cp-bk-26-1", fiveDaysAgo, in9Days);

  db.prepare(
    `INSERT INTO borrow_records (id, user_id, book_id, copy_id, borrowed_at, due_date, returned_at, renewal_count, status)
     VALUES (?, ?, ?, ?, ?, ?, NULL, 1, 'BORROWED')`
  ).run("brw-seed-02", "u-sv-02", "bk-15", "cp-bk-15-1", fiveDaysAgo, in3Days);

  // Seed saved favorite books for u-sv-01
  db.prepare(
    `INSERT INTO saved_books (id, user_id, book_id, created_at) VALUES (?, ?, ?, ?)`
  ).run("sav-01", "u-sv-01", "bk-01", now.toISOString());
  db.prepare(
    `INSERT INTO saved_books (id, user_id, book_id, created_at) VALUES (?, ?, ?, ?)`
  ).run("sav-02", "u-sv-01", "bk-37", now.toISOString());

  // Seed search logs
  const insertLog = db.prepare(
    `INSERT INTO search_logs (id, user_id, query, source, matched_count, zero_stock_hit, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const log of SEED_SEARCH_LOGS) {
    insertLog.run(
      crypto.randomUUID(),
      "u-sv-01",
      log.query,
      log.source,
      log.matched_count,
      log.zero_stock_hit,
      now.toISOString()
    );
  }
}

function sweepExpiredReservations(db: DatabaseSync) {
  const nowIso = new Date().toISOString();
  const expired = db
    .prepare(
      `SELECT id, copy_id, book_id FROM reservations WHERE status = 'PENDING_PICKUP' AND expires_at < ?`
    )
    .all(nowIso) as { id: string; copy_id: string; book_id: string }[];

  if (expired.length > 0) {
    const updRes = db.prepare(
      `UPDATE reservations SET status = 'EXPIRED' WHERE id = ?`
    );
    const updCopy = db.prepare(
      `UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ? AND status = 'RESERVED'`
    );
    const nextWaiterStmt = db.prepare(
      `SELECT id FROM waitlists WHERE book_id = ? AND status = 'WAITING' ORDER BY created_at ASC LIMIT 1`
    );
    const notifyWaiterStmt = db.prepare(
      `UPDATE waitlists SET status = 'NOTIFIED' WHERE id = ?`
    );
    for (const item of expired) {
      updRes.run(item.id);
      updCopy.run(item.copy_id);
      const waiter = nextWaiterStmt.get(item.book_id) as { id: string } | undefined;
      if (waiter) {
        notifyWaiterStmt.run(waiter.id);
      }
    }
  }
}

export function getUsers(): User[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, student_code, full_name, email, major, role, avatar_color
       FROM users ORDER BY role DESC, student_code ASC`
    )
    .all() as unknown as User[];
}

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, student_code, full_name, email, major, role, avatar_color
       FROM users WHERE id = ?`
    )
    .get(userId);
  return (row as unknown as User) || null;
}

export function getShelves(
  floor?: number
): (Shelf & { book_count: number; available_count: number })[] {
  const db = getDb();
  const sql = `
    SELECT s.*,
      COUNT(c.id) AS book_count,
      SUM(CASE WHEN c.status = 'AVAILABLE' THEN 1 ELSE 0 END) AS available_count
    FROM shelves s
    LEFT JOIN book_copies c ON c.shelf_id = s.id
    ${floor ? "WHERE s.floor = ?" : ""}
    GROUP BY s.id
    ORDER BY s.floor ASC, s.shelf_code ASC
  `;
  const rows = floor ? db.prepare(sql).all(floor) : db.prepare(sql).all();
  return (rows as Record<string, unknown>[]).map((r) => ({
    ...(r as unknown as Shelf),
    book_count: Number(r.book_count || 0),
    available_count: Number(r.available_count || 0),
  }));
}

function hydrateBooks(
  rawRows: Record<string, unknown>[],
  db: DatabaseSync
): Book[] {
  if (rawRows.length === 0) return [];

  // Single batched query instead of N+1 per book
  const allCopies = db
    .prepare(
      `SELECT c.*, s.shelf_code, s.floor, s.zone_name
       FROM book_copies c
       JOIN shelves s ON s.id = c.shelf_id
       ORDER BY
         CASE c.status WHEN 'AVAILABLE' THEN 0 WHEN 'RESERVED' THEN 1 ELSE 2 END,
         CASE c.copy_type WHEN 'CIRCULATING' THEN 0 ELSE 1 END`
    )
    .all() as unknown as BookCopy[];

  const copiesByBook = new Map<string, BookCopy[]>();
  for (const cp of allCopies) {
    const list = copiesByBook.get(cp.book_id);
    if (list) list.push(cp);
    else copiesByBook.set(cp.book_id, [cp]);
  }

  return rawRows.map((row) => {
    const copies = copiesByBook.get(String(row.id)) || [];
    const total_copies = copies.length;
    const available_copies = copies.filter(
      (c) => c.status === "AVAILABLE"
    ).length;
    const circulating_available = copies.filter(
      (c) => c.status === "AVAILABLE" && c.copy_type === "CIRCULATING"
    ).length;
    const reference_available = copies.filter(
      (c) => c.status === "AVAILABLE" && c.copy_type === "REFERENCE_ONLY"
    ).length;
    const reserved_copies = copies.filter((c) => c.status === "RESERVED").length;
    const borrowed_copies = copies.filter((c) => c.status === "BORROWED").length;

    const borrowedWithDates = copies
      .filter((c) => c.status === "BORROWED" && c.due_date)
      .map((c) => c.due_date!)
      .sort();

    const primaryCopy = copies[0];
    const primary_shelf_id = primaryCopy ? primaryCopy.shelf_id : null;
    const primary_shelf_label = primaryCopy
      ? `Tầng ${primaryCopy.floor} • ${primaryCopy.shelf_code}`
      : null;

    let toc: string[] = [];
    try {
      toc = JSON.parse(String(row.table_of_contents || "[]"));
    } catch {
      toc = [];
    }

    return {
      id: String(row.id),
      isbn: String(row.isbn),
      title: String(row.title),
      author: String(row.author),
      publisher: String(row.publisher),
      publish_year: Number(row.publish_year),
      language: String(row.language),
      pages: Number(row.pages),
      category: String(row.category),
      course_codes: String(row.course_codes),
      cover_url: row.cover_url ? String(row.cover_url) : null,
      cover_gradient: String(row.cover_gradient),
      cover_emoji: String(row.cover_emoji),
      rating: Number(row.rating),
      borrow_count: Number(row.borrow_count || 0),
      difficulty: String(row.difficulty),
      summary: String(row.summary),
      table_of_contents: toc,
      keywords: String(row.keywords),
      total_copies,
      available_copies,
      circulating_available,
      reference_available,
      reserved_copies,
      borrowed_copies,
      nearest_due_date: borrowedWithDates[0] || null,
      primary_shelf_id,
      primary_shelf_label,
      copies,
    };
  });
}

export interface SearchBooksFilter {
  query?: string;
  category?: string;
  campus?: string;
  shelfId?: string;
  availableOnly?: boolean;
  logSource?: "SEARCH" | "AI_CHAT" | "SYLLABUS" | "NONE";
  userId?: string;
}

const STOP_WORDS = new Set([
  "sach",
  "cuon",
  "tim",
  "kiem",
  "giup",
  "minh",
  "toi",
  "cho",
  "con",
  "khong",
  "thu",
  "vien",
  "muon",
  "giu",
  "doc",
  "ve",
  "va",
  "co",
  "o",
  "tai",
  "can",
  "the",
  "loai",
  "truyen",
  "tieu",
  "thuyet",
]);

export function searchBooks(filter: SearchBooksFilter = {}): Book[] {
  const db = getDb();
  const rawRows = db
    .prepare(`SELECT * FROM books`)
    .all() as Record<string, unknown>[];
  let books = hydrateBooks(rawRows, db);

  if (filter.category && filter.category !== "ALL") {
    books = books.filter((b) => b.category === filter.category);
  }

  if (filter.campus && filter.campus !== "ALL") {
    books = books.filter((b) =>
      b.copies?.some((c) => c.campus === filter.campus)
    );
  }

  if (filter.shelfId) {
    books = books.filter((b) =>
      b.copies?.some((c) => c.shelf_id === filter.shelfId)
    );
  }

  const NOISE_SEARCH_QUERIES = new Set([
    "top",
    "sach",
    "book",
    "books",
    "all",
    "het",
    "moi",
  ]);

  const rawQuery = (filter.query || "").trim();
  if (rawQuery) {
    const rawLower = rawQuery.normalize("NFC").toLowerCase();
    const qNorm = normalizeText(rawQuery);
    const tokens = qNorm
      .split(" ")
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
    const effectiveTokens =
      tokens.length > 0 ? tokens : qNorm.split(" ").filter(Boolean);
    const hasVietnameseDiacritics = rawLower !== qNorm;
    const rawAccentedTokens = rawLower
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(normalizeText(w)));

    const scored = books
      .map((book) => {
        const titleLower = book.title.normalize("NFC").toLowerCase();
        const authorLower = book.author.normalize("NFC").toLowerCase();
        const catLower = book.category.normalize("NFC").toLowerCase();
        const kwLower = book.keywords.normalize("NFC").toLowerCase();
        const titleNorm = normalizeText(book.title);
        const authorNorm = normalizeText(book.author);
        const codeNorm = normalizeText(book.course_codes);
        const catNorm = normalizeText(book.category);
        const kwNorm = normalizeText(book.keywords);
        const sumNorm = normalizeText(book.summary);
        const isbnNorm = normalizeText(book.isbn);

        const metaWords = new Set(
          `${titleNorm} ${authorNorm} ${kwNorm} ${catNorm} ${codeNorm} ${isbnNorm}`
            .split(" ")
            .filter(Boolean)
        );
        const metaLowerWords = new Set(
          `${titleLower} ${authorLower} ${catLower} ${kwLower}`
            .replace(/[^\p{L}\p{N}\s]/gu, " ")
            .split(/\s+/)
            .filter(Boolean)
        );

        let score = 0;

        // Exact accented Vietnamese match gets top priority
        const exactAccentedHit =
          Boolean(rawLower) &&
          (titleLower.includes(rawLower) ||
            authorLower.includes(rawLower) ||
            catLower.includes(rawLower) ||
            kwLower.includes(rawLower));
        if (rawLower && titleLower.includes(rawLower)) score += 100;
        if (rawLower && authorLower.includes(rawLower)) score += 80;

        const exactNormPhraseHit =
          Boolean(qNorm) &&
          (titleNorm.includes(qNorm) ||
            authorNorm.includes(qNorm) ||
            isbnNorm.includes(qNorm) ||
            kwNorm.includes(qNorm) ||
            catNorm.includes(qNorm));

        if (qNorm && titleNorm.includes(qNorm)) score += 65;
        if (qNorm && authorNorm.includes(qNorm)) score += 55;
        if (qNorm && isbnNorm.includes(qNorm)) score += 90;
        if (qNorm && kwNorm.includes(qNorm)) score += 45;
        if (qNorm && catNorm.includes(qNorm)) score += 40;

        const exactPhraseHit = hasVietnameseDiacritics
          ? exactAccentedHit || (qNorm.length >= 4 && isbnNorm.includes(qNorm))
          : exactNormPhraseHit;

        let metaTokenHits = 0;
        for (const tok of effectiveTokens) {
          const hitTitle =
            effectiveTokens.length === 1
              ? titleNorm.includes(tok)
              : metaWords.has(tok) && titleNorm.includes(tok);
          const hitAuthor =
            effectiveTokens.length === 1
              ? authorNorm.includes(tok)
              : metaWords.has(tok) && authorNorm.includes(tok);
          const hitKw =
            effectiveTokens.length === 1
              ? kwNorm.includes(tok)
              : metaWords.has(tok) && kwNorm.includes(tok);
          const hitCat =
            effectiveTokens.length === 1
              ? catNorm.includes(tok)
              : metaWords.has(tok) && catNorm.includes(tok);
          const hitCode =
            effectiveTokens.length === 1
              ? codeNorm.includes(tok)
              : metaWords.has(tok) && codeNorm.includes(tok);

          if (hitTitle || hitAuthor || hitKw || hitCat || hitCode) {
            metaTokenHits += 1;
          }
          if (hitTitle) score += 24;
          if (hitAuthor) score += 20;
          if (hitKw) score += 16;
          if (hitCat) score += 14;
          if (hitCode) score += 18;
        }

        // Strict relevance gate to prevent false positives on missing titles (e.g. "Trại Súc Vật")
        if (effectiveTokens.length >= 2) {
          const minRequiredHits = Math.ceil(effectiveTokens.length * 0.6);
          if (!exactPhraseHit) {
            if (metaTokenHits < minRequiredHits) {
              score = 0;
            } else if (hasVietnameseDiacritics && rawAccentedTokens.length > 0) {
              const accentedHits = rawAccentedTokens.filter((w) =>
                metaLowerWords.has(w)
              ).length;
              if (accentedHits < Math.ceil(rawAccentedTokens.length * 0.5)) {
                score = 0;
              }
            }
          }
        } else if (effectiveTokens.length === 1) {
          if (!exactPhraseHit && metaTokenHits === 0) {
            score = 0;
          }
        }

        // Only add summary bonus for already-relevant matches to break ties
        if (score > 0) {
          for (const tok of effectiveTokens) {
            if (sumNorm.includes(tok)) score += 3;
          }
        }

        return { book, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || b.book.rating - a.book.rating);

    books = scored.map((s) => s.book);
  } else {
    books.sort((a, b) => b.rating - a.rating);
  }

  if (filter.availableOnly) {
    books = books.filter((b) => b.circulating_available > 0);
  }

  if (
    rawQuery &&
    rawQuery.length >= 3 &&
    !NOISE_SEARCH_QUERIES.has(normalizeText(rawQuery)) &&
    filter.logSource &&
    filter.logSource !== "NONE"
  ) {
    const zeroStock =
      books.length === 0 || books.every((b) => b.circulating_available === 0)
        ? 1
        : 0;
    try {
      db.prepare(
        `INSERT INTO search_logs (id, user_id, query, source, matched_count, zero_stock_hit, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        filter.userId || null,
        rawQuery,
        filter.logSource,
        books.length,
        zeroStock,
        new Date().toISOString()
      );
    } catch {
      // Ignore
    }
  }

  return books;
}

export function getBookById(bookId: string): Book | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM books WHERE id = ?`).get(bookId) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return hydrateBooks([row], db)[0] || null;
}

export function getCategories(): string[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT DISTINCT category FROM books`)
    .all() as { category: string }[];
  return rows.map((r) => r.category);
}

export function createReservation(params: {
  userId: string;
  bookId: string;
  campus?: string;
  note?: string;
}): { ok: boolean; reservation?: Reservation; error?: string } {
  const db = getDb();
  const user = getUserById(params.userId);
  if (!user) {
    return { ok: false, error: "Không tìm thấy tài khoản độc giả." };
  }

  const activeCountRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM reservations WHERE user_id = ? AND status = 'PENDING_PICKUP'`
    )
    .get(params.userId) as { cnt: number };
  if (activeCountRow.cnt >= 3) {
    return {
      ok: false,
      error:
        "Bạn đã đạt giới hạn giữ tối đa 3 cuốn sách cùng lúc. Vui lòng nhận sách tại quầy hoặc hủy bớt phiếu giữ cũ.",
    };
  }

  const existingSameBook = db
    .prepare(
      `SELECT reservation_code FROM reservations WHERE user_id = ? AND book_id = ? AND status = 'PENDING_PICKUP'`
    )
    .get(params.userId, params.bookId) as
    | { reservation_code: string }
    | undefined;
  if (existingSameBook) {
    return {
      ok: false,
      error: `Bạn đã có phiếu giữ cuốn sách này đang hiệu lực (Mã: ${existingSameBook.reservation_code}).`,
    };
  }

  const copyQuery =
    params.campus && params.campus !== "ALL"
      ? `SELECT * FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE' AND copy_type = 'CIRCULATING' AND campus = ? LIMIT 1`
      : `SELECT * FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE' AND copy_type = 'CIRCULATING' LIMIT 1`;

  const targetCopy = (
    params.campus && params.campus !== "ALL"
      ? db.prepare(copyQuery).get(params.bookId, params.campus)
      : db.prepare(copyQuery).get(params.bookId)
  ) as BookCopy | undefined;

  if (!targetCopy) {
    return {
      ok: false,
      error:
        "Hiện không còn bản sao cho mượn về nhà sẵn sàng ở chi nhánh này. Bạn có thể bấm 'Đặt chờ' (Waitlist) để được ưu tiên khi có người trả!",
    };
  }

  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 3600 * 1000);
  const reservationCode = `RSV-${Math.floor(100000 + Math.random() * 900000)}`;
  const qrToken = `LMQR:${reservationCode}:${user.student_code}`;
  const resId = `rsv-${crypto.randomUUID().slice(0, 8)}`;

  db.exec("BEGIN TRANSACTION");
  try {
    const upd = db
      .prepare(
        `UPDATE book_copies SET status = 'RESERVED' WHERE id = ? AND status = 'AVAILABLE'`
      )
      .run(targetCopy.id);
    if (upd.changes === 0) {
      db.exec("ROLLBACK");
      return {
        ok: false,
        error: "Bản sao vừa được độc giả khác đặt giữ. Vui lòng thử lại!",
      };
    }

    db.prepare(
      `INSERT INTO reservations (id, reservation_code, user_id, book_id, copy_id, qr_token, pickup_campus, shelf_id, reserved_at, expires_at, status, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PICKUP', ?)`
    ).run(
      resId,
      reservationCode,
      params.userId,
      params.bookId,
      targetCopy.id,
      qrToken,
      targetCopy.campus,
      targetCopy.shelf_id,
      now.toISOString(),
      expires.toISOString(),
      params.note || null
    );
    db.prepare(
      `UPDATE books SET borrow_count = borrow_count + 1 WHERE id = ?`
    ).run(params.bookId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    return {
      ok: false,
      error: `Lỗi hệ thống khi tạo phiếu giữ: ${String(err)}`,
    };
  }

  const fullReservation = getReservationById(resId);
  return { ok: true, reservation: fullReservation! };
}

export function getReservationById(resId: string): Reservation | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT r.*, u.full_name as user_name, u.student_code,
              b.title as book_title, b.author as book_author, b.cover_url, b.cover_gradient, b.cover_emoji,
              c.barcode, s.floor, s.shelf_code
       FROM reservations r
       JOIN users u ON u.id = r.user_id
       JOIN books b ON b.id = r.book_id
       JOIN book_copies c ON c.id = r.copy_id
       JOIN shelves s ON s.id = r.shelf_id
       WHERE r.id = ?`
    )
    .get(resId) as Record<string, unknown> | undefined;

  if (!row) return null;
  return {
    ...(row as unknown as Reservation),
    shelf_label: `Tầng ${row.floor} • ${row.shelf_code}`,
  };
}

export function cancelReservation(
  reservationId: string,
  userId?: string
): { ok: boolean; error?: string } {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM reservations WHERE id = ?`)
    .get(reservationId) as Reservation | undefined;
  if (!row) return { ok: false, error: "Không tìm thấy phiếu giữ sách." };
  if (userId && row.user_id !== userId) {
    return { ok: false, error: "Bạn không có quyền hủy phiếu giữ sách này." };
  }
  if (row.status !== "PENDING_PICKUP") {
    return {
      ok: false,
      error: "Phiếu giữ sách không còn ở trạng thái chờ nhận.",
    };
  }

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(`UPDATE reservations SET status = 'CANCELLED' WHERE id = ?`).run(
      reservationId
    );
    db.prepare(`UPDATE book_copies SET status = 'AVAILABLE' WHERE id = ?`).run(
      row.copy_id
    );
    db.exec("COMMIT");
    return { ok: true };
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: String(e) };
  }
}

export function fulfillReservationByCode(codeOrQr: string): {
  ok: boolean;
  borrowRecord?: BorrowRecord;
  error?: string;
} {
  const db = getDb();
  const clean = codeOrQr.trim();
  const extractedCode = clean.startsWith("LMQR:")
    ? clean.split(":")[1] || clean
    : clean;

  const res = db
    .prepare(
      `SELECT * FROM reservations
       WHERE (reservation_code = ? OR qr_token = ? OR id = ?)
       AND status = 'PENDING_PICKUP'`
    )
    .get(extractedCode, clean, clean) as Reservation | undefined;

  if (!res) {
    return {
      ok: false,
      error:
        "Không tìm thấy phiếu giữ sách hợp lệ đang chờ nhận với mã QR / Mã phiếu này.",
    };
  }

  const now = new Date();
  const dueDate = new Date(now.getTime() + 14 * 86400 * 1000).toISOString();
  const borrowId = `brw-${crypto.randomUUID().slice(0, 8)}`;

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(`UPDATE reservations SET status = 'FULFILLED' WHERE id = ?`).run(
      res.id
    );
    db.prepare(
      `UPDATE book_copies SET status = 'BORROWED', due_date = ? WHERE id = ?`
    ).run(dueDate, res.copy_id);
    db.prepare(
      `INSERT INTO borrow_records (id, user_id, book_id, copy_id, borrowed_at, due_date, returned_at, renewal_count, status)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 0, 'BORROWED')`
    ).run(
      borrowId,
      res.user_id,
      res.book_id,
      res.copy_id,
      now.toISOString(),
      dueDate
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: String(e) };
  }

  const record = db
    .prepare(
      `SELECT br.*, u.full_name as user_name, u.student_code, b.title as book_title, b.author as book_author, b.cover_url, c.barcode
       FROM borrow_records br
       JOIN users u ON u.id = br.user_id
       JOIN books b ON b.id = br.book_id
       JOIN book_copies c ON c.id = br.copy_id
       WHERE br.id = ?`
    )
    .get(borrowId) as unknown as BorrowRecord;

  return { ok: true, borrowRecord: record };
}

export function returnBorrowedBook(borrowId: string): {
  ok: boolean;
  notifiedStudent?: string | null;
  error?: string;
} {
  const db = getDb();
  const br = db
    .prepare(
      `SELECT * FROM borrow_records WHERE id = ? AND status = 'BORROWED'`
    )
    .get(borrowId) as BorrowRecord | undefined;
  if (!br) {
    return { ok: false, error: "Không tìm thấy phiếu mượn đang hoạt động." };
  }

  const nowIso = new Date().toISOString();
  let notifiedStudent: string | null = null;

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(
      `UPDATE borrow_records SET status = 'RETURNED', returned_at = ? WHERE id = ?`
    ).run(nowIso, borrowId);
    db.prepare(
      `UPDATE book_copies SET status = 'AVAILABLE', due_date = NULL WHERE id = ?`
    ).run(br.copy_id);

    const nextWaiter = db
      .prepare(
        `SELECT w.id, u.full_name, u.student_code
         FROM waitlists w
         JOIN users u ON u.id = w.user_id
         WHERE w.book_id = ? AND w.status = 'WAITING'
         ORDER BY w.created_at ASC LIMIT 1`
      )
      .get(br.book_id) as
      | { id: string; full_name: string; student_code: string }
      | undefined;

    if (nextWaiter) {
      db.prepare(`UPDATE waitlists SET status = 'NOTIFIED' WHERE id = ?`).run(
        nextWaiter.id
      );
      notifiedStudent = `${nextWaiter.full_name} (${nextWaiter.student_code})`;
    }

    db.exec("COMMIT");
    return { ok: true, notifiedStudent };
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: String(e) };
  }
}

export function renewBorrowRecord(
  borrowId: string,
  userId: string
): { ok: boolean; newDueDate?: string; error?: string } {
  const db = getDb();
  const br = db
    .prepare(
      `SELECT * FROM borrow_records WHERE id = ? AND user_id = ? AND status = 'BORROWED'`
    )
    .get(borrowId, userId) as BorrowRecord | undefined;

  if (!br) return { ok: false, error: "Không tìm thấy bản ghi mượn sách." };
  if (br.renewal_count >= 2) {
    return {
      ok: false,
      error: "Bạn đã sử dụng hết tối đa 2 lần gia hạn online cho cuốn sách này.",
    };
  }

  const waiterCount = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM waitlists WHERE book_id = ? AND status = 'WAITING'`
    )
    .get(br.book_id) as { cnt: number };

  if (waiterCount.cnt > 0) {
    return {
      ok: false,
      error:
        "Cuốn sách này hiện có độc giả khác đang chờ (Waitlist) nên không thể gia hạn thêm.",
    };
  }

  const currentDue = new Date(br.due_date);
  const newDue = new Date(
    currentDue.getTime() + 7 * 86400 * 1000
  ).toISOString();

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(
      `UPDATE borrow_records SET due_date = ?, renewal_count = renewal_count + 1 WHERE id = ?`
    ).run(newDue, borrowId);
    db.prepare(`UPDATE book_copies SET due_date = ? WHERE id = ?`).run(
      newDue,
      br.copy_id
    );
    db.exec("COMMIT");
    return { ok: true, newDueDate: newDue };
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: String(e) };
  }
}

export function joinWaitlist(
  userId: string,
  bookId: string
): { ok: boolean; waitlist?: WaitlistEntry; error?: string } {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT * FROM waitlists WHERE user_id = ? AND book_id = ? AND status = 'WAITING'`
    )
    .get(userId, bookId) as WaitlistEntry | undefined;

  if (existing) {
    return {
      ok: false,
      error: "Bạn đã có tên trong danh sách chờ của cuốn sách này rồi!",
    };
  }

  const id = `wl-${crypto.randomUUID().slice(0, 8)}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO waitlists (id, user_id, book_id, created_at, status)
     VALUES (?, ?, ?, ?, 'WAITING')`
  ).run(id, userId, bookId, nowIso);

  const book = getBookById(bookId);
  const posRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM waitlists WHERE book_id = ? AND status = 'WAITING'`
    )
    .get(bookId) as { cnt: number };

  return {
    ok: true,
    waitlist: {
      id,
      user_id: userId,
      book_id: bookId,
      book_title: book?.title,
      book_author: book?.author,
      nearest_due_date: book?.nearest_due_date,
      position: posRow.cnt,
      created_at: nowIso,
      status: "WAITING",
    },
  };
}

export function toggleSavedBook(
  userId: string,
  bookId: string
): { saved: boolean } {
  const db = getDb();
  const existing = db
    .prepare(`SELECT id FROM saved_books WHERE user_id = ? AND book_id = ?`)
    .get(userId, bookId) as { id: string } | undefined;
  if (existing) {
    db.prepare(`DELETE FROM saved_books WHERE id = ?`).run(existing.id);
    return { saved: false };
  } else {
    db.prepare(
      `INSERT INTO saved_books (id, user_id, book_id, created_at) VALUES (?, ?, ?, ?)`
    ).run(crypto.randomUUID(), userId, bookId, new Date().toISOString());
    return { saved: true };
  }
}

export function getUserDashboard(userId: string) {
  const db = getDb();
  const reservations = db
    .prepare(
      `SELECT r.*, b.title as book_title, b.author as book_author, b.cover_url, b.cover_gradient, b.cover_emoji,
              c.barcode, s.floor, s.shelf_code
       FROM reservations r
       JOIN books b ON b.id = r.book_id
       JOIN book_copies c ON c.id = r.copy_id
       JOIN shelves s ON s.id = r.shelf_id
       WHERE r.user_id = ?
       ORDER BY CASE r.status WHEN 'PENDING_PICKUP' THEN 0 ELSE 1 END, r.reserved_at DESC`
    )
    .all(userId) as Record<string, unknown>[];

  const loansRaw = db
    .prepare(
      `SELECT br.*, b.title as book_title, b.author as book_author, b.category as book_category, b.pages as book_pages, b.cover_url, b.cover_gradient, b.cover_emoji, c.barcode
       FROM borrow_records br
       JOIN books b ON b.id = br.book_id
       JOIN book_copies c ON c.id = br.copy_id
       WHERE br.user_id = ?
       ORDER BY CASE br.status WHEN 'BORROWED' THEN 0 ELSE 1 END, br.borrowed_at DESC`
    )
    .all(userId) as Record<string, unknown>[];

  const loans = loansRaw as unknown as BorrowRecord[];

  const waitlists = db
    .prepare(
      `SELECT w.*, b.title as book_title, b.author as book_author
       FROM waitlists w
       JOIN books b ON b.id = w.book_id
       WHERE w.user_id = ? AND w.status IN ('WAITING', 'NOTIFIED')
       ORDER BY w.created_at DESC`
    )
    .all(userId) as unknown as WaitlistEntry[];

  const savedRows = db
    .prepare(
      `SELECT b.* FROM saved_books sb
       JOIN books b ON b.id = sb.book_id
       WHERE sb.user_id = ?
       ORDER BY sb.created_at DESC`
    )
    .all(userId) as Record<string, unknown>[];

  const savedBooks = hydrateBooks(savedRows, db);

  // Compute personal reading analytics
  const searchCountRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM search_logs WHERE user_id = ?`)
    .get(userId) as { cnt: number };

  const catCounts = new Map<string, number>();
  const addCat = (cat?: string) => {
    if (!cat) return;
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  };

  let estimatedPagesRead = 0;
  for (const lr of loansRaw) {
    addCat(String(lr.book_category || ""));
    estimatedPagesRead += Number(lr.book_pages || 280);
  }
  for (const r of reservations) {
    const b = getBookById(String(r.book_id));
    if (b) {
      addCat(b.category);
      if (r.status === "FULFILLED") estimatedPagesRead += Math.round(b.pages * 0.5);
    }
  }
  for (const sb of savedBooks) {
    addCat(sb.category);
  }

  const totalCatHits = Array.from(catCounts.values()).reduce((a, b) => a + b, 0);
  const categoryBreakdown = Array.from(catCounts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percent: totalCatHits > 0 ? Math.round((count / totalCatHits) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Build 6-month activity chart ending in current month
  const now = new Date();
  const monthlyMap = new Map<string, number>();
  const monthLabels: { key: string; label: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = `T${d.getMonth() + 1}`;
    monthLabels.push({ key, label });
    monthlyMap.set(key, 0);
  }

  const touchMonth = (iso?: string | null) => {
    if (!iso) return;
    const key = String(iso).slice(0, 7);
    if (monthlyMap.has(key)) {
      monthlyMap.set(key, (monthlyMap.get(key) || 0) + 1);
    }
  };
  for (const l of loans) touchMonth(l.borrowed_at);
  for (const r of reservations) touchMonth(String(r.reserved_at || ""));

  const monthlyActivity = monthLabels.map((m) => ({
    month: m.label,
    count: monthlyMap.get(m.key) || 0,
  }));

  const returnedLoans = loans.filter((l) => l.status === "RETURNED").length;
  const activeLoans = loans.filter((l) => l.status === "BORROWED").length;
  const overdueLoans = loans.filter(
    (l) => l.status === "BORROWED" && new Date(l.due_date) < now
  ).length;
  const onTimeRate =
    loans.length === 0
      ? 100
      : Math.max(
          0,
          Math.round(((loans.length - overdueLoans) / loans.length) * 100)
        );

  return {
    reservations: reservations.map((r) => ({
      ...(r as unknown as Reservation),
      shelf_label: `Tầng ${r.floor} • ${r.shelf_code}`,
    })),
    loans,
    waitlists: waitlists.map((w) => {
      const book = getBookById(w.book_id);
      return {
        ...w,
        nearest_due_date: book?.nearest_due_date || null,
      };
    }),
    savedBooks,
    stats: {
      totalLoans: loans.length,
      activeLoans,
      returnedLoans,
      totalReservations: reservations.length,
      activeReservations: reservations.filter(
        (r) => r.status === "PENDING_PICKUP"
      ).length,
      savedCount: savedBooks.length,
      estimatedPagesRead,
      onTimeRate,
      searchCount: Number(searchCountRow?.cnt || 0),
      categoryBreakdown,
      monthlyActivity,
      favoriteGenre: categoryBreakdown[0]?.category || "Đang khám phá",
    },
  };
}

export function getAdminDashboard() {
  const db = getDb();

  const stats = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM books) as total_titles,
        (SELECT COUNT(*) FROM book_copies) as total_copies,
        (SELECT COUNT(*) FROM book_copies WHERE status = 'AVAILABLE') as available_copies,
        (SELECT COUNT(*) FROM reservations WHERE status = 'PENDING_PICKUP') as pending_reservations,
        (SELECT COUNT(*) FROM borrow_records WHERE status = 'BORROWED') as active_loans,
        (SELECT COUNT(*) FROM waitlists WHERE status = 'WAITING') as active_waitlists`
    )
    .get() as Record<string, number>;

  const pendingReservations = db
    .prepare(
      `SELECT r.*, u.full_name as user_name, u.student_code,
              b.title as book_title, b.author as book_author, b.cover_url, b.cover_gradient, b.cover_emoji,
              c.barcode, s.floor, s.shelf_code
       FROM reservations r
       JOIN users u ON u.id = r.user_id
       JOIN books b ON b.id = r.book_id
       JOIN book_copies c ON c.id = r.copy_id
       JOIN shelves s ON s.id = r.shelf_id
       ORDER BY CASE r.status WHEN 'PENDING_PICKUP' THEN 0 ELSE 1 END, r.reserved_at DESC
       LIMIT 25`
    )
    .all() as Record<string, unknown>[];

  const activeLoans = db
    .prepare(
      `SELECT br.*, u.full_name as user_name, u.student_code,
              b.title as book_title, b.author as book_author, b.cover_url, c.barcode
       FROM borrow_records br
       JOIN users u ON u.id = br.user_id
       JOIN books b ON b.id = br.book_id
       JOIN book_copies c ON c.id = br.copy_id
       WHERE br.status = 'BORROWED'
       ORDER BY br.due_date ASC`
    )
    .all() as unknown as BorrowRecord[];

  const allBooks = searchBooks({});
  const lowStockBooks = allBooks.filter((b) => b.circulating_available === 0);

  const NOISE_UNMET_TERMS = new Set([
    "top",
    "sach",
    "book",
    "books",
    "all",
    "het",
    "moi",
  ]);

  const rawUnmetQueries = db
    .prepare(
      `SELECT query, source, COUNT(*) as search_count, MAX(matched_count) as matched_count, MAX(created_at) as latest_at
       FROM search_logs
       WHERE zero_stock_hit = 1
       GROUP BY LOWER(query)
       ORDER BY latest_at DESC, search_count DESC
       LIMIT 30`
    )
    .all() as {
    query: string;
    source: string;
    search_count: number;
    matched_count: number;
    latest_at: string;
  }[];

  const unmetQueries = rawUnmetQueries
    .filter((q) => !NOISE_UNMET_TERMS.has(normalizeText(q.query)))
    .map((q) => {
      const qNorm = normalizeText(q.query);

      // 1. Nếu log ghi nhận trước đây đã khớp sách trong kho (matched_count > 0)
      if (q.matched_count > 0) {
        const matched = searchBooks({ query: q.query, logSource: "NONE" })[0];
        if (matched) {
          // Sách hiện tại đã có bản rảnh trên kệ -> nhu cầu đã được đáp ứng
          if (matched.circulating_available > 0) {
            return null;
          }
          return {
            ...q,
            matched_book_id: matched.id,
            matched_book_title: matched.title,
            total_copies: matched.total_copies,
            circulating_available: matched.circulating_available,
          };
        }
      }

      // 2. Nếu log ghi nhận chưa có trong kho, kiểm tra xem Admin đã mới nhập sách có nhan đề khớp chưa
      const newlyImported = allBooks.find((b) => {
        const titleNorm = normalizeText(b.title);
        if (titleNorm.length < 4 || qNorm.length < 4) return false;
        return titleNorm.includes(qNorm) || qNorm.includes(titleNorm);
      });

      if (newlyImported) {
        if (newlyImported.circulating_available > 0) {
          return null;
        }
        return {
          ...q,
          matched_count: 1,
          matched_book_id: newlyImported.id,
          matched_book_title: newlyImported.title,
          total_copies: newlyImported.total_copies,
          circulating_available: newlyImported.circulating_available,
        };
      }

      return {
        ...q,
        matched_count: 0,
        matched_book_id: null,
        matched_book_title: null,
        total_copies: 0,
        circulating_available: 0,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(0, 12);

  const topSearches = db
    .prepare(
      `SELECT query, COUNT(*) as search_count
       FROM search_logs
       GROUP BY LOWER(query)
       ORDER BY search_count DESC
       LIMIT 8`
    )
    .all() as { query: string; search_count: number }[];

  return {
    stats,
    pendingReservations: pendingReservations.map((r) => ({
      ...(r as unknown as Reservation),
      shelf_label: `Tầng ${r.floor} • ${r.shelf_code}`,
    })),
    activeLoans,
    aiInsights: {
      unmetQueries,
      topSearches,
      lowStockBooks,
    },
    aiObservability: getAiObservabilitySummary(),
  };
}

export function logAiTrace(input: {
  userId?: string;
  query: string;
  engine: string;
  modelUsed?: string;
  toolsCalled?: string[];
  ragSources?: string[];
  guardrailStatus: string;
  latencyMs: number;
  promptTokens?: number;
  outputTokens?: number;
}) {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO ai_traces (id, user_id, query, engine, model_used, tools_called, rag_sources, guardrail_status, latency_ms, prompt_tokens, output_tokens, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `tr-${crypto.randomUUID().slice(0, 8)}`,
      input.userId || null,
      input.query.slice(0, 300),
      input.engine,
      input.modelUsed || null,
      JSON.stringify(input.toolsCalled || []),
      JSON.stringify(input.ragSources || []),
      input.guardrailStatus,
      Math.max(0, Math.round(input.latencyMs)),
      Math.max(0, Math.round(input.promptTokens || 0)),
      Math.max(0, Math.round(input.outputTokens || 0)),
      new Date().toISOString()
    );
  } catch {
    // Non-blocking observability logging
  }
}

export function getAiObservabilitySummary() {
  const db = getDb();
  const agg = db
    .prepare(
      `SELECT
        COUNT(*) as total_requests,
        COALESCE(ROUND(AVG(latency_ms)), 0) as avg_latency_ms,
        COALESCE(SUM(prompt_tokens + output_tokens), 0) as total_tokens,
        SUM(CASE WHEN guardrail_status != 'PASS' THEN 1 ELSE 0 END) as guardrail_blocks,
        SUM(CASE WHEN engine = 'local-agent' THEN 1 ELSE 0 END) as fallback_count
       FROM ai_traces`
    )
    .get() as Record<string, number>;

  const recentTraces = db
    .prepare(
      `SELECT id, query, engine, model_used, tools_called, rag_sources, guardrail_status, latency_ms, prompt_tokens, output_tokens, created_at
       FROM ai_traces
       ORDER BY created_at DESC
       LIMIT 10`
    )
    .all() as {
    id: string;
    query: string;
    engine: string;
    model_used: string | null;
    tools_called: string;
    rag_sources: string;
    guardrail_status: string;
    latency_ms: number;
    prompt_tokens: number;
    output_tokens: number;
    created_at: string;
  }[];

  return {
    totalRequests: Number(agg?.total_requests || 0),
    avgLatencyMs: Number(agg?.avg_latency_ms || 0),
    totalTokens: Number(agg?.total_tokens || 0),
    guardrailBlocks: Number(agg?.guardrail_blocks || 0),
    fallbackCount: Number(agg?.fallback_count || 0),
    recentTraces: recentTraces.map((t) => ({
      ...t,
      tools_called: JSON.parse(t.tools_called || "[]") as string[],
      rag_sources: JSON.parse(t.rag_sources || "[]") as string[],
    })),
  };
}

export function addBookAndCopy(input: {
  title: string;
  author: string;
  isbn?: string;
  category: string;
  course_codes?: string;
  cover_url?: string | null;
  publish_year?: number;
  pages?: number;
  shelf_id?: string;
  copies_count?: number;
  summary?: string;
}): { ok: boolean; book?: Book; error?: string } {
  const db = getDb();

  // Auto-select matching shelf if shelf_id omitted
  let shelf = input.shelf_id
    ? (db
        .prepare(`SELECT * FROM shelves WHERE id = ?`)
        .get(input.shelf_id) as Shelf | undefined)
    : undefined;

  if (!shelf) {
    shelf = (db
      .prepare(
        `SELECT * FROM shelves WHERE category_hint LIKE ? LIMIT 1`
      )
      .get(`%${input.category.split(" ")[0]}%`) ||
      db.prepare(`SELECT * FROM shelves LIMIT 1`).get()) as Shelf | undefined;
  }

  if (!shelf) {
    return { ok: false, error: "Kệ sách không hợp lệ." };
  }

  const bookId = `bk-${crypto.randomUUID().slice(0, 6)}`;
  const count = Math.max(1, Math.min(10, Number(input.copies_count || 2)));
  const uniqueIsbn = `${(input.isbn || "978").trim()}-${Math.floor(
    100 + Math.random() * 900
  )}`;

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(
      `INSERT INTO books (id, isbn, title, author, publisher, publish_year, language, pages, category, course_codes, cover_url, cover_gradient, cover_emoji, rating, difficulty, summary, table_of_contents, keywords)
       VALUES (?, ?, ?, ?, 'Open Library / Google Books', ?, 'Đa ngôn ngữ', ?, ?, ?, ?, 'from-slate-700 to-slate-900', '📖', 4.8, 'Đại chúng', ?, ?, ?)`
    ).run(
      bookId,
      uniqueIsbn,
      input.title.trim(),
      input.author.trim(),
      Number(input.publish_year || 2024),
      Number(input.pages || 300),
      input.category,
      (input.course_codes || "OPEN-LIB").trim(),
      input.cover_url || null,
      (input.summary || "").trim() ||
        "Ấn phẩm mới được đồng bộ từ kho lưu trữ sách quốc tế.",
      JSON.stringify([
        "Phần I: Mở đầu & Bối cảnh tác phẩm",
        "Phần II: Nội dung trọng tâm",
        "Phần III: Tổng kết & Giá trị cốt lõi",
      ]),
      `${input.title} ${input.author} ${input.category}`
    );

    const insCopy = db.prepare(
      `INSERT INTO book_copies (id, book_id, barcode, campus, shelf_id, copy_type, condition, status, due_date)
       VALUES (?, ?, ?, ?, ?, 'CIRCULATING', 'Mới 100%', 'AVAILABLE', NULL)`
    );
    for (let i = 1; i <= count; i++) {
      insCopy.run(
        `cp-${crypto.randomUUID().slice(0, 6)}`,
        bookId,
        `LM-IMP-${Math.floor(1000 + Math.random() * 9000)}-${i}`,
        shelf.campus,
        shelf.id
      );
    }

    db.exec("COMMIT");
    return { ok: true, book: getBookById(bookId)! };
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: `Không thể thêm sách: ${String(e)}` };
  }
}

export function updateBookDetails(
  bookId: string,
  input: {
    title?: string;
    author?: string;
    isbn?: string;
    publisher?: string;
    publish_year?: number;
    pages?: number;
    category?: string;
    course_codes?: string;
    cover_url?: string | null;
    summary?: string;
    shelf_id?: string;
    add_copies?: number;
    target_total_copies?: number;
  }
): { ok: boolean; book?: Book; error?: string } {
  const db = getDb();
  const existing = getBookById(bookId);
  if (!existing) {
    return { ok: false, error: "Không tìm thấy đầu sách cần chỉnh sửa." };
  }

  const nextTitle = (input.title ?? existing.title).trim();
  const nextAuthor = (input.author ?? existing.author).trim();
  const nextIsbn = (input.isbn ?? existing.isbn).trim();
  const nextPublisher = (input.publisher ?? existing.publisher).trim();
  const nextYear = Number(input.publish_year ?? existing.publish_year);
  const nextPages = Number(input.pages ?? existing.pages);
  const nextCategory = input.category ?? existing.category;
  const nextCode = (input.course_codes ?? existing.course_codes).trim();
  const nextCover =
    input.cover_url !== undefined ? input.cover_url || null : existing.cover_url || null;
  const nextSummary = (input.summary ?? existing.summary).trim();

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(
      `UPDATE books
       SET title = ?, author = ?, isbn = ?, publisher = ?, publish_year = ?, pages = ?,
           category = ?, course_codes = ?, cover_url = ?, summary = ?, keywords = ?
       WHERE id = ?`
    ).run(
      nextTitle,
      nextAuthor,
      nextIsbn,
      nextPublisher,
      nextYear,
      nextPages,
      nextCategory,
      nextCode,
      nextCover,
      nextSummary,
      `${nextTitle} ${nextAuthor} ${nextCategory} ${nextCode}`,
      bookId
    );

    const targetShelfId = input.shelf_id || existing.primary_shelf_id || "F1-A1";
    const shelf = db
      .prepare(`SELECT * FROM shelves WHERE id = ?`)
      .get(targetShelfId) as Shelf | undefined;

    if (shelf) {
      if (input.shelf_id) {
        db.prepare(
          `UPDATE book_copies SET shelf_id = ?, campus = ? WHERE book_id = ?`
        ).run(shelf.id, shelf.campus, bookId);
      }

      let extra = Number(input.add_copies || 0);
      if (input.target_total_copies !== undefined) {
        const desired = Math.max(1, Math.min(30, Number(input.target_total_copies)));
        const currentTotal = existing.total_copies;
        if (desired > currentTotal) {
          extra = desired - currentTotal;
        } else if (desired < currentTotal) {
          const toRemove = currentTotal - desired;
          const removable = db
            .prepare(
              `SELECT id FROM book_copies WHERE book_id = ? AND status = 'AVAILABLE' LIMIT ?`
            )
            .all(bookId, toRemove) as { id: string }[];
          const delStmt = db.prepare(`DELETE FROM book_copies WHERE id = ?`);
          for (const cp of removable) {
            delStmt.run(cp.id);
          }
        }
      }

      if (extra > 0) {
        const insCopy = db.prepare(
          `INSERT INTO book_copies (id, book_id, barcode, campus, shelf_id, copy_type, condition, status, due_date)
           VALUES (?, ?, ?, ?, ?, 'CIRCULATING', 'Mới 100%', 'AVAILABLE', NULL)`
        );
        for (let i = 0; i < Math.min(10, extra); i++) {
          insCopy.run(
            `cp-${crypto.randomUUID().slice(0, 6)}`,
            bookId,
            `LM-ADD-${Math.floor(1000 + Math.random() * 9000)}`,
            shelf.campus,
            shelf.id
          );
        }
      }
    }

    db.exec("COMMIT");
    return { ok: true, book: getBookById(bookId)! };
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: `Lỗi cập nhật sách: ${String(e)}` };
  }
}

export function deleteBookById(bookId: string): {
  ok: boolean;
  error?: string;
} {
  const db = getDb();
  const existing = db
    .prepare(`SELECT id FROM books WHERE id = ?`)
    .get(bookId) as { id: string } | undefined;
  if (!existing) {
    return { ok: false, error: "Sách không tồn tại trong kho." };
  }

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare(`DELETE FROM reservations WHERE book_id = ?`).run(bookId);
    db.prepare(`DELETE FROM borrow_records WHERE book_id = ?`).run(bookId);
    db.prepare(`DELETE FROM waitlists WHERE book_id = ?`).run(bookId);
    db.prepare(`DELETE FROM saved_books WHERE book_id = ?`).run(bookId);
    db.prepare(`DELETE FROM book_copies WHERE book_id = ?`).run(bookId);
    db.prepare(`DELETE FROM books WHERE id = ?`).run(bookId);
    db.exec("COMMIT");
    return { ok: true };
  } catch (e) {
    db.exec("ROLLBACK");
    return { ok: false, error: `Không thể xóa sách: ${String(e)}` };
  }
}

export function authenticateUser(params: {
  identifier: string;
  password: string;
  expectedRole?: "STUDENT" | "LIBRARIAN";
}): { ok: boolean; user?: User; error?: string } {
  const db = getDb();
  const ident = params.identifier.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT id, student_code, full_name, email, major, role, avatar_color, password
       FROM users
       WHERE LOWER(email) = ? OR LOWER(student_code) = ?`
    )
    .get(ident, ident) as (User & { password?: string }) | undefined;

  if (!row) {
    return {
      ok: false,
      error: "Không tìm thấy tài khoản với Email hoặc Mã thẻ này.",
    };
  }

  if (!verifyPassword(params.password, row.password || "")) {
    return { ok: false, error: "Mật khẩu không chính xác." };
  }

  if (params.expectedRole && row.role !== params.expectedRole) {
    return {
      ok: false,
      error:
        params.expectedRole === "LIBRARIAN"
          ? "Tài khoản này không có quyền Quản trị viên."
          : "Đây là tài khoản Quản trị viên, vui lòng chuyển sang tab Quản trị viên.",
    };
  }

  const { password: _pw, ...safeUser } = row;
  void _pw;
  return { ok: true, user: safeUser };
}

export function registerReaderAccount(params: {
  fullName: string;
  email: string;
  password: string;
}): { ok: boolean; user?: User; error?: string } {
  const db = getDb();
  const emailClean = params.email.trim().toLowerCase();
  const nameClean = params.fullName.trim();

  if (!nameClean || !emailClean || params.password.length < 4) {
    return {
      ok: false,
      error: "Vui lòng nhập đầy đủ họ tên, email và mật khẩu (tối thiểu 4 ký tự).",
    };
  }

  const existing = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(emailClean);
  if (existing) {
    return { ok: false, error: "Email này đã được đăng ký tài khoản." };
  }

  const id = `u-${crypto.randomUUID().slice(0, 8)}`;
  const readerCode = `DG-${Math.floor(202610 + Math.random() * 8999)}`;

  db.prepare(
    `INSERT INTO users (id, student_code, full_name, email, major, role, avatar_color, password)
     VALUES (?, ?, ?, ?, 'Thẻ Bạn đọc Thư viện Mở', 'STUDENT', 'from-sky-700 to-sky-900', ?)`
  ).run(id, readerCode, nameClean, emailClean, hashPassword(params.password));

  return { ok: true, user: getUserById(id)! };
}
