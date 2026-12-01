import fs from "node:fs";
import path from "node:path";

const catalogPath = path.join(process.cwd(), "src", "lib", "real-books-catalog.json");
const coversDir = path.join(process.cwd(), "public", "covers");

if (!fs.existsSync(coversDir)) {
  fs.mkdirSync(coversDir, { recursive: true });
}

const books = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

async function downloadCover(book) {
  if (!book.cover_url || book.cover_url.startsWith("/covers/")) {
    return book;
  }

  // Use -M.jpg (Medium ~180x270px, ~25KB) instead of -L.jpg (Large ~500KB) for fast crisp rendering
  const targetUrl = book.cover_url.replace("-L.jpg", "-M.jpg");
  const localFile = path.join(coversDir, `${book.id}.jpg`);
  const publicPath = `/covers/${book.id}.jpg`;

  try {
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": "LibraryMateAI/1.0" },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });

    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      // Open Library returns a 43-byte 1x1 transparent GIF if cover doesn't exist
      if (buf.length > 800) {
        fs.writeFileSync(localFile, buf);
        book.cover_url = publicPath;
        return { ok: true, id: book.id, bytes: buf.length };
      } else {
        book.cover_url = null;
        return { ok: false, id: book.id, reason: "blank-placeholder" };
      }
    }
  } catch (e) {
    return { ok: false, id: book.id, reason: e.message };
  }
  return { ok: false, id: book.id, reason: "http-error" };
}

async function main() {
  let savedCount = 0;
  // Batch of 8 parallel downloads
  for (let i = 0; i < books.length; i += 8) {
    const batch = books.slice(i, i + 8);
    const results = await Promise.all(batch.map(downloadCover));
    savedCount += results.filter((r) => r.ok).length;
    console.log(`Processed ${Math.min(i + 8, books.length)}/${books.length} covers...`);
  }

  fs.writeFileSync(catalogPath, JSON.stringify(books, null, 2), "utf8");
  console.log(`Done! Cached ${savedCount}/${books.length} covers locally in public/covers/`);

  // Also update live running server SQLite DB via PUT /api/books/[id] if reachable
  let updatedLive = 0;
  for (const b of books) {
    try {
      const r = await fetch(`http://127.0.0.1:3000/api/books/${b.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cover_url: b.cover_url }),
      });
      if (r.ok) updatedLive++;
    } catch {
      // Server might not be running
    }
  }
  console.log(`Updated ${updatedLive} live SQLite rows on localhost:3000!`);
}

main();
