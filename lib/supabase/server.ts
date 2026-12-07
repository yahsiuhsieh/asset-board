import { createClient } from "@supabase/supabase-js";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }

  if (!serviceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY.");
  }

  return { supabaseUrl, serviceRoleKey };
}

export function createServerSupabaseClient() {
  const { supabaseUrl, serviceRoleKey } = getSupabaseConfig();

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

export async function readAllRows<Row>(
  query: {
    range(from: number, to: number): PromiseLike<{
      data: Row[] | null;
      error: { message: string } | null;
      count: number | null;
    }>;
  },
  errorMessage: string
): Promise<Row[]> {
  const rows: Row[] = [];
  const pageSize = 1000;

  while (true) {
    const { data, error, count } = await query.range(rows.length, rows.length + pageSize - 1);
    if (error) {
      throw new Error(`${errorMessage}: ${error.message}`);
    }
    rows.push(...(data ?? []));
    if (count !== null && rows.length >= count) {
      return rows;
    }
    if (count === null || !data?.length) {
      throw new Error(`${errorMessage}: The database returned an incomplete result.`);
    }
  }
}
