// The Hero Shift accounts (Cloudflare Worker + D1 database).
// Grown-ups sign in with their email and a 6-digit code (no passwords).
// A grown-up owns a family. Kids are added by a parent (nickname + picture + PIN,
// no kid email). Parents set daily time, bedtime, pause and which parts are allowed,
// like Google Family Link. Login codes are sent with Zoho ZeptoMail.
//
// What is stored: members' (grown-ups') email, first and last name, mailing address,
// optional phone, how they heard about us, letter/email choices, and when they signed in;
// family name; kids' nickname, picture, a scrambled PIN, their settings and minutes played
// per day. Sign-in history is kept for 180 days. Nothing else.
//
// Settings (Cloudflare → the worker → Settings → Variables and Secrets):
//   Secret  SESSION_SECRET   long random text (signs logins)
//   Secret  ZEPTO_TOKEN      ZeptoMail "Send Mail token" (starts with Zoho-enczapikey)
//   Text    MAIL_FROM        hello@theheroshift.com   (a verified ZeptoMail sender)
//   Text    OWNER_EMAILS     dad@example.com,harry@theheroshift.com  (always admins; comma between)
//   Binding DB               the D1 database "ths-accounts" (run schema.sql once)
const ALLOWED = ["https://theheroshift.com", "https://www.theheroshift.com"];
const DAY = 86400000;
const AREAS = ["game", "workstation", "rooms", "camp"];
const FEATURE_KEYS = ["games", "biscuit", "heroes", "join", "teen", "workstation", "shop", "parent", "events", "camp", "pitch", "community"];
async function features(env) { const r = await one(env, "SELECT v FROM settings WHERE k='features'"); try { return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } }
const DEFAULTS = { limit: 60, bedStart: "20:30", bedEnd: "07:00", paused: false, areas: { game: true, workstation: true, rooms: true, camp: true }, bonus: null };

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const okOrigin = ALLOWED.includes(origin) || (env.DEV === "1" && /^http:\/\/localhost(:\d+)?$/.test(origin));
    const cors = { "Access-Control-Allow-Origin": okOrigin ? origin : ALLOWED[0], "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS", "Access-Control-Allow-Headers": "content-type,authorization", "Vary": "Origin" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      if (origin && !okOrigin) fail(403, "Not allowed.");
      res = await route(req, env, new URL(req.url));
    } catch (e) {
      res = e instanceof HttpError ? json({ error: e.message }, e.status) : json({ error: "Something went wrong on our side. Please try again." }, 500);
      if (!(e instanceof HttpError) && env.DEV === "1") console.log(e && e.stack);
    }
    const h = new Headers(res.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  },
};

