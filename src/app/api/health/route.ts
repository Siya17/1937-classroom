import { database } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await database().collection("health").doc("probe").get();
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
