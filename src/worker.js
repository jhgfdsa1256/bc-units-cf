// Cloudflare Workers 용 진입점: /api/* 는 functions/api 의 코드로, 나머지는 public/ 정적 파일로 보낸다.
import * as login from "../functions/api/login.js";
import * as logout from "../functions/api/logout.js";
import * as units from "../functions/api/units.js";
import * as archive from "../functions/api/archive.js";
import * as aliases from "../functions/api/aliases.js";
import { json } from "../lib/shared.js";

const routes = {
  "/api/login": login,
  "/api/logout": logout,
  "/api/units": units,
  "/api/archive": archive,
  "/api/aliases": aliases,
};

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const mod = routes[pathname];
    if (mod) {
      const handler = request.method === "GET" ? mod.onRequestGet : request.method === "POST" ? mod.onRequestPost : null;
      if (!handler) return json({ error: "허용되지 않는 요청" }, 405);
      try {
        return await handler({ request, env, ctx });
      } catch (e) {
        return json({ error: String(e?.message || e) }, 500);
      }
    }
    if (pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
