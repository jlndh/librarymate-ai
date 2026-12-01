import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import {
  cancelReservation,
  createReservation,
  fulfillReservationByCode,
} from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const action = body.action || "CREATE";

  if (action === "CREATE") {
    const res = createReservation({
      userId: body.userId,
      bookId: body.bookId,
      campus: body.campus,
      note: body.note,
    });
    if (!res.ok || !res.reservation) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    const qrDataUrl = await QRCode.toDataURL(res.reservation.qr_token, {
      width: 240,
      margin: 1,
      color: { dark: "#1E1B4B", light: "#FFFFFF" },
    });
    return NextResponse.json({
      reservation: res.reservation,
      qrDataUrl,
    });
  }

  if (action === "CANCEL") {
    const res = cancelReservation(body.reservationId, body.userId);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "FULFILL") {
    const denied = requireAdmin(req);
    if (denied) return denied;

    const res = fulfillReservationByCode(body.codeOrQr || "");
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, borrowRecord: res.borrowRecord });
  }

  if (action === "QR_IMAGE") {
    const qrDataUrl = await QRCode.toDataURL(String(body.qrToken || ""), {
      width: 240,
      margin: 1,
      color: { dark: "#1E1B4B", light: "#FFFFFF" },
    });
    return NextResponse.json({ qrDataUrl });
  }

  return NextResponse.json({ error: "Action không hợp lệ" }, { status: 400 });
}
