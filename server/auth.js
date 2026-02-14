const crypto = require('crypto');

const SESSION_SECRET = process.env.SESSION_SECRET || 'openclaw-manager-dev-secret';
const SESSION_COOKIE = 'openclaw_mgr_session';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const sessions = new Map();

function createSessionId() {
  return crypto.randomBytes(24).toString('base64url');
}

function getSessionFromCookie(cookieHeader) {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;
  const sessionId = match[1].trim();
  return sessions.get(sessionId) || null;
}

function setSession(data) {
  const id = createSessionId();
  sessions.set(id, { ...data, createdAt: Date.now() });
  return id;
}

function deleteSession(sessionId) {
  sessions.delete(sessionId);
}

function getSessionCookie(sessionId) {
  return `${SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; Max-Age=${SESSION_MAX_AGE_MS / 1000}; SameSite=Lax`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0`;
}

// Prune old sessions periodically
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions.entries()) {
    if (now - (s.createdAt || 0) > SESSION_MAX_AGE_MS) sessions.delete(id);
  }
}, 60 * 60 * 1000);

module.exports = {
  getSessionFromCookie,
  setSession,
  deleteSession,
  getSessionCookie,
  clearSessionCookie,
  SESSION_COOKIE,
};
