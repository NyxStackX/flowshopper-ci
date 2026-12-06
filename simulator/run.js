#!/usr/bin/env node
// Traffic simulator: plays villager sessions against the running store, so the back-office
// has live activity to show. Every order and event it creates is marked "simulated": the
// back-office can leave it out, and it never reaches the recommendation models.
//
//   node simulator/run.js [--url http://localhost:3000] [--sessions 20] [--delay 1500] [--villagers 5] [--password ...]
//
// --password: the back-office password (or BACKOFFICE_PASSWORD from .env): simulated
// traffic is only accepted from the shop's staff session.
//
// --villagers: how many villagers to play, from V-0001. 5 by default, the ones the mock
// knows; up to 1000 with the real recommendation system.
//
// See docs/SIMULATOR.md. Node 20+, no dependency.
import { readFileSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean)
  .map((part) => part.trim().split(/\s+/)).map(([key, value]) => [key, value ?? 'true']));
const BASE = (args.url || process.env.SITE_URL || `http://localhost:${process.env.SITE_PORT || 3000}`).replace(/\/$/, '');
const SESSIONS = Number(args.sessions || 20);
const DELAY_MS = Number(args.delay || 1500);
const VILLAGERS = Math.min(1000, Number(args.villagers || 5));
const PASSWORD = args.password || process.env.BACKOFFICE_PASSWORD || readEnvPassword();
let cookie = '';

// Reads BACKOFFICE_PASSWORD from the .env file at the root, without a dependency.
function readEnvPassword() {
  try {
    const line = readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').find((row) => row.startsWith('BACKOFFICE_PASSWORD='));
    return line ? line.slice('BACKOFFICE_PASSWORD='.length).trim() : '';
  } catch {
    return '';
  }
}

const { profiles } = JSON.parse(readFileSync(new URL('./profiles.json', import.meta.url), 'utf8'));

const SEARCHES = ['bread', 'milk', 'apple', 'coffee', 'pasta', 'cheese', 'shampoo', 'rice'];
const STEPS = { minimal: 1, few: 2, regular: 3, many: 5 };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (probability) => Math.random() < probability;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...options.headers },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message || `HTTP ${response.status} on ${path}`);
  return body;
}

function event(type, villager, productId, feature) {
  return { event_id: crypto.randomUUID(), type, user_id: villager, product_id: productId, ...(feature ? { feature } : {}), timestamp: new Date().toISOString() };
}

async function session(number) {
  const profile = pick(profiles);
  const villager = `V-${String(1 + Math.floor(Math.random() * VILLAGERS)).padStart(4, '0')}`;
  const events = [];
  const cart = new Map();
  const add = (product, feature) => {
    if (!product.in_stock) return;
    cart.set(product.id, (cart.get(product.id) || 0) + 1);
    events.push(event('added_to_cart', villager, product.id, feature));
  };

  for (let step = 0; step < STEPS[profile.steps]; step += 1) {
    const feature = profile.redoes_usual_cart ? 'usual' : pick(['popular', 'usual', 'buy_again']);
    const answer = await api(`/api/recommendations/${feature}?user_id=${villager}&k=6`);
    for (const product of answer.items) {
      events.push(event('recommendation_shown', villager, product.id, feature));
      if (profile.dismisses_suggestions && chance(0.3)) events.push(event('recommendation_dismissed', villager, product.id, feature));
      else if (chance(profile.redoes_usual_cart ? 0.8 : 0.25)) {
        events.push(event('recommendation_clicked', villager, product.id, feature));
        add(product, feature);
      }
    }
    if (!profile.uses_recommendations_only && (profile.searches || chance(0.4))) {
      const found = (await api(`/api/products?q=${pick(SEARCHES)}`)).items;
      if (found.length && chance(0.6)) add(pick(found.slice(0, 10)));
    }
  }

  await api('/api/events', { method: 'POST', body: { events, simulated: true } });
  let outcome = 'no order';
  if (cart.size) {
    const items = [...cart].map(([product_id, quantity]) => ({ product_id, quantity }));
    try {
      const { order } = await api('/api/orders', { method: 'POST', body: { villager_id: villager, items, personalization: true, simulated: true } });
      const result = chance(0.9) ? 'succeeded' : 'failed';
      await api(`/api/payments/simulated/${order.id}`, { method: 'POST', body: { outcome: result } });
      outcome = `order ${order.id}, ${(order.total_bells / 100).toFixed(2)} €, payment ${result}`;
    } catch (error) {
      outcome = `order refused: ${error.message}`;
    }
  }
  console.log(`#${number} ${profile.name} as ${villager}: ${events.length} events, ${outcome}`);
}

const staff = await fetch(`${BASE}/api/auth/staff`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }),
}).catch((error) => ({ ok: false, statusText: error.message }));
if (!staff.ok) {
  console.error('The back-office password is needed: --password ... or BACKOFFICE_PASSWORD in .env (the store prints it at start-up).');
  process.exit(1);
}
cookie = staff.headers.get('set-cookie').split(';')[0];

console.log(`Simulating ${SESSIONS} sessions on ${BASE}, one every ${DELAY_MS} ms. Marked as simulated.`);
for (let number = 1; number <= SESSIONS; number += 1) {
  try {
    await session(number);
  } catch (error) {
    console.log(`#${number} failed: ${error.message}`);
  }
  if (number < SESSIONS) await wait(DELAY_MS);
}