// ---------- helpers ----------
class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } }
const fail = (s, m) => { throw new HttpError(s, m); };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const now = () => Date.now();
const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const id = (n = 12) => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; const r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(""); };
const famCode = () => { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; const r = crypto.getRandomValues(new Uint8Array(8)); const s = [...r].map(x => a[x % a.length]).join(""); return s.slice(0, 4) + "-" + s.slice(4); };
async function sha(s) { return b64u(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
async function hmac(env, s) { const k = await crypto.subtle.importKey("raw", enc.encode(secret(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(s))); }
const secret = env => { if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 24) fail(500, "Accounts aren't switched on yet (SESSION_SECRET missing)."); return env.SESSION_SECRET; };
async function sign(env, o) { const p = b64u(enc.encode(JSON.stringify(o))); return p + "." + await hmac(env, p); }
async function unsign(env, t) {
  if (!t || typeof t !== "string" || !t.includes(".")) return null;
  const [p, s] = t.split("."); if (!same(s, await hmac(env, p))) return null;
  try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))); return o.exp > now() ? o : null; } catch (e) { return null; }
}
function same(a, b) { a = String(a || ""); b = String(b || ""); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
async function body(req) { try { const t = await req.text(); if (t.length > 20000) fail(413, "Too much data."); return t ? JSON.parse(t) : {}; } catch (e) { if (e instanceof HttpError) throw e; fail(400, "That request didn't make sense."); } }
const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i.test(e);
const db = env => { if (!env.DB) fail(500, "Accounts aren't switched on yet (database missing)."); return env.DB; };
const one = (env, sql, ...a) => db(env).prepare(sql).bind(...a).first();
const all = async (env, sql, ...a) => (await db(env).prepare(sql).bind(...a).all()).results || [];
const run = (env, sql, ...a) => db(env).prepare(sql).bind(...a).run();
const wait = ms => new Promise(r => setTimeout(r, ms));

async function limit(env, key, max, windowMs) {
  const r = await one(env, "SELECT n, reset FROM attempts WHERE key=?", key);
  if (!r || r.reset < now()) { await run(env, "INSERT OR REPLACE INTO attempts(key,n,reset) VALUES(?,?,?)", key, 1, now() + windowMs); return; }
  if (r.n >= max) fail(429, "Too many tries. Please wait a little and try again.");
  await run(env, "UPDATE attempts SET n=n+1 WHERE key=?", key);
}

async function sendMail(env, to, subject, text, html) {
  if (env.DEV_MAIL === "log") { console.log("MAIL to " + to + ": " + subject + " | " + text); return; }
  if (!env.ZEPTO_TOKEN) fail(500, "Email isn't switched on yet (ZEPTO_TOKEN missing).");
  const r = await fetch("https://api.zeptomail.com/v1.1/email", {
    method: "POST",
    headers: { "Authorization": env.ZEPTO_TOKEN.startsWith("Zoho-enczapikey") ? env.ZEPTO_TOKEN : "Zoho-enczapikey " + env.ZEPTO_TOKEN, "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ from: { address: env.MAIL_FROM || "hello@theheroshift.com", name: "The Hero Shift" }, to: [{ email_address: { address: to } }], subject, textbody: text, htmlbody: html }),
  });
  if (!r.ok) fail(502, "We couldn't send the email. Please try again in a minute.");
}
const mailHtml = (title, lines, big) => `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#0B2C70;color:#fff;border-radius:16px"><h1 style="color:#FFD21F;margin:0 0 12px">The Hero Shift</h1><h2 style="margin:0 0 12px">${title}</h2>${big ? `<p style="font-size:40px;letter-spacing:8px;font-weight:bold;color:#FFD21F;margin:16px 0">${big}</p>` : ""}${lines.map(l => `<p style="margin:8px 0">${l}</p>`).join("")}<p style="color:#BCD3F5;font-size:13px;margin-top:20px">theheroshift.com</p></div>`;

// ---------- members ----------
const PROFILE = ["first", "last", "addr1", "addr2", "city", "state", "zip", "country", "phone", "heard"];
const profileDone = u => !!(u.first && u.last && u.addr1 && u.city && u.zip && u.country && u.adult);
const owners = env => String(env.OWNER_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
const isOwner = (env, u) => owners(env).includes(String(u.email).toLowerCase());
const isAdmin = (env, u) => !!u.is_admin || isOwner(env, u);
const meOut = (env, u) => ({ email: u.email, name: u.first || u.name, ...Object.fromEntries(PROFILE.map(k => [k, u[k] || ""])), mailOk: !!u.mail_ok, newsOk: !!u.news_ok, profileDone: profileDone(u), admin: isAdmin(env, u), owner: isOwner(env, u) });
async function logIn(env, kind, o) {
  await run(env, "INSERT INTO logins(at,kind,user_id,kid_id,family_id,label) VALUES(?,?,?,?,?,?)", now(), kind, o.user || null, o.kid || null, o.family || null, o.label || "");
  if (Math.random() < 0.05) await run(env, "DELETE FROM logins WHERE at<?", now() - 180 * DAY);
}
async function admin(req, env) { const u = await adult(req, env); if (!isAdmin(env, u)) fail(403, "Only The Hero Shift admins can see this."); return u; }

// ---------- who is calling ----------
async function session(req, env) { const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); return unsign(env, t); }
async function adult(req, env) {
  const s = await session(req, env); if (!s || s.k !== "adult") fail(401, "Please sign in again.");
  const u = await one(env, "SELECT * FROM users WHERE id=?", s.u); if (!u) fail(401, "Please sign in again."); return u;
}
async function parent(req, env) { const u = await adult(req, env); if (!u.family_id) fail(403, "Make your family first."); return u; }
async function kidOf(env, u, kid) { const k = await one(env, "SELECT * FROM kids WHERE id=? AND family_id=?", kid, u.family_id); if (!k) fail(404, "That hero isn't in your family."); return k; }
const settingsOf = k => { let s = {}; try { s = JSON.parse(k.settings || "{}"); } catch (e) {} return { ...DEFAULTS, ...s, areas: { ...DEFAULTS.areas, ...(s.areas || {}) } }; };

// ---------- time rules ----------
function localNow(tz) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz || "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(new Date()).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, mins: (+p.hour) * 60 + (+p.minute) };
}
const hm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; };
function inBed(st, mins) { const a = hm(st.bedStart), b = hm(st.bedEnd); if (a == null || b == null || a === b) return false; return a < b ? mins >= a && mins < b : mins >= a || mins < b; }
async function status(env, k, fam, area) {
  const st = settingsOf(k), t = localNow(fam.tz), u = await one(env, "SELECT minutes FROM usage WHERE kid_id=? AND day=?", k.id, t.day);
  const used = u ? u.minutes : 0, bonus = st.bonus && st.bonus.day === t.day ? st.bonus.min : 0, cap = st.limit > 0 ? st.limit + bonus : 0;
  let state = "ok";
  if (st.paused) state = "paused"; else if (inBed(st, t.mins)) state = "bedtime"; else if (cap && used >= cap) state = "timeup"; else if (area && AREAS.includes(area) && !st.areas[area]) state = "blocked";
  return { state, used, left: cap ? Math.max(0, cap - used) : null, limit: st.limit, bonus, bedStart: st.bedStart, bedEnd: st.bedEnd, areas: st.areas, day: t.day };
}

