import fs from "node:fs";
import path from "node:path";

const COVERS_DIR = path.join(process.cwd(), "public", "covers");

export async function cacheRemoteCoverIfPossible(
  coverUrl: string | null | undefined,
  filePrefix: string
): Promise<string | null> {
  if (!coverUrl || !coverUrl.trim()) return null;
  const clean = coverUrl.trim();
  if (clean.startsWith("/api/covers/")) return clean;
  if (clean.startsWith("/covers/")) return `/api${clean}`;
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    return clean;
  }

  try {
    if (!fs.existsSync(COVERS_DIR)) {
      fs.mkdirSync(COVERS_DIR, { recursive: true });
    }
    const optimizedUrl = clean.replace("-L.jpg", "-M.jpg");
    const res = await fetch(optimizedUrl, {
      headers: { "User-Agent": "LibraryMateAI/1.0" },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (res.ok && (!contentType || contentType.startsWith("image/"))) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 800) {
        const ext = contentType.includes("png")
          ? "png"
          : contentType.includes("webp")
          ? "webp"
          : "jpg";
        const fileName = `${filePrefix}-${Date.now()}.${ext}`;
        fs.writeFileSync(path.join(COVERS_DIR, fileName), buf);
        return `/api/covers/${fileName}`;
      }
    }
  } catch {
    // Fallback to keeping external URL if download fails
  }

  return clean;
}
