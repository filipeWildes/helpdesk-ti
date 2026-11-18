import fs from "node:fs";
import { requireUser } from "@/lib/auth";
import { uploadFilePath, uploadMimeType } from "@/lib/uploads";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  await requireUser();
  const { name } = await params;
  const filePath = uploadFilePath(name);
  if (!filePath) return new Response("Arquivo não encontrado.", { status: 404 });

  const file = fs.readFileSync(filePath);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": uploadMimeType(name),
      "Content-Length": String(file.byteLength),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
