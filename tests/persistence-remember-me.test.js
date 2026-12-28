const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { buildServer, initializeDatabase } = require("../server");
const { REMEMBER_ME_TTL_MS, SESSION_TTL_MS } = require("../src/utils/auth");

async function startInstance(dbPath, missingUsersFile, messaging, spInitialPassword) {
  const db = await initializeDatabase(dbPath, missingUsersFile, { spInitialPassword });
  const server = buildServer(db, { messaging });
  await new Promise(resolve => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { db, server, baseUrl };
}

async function stopInstance(instance) {
  if (instance.server) await new Promise(resolve => instance.server.close(resolve));
  if (instance.db) instance.db.close();
}

async function call(baseUrl, route, { method = "GET", cookie = "", payload } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined
  });
  const setCookie = response.headers.get("set-cookie") || "";
  const nextCookie = setCookie ? setCookie.split(";")[0] : "";
  const result = await response.json();
  return { response, result, cookie: nextCookie, setCookie };
}

test("permanent account persistence and Remember Me across logout, 2FA, and server restart", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "findhope-persist-"));
  const dbPath = path.join(tempDir, "findhope.sqlite");
  const missingUsers = path.join(tempDir, "missing-citizens.json");
  const sentEmails = [];
  const sentSms = [];
  const messaging = {
    getStatus: () => ({ emailConfigured: true, smsConfigured: true, demoMode: false }),
    sendEmail: async msg => { sentEmails.push(msg); return { ok: true, provider: "mock" }; },
    sendSms: async msg => { sentSms.push(msg); return { ok: true, provider: "mock" }; }
  };
  const latestEmailOtp = email => [...sentEmails].reverse().find(m => m.to === email && m.payload?.code)?.payload?.code || "";
  const latestSmsOtp = phone => [...sentSms].reverse().find(m => m.to === phone && m.payload?.code)?.payload?.code || "";

  let app;
  try {
    const spPw = "SpPersist@2026!";
    app = await startInstance(dbPath, missingUsers, messaging, spPw);

    // 1. Register a citizen account and verify both OTPs
    const citizenEmail = "persist.citizen@example.com";
    const citizenPhone = "+919811112222";
    const citizenPw = "Citizen@2026!";
    const reg = await call(app.baseUrl, "/api/citizens/register", {
      method: "POST",
      payload: {
        name: "Persist Citizen",
        email: citizenEmail,
        phone: citizenPhone,
        password: citizenPw,
        confirmPassword: citizenPw,
        acceptTerms: true
      }
    });
    assert.equal(reg.response.status, 201);

    const storedCitizen = app.db.prepare("SELECT password_hash FROM citizens WHERE email = ?").get(citizenEmail);
    assert.ok(storedCitizen?.password_hash.startsWith("argon2id$"), "citizen password must be Argon2id hashed");
    assert.notEqual(storedCitizen.password_hash, citizenPw);

    await call(app.baseUrl, "/api/auth/otp/verify", {
      method: "POST",
      payload: { role: "citizen", email: citizenEmail, purpose: "verify_email", code: latestEmailOtp(citizenEmail) }
    });
    const phoneOk = await call(app.baseUrl, "/api/auth/otp/verify", {
      method: "POST",
      payload: { role: "citizen", email: citizenEmail, purpose: "verify_phone", code: latestSmsOtp(citizenPhone) }
    });
    assert.equal(phoneOk.result.accountActivated, true);

    // 2. Non-existent login must fail and must NEVER auto-create an account
    const badLogin = await call(app.baseUrl, "/api/citizens/login", {
      method: "POST",
      payload: { email: "ghost@example.com", password: "GhostPassword@1", rememberMe: true }
    });
    assert.equal(badLogin.response.status, 401);
    assert.equal(app.db.prepare("SELECT 1 FROM citizens WHERE email = ?").get("ghost@example.com"), undefined);

    // 3. Citizen login WITHOUT Remember Me -> session cookie (no Max-Age), ~8h DB expiry, remember_me = 0
    const shortLogin = await call(app.baseUrl, "/api/citizens/login", {
      method: "POST",
      payload: { email: citizenEmail, password: citizenPw, rememberMe: false }
    });
    assert.equal(shortLogin.response.status, 200);
    assert.match(shortLogin.setCookie, /HttpOnly/i);
    assert.match(shortLogin.setCookie, /SameSite=Strict/i);
    assert.doesNotMatch(shortLogin.setCookie, /Max-Age=/i);
    const shortSess = app.db.prepare("SELECT remember_me, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(shortLogin.result.user.id);
    assert.equal(shortSess.remember_me, 0);
    assert.ok(shortSess.expires_at - Date.now() <= SESSION_TTL_MS + 5000);

    // Logout must delete only the session and preserve the citizen account
    const logoutRes = await call(app.baseUrl, "/api/logout", {
      method: "POST",
      cookie: shortLogin.cookie,
      payload: {}
    });
    assert.equal(logoutRes.response.status, 200);
    assert.match(logoutRes.setCookie, /Max-Age=0/i);
    assert.ok(app.db.prepare("SELECT 1 FROM citizens WHERE email = ?").get(citizenEmail));

    // Re-login after logout WITHOUT re-registering, WITH Remember Me -> Max-Age=2592000 & 30d DB expiry
    const longLogin = await call(app.baseUrl, "/api/citizens/login", {
      method: "POST",
      payload: { email: citizenEmail, password: citizenPw, rememberMe: true }
    });
    assert.equal(longLogin.response.status, 200);
    assert.match(longLogin.setCookie, /Max-Age=2592000/);
    assert.match(longLogin.setCookie, /HttpOnly/i);
    assert.match(longLogin.setCookie, /SameSite=Strict/i);
    const longSess = app.db.prepare("SELECT remember_me, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(longLogin.result.user.id);
    assert.equal(longSess.remember_me, 1);
    assert.ok(longSess.expires_at - Date.now() > REMEMBER_ME_TTL_MS - 60_000);

    // 4. Register a police officer, approve via SP, and verify Remember Me survives 2FA + restart
    const officerEmail = "persist.officer@police.gov.in";
    const officerId = "FH-POL-99";
    const officerPw = "Officer@2026!";
    const pReg = await call(app.baseUrl, "/api/police/register", {
      method: "POST",
      payload: {
        name: "Inspector Persist",
        policeId: officerId,
        designation: "Inspector",
        station: "JAYANAGAR",
        email: officerEmail,
        phone: "+919822223333",
        password: officerPw,
        confirmPassword: officerPw,
        acceptTerms: true
      }
    });
    assert.equal(pReg.response.status, 201);
    const storedOfficer = app.db.prepare("SELECT id, password_hash FROM police_officers WHERE police_id = ?").get(officerId);
    assert.ok(storedOfficer?.password_hash.startsWith("argon2id$"), "police password must be Argon2id hashed");

    // SP login with rememberMe: true
    const spStep1 = await call(app.baseUrl, "/api/sp/login", {
      method: "POST",
      payload: { email: "spfindhope@gmail.com", spId: "SP-POLICE-01", password: spPw, rememberMe: true }
    });
    assert.equal(spStep1.result.requiresTwoFactor, true);
    const spStep2 = await call(app.baseUrl, "/api/auth/verify-2fa", {
      method: "POST",
      payload: { challengeId: spStep1.result.challengeId, code: latestEmailOtp("spfindhope@gmail.com") }
    });
    assert.equal(spStep2.response.status, 200);
    assert.match(spStep2.setCookie, /Max-Age=2592000/);

    // Approve the new officer
    const approve = await call(app.baseUrl, `/api/police/approvals/${storedOfficer.id}/decision`, {
      method: "POST",
      cookie: spStep2.cookie,
      payload: { decision: "approve", notes: "Verified for persistence test" }
    });
    assert.equal(approve.response.status, 200);

    // Police login with rememberMe: true -> 2FA -> verify persistent cookie
    const pStep1 = await call(app.baseUrl, "/api/police/login", {
      method: "POST",
      payload: { identifier: officerId, password: officerPw, rememberMe: true }
    });
    assert.equal(pStep1.result.requiresTwoFactor, true);
    const pStep2 = await call(app.baseUrl, "/api/auth/verify-2fa", {
      method: "POST",
      payload: { challengeId: pStep1.result.challengeId, code: latestEmailOtp(officerEmail) }
    });
    assert.equal(pStep2.response.status, 200);
    assert.match(pStep2.setCookie, /Max-Age=2592000/);

    // 5. Simulate full server restart & redeployment re-initialization
    await stopInstance(app);
    app = await startInstance(dbPath, missingUsers, messaging, spPw);

    // Both citizen and police persistent sessions AND accounts must still be valid after restart
    const cMe = await call(app.baseUrl, "/api/session", { cookie: longLogin.cookie });
    assert.equal(cMe.response.status, 200);
    assert.equal(cMe.result.user.email, citizenEmail);

    const pMe = await call(app.baseUrl, "/api/session", { cookie: pStep2.cookie });
    assert.equal(pMe.response.status, 200);
    assert.equal(pMe.result.user.policeId, officerId);

    const spMe = await call(app.baseUrl, "/api/session", { cookie: spStep2.cookie });
    assert.equal(spMe.response.status, 200);
    assert.equal(spMe.result.user.spId, "SP-POLICE-01");

    // Police logout preserves officer account and allows re-login
    const pLogout = await call(app.baseUrl, "/api/logout", {
      method: "POST",
      cookie: pStep2.cookie,
      payload: {}
    });
    assert.equal(pLogout.response.status, 200);
    assert.ok(app.db.prepare("SELECT 1 FROM police_officers WHERE police_id = ?").get(officerId));

    const pMeAfterLogout = await call(app.baseUrl, "/api/session", { cookie: pStep2.cookie });
    assert.equal(pMeAfterLogout.response.status, 200);
    assert.equal(pMeAfterLogout.result.user, null);

    // Citizen account can also log in again normally after logout + restart
    await call(app.baseUrl, "/api/logout", { method: "POST", cookie: longLogin.cookie, payload: {} });
    const cRelogin = await call(app.baseUrl, "/api/citizens/login", {
      method: "POST",
      payload: { email: citizenEmail, password: citizenPw, rememberMe: false }
    });
    assert.equal(cRelogin.response.status, 200);
    assert.equal(cRelogin.result.user.email, citizenEmail);
  } finally {
    await stopInstance(app);
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
