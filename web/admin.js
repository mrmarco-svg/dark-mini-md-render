const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const QRCode = require("qrcode");
const cookieParser = require("cookie-parser");

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function passwordHash(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(String(password), salt, 64).toString("hex") };
}

function validPassword(password, user) {
  return Boolean(user?.salt && user?.hash) && safeEqual(passwordHash(password, user.salt).hash, user.hash);
}

function readUsers(file) {
  try {
    const users = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(users) ? users : [];
  } catch {
    return [];
  }
}

function writeUsers(file, users) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(users, null, 2), { mode: 0o600 });
  fs.chmodSync(temporary, 0o600);
  fs.renameSync(temporary, file);
}

function validStoredUser(user) {
  const username = String(user?.username || "").trim().toLowerCase();
  const role = String(user?.role || "");
  const salt = String(user?.salt || "");
  const hash = String(user?.hash || user?.password_hash || "");
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(username) || !["owner", "operator"].includes(role) || salt.length < 16 || salt.length > 128 || hash.length < 64 || hash.length > 256) return null;
  return { username, role, salt, hash, createdAt: user.createdAt || user.created_at || new Date().toISOString() };
}

function cookieFor(username, secret) {
  const payload = Buffer.from(JSON.stringify({ username, exp: Date.now() + 86400000 })).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function cookieUser(value, secret) {
  try {
    const [payload, signature] = String(value || "").split(".");
    if (!payload || !safeEqual(signature, crypto.createHmac("sha256", secret).update(payload).digest("base64url"))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > Date.now() ? data.username : null;
  } catch {
    return null;
  }
}

function clientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || "unknown").slice(0, 128);
}

function createRateLimiter({ name, limit, windowMs, key }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const bucketKey = `${name}:${key(req)}`;
    const current = buckets.get(bucketKey);
    if (!current || current.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return next();
    }
    current.count += 1;
    if (current.count > limit) {
      res.setHeader("Retry-After", Math.ceil((current.resetAt - now) / 1000));
      return res.status(429).json({ error: "rate_limited" });
    }
    return next();
  };
}

