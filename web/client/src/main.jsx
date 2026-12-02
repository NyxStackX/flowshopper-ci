import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './styles.css';
import App from './App.jsx';
import { VillagerProvider } from './state/villager.jsx';
import { CartProvider } from './state/cart.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <VillagerProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </VillagerProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
