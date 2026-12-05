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
    expect(screen.getByText('173 bells')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add Coral Bay Gourmet Baguette 1 piece to cart' }));
    expect(screen.getByText('Cart: 1 items, 173 bells')).toBeTruthy();
  });

  it('replaces the button when the product is out of stock', () => {
    renderInStore(<ProductCard product={{ ...baguette, in_stock: false }} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Out of stock')).toBeTruthy();
  });

  it('shows the reason and a "Not now" button only for suggestions', () => {
    const onDismiss = vi.fn();
    renderInStore(<ProductCard product={baguette} reason="In 9 of your last 10 orders" onDismiss={onDismiss} />);
    expect(screen.getByText('In 9 of your last 10 orders')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Not now/ }));
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe('Home', () => {
  it('keeps working without suggestions when the recommendation system is down', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/': { available: false, items: [] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText(/Suggestions are not available right now/)).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Browse the aisles' })).toBeTruthy();
    expect(screen.queryByText("Don't forget")).toBeNull();
  });

  it('asks for consent before any personal suggestion', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/popular': { available: true, items: [{ ...baguette, reason: 'Bought by 220 villagers this month' }] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText('Bought by 220 villagers this month')).toBeTruthy());
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/usual'))).toBe(false);
    expect(screen.getByRole('button', { name: 'Turn on personal suggestions' })).toBeTruthy();
  });

  it('shows "Don\'t forget" with reasons, and "Not now" hides a suggestion and tells the system', async () => {
    givePersonalizationConsent();
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/buy_again': { available: true, items: [{ ...croissants, reason: 'You bought it in 9 of your last 10 orders' }] },
      '/api/recommendations/': { available: true, items: [] },
    }));
    renderInStore(<Home />);
    await waitFor(() => expect(screen.getByText("Don't forget")).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Not now: hide Flowshopper Basics Croissants/ }));
    expect(screen.queryByText("Don't forget")).toBeNull();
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

  it('"Redo my usual cart" adds the usual products in stock, then opens the cart', async () => {
    givePersonalizationConsent();
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
      '/api/recommendations/usual': { available: true, items: [baguette, { ...croissants, in_stock: false }] },
      '/api/recommendations/': { available: true, items: [] },
    }));
    render(
      <MemoryRouter initialEntries={['/']}>
        <VillagerProvider><CartProvider>
          <Routes><Route path="/" element={<Home />} /><Route path="/cart" element={<Cart />} /></Routes>
        </CartProvider></VillagerProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Redo my usual cart' }));
    await waitFor(() => expect(screen.getByText('1 usual products added. Check them before paying.')).toBeTruthy());
    expect(screen.getByRole('link', { name: 'Baguette 1 piece' })).toBeTruthy();
  });
});

describe('Cart', () => {
  it('changes quantities, totals and removes lines', () => {
    window.localStorage.setItem('fs.cart.V-0003', JSON.stringify([{ product: baguette, quantity: 2 }]));
    renderInStore(<Cart />);
    expect(screen.getByText('346 bells', { selector: '.cart__price' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'One more Coral Bay Gourmet Baguette 1 piece' }));
    expect(screen.getByText('519 bells', { selector: '.cart__price' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Coral Bay Gourmet Baguette 1 piece' }));
    expect(screen.getByText(/Your cart is empty/)).toBeTruthy();
  });
});

describe('Search', () => {
  it('says so when nothing matches', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({ '/api/products': { count: 0, items: [] } }));
    renderInStore(<Search />, { route: '/search?q=caviar', path: '/search' });
    await waitFor(() => expect(screen.getByText(/No product matches/)).toBeTruthy());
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
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Contains milk, an allergen you declared.'));
    await waitFor(() => expect(screen.getByText('Replace with')).toBeTruthy());
  });

  it('builds the warning only from declared allergens', () => {
    expect(allergenWarning(croissants, [])).toBeNull();
    expect(allergenWarning(croissants, ['fish'])).toBeNull();
    expect(allergenWarning({ ...croissants, allergens: null }, ['fish']).title).toBe('Allergens unknown.');
    expect(allergenWarning(croissants, ['milk', 'eggs']).title).toBe('Contains eggs, milk, allergens you declared.');
  });
});
