const assert = require("assert");
const oauth = require("../Level_4_Expert/Task_7_External_API_OAuth/services/oauthService");
const { createSlidingWindowLimiter } = require("../Level_4_Expert/Task_7_External_API_OAuth/middleware/rateLimiter");
const { LruTtlCache } = require("../Level_4_Expert/Task_8_Middleware_Jobs_Cache/cache/cacheStore");

// 1. OAuth state & code validation
const state = oauth.createOAuthState("local");
assert.strictEqual(oauth.consumeOAuthState(state, "other"), false);
assert.strictEqual(oauth.issueAuthorizationCode({ clientId: oauth.LOCAL_CLIENT_ID, redirectUri: "   ", scope: "read", user: { id: 1 } }), null);

const code = oauth.issueAuthorizationCode({
  clientId: oauth.LOCAL_CLIENT_ID,
  redirectUri: "http://localhost:3007/callback",
  scope: "read",
  user: { sub: "u1", name: "Tester" }
});
const token = oauth.exchangeLocalCode({
  code,
  clientId: oauth.LOCAL_CLIENT_ID,
  clientSecret: oauth.LOCAL_CLIENT_SECRET,
  redirectUri: "http://localhost:3007/callback"
});
assert.ok(token && token.access_token);
assert.strictEqual(oauth.lookupLocalUserByToken(token.access_token).sub, "u1");
assert.strictEqual(oauth.exchangeLocalCode({ code, clientId: oauth.LOCAL_CLIENT_ID, clientSecret: oauth.LOCAL_CLIENT_SECRET, redirectUri: "http://localhost:3007/callback" }), null);

// 2. OAuth session lifecycle
const sid = oauth.createSession({ sub: "u1" });
assert.strictEqual(oauth.getSession(sid).sub, "u1");
oauth.deleteSession(sid);
assert.strictEqual(oauth.getSession(sid), null);

// 3. Sliding window rate limiter
const limiter = createSlidingWindowLimiter({ windowMs: 1000, guestLimit: 1, authLimit: 2 });
const headers = {};
const res = { setHeader: (k, v) => { headers[k] = v; } };
let errSeen = null;
limiter({ headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" } }, res, (e) => { errSeen = e; });
assert.strictEqual(errSeen, undefined);
limiter({ headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" } }, res, (e) => { errSeen = e; });
assert.ok(errSeen && errSeen.statusCode === 429);

// 4. LRU TTL cache hardening
const cache = new LruTtlCache({ maxEntries: 2, defaultTtlMs: 5000 });
cache.set("a", 1);
cache.set("b", 2);
assert.strictEqual(cache.get("a").value, 1);
cache.set("c", 3);
assert.strictEqual(cache.get("b"), null);
cache.recordLatency(true, -5);
cache.recordLatency(true, Number.NaN);
cache.recordLatency(true, 4);
assert.strictEqual(cache.getSnapshot().avgHitMs, 4);

console.log("All Cognifyz Level 4 service verification assertions passed.");