async function startAdminServer(sessionStates, options = {}) {
  const app = express();
  const port = Number(options.port ?? process.env.PORT ?? 3000);
  const host = process.env.HOST || "0.0.0.0";
  const secret = String(process.env.PANEL_SECRET || "");
  const production = process.env.NODE_ENV === "production";
  if (secret.length < 32 || (production && (!process.env.PANEL_USER || !process.env.PANEL_PASSWORD))) {
    throw new Error("PANEL_SECRET doit contenir au moins 32 caractères; PANEL_USER et PANEL_PASSWORD sont obligatoires en production");
  }

  const usersPath = options.usersPath || path.join(process.cwd(), "users.json");
  const userStore = options.userStore || null;
  if (production && !userStore) throw new Error("Stockage Supabase du panneau obligatoire en production");
  const cookieOptions = { httpOnly: true, sameSite: "strict", secure: production && process.env.RENDER === "true", maxAge: 86400000, path: "/" };
  const csrfCookieOptions = { httpOnly: false, sameSite: "strict", secure: production && process.env.RENDER === "true", maxAge: 86400000, path: "/" };
  let localUsers = userStore ? null : readUsers(usersPath).map(validStoredUser).filter(Boolean);
  const listUsers = async () => {
    if (!userStore) return localUsers;
    const rows = await userStore.list();
    if (!Array.isArray(rows)) throw new Error("Réponse utilisateurs Supabase invalide");
    return rows.map(validStoredUser).filter(Boolean);
  };
  const persistUser = async (user) => {
    if (userStore) return userStore.upsert(user);
    const index = localUsers.findIndex((item) => item.username === user.username);
    if (index < 0) localUsers.push(user); else localUsers[index] = user;
    writeUsers(usersPath, localUsers);
  };
  let users = await listUsers();
  if (userStore && users.length === 0 && process.env.DARKMINI_IMPORT_LOCAL_DATA === "true") {
    const imported = readUsers(usersPath).map(validStoredUser).filter(Boolean);
    for (const user of imported) await persistUser(user);
    users = await listUsers();
  }
  const bootstrapUser = String(process.env.PANEL_USER || "").trim().toLowerCase();
  if (bootstrapUser && process.env.PANEL_PASSWORD && !users.some((user) => user.username === bootstrapUser)) {
    const hashed = passwordHash(process.env.PANEL_PASSWORD);
    await persistUser({ username: bootstrapUser, role: "owner", ...hashed, createdAt: new Date().toISOString() });
  }
  if (!userStore && localUsers.length) writeUsers(usersPath, localUsers);

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cache-Control", "no-store");
    if (!req.cookies.dm_csrf) res.cookie("dm_csrf", crypto.randomBytes(32).toString("base64url"), csrfCookieOptions);
    next();
  });

  async function currentUser(req) {
    const name = cookieUser(req.cookies.dm_auth, secret);
    if (!name) return null;
    return (await listUsers()).find((user) => user.username === name) || null;
  }

  async function requireAuth(req, res, next) {
    try {
      const user = await currentUser(req);
      if (!user) return res.status(401).json({ error: "unauthorized" });
      req.user = user;
      next();
    } catch (error) {
      console.error("Admin user lookup failed:", error.message);
      res.status(503).json({ error: "user_store_unavailable" });
    }
  }

  function requireCsrf(req, res, next) {
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;
    const origin = req.get("origin");
    const referer = req.get("referer");
    if ((origin && origin !== expectedOrigin) || (!origin && referer && !referer.startsWith(`${expectedOrigin}/`))) {
      return res.status(403).json({ error: "csrf_origin" });
    }
    const token = req.get("x-csrf-token");
    const cookieToken = req.cookies.dm_csrf;
    if (!token || !cookieToken || !safeEqual(token, cookieToken)) return res.status(403).json({ error: "csrf_token" });
    next();
  }

  function visible(state, user) {
    return user.role === "owner" || state.owner === user.username;
  }

  const loginLimit = createRateLimiter({ name: "login", limit: 8, windowMs: 10 * 60 * 1000, key: clientIp });
  const registerLimit = createRateLimiter({ name: "register", limit: 5, windowMs: 60 * 60 * 1000, key: clientIp });
  const sessionLimit = createRateLimiter({ name: "session", limit: 10, windowMs: 10 * 60 * 1000, key: (req) => `${clientIp(req)}:${req.user?.username || "anonymous"}` });
  const pairingLimit = createRateLimiter({ name: "pairing", limit: 5, windowMs: 10 * 60 * 1000, key: (req) => `${clientIp(req)}:${req.user?.username || "anonymous"}` });

  app.get("/api/auth/me", async (req, res) => {
    try {
      const users = await listUsers();
      const user = await currentUser(req);
      res.json({ authenticated: Boolean(user), configured: users.length > 0, username: user?.username || null, role: user?.role || null, registration: Boolean(process.env.INVITE_CODE) });
    } catch (error) {
      console.error("Admin user lookup failed:", error.message);
      res.status(503).json({ error: "user_store_unavailable" });
    }
  });

  app.post("/api/login", requireCsrf, loginLimit, async (req, res) => {
    try {
      const username = String(req.body?.username || "").trim().toLowerCase();
      const user = (await listUsers()).find((candidate) => candidate.username === username);
      if (!user || !validPassword(req.body?.password, user)) return res.status(401).json({ error: "invalid_credentials" });
      res.cookie("dm_auth", cookieFor(user.username, secret), cookieOptions).json({ ok: true, username: user.username });
    } catch (error) {
      console.error("Admin login lookup failed:", error.message);
      res.status(503).json({ error: "user_store_unavailable" });
    }
  });

  const registrationLocks = new Map();
  app.post("/api/register", requireCsrf, registerLimit, async (req, res) => {
    if (!process.env.INVITE_CODE || !safeEqual(req.body?.inviteCode, process.env.INVITE_CODE)) return res.status(403).json({ error: "invalid_invite" });
    const name = String(req.body?.username || "").trim().toLowerCase();
    const pass = String(req.body?.password || "");
    if (!/^[a-z0-9](?:[a-z0-9._-]{1,30}[a-z0-9])?$/.test(name) || pass.length < 10) return res.status(400).json({ error: "invalid_account" });
    const previous = registrationLocks.get(name) || Promise.resolve();
    const current = previous.catch(() => {}).then(async () => {
      try {
        if ((await listUsers()).some((user) => user.username === name)) return res.status(409).json({ error: "user_exists" });
        const hashed = passwordHash(pass);
        await persistUser({ username: name, role: "operator", ...hashed, createdAt: new Date().toISOString() });
        return res.status(201).json({ ok: true });
      } catch (error) {
        console.error("Admin registration failed:", error.message);
        return res.status(503).json({ error: "user_store_unavailable" });
      }
    });
    registrationLocks.set(name, current);
    current.finally(() => { if (registrationLocks.get(name) === current) registrationLocks.delete(name); }).catch(() => {});
    await current;
  });

  app.post("/api/logout", requireCsrf, (_req, res) => res.clearCookie("dm_auth", { path: "/" }).json({ ok: true }));

  app.get("/api/sessions", requireAuth, async (req, res) => {
    const sessions = [];
    for (const state of sessionStates.values()) {
      if (!visible(state, req.user)) continue;
      sessions.push({ id: state.id, label: state.label || null, mode: state.mode, status: state.socket ? "connected" : state.starting ? "starting" : "offline", qr: state.mode === "qr" && state.qr ? await QRCode.toDataURL(state.qr, { margin: 1, width: 280 }) : null, pairingCode: state.pairingCode || null, pairingError: state.pairingError ? "pairing_failed" : null });
    }
    res.json({ sessions });
  });

  app.post("/api/sessions", requireAuth, requireCsrf, sessionLimit, async (req, res) => {
    const rawId = String(req.body?.id || "").trim().toLowerCase();
    const mode = String(req.body?.mode || "qr").toLowerCase();
    const phoneNumber = String(req.body?.phoneNumber || "").replace(/\D/g, "");
    if (!/^[a-z0-9](?:[a-z0-9_-]{1,38}[a-z0-9])?$/.test(rawId) || !["qr", "pairing"].includes(mode)) return res.status(400).json({ error: "invalid_session" });
    if (mode === "pairing" && !/^\d{7,15}$/.test(phoneNumber)) return res.status(400).json({ error: "phone_required" });
    if (sessionStates.has(rawId)) return res.status(409).json({ error: "session_exists" });
    try {
      const state = await options.createSession({ id: rawId, mode, phoneNumber, owner: req.user.username });
      res.status(201).json({ ok: true, id: state.id });
    } catch (error) {
      console.error("Session creation failed:", error.message);
      res.status(500).json({ error: "session_creation_failed" });
    }
  });

  app.post("/api/sessions/:id/pairing", requireAuth, requireCsrf, pairingLimit, async (req, res) => {
    const state = sessionStates.get(req.params.id);
    if (!state || !visible(state, req.user)) return res.status(404).json({ error: "session_not_found" });
    const phone = String(req.body?.phoneNumber || "").replace(/\D/g, "");
    if (!state.socket || state.authState?.creds?.registered || !/^\d{7,15}$/.test(phone)) return res.status(400).json({ error: "invalid_session_or_phone" });
    try {
      const code = await state.socket.requestPairingCode(phone);
      state.pairingCode = code;
      state.pairingError = null;
      setTimeout(() => { if (state.pairingCode === code) state.pairingCode = null; }, 300000);
      res.json({ ok: true });
    } catch (error) {
      state.pairingError = error.message;
      console.error("Pairing failed:", error.message);
      res.status(502).json({ error: "pairing_failed" });
    }
  });

  app.delete("/api/sessions/:id", requireAuth, requireCsrf, async (req, res) => {
    const state = sessionStates.get(req.params.id);
    if (!state || !visible(state, req.user)) {
      return res.status(404).json({ error: "session_not_found" });
    }
    if (!options.deleteSession) {
      return res.status(501).json({ error: "delete_not_supported" });
    }
    try {
      await options.deleteSession(state.id);
      res.json({ ok: true });
    } catch (error) {
      console.error("Session deletion failed:", error.message);
      res.status(500).json({ error: "session_deletion_failed" });
    }
  });

  app.patch("/api/sessions/:id", requireAuth, requireCsrf, async (req, res) => {
    const state = sessionStates.get(req.params.id);
    if (!state || !visible(state, req.user)) {
      return res.status(404).json({ error: "session_not_found" });
    }
    const label = String(req.body?.label || "").trim().slice(0, 60);
    try {
      if (options.renameSession) {
        await options.renameSession(state.id, label || null);
      }
      state.label = label || null;
      res.json({ ok: true, label: state.label });
    } catch (error) {
      console.error("Session rename failed:", error.message);
      res.status(500).json({ error: "session_rename_failed" });
    }
  });

  app.use(express.static(path.join(__dirname)));
  const server = app.listen(port, host, () => console.log(`🌐 Interface Render : http://${host}:${port}`));
  return server;
}

module.exports = { startAdminServer };
