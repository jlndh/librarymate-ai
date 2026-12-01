import { NextRequest, NextResponse } from "next/server";
import { getShelves } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const floorParam = searchParams.get("floor");
  const floor = floorParam ? Number(floorParam) : undefined;
  const shelves = getShelves(floor);
  return NextResponse.json({ shelves });
}
