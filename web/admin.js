const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const QRCode = require("qrcode");
const cookieParser = require("cookie-parser");

function safeEqual(a, b) {
  const left = Buffer.from(String(a)); const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function passwordHash(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(String(password), salt, 64).toString("hex") };
}
function validPassword(password, user) { return safeEqual(passwordHash(password, user.salt).hash, user.hash); }
function readUsers(file) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return []; } }
function writeUsers(file, users) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(users, null, 2)); }
function cookieFor(username, secret) {
  const payload = Buffer.from(JSON.stringify({ username, exp: Date.now() + 86400000 })).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url"); return `${payload}.${signature}`;
}
function cookieUser(value, secret) {
  try { const [payload, signature] = String(value || "").split("."); const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url"); if (!payload || !safeEqual(signature, expected)) return null; const data = JSON.parse(Buffer.from(payload, "base64url").toString()); return data.exp > Date.now() ? data.username : null; } catch { return null; }
}

function startAdminServer(sessionStates, options = {}) {
  const app = express();
  const port = Number(options.port || process.env.PORT || 3000), host = process.env.HOST || "0.0.0.0";
  if (process.env.NODE_ENV === "production" && (!process.env.PANEL_SECRET || !process.env.PANEL_USER || !process.env.PANEL_PASSWORD)) throw new Error("PANEL_SECRET, PANEL_USER et PANEL_PASSWORD sont obligatoires en production");
  const secret = process.env.PANEL_SECRET || process.env.ADMIN_TOKEN || "dark-mini-md-change-this-secret";
  const usersPath = options.usersPath || path.join(process.cwd(), "users.json");
  const production = process.env.NODE_ENV === "production";
  const cookieOptions = { httpOnly: true, sameSite: "lax", secure: production, maxAge: 86400000, path: "/" };
  let users = readUsers(usersPath);
  const bootstrapUser = String(process.env.PANEL_USER || "").trim();
  if (bootstrapUser && process.env.PANEL_PASSWORD && !users.some(u => u.username === bootstrapUser)) { const h = passwordHash(process.env.PANEL_PASSWORD); users.push({ username: bootstrapUser, role: "owner", ...h, createdAt: new Date().toISOString() }); writeUsers(usersPath, users); }
  app.set("trust proxy", 1); app.use(express.json({ limit: "32kb" })); app.use(cookieParser());
  app.use((req, res, next) => { res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("X-Frame-Options", "DENY"); res.setHeader("Referrer-Policy", "no-referrer"); res.setHeader("Cache-Control", "no-store"); next(); });
  function currentUser(req) { const name = cookieUser(req.cookies.dm_auth, secret); return users.find(u => u.username === name) || null; }
  function requireAuth(req, res, next) { const user = currentUser(req); if (!user) return res.status(401).json({ error: "unauthorized" }); req.user = user; next(); }
  function visible(state, user) { return user.role === "owner" || state.owner === user.username; }

  app.get("/api/auth/me", (req, res) => { const user = currentUser(req); res.json({ authenticated: Boolean(user), configured: users.length > 0, username: user?.username || null, role: user?.role || null, registration: Boolean(process.env.INVITE_CODE) }); });
  app.post("/api/login", (req, res) => { const user = users.find(u => u.username === String(req.body?.username || "").trim()); if (!user || !validPassword(req.body?.password, user)) return res.status(401).json({ error: "invalid_credentials" }); res.cookie("dm_auth", cookieFor(user.username, secret), cookieOptions).json({ ok: true, username: user.username }); });
  app.post("/api/register", (req, res) => { if (!process.env.INVITE_CODE || !safeEqual(req.body?.inviteCode, process.env.INVITE_CODE)) return res.status(403).json({ error: "invalid_invite" }); const name = String(req.body?.username || "").trim().toLowerCase(); const pass = String(req.body?.password || ""); if (!/^[a-z0-9._-]{3,32}$/.test(name) || pass.length < 10) return res.status(400).json({ error: "invalid_account" }); if (users.some(u => u.username === name)) return res.status(409).json({ error: "user_exists" }); const h = passwordHash(pass); users.push({ username: name, role: "operator", ...h, createdAt: new Date().toISOString() }); writeUsers(usersPath, users); res.status(201).json({ ok: true }); });
  app.post("/api/logout", (_req, res) => res.clearCookie("dm_auth", { path: "/" }).json({ ok: true }));
  app.get("/api/sessions", requireAuth, async (req, res) => { const sessions = []; for (const state of sessionStates.values()) if (visible(state, req.user)) sessions.push({ id: state.id, mode: state.mode, status: state.socket ? "connected" : state.starting ? "starting" : "offline", qr: state.mode === "qr" && state.qr ? await QRCode.toDataURL(state.qr, { margin: 1, width: 280 }) : null, pairingCode: state.pairingCode || null, pairingError: state.pairingError || null }); res.json({ sessions }); });
  app.post("/api/sessions", requireAuth, async (req, res) => { const id = String(req.body?.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 40); const mode = String(req.body?.mode || "qr").toLowerCase(); const phoneNumber = String(req.body?.phoneNumber || "").replace(/\D/g, ""); if (!id || !["qr", "pairing"].includes(mode)) return res.status(400).json({ error: "invalid_session" }); if (mode === "pairing" && !phoneNumber) return res.status(400).json({ error: "phone_required" }); if (sessionStates.has(id)) return res.status(409).json({ error: "session_exists" }); try { const state = await options.createSession({ id, mode, phoneNumber, owner: req.user.username }); res.status(201).json({ ok: true, id: state.id }); } catch (error) { res.status(500).json({ error: "session_creation_failed", detail: error.message }); } });
  app.post("/api/sessions/:id/pairing", requireAuth, async (req, res) => { const state = sessionStates.get(req.params.id); if (!state || !visible(state, req.user)) return res.status(404).json({ error: "session_not_found" }); const phone = String(req.body?.phoneNumber || "").replace(/\D/g, ""); if (!state.socket) return res.status(409).json({ error: "session_not_ready" }); if (state.authState?.creds?.registered || !phone) return res.status(400).json({ error: "invalid_session_or_phone" }); try { const code = await state.socket.requestPairingCode(phone); state.pairingCode = code; state.pairingError = null; setTimeout(() => { if (state.pairingCode === code) state.pairingCode = null; }, 300000); res.json({ ok: true }); } catch (error) { state.pairingError = error.message; res.status(502).json({ error: "pairing_failed", detail: error.message }); } });
  app.use(express.static(path.join(__dirname)));
  app.listen(port, host, () => console.log(`🌐 Interface Render : http://${host}:${port}`));
}
module.exports = { startAdminServer };
