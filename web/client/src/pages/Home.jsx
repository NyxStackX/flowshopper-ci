import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchRecommendations } from '../api.js';
import Suggestions, { useRecommendations } from '../components/Suggestions.jsx';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';

export default function Home() {
  const { villagerId, profile, setConsent } = useVillager();
  const cart = useCart();
  const navigate = useNavigate();
  const personal = profile.consents.personalization;
  const [usualMessage, setUsualMessage] = useState('');
  // Popular is not personalized: the villager id only applies their declared allergens and diets.
  const [popular] = useRecommendations('popular', { user_id: villagerId, k: 5 });

  async function redoUsualCart() {
    setUsualMessage('');
    const answer = await fetchRecommendations('usual', { user_id: villagerId, k: 10 });
    const products = answer.items.filter((product) => product.in_stock);
    if (!answer.available) {
      setUsualMessage('Your usual cart cannot be prepared right now. You can still shop by aisle or search.');
      return;
    }
    if (!products.length) {
      setUsualMessage('You have no usual products yet. They appear after your first orders.');
      return;
    }
    cart.addMany(products);
    navigate('/cart', { state: { notice: `${products.length} usual products added. Check them before paying.` } });
  }

  return (
    <div className="stack">
      <section aria-labelledby="welcome" className="welcome">
        <div className="welcome__main">
          <p className="eyebrow">Your store</p>
          <h1 id="welcome" className="welcome__title">Your weekly shop, ready in one step.</h1>
          <p className="muted">Add your usual products in one go, change what you want, then pay.</p>
          <div className="row">
            {personal && <button type="button" className="button button--large" onClick={redoUsualCart}>Redo my usual cart</button>}
            <Link to="/aisles" className="button button--large button--ghost">Browse the aisles</Link>
          </div>
          {usualMessage && <p role="status" className="notice">{usualMessage}</p>}
        </div>
        <aside aria-labelledby="how" className="welcome__side">
          <h2 id="how" className="welcome__side-title">How suggestions work</h2>
          <p className="muted">They use only your past orders and what you told us. We never guess anything about your health.</p>
          <ul className="checks">
            <li>Every suggestion says why</li>
            <li>Hide any one you don't want</li>
            <li>Nothing added without you</li>
          </ul>
          {!personal && (
            <button type="button" className="button button--ghost" onClick={() => setConsent('personalization', true)}>
              Turn on personal suggestions
            </button>
          )}
          <Link to="/account" className="link-strong">Manage my preferences</Link>
        </aside>
      </section>

      {personal && (
        <>
          <Suggestions feature="buy_again" title="Don't forget"
            subtitle="Likely in your next order, from your recent purchases"
            params={{ user_id: villagerId, k: 5 }} />
          <Suggestions feature="usual" title="Your usual products"
            subtitle="What you buy most, recent orders first"
            params={{ user_id: villagerId, k: 5 }} />
        </>
      )}

      <Suggestions feature="popular" title="Popular on the island"
        subtitle="What villagers buy most this month"
        params={{ user_id: villagerId, k: 5 }} />

      {popular.status === 'unavailable' && (
        <p role="status" className="notice">Suggestions are not available right now. The store works as usual: browse the aisles or search.</p>
      )}
    </div>
  );
}
