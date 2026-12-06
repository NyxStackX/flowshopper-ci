// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VillagerProvider } from '../../../client/src/state/villager.jsx';
import { CartProvider, useCart } from '../../../client/src/state/cart.jsx';
import ProductCard from '../../../client/src/ProductCard.jsx';
import Home from '../../../client/src/pages/Home.jsx';
import Cart from '../../../client/src/pages/Cart.jsx';
import Search from '../../../client/src/pages/Search.jsx';
import Product, { allergenWarning } from '../../../client/src/pages/Product.jsx';
import { fakeFetch, renderInStore } from './render.jsx';

const baguette = {
  id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', subcategory: 'Bakery',
  price_bells: 173, unit_price_bells: 173, unit_price_basis: 'per piece', in_stock: true, stock: 59,
  allergens: ['gluten'], labels: ['vegan'], nutriscore: 'C', description: 'A long baguette.',
};
const croissants = {
  ...baguette, id: 'FS-0016', name: 'Flowshopper Basics Croissants pack of 4', brand: 'Flowshopper Basics',
  price_bells: 201, allergens: ['eggs', 'gluten', 'milk'],
};

function CartCount() {
  const { count, total } = useCart();
  return <p>Cart: {count} items, {total} bells</p>;
}

beforeEach(() => {
  window.localStorage.clear();
  navigator.sendBeacon = vi.fn(() => true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function givePersonalizationConsent(villager = 'V-0003') {
  window.localStorage.setItem(`fs.profile.${villager}`, JSON.stringify({
    consents: { personalization: true, analytics: false }, diets: [], allergens: [],
    display: { largeText: false, largeButtons: false, fewerSuggestions: false },
  }));
}

describe('ProductCard', () => {
  it('shows the brand once, the short name, the price and a readable add button', () => {
    renderInStore(<><ProductCard product={baguette} /><CartCount /></>);
    expect(screen.getByRole('link', { name: 'Baguette 1 piece' })).toBeTruthy();
    expect(screen.getByText(/^1,73\s€$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter Coral Bay Gourmet Baguette 1 piece au panier' }));
    expect(screen.getByText('Cart: 1 items, 173 bells')).toBeTruthy();
  });

  it('replaces the button when the product is out of stock', () => {
    renderInStore(<ProductCard product={{ ...baguette, in_stock: false }} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Rupture de stock')).toBeTruthy();
  });

  it('shows the reason and a "Not now" button only for suggestions', () => {
    const onDismiss = vi.fn();
    renderInStore(<ProductCard product={baguette} reason="In 9 of your last 10 orders" onDismiss={onDismiss} />);
    expect(screen.getByText('Dans 9 de vos 10 dernières commandes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pas maintenant/ }));
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe('Home', () => {
  it('keeps working without suggestions when the recommendation system is down', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/': { available: false, items: [] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText(/Les suggestions ne sont pas disponibles pour le moment/)).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Parcourir les rayons' })).toBeTruthy();
    expect(screen.queryByText("N'oubliez pas")).toBeNull();
  });

  it('asks for consent before any personal suggestion', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/popular': { available: true, items: [{ ...baguette, reason: 'Bought by 220 villagers this month' }] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText('Acheté par 220 villageois ce mois-ci')).toBeTruthy());
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/usual'))).toBe(false);
    expect(screen.getByRole('button', { name: 'Activer les suggestions personnelles' })).toBeTruthy();
  });

  it('shows "Don\'t forget" with reasons, and "Not now" hides a suggestion and tells the system', async () => {
    givePersonalizationConsent();
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/buy_again': { available: true, items: [{ ...croissants, reason: 'You bought it in 9 of your last 10 orders' }] },
      '/api/recommendations/': { available: true, items: [] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText("N'oubliez pas")).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Pas maintenant : masquer Flowshopper Basics Croissants/ }));
    expect(screen.queryByText("N'oubliez pas")).toBeNull();
    expect(navigator.sendBeacon).toHaveBeenCalledTimes(1);
    const blob = navigator.sendBeacon.mock.calls[0][1];
    const sent = JSON.parse(await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsText(blob);
    }));
    // The "shown" event waiting in the queue leaves in the same batch as the dismissal.
    expect(sent.events.map((event) => event.type)).toEqual(['recommendation_shown', 'recommendation_dismissed']);
    expect(sent.events[1]).toMatchObject({ type: 'recommendation_dismissed', user_id: 'V-0003', product_id: 'FS-0016', feature: 'buy_again' });
  });

  it('shows "Picked for you" to a villager with orders, and "To get started" to a new one', async () => {
    givePersonalizationConsent();
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/picked_for_you': { available: true, items: [{ ...croissants, reason: 'similar to Golden apples, which you buy' }] },
      '/api/recommendations/cold_start': { available: true, items: [{ ...baguette, reason: 'popular on the island' }] },
      '/api/recommendations/': { available: true, items: [] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText('Choisis pour vous')).toBeTruthy());
    expect(screen.getByText('Proche de Golden apples, que vous achetez')).toBeTruthy();
    expect(screen.queryByText('Pour bien commencer')).toBeNull();
    cleanup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/cold_start': { available: true, items: [{ ...baguette, reason: 'popular on the island, in Bakery, which you said you like' }] },
      '/api/recommendations/': { available: true, items: [] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText('Pour bien commencer')).toBeTruthy());
    expect(screen.getByText("Populaire sur l'île, au rayon Boulangerie, que vous aimez")).toBeTruthy();
    expect(screen.queryByText('Choisis pour vous')).toBeNull();
  });

  it('"Redo my usual cart" adds the usual products in stock, then opens the cart', async () => {
    givePersonalizationConsent();
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/usual': { available: true, items: [baguette, { ...croissants, in_stock: false }] },
      '/api/recommendations/': { available: true, items: [] },
    }));
    render(
      <MemoryRouter initialEntries={['/']}>
        <VillagerProvider initialSession={{ villagerId: 'V-0003' }}><CartProvider>
          <Routes><Route path="/" element={<Home />} /><Route path="/cart" element={<Cart />} /></Routes>
        </CartProvider></VillagerProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Refaire mon panier habituel' }));
    await waitFor(() => expect(screen.getByText('1 produit habituel ajouté. Vérifiez votre panier avant de payer.')).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Baguette 1 piece' })).toBeTruthy();
  });
});

