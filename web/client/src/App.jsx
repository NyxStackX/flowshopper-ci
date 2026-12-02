import { Link, Route, Routes } from 'react-router-dom';
import Header from './components/Header.jsx';
import { DEMO_VILLAGERS, useVillager } from './state/villager.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import Search from './pages/Search.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Account from './pages/Account.jsx';

function Footer() {
  const { villagerId, switchVillager } = useVillager();
  return (
    <footer className="footer">
      <div className="footer__inner">
        <span className="footer__brand">flowshopper</span>
        <Link to="/account">My data</Link>
        <label className="footer__demo">
          Demo sign-in
          <select value={villagerId} onChange={(event) => switchVillager(event.target.value)}>
            {DEMO_VILLAGERS.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </label>
      </div>
    </footer>
  );
}

function NotFound() {
  return (
    <div className="stack">
      <h1 className="title">Page not found</h1>
      <p><Link to="/">Back to the store</Link></p>
    </div>
  );
}

export default function App() {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Header />
      <main id="main" className="main" tabIndex="-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/aisles" element={<Catalog />} />
          <Route path="/aisles/:aisle" element={<Catalog />} />
          <Route path="/search" element={<Search />} />
          <Route path="/products/:id" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/account" element={<Account />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  );
}
