import { NextRequest, NextResponse } from "next/server";
import { translateBookSummaryToVietnamese } from "@/lib/ai-engine";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const customApiKey = req.headers.get("x-gemini-api-key") || undefined;

    const res = await translateBookSummaryToVietnamese({
      title: String(body.title || ""),
      author: String(body.author || ""),
      category: String(body.category || ""),
      summary: body.summary ? String(body.summary) : "",
      force: true,
      customApiKey,
    });

    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: `Lỗi dịch mô tả AI: ${String(err)}` },
      { status: 500 }
    );
  }
}
