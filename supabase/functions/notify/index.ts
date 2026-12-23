import { createClient } from "npm:@supabase/supabase-js@2";
import { Keys, makeKeys, request, Sub } from "./push.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"))[0] as string;
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = {
  "Access-Control-Allow-Origin": "https://nobleotter123-hash.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function keys(): Promise<Keys> {
  const read = async () => {
    const r = await db.from("server_state").select("value").eq("key", "vapid").maybeSingle();
    if (r.error) throw r.error;
    return r.data?.value as Keys | undefined;
  };
  const found = await read();
  if (found) return found;
  const w = await db.from("server_state").upsert({ key: "vapid", value: makeKeys() }, { onConflict: "key", ignoreDuplicates: true });
  if (w.error) throw w.error;
  return (await read())!;
}

async function send(subs: Sub[], payload: unknown) {
  const k = await keys();
  const results = await Promise.all(subs.map(async (s) => {
    try {
      const q = request(s, payload, k);
      const r = await fetch(q.endpoint, { method: q.method, headers: q.headers as Record<string, string>, body: q.body, redirect: "error" });
      await r.body?.cancel();
      if (r.status === 404 || r.status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      if (!r.ok) console.error("push rejected", r.status);
      return r.ok;
    } catch (e) {
      console.error("push failed", (e as Error).message);
      return false;
    }
  }));
  return results.filter(Boolean).length;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply({ error: "sign in" }, 401);
    const { data: me } = await db.from("members").select("user_id,name").eq("user_id", user.id).maybeSingle();
    if (!me) return reply({ error: "not approved" }, 403);
    const { action, id } = await req.json().catch(() => ({}));

    if (action === "key") return reply({ key: (await keys()).publicKey });
    if (action === "test") {
      const { data } = await db.from("push_subscriptions").select("*").eq("user_id", me.user_id);
      return reply({ sent: await send(data || [], { title: "Date", body: "Notifications are on.", tag: "test" }) });
    }
    if ((action !== "added" && action !== "planned") || typeof id !== "string") return reply({ error: "action" }, 400);

    const { data: d } = await db.from("dates").select("*").eq("id", id).maybeSingle();
    if (!d) return reply({ error: "not found" }, 404);
    let body: string;
    if (action === "planned") {
      if (!d.planned_on) return reply({ sent: 0 });
      const day = new Date(d.planned_on + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
      body = `${me.name} planned ${d.title} for ${day}`;
    } else {
      if (d.added_by !== me.user_id || Date.now() - Date.parse(d.created_at) > 10 * 60e3) return reply({ sent: 0 });
      body = `${me.name} added ${d.status === "want" ? "a date idea" : "a date you went on"}: ${d.title}`;
      if (d.status === "done") {
        // Adding a batch of old dates sends one alert, not one per date.
        const key = "last_done:" + me.user_id;
        const { data: last } = await db.from("server_state").select("updated_at").eq("key", key).maybeSingle();
        if (last && Date.now() - Date.parse(last.updated_at) < 30 * 60e3) return reply({ sent: 0 });
        await db.from("server_state").upsert({ key, value: {}, updated_at: new Date().toISOString() });
      }
    }
    const { data: subs } = await db.from("push_subscriptions").select("*").neq("user_id", me.user_id);
    return reply({ sent: await send(subs || [], { title: "Date", body, tag: action + id, id }) });
  } catch (e) {
    console.error((e as Error).message);
    return reply({ error: "server" }, 500);
  }
});
