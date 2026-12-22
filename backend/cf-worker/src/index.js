import { handleGet, handlePost } from "./handlers.js";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS
    }
  });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse({ status: "ok", service: "info-islands-api" });
    }

    try {
      if (request.method === "GET") {
        const result = await handleGet(url, env.DB);
        return jsonResponse(result);
      }
      if (request.method === "POST") {
        const raw = await request.text();
        let req;
        try {
          req = JSON.parse(raw);
        } catch {
          return jsonResponse({ ok: false, status: "error", message: "無效的 JSON 請求", error: "無效的 JSON 請求" }, 400);
        }
        const result = await handlePost(req, env.DB);
        return jsonResponse(result);
      }
      return jsonResponse({ ok: false, status: "error", message: "不支援的 HTTP 方法" }, 405);
    } catch (err) {
      const msg = "伺服器錯誤:" + (err && err.message ? err.message : String(err));
      return jsonResponse({ ok: false, status: "error", message: msg, error: msg }, 500);
    }
  }
};
