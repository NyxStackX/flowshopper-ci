// Accounts and sessions.
//
// - Villagers of the provided data (V-0001 to V-1000) sign in with their id. Until they choose
//   their own password, the demo password (DEMO_PASSWORD) opens their account.
// - New villagers create an account: they get the next id (V-1001...) and choose a password.
// - The shop's staff opens the back-office with BACKOFFICE_PASSWORD.
//
// Passwords are hashed with scrypt and a random salt. The session is a cookie signed with
// HMAC-SHA256 (SESSION_SECRET), readable by the server only (httpOnly).
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'fs_session';
const SESSION_DAYS = 7;
const MIN_PASSWORD = 8;
const MAX_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MS = 60 * 1000;
const VILLAGER_ID = /^V-\d{4,}$/;

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 32).toString('hex') };
}

function samePassword(password, { salt, hash }) {
  const candidate = Buffer.from(hashPassword(password, salt).hash, 'hex');
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

function sameText(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

// Reads the cookies of a request without a dependency.
export function readCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index > 0) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

export class AuthError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createAuth({ store, knownVillagers = new Set(), demoPassword = '', backofficePassword = '', sessionSecret, now = () => Date.now() }) {
  const secret = sessionSecret || randomBytes(32).toString('hex');
  const accounts = store.data.accounts || (store.data.accounts = {});
  const attempts = new Map();

  function sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = createHmac('sha256', secret).update(body).digest('base64url');
    return `${body}.${signature}`;
  }

  // Returns { sub, role } from a valid, unexpired cookie, or null.
  function verify(token) {
    if (!token || !token.includes('.')) return null;
    const [body, signature] = token.split('.');
    const expected = createHmac('sha256', secret).update(body).digest('base64url');
    if (!sameText(signature, expected)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
      return payload.exp > now() ? { sub: payload.sub, role: payload.role } : null;
    } catch {
      return null;
    }
  }

  function sessionFor(sub, role) {
    return sign({ sub, role, exp: now() + SESSION_DAYS * 24 * 3600 * 1000 });
  }

  // A few failed tries a minute per address and account, against password guessing.
  function checkLimit(key) {
    const recent = (attempts.get(key) || []).filter((time) => now() - time < ATTEMPT_WINDOW_MS);
    attempts.set(key, recent);
    if (recent.length >= MAX_ATTEMPTS) throw new AuthError(429, 'too_many_attempts', 'Trop de tentatives. Réessayez dans une minute.');
  }

  function failed(key) {
    attempts.get(key).push(now());
  }

  function login(villagerId, password, client = '') {
    const key = `${client}:${villagerId}`;
    checkLimit(key);
    const account = accounts[villagerId];
    const valid = account
      ? samePassword(password || '', account)
      : Boolean(demoPassword) && knownVillagers.has(villagerId) && sameText(password || '', demoPassword);
    if (!valid) {
      failed(key);
      throw new AuthError(401, 'invalid_credentials', 'Identifiant ou mot de passe incorrect.');
    }
    return { villagerId, token: sessionFor(villagerId, 'villager') };
  }

  function register(password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
      throw new AuthError(400, 'weak_password', `Le mot de passe doit faire au moins ${MIN_PASSWORD} caractères.`);
    }
    const numbers = [...knownVillagers, ...Object.keys(accounts)]
      .filter((id) => VILLAGER_ID.test(id)).map((id) => Number(id.slice(2)));
    const villagerId = `V-${String(Math.max(1000, ...numbers) + 1).padStart(4, '0')}`;
    accounts[villagerId] = { ...hashPassword(password), created_at: new Date(now()).toISOString() };
    store.save();
    return { villagerId, token: sessionFor(villagerId, 'villager') };
  }

  // A villager of the provided data replaces the demo password with their own.
  function changePassword(villagerId, password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
      throw new AuthError(400, 'weak_password', `Le mot de passe doit faire au moins ${MIN_PASSWORD} caractères.`);
    }
    accounts[villagerId] = { ...accounts[villagerId], ...hashPassword(password), changed_at: new Date(now()).toISOString() };
    store.save();
  }

  function staffLogin(password, client = '') {
    const key = `${client}:staff`;
    checkLimit(key);
    if (!backofficePassword || !sameText(password || '', backofficePassword)) {
      failed(key);
      throw new AuthError(401, 'invalid_credentials', 'Mot de passe du back-office incorrect.');
    }
    return { token: sessionFor('staff', 'staff') };
  }

  function sessionOf(req) {
    return verify(readCookies(req.headers?.cookie)[SESSION_COOKIE]);
  }

  return {
    login, register, changePassword, staffLogin, sessionOf, verify,
    demoEnabled: Boolean(demoPassword),
    isKnown: (villagerId) => knownVillagers.has(villagerId) || Boolean(accounts[villagerId]),
  };
}

export function cookieHeader(token, { secure = false, clear = false } = {}) {
  const parts = [`${SESSION_COOKIE}=${clear ? '' : encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  parts.push(clear ? 'Max-Age=0' : `Max-Age=${SESSION_DAYS * 24 * 3600}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
