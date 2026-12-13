import { sha256, accounts, cookieFor, json } from "../../lib/shared.js";

export async function onRequestPost({ request, env }) {
  let pw = "";
  try {
    pw = String((await request.json()).password || "");
  } catch {}
  const h = await sha256(pw.normalize("NFC").trim());
  const acc = accounts(env).find((a) => a.hash === h);
  if (!acc) return json({ error: "암호가 올바르지 않습니다." }, 403);
  const token = await cookieFor(env, acc);
  return json({ ok: true, role: acc.role }, 200, {
    "Set-Cookie": `auth=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`,
  });
}
