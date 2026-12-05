// Web server entry point: loads the catalog and the server data, then serves the store,
// the back-office, the Stripe webhook and the live updates (WebSocket /ws) on SITE_PORT.
import http from 'node:http';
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

const reco = createRecoClient({ baseUrl: config.recoApiUrl, timeoutMs: config.recoTimeoutMs });
const store = createStore({ file: config.dataFile });
const hub = createHub();
const app = createApp({
  catalog, clientDist: config.clientDist, reco, store, hub, publicUrl: config.publicUrl,
  stripe: { secretKey: config.stripeSecretKey, webhookSecret: config.stripeWebhookSecret },
});

const server = http.createServer(app);
hub.attach(server);
server.listen(config.sitePort, () => {
  const { provider } = app.locals.services.payments;
  console.log(`Flowshopper web server on http://localhost:${config.sitePort} (${catalog.length} products, recommendations from ${config.recoApiUrl}, payment: ${provider})`);
});
