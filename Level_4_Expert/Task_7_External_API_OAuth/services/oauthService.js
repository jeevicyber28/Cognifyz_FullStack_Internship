const crypto = require("crypto");

const LOCAL_CLIENT_ID = "skyline-brief-web";
const LOCAL_CLIENT_SECRET = "skyline-local-oauth-secret";

const pendingStates = new Map();
const authCodes = new Map();
const activeTokens = new Map();
const sessions = new Map();

function timingSafeEqualStrings(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function pruneExpired(map, now = Date.now()) {
  for (const [k, v] of map.entries()) {
    if (v.expiresAt !== undefined && v.expiresAt <= now) {
      map.delete(k);
    }
  }
}

function createOAuthState(provider) {
  pruneExpired(pendingStates);
  const state = crypto.randomBytes(16).toString("hex");
  pendingStates.set(state, { provider, expiresAt: Date.now() + 10 * 60 * 1000 });
  return state;
}

function consumeOAuthState(state, expectedProvider) {
  const entry = pendingStates.get(state);
  pendingStates.delete(state);
  if (!entry || entry.provider !== expectedProvider) {
    return false;
  }
  return entry.expiresAt > Date.now();
}

function issueAuthorizationCode({ clientId, redirectUri, scope, user }) {
  if (clientId !== LOCAL_CLIENT_ID || typeof redirectUri !== "string" || !redirectUri.trim()) {
    return null;
  }
  pruneExpired(authCodes);
  const code = crypto.randomBytes(18).toString("hex");
  authCodes.set(code, {
    clientId,
    redirectUri,
    scope,
    user,
    expiresAt: Date.now() + 5 * 60 * 1000
  });
  return code;
}

function exchangeLocalCode({ code, clientId, clientSecret, redirectUri }) {
  const record = authCodes.get(code);
  authCodes.delete(code);

  if (!record || record.expiresAt <= Date.now()) {
    return null;
  }
  if (
    record.clientId !== clientId ||
    !timingSafeEqualStrings(clientSecret, LOCAL_CLIENT_SECRET) ||
    record.redirectUri !== redirectUri
  ) {
    return null;
  }

  pruneExpired(activeTokens);
  const accessToken = crypto.randomBytes(24).toString("hex");
  activeTokens.set(accessToken, {
    user: record.user,
    scope: record.scope,
    issuedAt: Date.now(),
    expiresAt: Date.now() + 3600 * 1000
  });

  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 3600,
    scope: record.scope
  };
}

function lookupLocalUserByToken(accessToken) {
  const entry = activeTokens.get(accessToken);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    activeTokens.delete(accessToken);
    return null;
  }
  return { ...entry.user, scope: entry.scope };
}

function createSession(user) {
  pruneExpired(sessions);
  const sid = crypto.randomBytes(20).toString("hex");
  sessions.set(sid, { user, createdAt: Date.now(), expiresAt: Date.now() + 24 * 3600 * 1000 });
  return sid;
}

function getSession(sid) {
  if (!sid) return null;
  const entry = sessions.get(sid);
  if (!entry) return null;
  if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return entry.user;
}

function deleteSession(sid) {
  if (sid) sessions.delete(sid);
}

module.exports = {
  LOCAL_CLIENT_ID,
  LOCAL_CLIENT_SECRET,
  createOAuthState,
  consumeOAuthState,
  issueAuthorizationCode,
  exchangeLocalCode,
  lookupLocalUserByToken,
  createSession,
  getSession,
  deleteSession
};
