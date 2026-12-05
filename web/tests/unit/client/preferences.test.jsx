// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import App from '../../../client/src/App.jsx';
import { dietNote } from '../../../client/src/pages/Product.jsx';
import { renderInStore } from './render.jsx';

const baguette = {
  id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', subcategory: 'Bakery',
  price_bells: 173, unit_price_bells: 173, unit_price_basis: 'per piece', in_stock: true, stock: 59,
  allergens: ['gluten'], labels: ['vegan'], nutriscore: 'C', description: 'A long baguette.',
};

// Answers by method and URL prefix, and records what was sent.
function storeFetch({ preferences = { saved: true, synced: true }, erase } = {}) {
  return vi.fn(async (url, options = {}) => {
    const method = options.method || 'GET';
    const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (method === 'PUT' && url.includes('/preferences')) return reply(200, preferences);
    if (method === 'DELETE') return erase || reply(200, { user_id: 'V-0003', erased: true, events_erased: 7 });
    if (url.startsWith('/api/aisles')) return reply(200, { items: [{ name: 'Bakery', count: 1 }, { name: 'Frozen', count: 3 }] });
    if (url.startsWith('/api/recommendations')) return reply(200, { available: true, items: [] });
    return reply(200, { count: 1, items: [baguette] });
  });
}

function saveProfile(profile) {
  window.localStorage.setItem('fs.profile.V-0003', JSON.stringify({
    onboarded: true, consents: { personalization: false, analytics: false }, diets: [], allergens: [], favoriteAisles: [],
    display: { largeText: false, largeButtons: false, fewerSuggestions: false }, ...profile,
  }));
}

function storedProfile() {
  return JSON.parse(window.localStorage.getItem('fs.profile.V-0003'));
}

beforeEach(() => {
  window.localStorage.clear();
  navigator.sendBeacon = vi.fn(() => true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.className = '';
});

describe('first visit', () => {
  it('invites a new villager to set up the store, and not once it is done', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    renderInStore(<App />);
    expect(screen.getByRole('link', { name: 'Régler ma boutique' }).getAttribute('href')).toBe('/welcome');
    cleanup();
    saveProfile({});
    renderInStore(<App />);
    expect(screen.queryByRole('link', { name: 'Régler ma boutique' })).toBeNull();
  });

  it('saves what the villager declares, sends it, then opens the store', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    renderInStore(<App />, { route: '/welcome' });
    fireEvent.click(screen.getByRole('checkbox', { name: /Lait/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Végan/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Boulangerie/ }));
    fireEvent.click(screen.getByRole('switch', { name: /Texte plus grand/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Commencer mes courses' }));

    await waitFor(() => expect(screen.getByText('Votre boutique est prête.')).toBeTruthy());
    expect(storedProfile()).toMatchObject({ onboarded: true, allergens: ['milk'], diets: ['vegan'], favoriteAisles: ['Bakery'] });
    const put = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT');
    expect(put[0]).toBe('/api/villagers/V-0003/preferences');
    expect(JSON.parse(put[1].body)).toEqual({ diets: ['vegan'], allergens: ['milk'], favorite_categories: ['Bakery'] });
    expect(document.documentElement.classList.contains('large-text')).toBe(true);
  });

  it('can be skipped', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    renderInStore(<App />, { route: '/welcome' });
    fireEvent.click(screen.getByRole('link', { name: 'Plus tard' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Vos courses de la semaine/ })).toBeTruthy());
    expect(storedProfile()).toMatchObject({ onboarded: true, allergens: [] });
  });
});

describe('account', () => {
  it('saves preferences, and says so when the suggestions cannot get them yet', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch({ preferences: { saved: true, synced: false } }));
    saveProfile({});
    renderInStore(<App />, { route: '/account' });
    fireEvent.click(screen.getByRole('checkbox', { name: /Arachides/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mes préférences' }));
    await waitFor(() => expect(screen.getByText(/enregistrées sur cet appareil/)).toBeTruthy());
    expect(storedProfile().allergens).toEqual(['peanuts']);
  });

  it('applies the display needs to the whole page', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    renderInStore(<App />, { route: '/account' });
    fireEvent.click(screen.getByRole('switch', { name: /Boutons plus grands/ }));
    expect(document.documentElement.classList.contains('large-buttons')).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: /Boutons plus grands/ }));
    expect(document.documentElement.classList.contains('large-buttons')).toBe(false);
  });

  it('puts the favourite aisles first on the home page', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    saveProfile({ favoriteAisles: ['Frozen'] });
    renderInStore(<App />);
    await waitFor(() => expect(screen.getByText('Votre rayon')).toBeTruthy());
    const tiles = within(screen.getByRole('region', { name: 'Nos rayons' })).getAllByRole('link');
    expect(tiles[0].textContent).toContain('Surgelés');
  });
});

describe('My data', () => {
  it('shows what is kept, then erases it after a confirmation', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    saveProfile({ allergens: ['milk'], diets: ['gluten_free'] });
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 2 }]));
    renderInStore(<App />, { route: '/account/data' });

    expect(screen.getByText('Lait')).toBeTruthy();
    expect(screen.getByText('Sans gluten')).toBeTruthy();
    expect(screen.getByText('2 articles')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Télécharger mes données' }).getAttribute('download')).toBe('flowshopper-V-0003.json');

    fireEvent.click(screen.getByRole('button', { name: 'Effacer mes données' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, tout effacer' }));
    await waitFor(() => expect(screen.getByText(/7 événements enregistrés/)).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith('/api/villagers/V-0003', { method: 'DELETE' });
    expect(storedProfile()).toMatchObject({ onboarded: false, allergens: [], diets: [] });
    expect(JSON.parse(window.localStorage.getItem('fs.cart.V-0003'))).toEqual([]);
  });

  it('erases nothing when the suggestion system cannot be reached', async () => {
    const erase = { ok: false, status: 503, json: async () => ({ error: { code: 'reco_unavailable', message: 'HTTP 500' } }) };
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch({ erase }));
    saveProfile({ allergens: ['milk'] });
    renderInStore(<App />, { route: '/account/data' });
    fireEvent.click(screen.getByRole('button', { name: 'Effacer mes données' }));
    fireEvent.click(screen.getByRole('button', { name: 'Oui, tout effacer' }));
    await waitFor(() => expect(screen.getByText(/Rien n'a été effacé/)).toBeTruthy());
    expect(storedProfile().allergens).toEqual(['milk']);
  });

  it('can be cancelled', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(storeFetch());
    renderInStore(<App />, { route: '/account/data' });
    fireEvent.click(screen.getByRole('button', { name: 'Effacer mes données' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('button', { name: 'Oui, tout effacer' })).toBeNull();
  });
});

describe('diet note on a product', () => {
  it('lists the declared diets the product is not labelled for', () => {
    expect(dietNote(baguette, ['vegan'])).toBeNull();
    expect(dietNote(baguette, ['vegan', 'gluten_free'])).toBe("Pas d'étiquette sans gluten, un régime que vous avez déclaré.");
  });
});