describe('Cart', () => {
  it('changes quantities, totals and removes lines', () => {
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 2 }]));
    renderInStore(<Cart />);
    expect(screen.getByText(/^3,46\s€$/, { selector: '.cart__price' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Un de plus : Coral Bay Gourmet Baguette 1 piece' }));
    expect(screen.getByText(/^5,19\s€$/, { selector: '.cart__price' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer Coral Bay Gourmet Baguette 1 piece' }));
    expect(screen.getByText(/Votre panier est vide/)).toBeTruthy();
  });
});

describe('Search', () => {
  it('says so when nothing matches', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({ '/api/products': { count: 0, items: [] } }));
    renderInStore(<Search />, { route: '/search?q=caviar', path: '/search' });
    await waitFor(() => expect(screen.getByText(/Aucun produit ne correspond/)).toBeTruthy());
  });
});

describe('Product page', () => {
  it('warns about a declared allergen and offers replacements', async () => {
    window.localStorage.setItem('fs.profile.V-0003', JSON.stringify({
      consents: { personalization: false, analytics: false }, diets: [], allergens: ['milk'],
      display: { largeText: false, largeButtons: false, fewerSuggestions: false },
    }));
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/products/FS-0016': croissants,
      '/api/recommendations/similar': { available: true, items: [{ ...baguette, reason: 'Breakfast bread, no milk' }] },
    }));
    renderInStore(<Product />, { route: '/products/FS-0016', path: '/products/:id' });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Contient : lait, un allergène que vous avez déclaré.'));
    await waitFor(() => expect(screen.getByText('Remplacer par')).toBeTruthy());
  });

  it('builds the warning only from declared allergens', () => {
    expect(allergenWarning(croissants, [])).toBeNull();
    expect(allergenWarning(croissants, ['fish'])).toBeNull();
    expect(allergenWarning({ ...croissants, allergens: null }, ['fish']).title).toBe('Allergènes inconnus.');
    expect(allergenWarning(croissants, ['milk', 'eggs']).title).toBe('Contient : œufs, lait, des allergènes que vous avez déclarés.');
  });
});
