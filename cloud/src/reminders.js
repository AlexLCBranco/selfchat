// SC-54: phone notifications for the To-do chat's times. The devices work out the times (they know
// the time zone) and send the list; the live-update Durable Object keeps it in its own storage and
// rings by alarm. No Cloudflare-only imports, so tests run it in Node with a fake clock.
//
// A push carries no text: the phone wakes, then asks SelfChat (signed in) what is due. So the push
// service (Google, Mozilla, Apple, Microsoft) never sees a message.
//
// Stored: "list" { seq, waiting: [{ id, at, text }], rung: [{ id, at, text, rungAt }] } and
//         "phones" [{ endpoint, origin, taken, owed, tries, nextTry }].
export const MAX_REMINDERS = 100;
export const MAX_TEXT = 120;
const MAX_PHONES = 10;
const KEEP_RUNG = 24 * 3600000;
const RETRY_AFTER = [60000, 300000, 900000, 3600000];
const PUSH_HOSTS = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*notify\.windows\.com)$/;

const base64url = data => btoa(String.fromCharCode(...(typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const refuse = message => { throw Object.assign(new Error(message), { invalid: true }); };

function privateKey(env) {
  try {
    const jwk = JSON.parse(env.PUSH_KEY);
    return jwk.kty === "EC" && jwk.crv === "P-256" && jwk.d && jwk.x && jwk.y ? { kty: "EC", crv: "P-256", d: jwk.d, x: jwk.x, y: jwk.y } : null;
  } catch (_) { return null; }
}

// The public half, which a browser needs to accept pushes from this server only.
export function publicKey(env) {
  const jwk = privateKey(env);
  if (!jwk) return null;
  const bytes = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));
  return base64url(new Uint8Array([4, ...bytes(jwk.x), ...bytes(jwk.y)]));
}

function cleanEndpoint(value, env) {
  let url = null;
  try { url = new URL(value); } catch (_) {}
  const known = url && ((url.protocol === "https:" && !url.port && PUSH_HOSTS.test(url.hostname)) || (env.PUSH_TEST_ORIGIN && url.origin === env.PUSH_TEST_ORIGIN));
  if (!known || value.length > 2000) refuse("Not a push address of a known browser");
  return url.href;
}

function cleanItem(item) {
  const at = Date.parse(item?.at);
  if (!item || typeof item.id !== "string" || !item.id || item.id.length > 200 || Number.isNaN(at) || typeof item.text !== "string") refuse("A reminder needs an id, a time and a text");
  return { id: item.id, at, text: item.text.slice(0, MAX_TEXT) };
}

export class Reminders {
  constructor({ storage, env, fetch: send = (...args) => fetch(...args), now = () => Date.now() }) {
    Object.assign(this, { storage, env, send, now });
  }

  async list() { return await this.storage.get("list") || { seq: 0, waiting: [], rung: [] }; }
  async phones() { return await this.storage.get("phones") || []; }

  async handle(action, body, origin) {
    if (action === "list") return this.setList(body);
    if (action === "add") return this.add(body);
    if (action === "phone") return this.addPhone(body, origin);
    if (action === "forget") return this.forgetPhone(body);
    if (action === "take") return this.take(body);
    return refuse("Unknown action");
  }

  // The whole list as one device sees it at log record `seq`. A device that is behind changes nothing.
  async setList({ seq, reminders } = {}) {
    if (!Number.isSafeInteger(seq) || seq < 0 || !Array.isArray(reminders) || reminders.length > MAX_REMINDERS) refuse("Send { seq, reminders }");
    const items = reminders.map(cleanItem);
    const old = await this.list();
    if (seq < old.seq) return { ok: true, behind: true };
    const now = this.now();
    const same = (list, item) => list.find(other => other.id === item.id && other.at === item.at);
    const next = { seq, waiting: [], rung: [] };
    for (const item of items) {
      const rung = same(old.rung, item);
      if (rung) next.rung.push({ ...item, rungAt: rung.rungAt });
      // A time already past rings only if it was waiting here (its alarm is about to go off).
      else if (item.at > now || same(old.waiting, item)) next.waiting.push(item);
    }
    await this.storage.put("list", next);
    await this.plan();
    return { ok: true };
  }

  // One to-do stored by the service worker while SelfChat is closed.
  async add({ seq, reminder } = {}) {
    if (!Number.isSafeInteger(seq) || seq < 0) refuse("Send { seq, reminder }");
    const item = cleanItem(reminder);
    const list = await this.list();
    // A list from this record or later already has it, or says it is gone.
    if (seq <= list.seq || item.at <= this.now()) return { ok: true };
    list.waiting = [...list.waiting.filter(other => other.id !== item.id), item].sort((a, b) => a.at - b.at).slice(0, MAX_REMINDERS);
    await this.storage.put("list", { ...list, seq });
    await this.plan();
    return { ok: true };
  }

  async addPhone({ endpoint } = {}, origin) {
    const address = cleanEndpoint(endpoint, this.env);
    const phones = await this.phones();
    const known = phones.find(phone => phone.endpoint === address);
    if (known) known.origin = origin;
    else phones.push({ endpoint: address, origin, taken: this.now(), owed: false, tries: 0, nextTry: 0 });
    await this.storage.put("phones", phones.slice(-MAX_PHONES));
    return { ok: true };
  }

  async forgetPhone({ endpoint } = {}) {
    await this.storage.put("phones", (await this.phones()).filter(phone => phone.endpoint !== endpoint));
    return { ok: true };
  }

  // What rang since this phone last asked. `again` is the newest one, for a second push whose
  // to-dos the first one already showed.
  async take({ endpoint } = {}) {
    const phones = await this.phones();
    const phone = phones.find(item => item.endpoint === endpoint);
    if (!phone) return { items: [], again: null };
    const { rung } = await this.list();
    const show = ({ id, text }) => ({ id, text });
    const items = rung.filter(item => item.rungAt > phone.taken);
    if (items.length) {
      phone.taken = Math.max(...items.map(item => item.rungAt));
      await this.storage.put("phones", phones);
    }
    const last = rung.reduce((best, item) => !best || item.rungAt >= best.rungAt ? item : best, null);
    return { items: items.map(show), again: last && show(last) };
  }

  // The next alarm: the first to-do waiting, or a push to try again.
  async plan() {
    const { waiting } = await this.list();
    const times = [...waiting.map(item => item.at), ...(await this.phones()).filter(phone => phone.owed).map(phone => phone.nextTry)];
    if (times.length) await this.storage.setAlarm(Math.max(Math.min(...times), this.now()));
    else await this.storage.deleteAlarm();
  }

  async alarm() {
    const now = this.now();
    const list = await this.list();
    const due = list.waiting.filter(item => item.at <= now);
    let phones = await this.phones();
    if (due.length) {
      // Later than anything already taken, so a phone that asked this same moment still gets it.
      const rungAt = Math.max(now, ...phones.map(phone => phone.taken + 1));
      list.waiting = list.waiting.filter(item => item.at > now);
      list.rung = [...list.rung.filter(item => item.rungAt > now - KEEP_RUNG), ...due.map(item => ({ ...item, rungAt }))].slice(-MAX_REMINDERS);
      phones = phones.map(phone => ({ ...phone, owed: true, tries: 0, nextTry: now }));
      // Written down before sending: if this is cut off, the alarm runs again and still rings.
      await this.storage.put("list", list);
      await this.storage.put("phones", phones);
    }
    const results = new Map();
    await Promise.all(phones.filter(phone => phone.owed && phone.nextTry <= now).map(async phone => results.set(phone.endpoint, await this.push(phone))));
    // Read again: a phone can be added or removed while the pushes are on their way.
    const after = [];
    for (const phone of await this.phones()) {
      const result = results.get(phone.endpoint);
      if (result === "gone") continue;
      if (result === "sent") Object.assign(phone, { owed: false, tries: 0 });
      if (result === "failed") {
        if (phone.tries >= RETRY_AFTER.length) Object.assign(phone, { owed: false, tries: 0 });
        else Object.assign(phone, { nextTry: now + RETRY_AFTER[phone.tries], tries: phone.tries + 1 });
      }
      after.push(phone);
    }
    await this.storage.put("phones", after);
    await this.plan();
  }

  async push({ endpoint, origin }) {
    try {
      const jwk = privateKey(this.env);
      if (!jwk) return "failed";
      const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
      const claims = { aud: new URL(endpoint).origin, exp: Math.floor(this.now() / 1000) + 12 * 3600, sub: origin };
      const unsigned = `${base64url(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${base64url(JSON.stringify(claims))}`;
      const signature = base64url(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned)));
      const response = await this.send(endpoint, { method: "POST", redirect: "manual", headers: { TTL: "86400", Urgency: "high", Authorization: `vapid t=${unsigned}.${signature}, k=${publicKey(this.env)}` } });
      await response.body?.cancel();
      if (response.status === 404 || response.status === 410) return "gone";
      return response.ok ? "sent" : "failed";
    } catch (_) { return "failed"; }
  }
}
