import { readFile, stat } from "node:fs/promises";
import { sceneFileBase } from "@/lib/portfolio-scenes";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ location: string }> }) {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404 });
  const base = sceneFileBase((await params).location);
  if (!base) return new Response(null, { status: 404 });
  try {
    const file = base + ".webp";
    const { size, mtimeMs } = await stat(file);
    const etag = `W/"${size}-${mtimeMs}"`;
    const headers = { "Cache-Control": "private, no-cache", ETag: etag, "Content-Type": "image/webp" };
    if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
    return new Response(new Uint8Array(await readFile(file)), { headers });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Response(null, { status: 404 });
    throw error;
  }
}
