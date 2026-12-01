import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { badgesFor } from "@/lib/badges";

export async function GET() {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  return NextResponse.json(await badgesFor(u.id), { headers: { "Cache-Control": "no-store" } });
}
