// 공통 함수 (Pages Functions 에서 import 해서 사용)

// 입장 암호는 평문 대신 SHA-256 해시로만 저장한다 ("aaa", "플라워리").
// 바꾸고 싶으면 Cloudflare 환경변수 PASSWORD_HASHES 에 쉼표로 구분한 해시를 넣으면 된다.
const DEFAULT_HASHES = [
  "9834876dcfb05cb167a5c24953eba58c4ac89b1adf57f28f2f9d09af107ee8f0",
  "f199d990129bf07c45a81dd142f67824904d477acaa28041485b460bdf240fcc",
];

export const METADATA_URL = "https://gitlab.com/fieryhenry/bcdata/-/raw/main/metadata.json";
export const CC = "kr";
export const CHECK_MS = 10 * 60 * 1000; // 10분
export const UPDATING_MSG = "최신버전을 감지하였습니다. 목록을 새로 불러옵니다.";

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function passwordHashes(env) {
  const custom = (env.PASSWORD_HASHES || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return custom.length ? custom : DEFAULT_HASHES;
}

// 쿠키 값 = sha256(비밀값 + 비밀번호 해시). 비밀값(AUTH_SECRET)은 Cloudflare 의 암호화된 변수로 넣는다.
export async function cookieFor(env, pwHash) {
  return sha256((env.AUTH_SECRET || "bc-units") + ":" + pwHash);
}

export async function isAuthed(request, env) {
  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)auth=([0-9a-f]{64})/);
  if (!m) return false;
  for (const h of passwordHashes(env)) if ((await cookieFor(env, h)) === m[1]) return true;
  return false;
}

export function json(obj, status = 200, headers = {}) {
  return new Response(typeof obj === "string" ? obj : JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

export function kv(env) {
  if (!env.UNITS_KV) throw new Error("KV 바인딩 UNITS_KV 가 없습니다. Pages 설정 → 바인딩에서 추가하세요.");
  return env.UNITS_KV;
}

const vkey = (v) => v.split(".").map(Number);
function newer(a, b) {
  const x = vkey(a), y = vkey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// 메타데이터를 받아 한국판 최신 버전과 파일 주소를 돌려준다.
export async function fetchLatest() {
  const r = await fetch(METADATA_URL, { cf: { cacheTtl: 0 }, headers: { "User-Agent": "bc-units-viewer" } });
  if (!r.ok) throw new Error(`메타데이터 요청 실패 (${r.status})`);
  const meta = await r.json();
  const versions = meta.versions?.[CC] || {};
  let latest = null;
  for (const v of Object.keys(versions)) if (!latest || newer(v, latest)) latest = v;
  if (!latest) throw new Error("한국판 버전 정보를 찾지 못했습니다.");
  return { latest, url: meta.base_url + versions[latest] };
}
