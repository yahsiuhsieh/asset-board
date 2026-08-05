import type { NextRequest } from "next/server";

import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");

  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const supabase = createServerSupabaseClient();
  const checkedAt = new Date();
  const dayIndex = Math.floor(checkedAt.getTime() / 86_400_000);
  const firstSlot = (dayIndex % 5) * 10 + 1;
  const slots = Array.from({ length: 10 }, (_, index) => firstSlot + index);

  for (const slot of slots) {
    const { error } = await supabase.from("supabase_keepalive_events").upsert(
      {
        slot,
        checked_at: checkedAt.toISOString()
      },
      { onConflict: "slot" }
    );

    if (error) {
      return Response.json({ ok: false, slot, error: error.message }, { status: 500 });
    }
  }

  return Response.json({
    ok: true,
    writeCount: slots.length,
    slots,
    checkedAt: checkedAt.toISOString()
  });
}
