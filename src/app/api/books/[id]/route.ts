import { NextRequest, NextResponse } from "next/server";
import { deleteBookById, getBookById, updateBookDetails } from "@/lib/db";
import { cacheRemoteCoverIfPossible } from "@/lib/cover-cache";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const book = getBookById(id);
  if (!book) {
    return NextResponse.json({ error: "Không tìm thấy sách" }, { status: 404 });
  }
  return NextResponse.json({ book });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json();
  if (body.cover_url && String(body.cover_url).startsWith("http")) {
    body.cover_url = await cacheRemoteCoverIfPossible(body.cover_url, id);
  }
  const res = updateBookDetails(id, body);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json({ book: res.book });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const { id } = await context.params;
  const res = deleteBookById(id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
