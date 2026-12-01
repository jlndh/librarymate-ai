import { NextRequest, NextResponse } from "next/server";
import { addBookAndCopy, getCategories, searchBooks } from "@/lib/db";
import { cacheRemoteCoverIfPossible } from "@/lib/cover-cache";
import { translateBookSummaryToVietnamese } from "@/lib/ai-engine";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q") || "";
  const category = searchParams.get("category") || "ALL";
  const campus = searchParams.get("campus") || "ALL";
  const shelfId = searchParams.get("shelfId") || undefined;
  const availableOnly = searchParams.get("availableOnly") === "true";
  const log = searchParams.get("log") === "true";
  const userId = searchParams.get("userId") || undefined;

  const books = searchBooks({
    query,
    category,
    campus,
    shelfId,
    availableOnly,
    logSource: log ? "SEARCH" : "NONE",
    userId,
  });

  const categories = getCategories();
  return NextResponse.json({ books, categories });
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const body = await req.json();
  const customApiKey = req.headers.get("x-gemini-api-key") || undefined;

  // Run local cover caching & AI Vietnamese summary translation in parallel!
  const [cachedCover, viSummaryResult] = await Promise.all([
    body.cover_url
      ? cacheRemoteCoverIfPossible(body.cover_url, "imp")
      : Promise.resolve(null),
    translateBookSummaryToVietnamese({
      title: String(body.title || ""),
      author: String(body.author || ""),
      category: String(body.category || ""),
      summary: body.summary ? String(body.summary) : "",
      customApiKey,
    }),
  ]);

  if (cachedCover) {
    body.cover_url = cachedCover;
  }
  body.summary = viSummaryResult.summary;

  const result = addBookAndCopy(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({
    book: result.book,
    aiTranslated: viSummaryResult.translated,
    modelUsed: viSummaryResult.modelUsed,
  });
}
