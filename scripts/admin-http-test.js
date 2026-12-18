const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dark-mini-admin-"));
process.env.PANEL_SECRET = "test-secret-that-is-at-least-32-characters-long";
process.env.PANEL_USER = "owner";
process.env.PANEL_PASSWORD = "correct-password";
process.env.NODE_ENV = "test";
process.env.INVITE_CODE = "invite-code";

const { startAdminServer } = require(path.join(__dirname, "..", "web", "admin.js"));
const configuredSecret = process.env.PANEL_SECRET;
delete process.env.PANEL_SECRET;
process.env.PANEL_SECRET = configuredSecret;
const states = new Map();
let server;
const storedUsers = [];

function cookieValue(setCookie, name) {
  const match = String(setCookie || "").match(new RegExp(`(?:^|, )${name}=([^;]+)`));
  return match && match[1];
}

function updateCookies(jar, response) {
  const setCookie = response.headers.get("set-cookie") || "";
  for (const name of ["dm_csrf", "dm_auth"]) {
    const value = cookieValue(setCookie, name);
    if (value) jar[name] = value;
  }
}

async function request(base, jar, route, options = {}) {
  const headers = { ...(options.body ? { "content-type": "application/json" } : {}), ...(options.headers || {}) };
  const cookies = Object.entries(jar).map(([name, value]) => `${name}=${value}`).join("; ");
  if (cookies) headers.cookie = cookies;
  const response = await fetch(`${base}${route}`, { ...options, headers });
  updateCookies(jar, response);
  let body = null;
  try { body = await response.json(); } catch {}
  return { response, body };
}

(async () => {
  await assert.rejects(() => {
    delete process.env.PANEL_SECRET;
    return startAdminServer(new Map(), { port: 0, usersPath: path.join(tmp, "missing-secret-users.json") });
  }, /PANEL_SECRET/);
  process.env.PANEL_SECRET = configuredSecret;
  server = await startAdminServer(states, {
    port: 0,
    usersPath: path.join(tmp, "users.json"),
    userStore: {
      list: async () => storedUsers.map((user) => ({ ...user })),
      upsert: async (user) => {
        const index = storedUsers.findIndex((item) => item.username === user.username);
        if (index < 0) storedUsers.push({ ...user }); else storedUsers[index] = { ...user };
      }
    },
    createSession: async () => { throw new Error("private backend failure"); }
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const jar = {};

  let result = await request(base, jar, "/api/auth/me");
  assert.equal(result.response.status, 200);
  assert.ok(jar.dm_csrf, "the CSRF cookie must be issued");

  result = await request(base, jar, "/api/login", { method: "POST", body: JSON.stringify({ username: "owner", password: "correct-password" }) });
  assert.equal(result.response.status, 403, "login without CSRF must be rejected");
  assert.equal(result.body.error, "csrf_token");

  result = await request(base, jar, "/api/login", { method: "POST", headers: { "x-csrf-token": jar.dm_csrf, origin: "https://evil.example" }, body: JSON.stringify({ username: "owner", password: "correct-password" }) });
  assert.equal(result.response.status, 403, "external origin must be rejected");
  assert.equal(result.body.error, "csrf_origin");

  result = await request(base, jar, "/api/login", { method: "POST", headers: { "x-csrf-token": jar.dm_csrf }, body: JSON.stringify({ username: "owner", password: "wrong-password" }) });
  assert.equal(result.response.status, 401);
  assert.equal(result.body.error, "invalid_credentials");

  result = await request(base, jar, "/api/login", { method: "POST", headers: { "x-csrf-token": jar.dm_csrf }, body: JSON.stringify({ username: "owner", password: "correct-password" }) });
  assert.equal(result.response.status, 200);
  assert.ok(jar.dm_auth, "a valid login must issue an auth cookie");
  result = await request(base, jar, "/api/auth/me");
  assert.equal(result.body.role, "owner");
  assert.ok(!JSON.stringify(result.body).includes("hash") && !JSON.stringify(result.body).includes("salt"), "hashes and salts must not be returned to clients");

  result = await request(base, jar, "/api/register", { method: "POST", headers: { "x-csrf-token": jar.dm_csrf }, body: JSON.stringify({ inviteCode: "invite-code", username: "operator1", password: "long-password-1" }) });
  assert.equal(result.response.status, 201, "registration must persist through the user store");
  assert.ok(storedUsers.some((user) => user.username === "operator1" && user.role === "operator"), "registered operator must be stored");
  assert.ok(!JSON.stringify(result.body).includes("hash") && !JSON.stringify(result.body).includes("salt"), "registration response must not expose password material");

  result = await request(base, jar, "/api/sessions", { method: "POST", headers: { "x-csrf-token": jar.dm_csrf }, body: JSON.stringify({ id: "bad id", mode: "qr" }) });
  assert.equal(result.response.status, 400);
  assert.equal(result.body.error, "invalid_session");

  result = await request(base, jar, "/api/sessions", { method: "POST", headers: { "x-csrf-token": jar.dm_csrf }, body: JSON.stringify({ id: "valid-session", mode: "qr" }) });
  assert.equal(result.response.status, 500);
  assert.equal(result.body.error, "session_creation_failed");
  assert.ok(!JSON.stringify(result.body).includes("private backend failure"), "backend errors must not be exposed");

  const noCsrfJar = { dm_auth: jar.dm_auth };
  result = await request(base, noCsrfJar, "/api/logout", { method: "POST" });
  assert.equal(result.response.status, 403);

  const rateJar = {};
  const rateHeaders = { "x-forwarded-for": "203.0.113.10" };
  await request(base, rateJar, "/api/auth/me", { headers: rateHeaders });
  for (let i = 0; i < 8; i += 1) {
    result = await request(base, rateJar, "/api/login", { method: "POST", headers: { ...rateHeaders, "x-csrf-token": rateJar.dm_csrf }, body: JSON.stringify({ username: "owner", password: "wrong-password" }) });
    assert.equal(result.response.status, 401);
  }
  result = await request(base, rateJar, "/api/login", { method: "POST", headers: { ...rateHeaders, "x-csrf-token": rateJar.dm_csrf }, body: JSON.stringify({ username: "owner", password: "wrong-password" }) });
  assert.equal(result.response.status, 429, "login rate limiting must be active");

  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("admin HTTP tests passed");
})().catch((error) => {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.error(error);
  process.exitCode = 1;
});
