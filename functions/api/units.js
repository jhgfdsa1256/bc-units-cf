import { roleOf, isAuthed, json, kv, fetchLatest, CHECK_MS, UPDATING_MSG } from "../../lib/shared.js";

// KV 키
//   ver   : 저장된 목록의 게임 버전
//   units : 저장된 목록 (JSON 문자열)
//   aliases : 별명 {"캐릭터ID": ["별명", ...]}  (functions/api/aliases.js)
//   check : {"at": 마지막 확인 시각(ms), "latest": 최신 버전, "url": 다운로드 주소}

export async function onRequestGet({ request, env }) {
  const role = await roleOf(request, env);
  if (!role) return json({ error: "인증이 필요합니다." }, 401);
  let store;
  try { store = kv(env); } catch (e) { return json({ error: e.message }, 500); }

  let [ver, check] = await Promise.all([store.get("ver"), store.get("check", "json")]);
  check = check || { at: 0 };
  let error = null;

  // 요청이 들어왔을 때, 마지막 확인 후 10분이 지났으면 최신 버전인지 확인
  if (Date.now() - check.at >= CHECK_MS) {
    try {
      const { latest, url } = await fetchLatest();
      check = { at: Date.now(), latest, url };
      await store.put("check", JSON.stringify(check));
    } catch (e) {
      error = e.message;
    }
  }

  const base = { role, version: ver, checked_at: check.at, latest: check.latest || null, error };
  if (check.latest && check.latest !== ver) {
    // 최신 버전이 아님 → 브라우저가 새 데이터를 받아 목록을 만든 뒤 POST 로 올린다
    return json({ ...base, updating: true, message: UPDATING_MSG, units: [] });
  }
  const [units, aliases] = await Promise.all([store.get("units"), store.get("aliases")]);
  // 큰 목록은 다시 파싱하지 않고 문자열 그대로 붙여서 보낸다 (CPU 절약)
  return json(JSON.stringify({ ...base, updating: false, message: null }).slice(0, -1) +
    `,"aliases":${aliases || "{}"},"units":${units || "[]"}}`);
}

export async function onRequestPost({ request, env }) {
  if (!(await isAuthed(request, env))) return json({ error: "인증이 필요합니다." }, 401);
  const store = kv(env);
  const check = (await store.get("check", "json")) || {};
  let body;
  try { body = await request.json(); } catch { return json({ error: "잘못된 데이터" }, 400); }
  const { version, units } = body || {};
  if (!check.latest || version !== check.latest) return json({ error: "최신 버전과 맞지 않습니다." }, 409);
  if ((await store.get("ver")) === version) return json({ ok: true, already: true });

  // 형식 검사 후 필요한 필드만 저장
  if (!Array.isArray(units) || units.length < 100 || units.length > 5000) return json({ error: "목록 형식 오류" }, 400);
  const clean = [];
  for (const [i, u] of units.entries()) {
    if (!u || u.id !== i || !Array.isArray(u.forms) || u.forms.length !== 4) return json({ error: "목록 형식 오류" }, 400);
    clean.push({
      id: i,
      forms: u.forms.map((f) => String(f ?? "").slice(0, 80)),
      rarity: Number(u.rarity) | 0,
      rarity_name: String(u.rarity_name ?? "").slice(0, 30),
      max_base: Number(u.max_base) | 0,
      max_plus: Number(u.max_plus) | 0,
    });
  }
  await store.put("units", JSON.stringify(clean));
  await store.put("ver", version);
  return json({ ok: true });
}
