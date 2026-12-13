import { json } from "../../lib/shared.js";

export const onRequestPost = () =>
  json({ ok: true }, 200, { "Set-Cookie": "auth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
