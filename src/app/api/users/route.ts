import { NextRequest, NextResponse } from "next/server";
import { getUserById, getUserDashboard, getUsers } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");

  const users = getUsers();
  if (userId) {
    const user = getUserById(userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const dashboard = getUserDashboard(userId);
    return NextResponse.json({ users, user, dashboard });
  }

  return NextResponse.json({ users });
}
