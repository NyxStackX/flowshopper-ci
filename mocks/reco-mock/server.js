// Mock of the recommendation API (CONTRACT.md, section 5), for the Web team.
// Same routes, same response and error formats as reco/src/api.py, with fixed data.
//
//   node mocks/reco-mock/server.js
//
// Environment variables:
//   RECO_MOCK_PORT   port to listen on (default 8000)
//   RECO_MOCK_MODE   normal (default) | slow (answers after 3 s) | error (always 503)
//                    "slow" and "error" let the site test its fallback without suggestions.

const http = require("http");
const { URL } = require("url");
const fixtures = require("./fixtures.json");

const CONTRACT_VERSION = "0.4.0";
const PORT = Number(process.env.RECO_MOCK_PORT || 8000);
const MODE = process.env.RECO_MOCK_MODE || "normal";
const MAX_K = 10;

const villagers = new Set(fixtures.villagers);
const dismissed = new Set(); // "user|feature|product"
const seenEvents = new Set();

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "X-Contract-Version": CONTRACT_VERSION,
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

function error(res, status, code, message) {
  send(res, status, { error: { code, message } });
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve(null);
      }
    });
  });
}

function parseK(url) {
  const k = url.searchParams.has("k") ? Number(url.searchParams.get("k")) : 5;
  return Number.isInteger(k) && k >= 1 && k <= MAX_K ? k : null;
}

function list(feature, userId, k) {
  return fixtures[feature]
    .filter((item) => !dismissed.has(`${userId}|${feature}|${item.product_id}`))
    .slice(0, k);
}

async function handle(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;

  if (path === "/health") {
    return send(res, 200, { status: "ok", contract_version: CONTRACT_VERSION, mock: true });
  }
  if (MODE === "error") {
    return error(res, 503, "service_unavailable", "Mock in error mode (RECO_MOCK_MODE=error).");
  }

  if (req.method === "GET" && path === "/v1/recommendations/popular") {
    const k = parseK(url);
    if (!k) return error(res, 400, "invalid_parameter", `k must be an integer between 1 and ${MAX_K}.`);
    const userId = url.searchParams.get("user_id");
    if (userId && !villagers.has(userId)) {
      return error(res, 404, "unknown_villager", `No villager with id ${userId}.`);
    }
    return send(res, 200, { feature: "popular", user_id: userId, items: list("popular", userId, k) });
  }

  const personal = path.match(/^\/v1\/recommendations\/(usual|buy_again|picked_for_you)$/);
  if (req.method === "GET" && personal) {
    const feature = personal[1];
    const k = parseK(url);
    if (!k) return error(res, 400, "invalid_parameter", `k must be an integer between 1 and ${MAX_K}.`);
    const userId = url.searchParams.get("user_id");
    if (!userId) return error(res, 400, "invalid_parameter", "user_id: Field required");
    if (!villagers.has(userId)) return error(res, 404, "unknown_villager", `No villager with id ${userId}.`);
    if (fixtures.new_villagers.includes(userId)) {
      return error(res, 422, "not_enough_history", `Villager ${userId} has no order yet: no ${feature} products to show.`);
    }
    return send(res, 200, { feature, user_id: userId, items: list(feature, userId, k) });
  }

  if (req.method === "GET" && path === "/v1/recommendations/similar") {
    const k = parseK(url);
    if (!k) return error(res, 400, "invalid_parameter", `k must be an integer between 1 and ${MAX_K}.`);
    const productId = url.searchParams.get("product_id");
    if (!productId) return error(res, 400, "invalid_parameter", "product_id: Field required");
    const userId = url.searchParams.get("user_id");
    if (userId && !villagers.has(userId)) return error(res, 404, "unknown_villager", `No villager with id ${userId}.`);
    const items = list("similar", userId, k + 1).filter((item) => item.product_id !== productId).slice(0, k);
    return send(res, 200, { feature: "similar", product_id: productId, user_id: userId, items });
  }

  if (req.method === "GET" && path === "/v1/recommendations/cold_start") {
    const k = parseK(url);
    if (!k) return error(res, 400, "invalid_parameter", `k must be an integer between 1 and ${MAX_K}.`);
    const userId = url.searchParams.get("user_id");
    if (!userId) return error(res, 400, "invalid_parameter", "user_id: Field required");
    if (!villagers.has(userId)) return error(res, 404, "unknown_villager", `No villager with id ${userId}.`);
    return send(res, 200, { feature: "cold_start", user_id: userId, items: list("cold_start", userId, k) });
  }

  if (req.method === "POST" && path === "/v1/villagers") {
    const body = await readJson(req);
    if (!body || !body.user_id) return error(res, 400, "invalid_parameter", "user_id: Field required");
    const created = !villagers.has(body.user_id);
    villagers.add(body.user_id);
    if (created) fixtures.new_villagers.push(body.user_id);
    return send(res, 201, { user_id: body.user_id, created });
  }

  const prefs = path.match(/^\/v1\/villagers\/([^/]+)\/preferences$/);
  if (req.method === "PUT" && prefs) {
    const userId = decodeURIComponent(prefs[1]);
    if (!villagers.has(userId)) return error(res, 404, "unknown_villager", `No villager with id ${userId}.`);
    const body = await readJson(req);
    if (!body) return error(res, 400, "invalid_parameter", "body: JSON required");
    return send(res, 200, { user_id: userId, diets: body.diets || [], allergens: body.allergens || [], favorite_categories: body.favorite_categories || [] });
  }

  const erase = path.match(/^\/v1\/villagers\/([^/]+)$/);
  if (req.method === "DELETE" && erase) {
    const userId = decodeURIComponent(erase[1]);
    if (!villagers.has(userId)) return error(res, 404, "unknown_villager", `No villager with id ${userId}.`);
    villagers.delete(userId);
    return send(res, 200, { user_id: userId, erased: true, events_erased: 0 });
  }

  if (req.method === "POST" && path === "/v1/stock") {
    const body = await readJson(req);
    if (!body || !body.product_id || !Number.isInteger(body.stock) || body.stock < 0) {
      return error(res, 400, "invalid_parameter", "product_id and a stock >= 0 are required.");
    }
    return send(res, 200, { product_id: body.product_id, stock: body.stock, in_stock: body.stock > 0 });
  }

  if (req.method === "POST" && path === "/v1/events") {
    const body = await readJson(req);
    if (!body || !Array.isArray(body.events)) return error(res, 400, "invalid_parameter", "events: Field required");
    let accepted = 0;
    let duplicates = 0;
    const rejected = [];
    body.events.forEach((event, index) => {
      if (!event.event_id) return rejected.push({ index, event_id: null, reason: "missing event_id" });
      if (seenEvents.has(event.event_id)) return duplicates++;
      if (!fixtures.event_types.includes(event.type)) {
        return rejected.push({ index, event_id: event.event_id, reason: `type must be one of ${fixtures.event_types.join(", ")}` });
      }
      seenEvents.add(event.event_id);
      if (event.type === "recommendation_dismissed") {
        dismissed.add(`${event.user_id}|${event.feature}|${event.product_id}`);
      }
      accepted++;
    });
    return send(res, 200, { accepted, duplicates, rejected });
  }

  return error(res, 404, "unknown_route", `${req.method} ${path} is not part of contract ${CONTRACT_VERSION}.`);
}

const server = http.createServer((req, res) => {
  const delay = MODE === "slow" ? 3000 : 0;
  setTimeout(() => handle(req, res), delay);
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Reco mock (contract ${CONTRACT_VERSION}, mode ${MODE}) on http://localhost:${PORT}`));
}

module.exports = server;
