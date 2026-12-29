import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { requestError } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Keep the geometry out of public/ and serve the pre-compressed asset only to workshop users.
export async function GET() {
  try {
    const user = await readSession(cookies().get(COOKIE_NAME)?.value);
    if (!user)
      return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
    if (user.role !== "ADMIN" && user.role !== "MECHANIC") {
      return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
    }
    const model = await readFile(
      join(process.cwd(), "assets/assembly/a3-8p.glb.gz"),
    );
    return new NextResponse(new Uint8Array(model), {
      headers: {
        "Content-Type": "model/gltf-binary",
        "Content-Encoding": "gzip",
        "Cache-Control": "private, no-store, no-transform",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return requestError(error);
  }
}
