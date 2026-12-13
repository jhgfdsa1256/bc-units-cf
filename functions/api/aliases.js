import { roleOf, json, kv } from "../../lib/shared.js";

// KV 키
//   aliases        : {"캐릭터ID": ["별명", ...]}
//   alias_requests : [{rid, unit, alias, at}]  승인 대기 중인 요청
//
// 권한
//   일반(aaa)        : 별명 요청(request)
//   관리자(플라워리) : 승인(approve) · 반려(reject) · 바로 추가(add) · 삭제(delete)

const MAX_ALIAS_LEN = 30;
const MAX_PER_UNIT = 30;
const MAX_PENDING = 300;

const clean = (s) => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

async function read(store) {
  const [a, r] = await Promise.all([store.get("aliases", "json"), store.get("alias_requests", "json")]);
  return { aliases: a || {}, requests: r || [] };
}

const view = (d, role) => ({ role, aliases: d.aliases, requests: role === "admin" ? d.requests : [], pending: d.requests.length });

export async function onRequestGet({ request, env }) {
  const role = await roleOf(request, env);
  if (!role) return json({ error: "인증이 필요합니다." }, 401);
  return json(view(await read(kv(env)), role));
}

export async function onRequestPost({ request, env }) {
  const role = await roleOf(request, env);
  if (!role) return json({ error: "인증이 필요합니다." }, 401);
  const store = kv(env);
  let body;
  try { body = await request.json(); } catch { return json({ error: "잘못된 요청" }, 400); }
  const action = body?.action;
  const d = await read(store);

  if (["approve", "reject", "add", "delete"].includes(action) && role !== "admin")
    return json({ error: "관리자만 할 수 있습니다." }, 403);

  const has = (unit, alias) => (d.aliases[unit] || []).some((x) => x.toLowerCase() === alias.toLowerCase());
  const addAlias = (unit, alias) => {
    const list = d.aliases[unit] || (d.aliases[unit] = []);
    if (list.length >= MAX_PER_UNIT) throw new Error(`캐릭터 하나에 별명은 ${MAX_PER_UNIT}개까지입니다.`);
    if (!has(unit, alias)) list.push(alias);
  };
  const parse = () => {
    const unit = Number(body.unit);
    const alias = clean(body.alias);
    if (!Number.isInteger(unit) || unit < 0 || unit > 9999) throw new Error("캐릭터 ID가 올바르지 않습니다.");
    if (!alias || alias.length > MAX_ALIAS_LEN) throw new Error(`별명은 1~${MAX_ALIAS_LEN}자로 입력하세요.`);
    return { unit: String(unit), alias };
  };

  let changedAliases = false, changedRequests = false, message = "";
  try {
    if (action === "request") {
      const { unit, alias } = parse();
      if (has(unit, alias)) throw new Error("이미 등록된 별명입니다.");
      if (d.requests.some((r) => r.unit === unit && r.alias.toLowerCase() === alias.toLowerCase()))
        throw new Error("이미 요청된 별명입니다.");
      if (d.requests.length >= MAX_PENDING) throw new Error("대기 중인 요청이 너무 많습니다. 나중에 다시 시도하세요.");
      d.requests.push({ rid: crypto.randomUUID(), unit, alias, at: Date.now() });
      changedRequests = true;
      message = "별명을 요청했습니다. 관리자가 승인하면 표시됩니다.";
    } else if (action === "approve" || action === "reject") {
      const i = d.requests.findIndex((r) => r.rid === body.rid);
      if (i < 0) throw new Error("이미 처리된 요청입니다.");
      const [req] = d.requests.splice(i, 1);
      changedRequests = true;
      if (action === "approve") { addAlias(req.unit, req.alias); changedAliases = true; message = `'${req.alias}' 승인`; }
      else message = `'${req.alias}' 반려`;
    } else if (action === "add") {
      const { unit, alias } = parse();
      if (has(unit, alias)) throw new Error("이미 등록된 별명입니다.");
      addAlias(unit, alias);
      // 같은 내용의 대기 요청이 있으면 함께 정리
      const before = d.requests.length;
      d.requests = d.requests.filter((r) => !(r.unit === unit && r.alias.toLowerCase() === alias.toLowerCase()));
      changedRequests = before !== d.requests.length;
      changedAliases = true;
      message = `'${alias}' 추가`;
    } else if (action === "delete") {
      const { unit, alias } = parse();
      const list = d.aliases[unit] || [];
      const next = list.filter((x) => x !== alias);
      if (next.length === list.length) throw new Error("없는 별명입니다.");
      if (next.length) d.aliases[unit] = next; else delete d.aliases[unit];
      changedAliases = true;
      message = `'${alias}' 삭제`;
    } else {
      return json({ error: "알 수 없는 작업" }, 400);
    }
  } catch (e) {
    return json({ error: e.message, ...view(d, role) }, 400);
  }

  await Promise.all([
    changedAliases && store.put("aliases", JSON.stringify(d.aliases)),
    changedRequests && store.put("alias_requests", JSON.stringify(d.requests)),
  ]);
  return json({ ok: true, message, ...view(d, role) });
}
