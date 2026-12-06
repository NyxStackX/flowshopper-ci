// Web server entry point: loads the catalog and the server data, then serves the store,
// the back-office, the Stripe webhook and the live updates (WebSocket /ws) on SITE_PORT.
import fs from 'node:fs';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { config } from './config.js';
import { loadCatalog } from './catalog.js';
import { createApp } from './app.js';
import { createRecoClient } from './reco.js';
import { createStore } from './store.js';
import { createHub } from './realtime.js';

let catalog;
try {
  catalog = loadCatalog(config.catalogPath);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

if (config.stripeSecretKey && !config.stripeSecretKey.startsWith('sk_test_')) {
  console.error('STRIPE_SECRET_KEY must be a test key (sk_test_...). Live keys are refused.');
  process.exit(1);
}

// Ids of the villagers of the provided data (first column of the users CSV).
let knownVillagers = new Set();
try {
  knownVillagers = new Set(fs.readFileSync(config.usersPath, 'utf8').split('\n').slice(1)
    .map((line) => line.split(',')[0].trim()).filter(Boolean));
} catch {
  console.warn(`No villagers file at ${config.usersPath}: only new accounts can sign in.`);
}
const backofficePassword = config.backofficePassword || randomBytes(6).toString('hex');

const reco = createRecoClient({ baseUrl: config.recoApiUrl, timeoutMs: config.recoTimeoutMs });
const store = createStore({ file: config.dataFile });
const hub = createHub();
const app = createApp({
  catalog, clientDist: config.clientDist, reco, store, hub, publicUrl: config.publicUrl,
  stripe: { secretKey: config.stripeSecretKey, webhookSecret: config.stripeWebhookSecret },
  auth: { knownVillagers, demoPassword: config.demoPassword, backofficePassword, sessionSecret: config.sessionSecret },
});

const server = http.createServer(app);
hub.attach(server, { canSubscribe: app.locals.canSubscribe });
server.listen(config.sitePort, () => {
  const { provider } = app.locals.services.payments;
  console.log(`Flowshopper web server on http://localhost:${config.sitePort} (${catalog.length} products, recommendations from ${config.recoApiUrl}, payment: ${provider})`);
  if (config.demoPassword) console.log(`Demo sign-in: villagers V-0001 to V-${String(knownVillagers.size).padStart(4, '0')} with the password "${config.demoPassword}".`);
  if (!config.backofficePassword) console.log(`Back-office password for this run: ${backofficePassword} (set BACKOFFICE_PASSWORD to choose it).`);
});
