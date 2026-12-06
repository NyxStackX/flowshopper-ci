// Signed-in supertest agents for the server tests.
import request from 'supertest';

export const AUTH = {
  knownVillagers: new Set(['V-0003', 'V-0004', 'V-0005']),
  demoPassword: 'demo-pass',
  backofficePassword: 'staff-pass',
  sessionSecret: 'test-secret',
};

const agents = new WeakMap();

// An agent signed in as a villager of the data (demo password), or as the staff.
export async function as(app, who = 'V-0003') {
  if (!agents.has(app)) agents.set(app, new Map());
  const cache = agents.get(app);
  if (!cache.has(who)) {
    const agent = request.agent(app);
    const response = who === 'staff'
      ? await agent.post('/api/auth/staff').send({ password: AUTH.backofficePassword })
      : await agent.post('/api/auth/login').send({ villager_id: who, password: AUTH.demoPassword });
    if (response.status !== 200) throw new Error(`sign-in failed for ${who}: ${response.status}`);
    cache.set(who, agent);
  }
  return cache.get(who);
}
