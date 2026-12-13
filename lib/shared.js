// 공통 함수 (Pages Functions 에서 import 해서 사용)

// 입장 암호는 평문 대신 SHA-256 해시로만 저장한다.
//   일반   : "aaa"      → 목록 보기, 별명 요청
//   관리자 : "플라워리" → 위 기능 + 별명 요청 승인/반려, 요청 없이 추가/삭제
// 바꾸려면 Cloudflare 비밀 변수 PASSWORD_HASHES(일반), ADMIN_HASHES(관리자)에 쉼표로 구분한 해시를 넣는다.
const DEFAULT_USER = ["9834876dcfb05cb167a5c24953eba58c4ac89b1adf57f28f2f9d09af107ee8f0"];
const DEFAULT_ADMIN = ["f199d990129bf07c45a81dd142f67824904d477acaa28041485b460bdf240fcc"];

export const METADATA_URL = "https://gitlab.com/fieryhenry/bcdata/-/raw/main/metadata.json";
export const CC = "kr";
export const CHECK_MS = 10 * 60 * 1000; // 10분
export const UPDATING_MSG = "최신버전을 감지하였습니다. 목록을 새로 불러옵니다.";

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const list = (v, d) => {
  const x = (v || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return x.length ? x : d;
};

// [{hash, role}] — 관리자 해시가 먼저 (같은 해시면 관리자 우선)
export function accounts(env) {
  return [
    ...list(env.ADMIN_HASHES, DEFAULT_ADMIN).map((hash) => ({ hash, role: "admin" })),
    ...list(env.PASSWORD_HASHES, DEFAULT_USER).map((hash) => ({ hash, role: "user" })),
  ];
}

// 쿠키 값 = sha256(비밀값 : 권한 : 비밀번호 해시). 비밀값(AUTH_SECRET)은 Cloudflare 의 암호화된 변수로 넣는다.
export async function cookieFor(env, acc) {
  return sha256((env.AUTH_SECRET || "bc-units") + ":" + acc.role + ":" + acc.hash);
}

// 로그인돼 있으면 "user" 또는 "admin", 아니면 null
export async function roleOf(request, env) {
  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)auth=([0-9a-f]{64})/);
  if (!m) return null;
  for (const acc of accounts(env)) if ((await cookieFor(env, acc)) === m[1]) return acc.role;
  return null;
}
export const isAuthed = async (request, env) => !!(await roleOf(request, env));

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
