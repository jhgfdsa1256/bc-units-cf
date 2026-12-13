import { isAuthed, json, kv } from "../../lib/shared.js";

// 최신 버전 데이터 파일(.tar.xz)을 그대로 전달 (브라우저에서 직접 gitlab 에 접근하면 CORS 로 막히기 때문).
// 메타데이터에서 확인한 주소만 전달하므로 임의 주소 프록시로 쓸 수 없다.
export async function onRequestGet({ request, env }) {
  if (!(await isAuthed(request, env))) return json({ error: "인증이 필요합니다." }, 401);
  const check = (await kv(env).get("check", "json")) || {};
  if (!check.url) return json({ error: "확인된 최신 버전이 없습니다." }, 404);
  const r = await fetch(check.url, { headers: { "User-Agent": "bc-units-viewer" } });
  if (!r.ok) return json({ error: `다운로드 실패 (${r.status})` }, 502);
  return new Response(r.body, {
    headers: {
      "Content-Type": "application/x-xz",
      "Cache-Control": "no-store",
      "X-Game-Version": check.latest,
      ...(r.headers.get("Content-Length") ? { "Content-Length": r.headers.get("Content-Length") } : {}),
    },
  });
}
