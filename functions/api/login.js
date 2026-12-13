import { sha256, passwordHashes, cookieFor, json } from "../../lib/shared.js";

export async function onRequestPost({ request, env }) {
  let pw = "";
  try {
    pw = String((await request.json()).password || "");
  } catch {}
  const h = await sha256(pw.normalize("NFC").trim());
  if (!passwordHashes(env).includes(h)) return json({ error: "암호가 올바르지 않습니다." }, 403);
  const token = await cookieFor(env, h);
  return json({ ok: true }, 200, {
    "Set-Cookie": `auth=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`,
  });
}