// ---------- routes ----------
async function route(req, env, url) {
  const p = url.pathname, m = req.method, ip = req.headers.get("cf-connecting-ip") || "local";
  if (p === "/") return new Response("The Hero Shift accounts are running.", { headers: { "content-type": "text/plain" } });

  // Grown-up sign in: step 1, email a code
  if (p === "/api/auth/start" && m === "POST") {
    const b = await body(req), email = clean(b.email, 254).toLowerCase();
    if (!emailOk(email)) fail(400, "Please type a real email address.");
    await limit(env, "start:" + email, 5, 3600000); await limit(env, "startip:" + ip, 20, 3600000);
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await run(env, "INSERT OR REPLACE INTO codes(email,hash,exp,tries) VALUES(?,?,?,0)", email, await sha(secret(env) + email + code), now() + 10 * 60000);
    await sendMail(env, email, "Your The Hero Shift code: " + code, `Your sign-in code is ${code}. It works for 10 minutes. If you didn't ask for it, you can ignore this email.`,
      mailHtml("Your sign-in code", ["It works for 10 minutes.", "If you didn't ask for this code, you can ignore this email."], code));
    return json({ ok: true, ...(env.DEV_MAIL === "log" ? { devCode: code } : {}) });
  }
  // step 2, check the code
  if (p === "/api/auth/verify" && m === "POST") {
    const b = await body(req), email = clean(b.email, 254).toLowerCase(), code = clean(b.code, 10).replace(/\D/g, "");
    const r = await one(env, "SELECT * FROM codes WHERE email=?", email);
    if (!r || r.exp < now() || r.tries >= 5) { await wait(400); fail(400, "That code has run out. Ask for a new one."); }
    if (!same(r.hash, await sha(secret(env) + email + code))) { await run(env, "UPDATE codes SET tries=tries+1 WHERE email=?", email); await wait(400); fail(400, "That code isn't right. Check your email and try again."); }
    await run(env, "DELETE FROM codes WHERE email=?", email);
    let u = await one(env, "SELECT * FROM users WHERE email=?", email);
    const isNew = !u;
    if (!u) { u = { id: "u_" + id(), email }; await run(env, "INSERT INTO users(id,email,name,created) VALUES(?,?,?,?)", u.id, email, "", now()); }
    await run(env, "UPDATE users SET last_login=? WHERE id=?", now(), u.id);
    await logIn(env, isNew ? "new" : "adult", { user: u.id, family: u.family_id, label: email });
    return json({ session: await sign(env, { k: "adult", u: u.id, exp: now() + 30 * DAY }), profileDone: profileDone(u) });
  }

  // Grown-up: everything about me and my family
  if (p === "/api/me" && m === "GET") {
    const u = await adult(req, env);
    const out = { me: meOut(env, u), family: null, invites: await all(env, "SELECT i.family_id AS id, f.name FROM invites i JOIN families f ON f.id=i.family_id WHERE i.email=?", u.email) };
    if (u.family_id) {
      const f = await one(env, "SELECT * FROM families WHERE id=?", u.family_id);
      const kids = await all(env, "SELECT * FROM kids WHERE family_id=? ORDER BY created", f.id);
      out.family = {
        name: f.name, code: f.code, tz: f.tz,
        parents: (await all(env, "SELECT email,name FROM users WHERE family_id=? ORDER BY created", f.id)),
        pending: (await all(env, "SELECT email FROM invites WHERE family_id=?", f.id)).map(x => x.email),
        kids: await Promise.all(kids.map(async k => ({ id: k.id, nickname: k.nickname, avatar: k.avatar, settings: settingsOf(k), status: await status(env, k, f), week: await all(env, "SELECT day, minutes FROM usage WHERE kid_id=? ORDER BY day DESC LIMIT 7", k.id) }))),
        asks: await all(env, "SELECT a.id, a.kid_id, a.what, a.detail, a.created, k.nickname FROM asks a JOIN kids k ON k.id=a.kid_id WHERE a.family_id=? AND a.status='open' ORDER BY a.created DESC LIMIT 20", f.id),
      };
    }
    return json(out);
  }
  if (p === "/api/me" && m === "PATCH") {
    const u = await adult(req, env), b = await body(req), v = {};
    const lim = { first: 40, last: 40, addr1: 100, addr2: 100, city: 60, state: 40, zip: 12, country: 40, phone: 24, heard: 40 };
    for (const k of PROFILE) v[k] = b[k] != null ? clean(b[k], lim[k]) : (u[k] || "");
    if (b.name != null && b.first == null) v.first = clean(b.name, 40);
    if (b.first != null || b.addr1 != null) {
      if (!v.first || !v.last) fail(400, "Please type your first and last name.");
      if (!v.addr1 || !v.city || !v.zip || !v.country) fail(400, "Please fill in your street, city, ZIP or postcode and country.");
      if (v.phone && !/^[+()\d\s.-]{7,24}$/.test(v.phone)) fail(400, "That phone number doesn't look right. You can leave it empty.");
    }
    const adultOk = b.adult === true || !!u.adult;
    if (b.first != null && !adultOk) fail(400, "Please tick the box to say you're 18 or older.");
    await run(env, "UPDATE users SET first=?,last=?,name=?,addr1=?,addr2=?,city=?,state=?,zip=?,country=?,phone=?,heard=?,mail_ok=?,news_ok=?,adult=? WHERE id=?",
      v.first, v.last, v.first, v.addr1, v.addr2, v.city, v.state, v.zip, v.country, v.phone, v.heard,
      b.mailOk != null ? (b.mailOk ? 1 : 0) : (u.mail_ok || 0), b.newsOk != null ? (b.newsOk ? 1 : 0) : (u.news_ok || 0), adultOk ? 1 : 0, u.id);
    return json({ ok: true, me: meOut(env, await one(env, "SELECT * FROM users WHERE id=?", u.id)) });
  }

  // Admins: members, sign-in history, letters
  // Beta switches: which parts of the site are on. Anyone can read them; only admins can change them.
  if (p === "/api/features" && m === "GET") return json({ features: await features(env) });
  if (p === "/api/admin/features" && m === "POST") {
    const u = await admin(req, env), b = await body(req), f = {};
    for (const k of FEATURE_KEYS) if (typeof (b.features || {})[k] === "boolean") f[k] = b.features[k];
    await run(env, "INSERT OR REPLACE INTO settings(k,v,by,at) VALUES('features',?,?,?)", JSON.stringify(f), u.email, now());
    return json({ ok: true, features: f });
  }
  if (p === "/api/admin/members" && m === "GET") {
    await admin(req, env);
    const rows = await all(env, "SELECT u.*, f.name AS family, (SELECT COUNT(*) FROM kids k WHERE k.family_id=u.family_id) AS kids FROM users u LEFT JOIN families f ON f.id=u.family_id ORDER BY u.created DESC");
    return json({ members: rows.map(u => ({ id: u.id, ...meOut(env, u), family: u.family || "", kids: u.family_id ? u.kids : 0, joined: u.created, lastLogin: u.last_login || null, letterSent: u.letter_sent || null })) });
  }
  if (p === "/api/admin/logins" && m === "GET") {
    await admin(req, env); const n = Math.max(10, Math.min(1000, +url.searchParams.get("limit") || 300));
    const rows = await all(env, "SELECT l.at, l.kind, l.label, u.first, u.last, u.email, k.nickname, f.name AS family FROM logins l LEFT JOIN users u ON u.id=l.user_id LEFT JOIN kids k ON k.id=l.kid_id LEFT JOIN families f ON f.id=l.family_id ORDER BY l.at DESC LIMIT ?", n);
    return json({ logins: rows });
  }
  const mm = p.match(/^\/api\/admin\/members\/(u_[a-z0-9]{12})$/);
  if (mm && m === "PATCH") {
    const me = await admin(req, env), b = await body(req), t = await one(env, "SELECT * FROM users WHERE id=?", mm[1]); if (!t) fail(404, "That member isn't there any more.");
    if (b.admin != null) {
      if (!b.admin && isOwner(env, t)) fail(400, "Owners are always admins. Change OWNER_EMAILS in Cloudflare to change that.");
      if (!b.admin && t.id === me.id) fail(400, "You can't take away your own admin. Ask another admin.");
      await run(env, "UPDATE users SET is_admin=? WHERE id=?", b.admin ? 1 : 0, t.id);
      await logIn(env, b.admin ? "admin+" : "admin-", { user: t.id, label: `${me.email} → ${t.email}` });
    }
    return json({ ok: true });
  }
  if (p === "/api/admin/letters" && m === "POST") {
    await admin(req, env); const b = await body(req), ids = (Array.isArray(b.ids) ? b.ids : []).filter(x => /^u_[a-z0-9]{12}$/.test(x)).slice(0, 500);
    for (const x of ids) await run(env, "UPDATE users SET letter_sent=? WHERE id=?", b.sent === false ? null : now(), x);
    return json({ ok: true, count: ids.length });
  }
  if (p === "/api/me" && m === "DELETE") {
    const u = await adult(req, env);
    if (u.family_id) {
      const others = await one(env, "SELECT COUNT(*) AS n FROM users WHERE family_id=? AND id<>?", u.family_id, u.id);
      if (!others.n) await deleteFamily(env, u.family_id);
    }
    await run(env, "DELETE FROM logins WHERE user_id=?", u.id); await run(env, "DELETE FROM users WHERE id=?", u.id); await run(env, "DELETE FROM invites WHERE email=?", u.email);
    return json({ ok: true });
  }

  // Family
  if (p === "/api/family" && m === "POST") {
    const u = await adult(req, env), b = await body(req); if (u.family_id) fail(400, "You already have a family.");
    const f = { id: "f_" + id(), name: clean(b.name, 40) || "Our family", code: famCode(), tz: clean(b.tz, 60) || "America/Chicago" };
    try { new Intl.DateTimeFormat("en", { timeZone: f.tz }); } catch (e) { f.tz = "America/Chicago"; }
    await run(env, "INSERT INTO families(id,name,code,tz,created) VALUES(?,?,?,?,?)", f.id, f.name, f.code, f.tz, now());
    await run(env, "UPDATE users SET family_id=?, name=COALESCE(NULLIF(?, ''), name) WHERE id=?", f.id, clean(b.you, 40), u.id);
    return json({ ok: true });
  }
  if (p === "/api/family" && m === "PATCH") {
    const u = await parent(req, env), b = await body(req);
    if (b.name != null) await run(env, "UPDATE families SET name=? WHERE id=?", clean(b.name, 40) || "Our family", u.family_id);
    if (b.tz) { try { new Intl.DateTimeFormat("en", { timeZone: b.tz }); await run(env, "UPDATE families SET tz=? WHERE id=?", clean(b.tz, 60), u.family_id); } catch (e) { fail(400, "That time zone isn't right."); } }
    if (b.newCode) await run(env, "UPDATE families SET code=? WHERE id=?", famCode(), u.family_id);
    return json({ ok: true });
  }
  if (p === "/api/family/invite" && m === "POST") {
    const u = await parent(req, env), b = await body(req), email = clean(b.email, 254).toLowerCase();
    if (!emailOk(email)) fail(400, "Please type a real email address.");
    await limit(env, "invite:" + u.family_id, 10, DAY);
    const f = await one(env, "SELECT name FROM families WHERE id=?", u.family_id);
    await run(env, "INSERT OR REPLACE INTO invites(family_id,email,created) VALUES(?,?,?)", u.family_id, email, now());
    const who = u.name || u.email;
    await sendMail(env, email, `${who} invited you to their family on The Hero Shift`, `${who} invited you to be a parent in "${f.name}" on The Hero Shift. Go to https://theheroshift.com/account.html and sign in with this email to accept.`,
      mailHtml("You're invited!", [`<b>${who}</b> invited you to be a parent in <b>${f.name}</b>.`, `Go to <a style="color:#FFD21F" href="https://theheroshift.com/account.html">theheroshift.com/account.html</a> and sign in with this email to accept.`]));
    return json({ ok: true });
  }
  if (p === "/api/family/invite" && m === "DELETE") { const u = await parent(req, env), b = await body(req); await run(env, "DELETE FROM invites WHERE family_id=? AND email=?", u.family_id, clean(b.email, 254).toLowerCase()); return json({ ok: true }); }
  if (p === "/api/family/join" && m === "POST") {
    const u = await adult(req, env), b = await body(req); if (u.family_id) fail(400, "You're already in a family.");
    const inv = await one(env, "SELECT * FROM invites WHERE family_id=? AND email=?", clean(b.id, 40), u.email); if (!inv) fail(404, "That invite isn't there any more.");
    await run(env, "UPDATE users SET family_id=? WHERE id=?", inv.family_id, u.id); await run(env, "DELETE FROM invites WHERE email=?", u.email);
    return json({ ok: true });
  }
  if (p === "/api/family/leave" && m === "POST") {
    const u = await parent(req, env), others = await one(env, "SELECT COUNT(*) AS n FROM users WHERE family_id=? AND id<>?", u.family_id, u.id);
    if (!others.n) fail(400, "You're the only parent. Delete the family instead, or invite another parent first.");
    await run(env, "UPDATE users SET family_id=NULL WHERE id=?", u.id); return json({ ok: true });
  }
  if (p === "/api/family" && m === "DELETE") { const u = await parent(req, env); await deleteFamily(env, u.family_id); return json({ ok: true }); }

  // Kids (parent side)
  if (p === "/api/kids" && m === "POST") {
    const u = await parent(req, env), b = await body(req);
    if (b.consent !== true) fail(400, "Please tick the box to say you're this hero's parent or guardian and agree to the privacy notice.");
    const nick = clean(b.nickname, 20), pin = String(b.pin || "");
    if (!nick) fail(400, "Give your hero a nickname."); if (!/^\d{4}$/.test(pin)) fail(400, "The PIN must be 4 numbers.");
    const n = await one(env, "SELECT COUNT(*) AS n FROM kids WHERE family_id=?", u.family_id); if (n.n >= 8) fail(400, "A family can have up to 8 heroes.");
    const kid = "k_" + id();
    await run(env, "INSERT INTO kids(id,family_id,nickname,avatar,pin,fails,lock_until,settings,last_ping,created) VALUES(?,?,?,?,?,0,0,?,0,?)", kid, u.family_id, nick, clean(b.avatar, 8) || "🦸", await sha(secret(env) + kid + pin), JSON.stringify(DEFAULTS), now());
    return json({ ok: true, id: kid });
  }
  let km = p.match(/^\/api\/kids\/(k_[a-z0-9]{12})$/);
  if (km && m === "PATCH") {
    const u = await parent(req, env), k = await kidOf(env, u, km[1]), b = await body(req), st = settingsOf(k);
    if (b.nickname != null) { const n = clean(b.nickname, 20); if (!n) fail(400, "Give your hero a nickname."); await run(env, "UPDATE kids SET nickname=? WHERE id=?", n, k.id); }
    if (b.avatar) await run(env, "UPDATE kids SET avatar=? WHERE id=?", clean(b.avatar, 8), k.id);
    if (b.pin != null) { if (!/^\d{4}$/.test(String(b.pin))) fail(400, "The PIN must be 4 numbers."); await run(env, "UPDATE kids SET pin=?, fails=0, lock_until=0 WHERE id=?", await sha(secret(env) + k.id + b.pin), k.id); }
    const s = b.settings || {};
    if (s.limit != null) st.limit = Math.max(0, Math.min(600, Math.round(+s.limit) || 0));
    if (s.bedStart != null) st.bedStart = hm(s.bedStart) != null || s.bedStart === "" ? s.bedStart : st.bedStart;
    if (s.bedEnd != null) st.bedEnd = hm(s.bedEnd) != null || s.bedEnd === "" ? s.bedEnd : st.bedEnd;
    if (s.paused != null) st.paused = !!s.paused;
    if (s.areas) for (const a of AREAS) if (s.areas[a] != null) st.areas[a] = !!s.areas[a];
    if (s.addMinutes) { const f = await one(env, "SELECT tz FROM families WHERE id=?", u.family_id), d = localNow(f.tz).day; const cur = st.bonus && st.bonus.day === d ? st.bonus.min : 0; st.bonus = { day: d, min: Math.min(240, cur + Math.max(0, Math.min(120, +s.addMinutes || 0))) }; }
    await run(env, "UPDATE kids SET settings=? WHERE id=?", JSON.stringify(st), k.id);
    return json({ ok: true, settings: st });
  }
  if (km && m === "DELETE") { const u = await parent(req, env), k = await kidOf(env, u, km[1]); await deleteKid(env, k.id); return json({ ok: true }); }
  const am = p.match(/^\/api\/asks\/([a-z0-9_]{6,20})$/);
  if (am && m === "POST") {
    const u = await parent(req, env), b = await body(req), a = await one(env, "SELECT * FROM asks WHERE id=? AND family_id=?", am[1], u.family_id); if (!a) fail(404, "That request isn't there any more.");
    await run(env, "UPDATE asks SET status=? WHERE id=?", b.yes ? "yes" : "no", a.id);
    if (b.yes) {
      const k = await one(env, "SELECT * FROM kids WHERE id=?", a.kid_id); if (!k) return json({ ok: true });
      const f = await one(env, "SELECT tz FROM families WHERE id=?", u.family_id), st = settingsOf(k), d = localNow(f.tz).day;
      if (a.what === "time") { const cur = st.bonus && st.bonus.day === d ? st.bonus.min : 0; st.bonus = { day: d, min: Math.min(240, cur + 15) }; }
      else if (a.what === "unpause") st.paused = false;
      else if (a.what === "area" && AREAS.includes(a.detail)) st.areas[a.detail] = true;
      await run(env, "UPDATE kids SET settings=? WHERE id=?", JSON.stringify(st), k.id);
      await run(env, "UPDATE asks SET status='yes' WHERE kid_id=? AND what=? AND status='open'", k.id, a.what);
    }
    return json({ ok: true });
  }

  // Kid device
  if (p === "/api/kid/family" && m === "POST") {
    const b = await body(req), code = clean(b.code, 12).toUpperCase().replace(/[^A-Z2-9]/g, "");
    await limit(env, "famcode:" + ip, 20, 3600000);
    const f = code.length === 8 ? await one(env, "SELECT * FROM families WHERE code=?", code.slice(0, 4) + "-" + code.slice(4)) : null;
    if (!f) { await wait(500); fail(404, "That family code isn't right. Ask your parent to check it."); }
    const kids = await all(env, "SELECT id, nickname, avatar FROM kids WHERE family_id=? ORDER BY created", f.id);
    return json({ family: f.name, kids });
  }
  if (p === "/api/kid/login" && m === "POST") {
    const b = await body(req), code = clean(b.code, 12).toUpperCase().replace(/[^A-Z2-9]/g, "");
    await limit(env, "kidlogin:" + ip, 30, 3600000);
    const f = code.length === 8 ? await one(env, "SELECT * FROM families WHERE code=?", code.slice(0, 4) + "-" + code.slice(4)) : null;
    if (!f) { await wait(500); fail(404, "That family code isn't right."); }
    const k = await one(env, "SELECT * FROM kids WHERE id=? AND family_id=?", clean(b.kid, 20), f.id); if (!k) fail(404, "Pick your name again.");
    if (k.lock_until > now()) fail(429, "Too many wrong PINs. Ask your parent, or wait 15 minutes.");
    if (!same(k.pin, await sha(secret(env) + k.id + String(b.pin || "")))) {
      const fails = k.fails + 1; await run(env, "UPDATE kids SET fails=?, lock_until=? WHERE id=?", fails >= 5 ? 0 : fails, fails >= 5 ? now() + 15 * 60000 : 0, k.id);
      await wait(400); fail(400, fails >= 5 ? "Too many wrong PINs. Ask your parent, or wait 15 minutes." : "That PIN isn't right.");
    }
    await run(env, "UPDATE kids SET fails=0 WHERE id=?", k.id);
    await logIn(env, "kid", { kid: k.id, family: f.id, label: k.nickname });
    return json({ session: await sign(env, { k: "kid", kid: k.id, f: f.id, exp: now() + 90 * DAY }), nickname: k.nickname, avatar: k.avatar });
  }
  if (p.startsWith("/api/kid/") && (p === "/api/kid/ping" || p === "/api/kid/me" || p === "/api/kid/ask")) {
    const s = await session(req, env); if (!s || s.k !== "kid") fail(401, "Please sign in again.");
    const k = await one(env, "SELECT * FROM kids WHERE id=? AND family_id=?", s.kid, s.f); if (!k) fail(401, "Your parent removed this hero. Please sign in again.");
    const f = await one(env, "SELECT * FROM families WHERE id=?", s.f); if (!f) fail(401, "Please sign in again.");
    const b = m === "POST" ? await body(req) : {};
    if (p === "/api/kid/ask") {
      const what = ["time", "unpause", "area"].includes(b.what) ? b.what : "time";
      const open = await one(env, "SELECT COUNT(*) AS n FROM asks WHERE kid_id=? AND status='open'", k.id); if (open.n >= 3) fail(429, "You already asked. Your parent will see it.");
      const detail = what === "area" && AREAS.includes(b.area) ? b.area : "";
      const dup = await one(env, "SELECT id FROM asks WHERE kid_id=? AND what=? AND detail=? AND status='open'", k.id, what, detail); if (dup) return json({ ok: true });
      await run(env, "INSERT INTO asks(id,kid_id,family_id,what,detail,created,status) VALUES(?,?,?,?,?,?,'open')", "a_" + id(), k.id, f.id, what, detail, now());
      return json({ ok: true });
    }
    let st = await status(env, k, f, clean(b.area || url.searchParams.get("area"), 20));
    if (p === "/api/kid/ping" && st.state === "ok" && b.playing && now() - k.last_ping > 50000) {
      await run(env, "INSERT INTO usage(kid_id,day,minutes) VALUES(?,?,1) ON CONFLICT(kid_id,day) DO UPDATE SET minutes=minutes+1", k.id, st.day);
      await run(env, "UPDATE kids SET last_ping=? WHERE id=?", now(), k.id);
      st = await status(env, k, f, clean(b.area, 20));
    }
    return json({ nickname: k.nickname, avatar: k.avatar, family: f.name, ...st });
  }
  fail(404, "Not found.");
}

async function deleteKid(env, kid) { for (const t of ["usage", "asks", "logins"]) await run(env, `DELETE FROM ${t} WHERE kid_id=?`, kid); await run(env, "DELETE FROM kids WHERE id=?", kid); }
async function deleteFamily(env, fid) {
  for (const k of await all(env, "SELECT id FROM kids WHERE family_id=?", fid)) await deleteKid(env, k.id);
  await run(env, "DELETE FROM invites WHERE family_id=?", fid); await run(env, "UPDATE users SET family_id=NULL WHERE family_id=?", fid); await run(env, "DELETE FROM families WHERE id=?", fid);
}
