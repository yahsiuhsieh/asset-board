import { redirect } from "next/navigation";
import type { QueryParams } from "@/lib/query-params";

export default async function LegacyPerformancePage({ params, searchParams }: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<QueryParams>;
}) {
  const [{ assetId }, query] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const entry of [value].flat()) {
      if (entry !== undefined) search.append(key, entry);
    }
  }

  const path = `/real-estate/${encodeURIComponent(assetId)}`;
  redirect(search.size ? `${path}?${search}` : path);
}
