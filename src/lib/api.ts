import "server-only";

export function privateJson(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function apiError(status: number, error: string, field?: string) {
  return privateJson({ error, field }, status);
}

export async function readJsonBody(request: Request, origin: string, maxBytes: number) {
  if (request.headers.get("origin") !== origin) {
    return apiError(403, "Submit this request from Internal Portal.");
  }
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return apiError(415, "Expected a JSON request.");

  const tooLarge = () => apiError(413, "Request body is too large.");
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge();

  const reader = request.body?.getReader();
  if (!reader) return apiError(400, "Missing request body.");

  // Enforce the limit even when Content-Length is absent or inaccurate.
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        await reader.cancel();
        return tooLarge();
      }
      bytes.set(value, size);
      size += value.length;
    }
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    const data: unknown = JSON.parse(json);
    return { data };
  } catch {
    return apiError(400, "Invalid JSON request.");
  }
}
