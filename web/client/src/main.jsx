import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/bricolage-grotesque/standard.css';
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
