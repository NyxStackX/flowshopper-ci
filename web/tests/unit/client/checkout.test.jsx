// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import App from '../../../client/src/App.jsx';
import { flushEvents, track, trackRecommendation, trackSite } from '../../../client/src/events.js';
import { renderInStore } from './render.jsx';

const baguette = {
  id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', subcategory: 'Bakery',
  price_bells: 173, unit_price_bells: 173, unit_price_basis: 'per piece', in_stock: true, stock: 59,
  allergens: ['gluten'], labels: [], nutriscore: 'C', description: '',
};
const pending = { id: 'O-test-1', villager_id: 'V-0003', status: 'pending_payment', total_bells: 346, lines: [{ product_id: 'FS-0001', name: baguette.name, price_bells: 173, quantity: 2 }] };

// A WebSocket that never connects: the pages must work with polling alone.
class SilentSocket {
  constructor() { SilentSocket.opened += 1; }
  send() {}
  close() {}
}
SilentSocket.opened = 0;

const summary = {
  generated_at: '2026-12-05T09:00:00Z',
  sales: { revenue_bells: 900, paid_orders: 3, average_basket_bells: 300, pending_orders: 1, failed_orders: 0,
    hourly: [{ label: '09:00', revenue: 900 }], top_products: [{ name: 'Baguette', quantity: 4 }],
    low_stock: [{ id: 'FS-0002', name: 'Peas', stock: 0 }], recent_orders: [{ id: 'O-1', villager: 'V-0003', total_bells: 300, status: 'paid', simulated: true }] },
  villagers: { with_preferences: 2, allergens: [{ name: 'milk', count: 2 }], diets: [], favorite_aisles: [], erasures: 1 },
  data_flow: { collector: { received: 10, forwarded: 8, pending: 0, retries: 1, dropped: 0, rejected: 1, recoRejected: 0, duplicates: 1, recoDuplicates: 0, last_delivery: { ok: true } },
    events_by_type: [{ name: 'recommendation_shown', count: 6 }], payment_provider: 'simulated', live_backoffice_screens: 1 },
  recommendations: { by_feature: [{ feature: 'usual', shown: 6, clicked: 3, dismissed: 1, added: 2, click_rate: 50 }], total_shown: 6, total_clicked: 3, added_from_suggestions: 2 },
};

function respond(status, body) {
  return { ok: status < 400, status, json: async () => body };
}

beforeEach(() => {
  window.localStorage.clear();
  navigator.sendBeacon = vi.fn(() => true);
  vi.stubGlobal('WebSocket', SilentSocket);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  flushEvents();
});

describe('paying', () => {
  it('creates the order from the cart, then opens the test payment page', async () => {
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 2 }]));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
      if (url === '/api/orders') return respond(201, { order: pending, checkout_url: '/pay/O-test-1', provider: 'simulated' });
      if (url.startsWith('/api/payments/simulated')) return respond(200, { duplicate: false });
      return respond(200, url.startsWith('/api/orders/') ? pending : { items: [] });
    });
    renderInStore(<App />, { route: '/cart' });
    fireEvent.click(screen.getByRole('button', { name: /^Payer 3,46\s€$/ }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Paiement test' })).toBeTruthy());
    const order = fetchMock.mock.calls.find(([url]) => url === '/api/orders');
    expect(JSON.parse(order[1].body)).toEqual({ items: [{ product_id: 'FS-0001', quantity: 2 }], personalization: false });

    await waitFor(() => expect(screen.getByRole('button', { name: /^Payer 3,46\s€ \(test\)$/ })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Simuler une carte refusée' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) => url.includes('/simulated/') && options.body.includes('failed'))).toBe(true));
  });

  it('says why the payment could not start', async () => {
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 1 }]));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(409, { error: { code: 'out_of_stock', message: 'Only 0 left of Baguette.' } }));
    renderInStore(<App />, { route: '/cart' });
    fireEvent.click(screen.getByRole('button', { name: /^Payer 1,73\s€$/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Only 0 left of Baguette.'));
  });
});

describe('order page', () => {
  it('waits for the confirmation, then empties the cart', async () => {
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 2 }]));
    let status = 'pending_payment';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => respond(200, { ...pending, status }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderInStore(<App />, { route: '/orders/O-test-1' });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'En attente de la confirmation du paiement' })).toBeTruthy());
    expect(SilentSocket.opened).toBeGreaterThan(0);

    status = 'paid';
    await vi.advanceTimersByTimeAsync(4500);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Commande confirmée' })).toBeTruthy());
    expect(JSON.parse(window.localStorage.getItem('fs.cart.V-0003'))).toEqual([]);
    vi.useRealTimers();
  });

  it('keeps the cart when the payment was cancelled', async () => {
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 2 }]));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(200, pending));
    renderInStore(<App />, { route: '/orders/O-test-1?checkout=cancelled' });
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Paiement annulé' })).toBeTruthy());
    expect(JSON.parse(window.localStorage.getItem('fs.cart.V-0003'))).toHaveLength(1);
  });
});

describe('back-office', () => {
  it('shows the four views from the summary, with or without simulated traffic', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(200, summary));
    renderInStore(<App />, { route: '/backoffice', session: { villagerId: null, role: 'staff' } });
    await waitFor(() => expect(screen.getAllByText(/^9,00\s€$/).length).toBeGreaterThan(0));
    expect(screen.getByText('O-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: /Inclure le trafic simulé/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith('/api/backoffice/summary?simulated=exclude', undefined));

    fireEvent.click(screen.getByRole('link', { name: /Données villageois/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Données villageois' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /Flux de données/ }));
    expect(screen.getByText('Répond')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /Recommandations et usage/ }));
    expect(screen.getAllByText('50 %').length).toBeGreaterThan(0);
  });

  it('says when the figures cannot be loaded', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond(500, null));
    renderInStore(<App />, { route: '/backoffice', session: { villagerId: null, role: 'staff' } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain("n'ont pas pu être chargés"));
  });
});

describe('back-office sign-in', () => {
  it('asks the staff password before showing any figure', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (url === '/api/auth/staff'
      ? respond(401, { error: { code: 'invalid_credentials', message: 'Mot de passe du back-office incorrect.' } })
      : respond(200, summary)));
    renderInStore(<App />, { route: '/backoffice', session: { villagerId: 'V-0003', role: 'villager' } });
    expect(screen.getByRole('heading', { level: 1, name: 'Back-office' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Mot de passe du back-office'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrer' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('incorrect'));
    expect(fetchMock.mock.calls.some(([url]) => url.startsWith('/api/backoffice'))).toBe(false);
  });
});

describe('event queue', () => {
  const consented = { consents: { personalization: true, analytics: false } };

  it('sends events in batches, and only with the matching consent', () => {
    trackRecommendation(consented, 'V-0003', 'recommendation_shown', { productId: 'FS-0001', feature: 'usual' });
    trackSite(consented, 'page_viewed', { path: '/' });
    trackRecommendation({ consents: { personalization: false } }, 'V-0003', 'recommendation_shown', { productId: 'FS-0002', feature: 'usual' });
    expect(navigator.sendBeacon).not.toHaveBeenCalled();
    flushEvents();
    expect(navigator.sendBeacon).toHaveBeenCalledTimes(1);
  });

  it('sends at once when the queue is full', () => {
    for (let index = 0; index < 20; index += 1) track({ type: 'page_viewed', path: '/' });
    expect(navigator.sendBeacon).toHaveBeenCalledTimes(1);
  });
});
