// All configuration comes from environment variables (see ../../.env.example).
// Nothing machine-specific is written in the code.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(webDir, '..');

// The .env file sits at the root of the repository, shared by every part.
dotenv.config({ path: path.join(repoDir, '.env') });

function resolveFromRepo(value, fallback) {
  const chosen = value || fallback;
  return path.isAbsolute(chosen) ? chosen : path.resolve(repoDir, chosen);
}

export const config = {
  sitePort: Number(process.env.SITE_PORT || 3000),
  catalogPath: resolveFromRepo(process.env.CATALOG_PATH, 'reco/data/flowshopper_catalog.csv'),
  clientDist: path.join(webDir, 'dist'),
  recoApiUrl: (process.env.RECO_API_URL || 'http://localhost:8000').replace(/\/$/, ''),
  recoTimeoutMs: Number(process.env.RECO_TIMEOUT_MS || 800),
  // Server data (orders, events, counters). Empty: kept in memory only.
  dataFile: process.env.DATA_FILE === '' ? null : resolveFromRepo(process.env.DATA_FILE, 'web/data/store.json'),
  // Address the browser uses, for Stripe's return pages. Empty: taken from each request.
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  // Stripe in test mode. Without the secret key, a simulated provider is used.
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  // Villagers of the provided data, who can sign in with the demo password.
  usersPath: resolveFromRepo(process.env.USERS_PATH, 'reco/data/flowshopper_users.csv'),
  // Opens the accounts of the provided villagers until they choose their own. Empty: off.
  demoPassword: process.env.DEMO_PASSWORD ?? 'flowshopper',
  // Password of the back-office. Empty: a random one is printed at start-up.
  backofficePassword: process.env.BACKOFFICE_PASSWORD || '',
  // Key that signs the session cookies. Empty: a random one, so sessions end at restart.
  sessionSecret: process.env.SESSION_SECRET || '',
};
