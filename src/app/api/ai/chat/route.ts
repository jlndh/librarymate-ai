import { NextRequest, NextResponse } from "next/server";
import { resolveGeminiApiKey, runLibraryMateChat } from "@/lib/ai-engine";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const customApiKey = req.headers.get("x-gemini-api-key") || undefined;
  const key = resolveGeminiApiKey(customApiKey);
  return NextResponse.json({
    configured: Boolean(key),
    defaultModel: "gemini-3.5-flash-lite",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const customApiKey = req.headers.get("x-gemini-api-key") || undefined;

    const result = await runLibraryMateChat({
      message: String(body.message || ""),
      history: Array.isArray(body.history) ? body.history : [],
      userId: String(body.userId || "u-sv-01"),
      contextBookId: body.contextBookId
        ? String(body.contextBookId)
        : undefined,
      customApiKey,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: `Lỗi xử lý AI: ${String(err)}` },
      { status: 500 }
    );
  }
}
