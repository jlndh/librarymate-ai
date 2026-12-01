import { NextRequest, NextResponse } from "next/server";
import { getAdminDashboard } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const data = getAdminDashboard();
  return NextResponse.json(data);
}
