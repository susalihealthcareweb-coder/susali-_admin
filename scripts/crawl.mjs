// Bug-hunting crawler: signs in as each role, follows every internal link from
// that role's home page, and reports pages that error, are slow, leak raw values
// ("undefined", "NaN", "Invalid Date"…), lack a title, have images without alt
// text, or link to pages that do not exist.
// Run against the test server: node scripts/crawl.mjs http://localhost:3200
const BASE = process.argv[2] || "http://localhost:3200";
const OTP = process.env.DEV_OTP || "123456";
const MAX_PAGES = 80;
const issues = [];
const note = (role, page, kind, detail) => issues.push({ role, page, kind, detail });

class Session {
  constructor() { this.jar = {}; }
  cookie() { return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(path, opts = {}) {
    const res = await fetch(BASE + path, { redirect: "manual", ...opts, headers: { cookie: this.cookie(), ...(opts.headers || {}) } });
    for (const c of res.headers.getSetCookie?.() || []) { const [pair] = c.split(";"); const i = pair.indexOf("="); this.jar[pair.slice(0, i)] = pair.slice(i + 1); }
    return res;
  }
  async staff(email, password) {
    const { csrfToken } = await (await this.req("/api/auth/csrf")).json();
    await this.req("/api/auth/callback/staff", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ email, password, csrfToken }) });
  }
  async patient(mobile) {
    await this.req("/api/auth/otp/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile }) });
    await this.req("/api/auth/otp/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile, otp: OTP }) });
  }
}

// Visible text only: drop scripts, styles, streamed RSC data and tags.
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<template[\s\S]*?<\/template>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ");
}
const BAD = [/\bundefined\b/, /\bNaN\b/, /\bnull\b/, /Invalid Date/, /\[object Object\]/, /Application error/, /Something went wrong/, /\{\{\w+\}\}/];

async function crawl(role, s, start) {
  const seen = new Set();
  const queue = [start];
  const linkStatus = new Map();
  while (queue.length && seen.size < MAX_PAGES) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const t = Date.now();
    const res = await s.req(path);
    const ms = Date.now() - t;
    if (res.status >= 300 && res.status < 400) { await res.text(); continue; }
    const html = await res.text();
    if (res.status >= 400) { note(role, path, `HTTP ${res.status}`, visibleText(html).slice(0, 120)); continue; }
    if (ms > 4000) note(role, path, "slow page", `${ms} ms`);
    const text = visibleText(html);
    for (const rx of BAD) { const m = text.match(rx); if (m) { const i = text.indexOf(m[0]); note(role, path, `shows "${m[0]}"`, text.slice(Math.max(0, i - 60), i + 60).trim()); } }
    if (!/<title>[^<]+<\/title>/.test(html)) note(role, path, "no page title", "");
    for (const img of html.match(/<img\b[^>]*>/gi) || []) if (!/\balt=/.test(img)) note(role, path, "image without alt text", img.slice(0, 100));
    for (const m of html.matchAll(/href="(\/[^"#]*)"/g)) {
      let href = m[1].replace(/&amp;/g, "&");
      if (/^\/(api|_next|brand|icons|favicon|manifest|sw\.js|apple-touch)/.test(href)) continue;
      if (!linkStatus.has(href)) linkStatus.set(href, path);
      if (!seen.has(href) && !queue.includes(href)) queue.push(href);
    }
  }
  // Links found but not crawled (page limit): still check they resolve.
  for (const [href, from] of linkStatus) {
    if (seen.has(href)) continue;
    const r = await s.req(href); await r.text();
    if (r.status >= 400) note(role, from, `broken link (${r.status})`, href);
  }
  return seen.size;
}

const roles = [
  ["super-admin", (s) => s.staff("admin@susali.in", process.env.SEED_ADMIN_PASSWORD || "ChangeMe@123"), "/super-admin"],
  ["sudo-admin", (s) => s.staff("sudo@susali.in", "Demo@1234"), "/sudo-admin"],
  ["support", (s) => s.staff("support@susali.in", "Demo@1234"), "/support"],
  ["cluster-manager", (s) => s.staff("cm@susali.in", "Demo@1234"), "/cluster-manager"],
  ["hospital", (s) => s.staff("hospital@susali.in", "Demo@1234"), "/hospital"],
  ["patient", (s) => s.patient("9010561998"), "/patient"],
  ["public", async () => {}, "/"],
];
for (const [role, login, start] of roles) {
  const s = new Session();
  await login(s);
  const n = await crawl(role, s, start);
  console.log(`${role}: crawled ${n} pages`);
}
console.log(`\n${issues.length} issue(s)`);
for (const i of issues) console.log(`- [${i.role}] ${i.page} — ${i.kind}${i.detail ? ": " + i.detail : ""}`);
