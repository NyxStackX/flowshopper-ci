import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchAisles, fetchRecommendations } from '../api.js';
import Suggestions, { useRecommendations } from '../components/Suggestions.jsx';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { AisleArt, Icon } from '../visual.jsx';

// Three drawn cards in the hero, for decoration only.
function HeroStack() {
  const cards = [
    { icon: 'Bread', tint: 'peach', name: 'Baguette', price: '173 bells' },
    { icon: 'Cherries', tint: 'rose', name: 'Strawberries', price: '320 bells' },
    { icon: 'Cheese', tint: 'butter', name: 'Brie', price: '410 bells' },
  ];
  return (
    <div className="hero__stack" aria-hidden="true">
      {cards.map((card, index) => (
        <div key={card.name} className={`hero-card hero-card--${index}`}>
          <span className={`hero-card__art art--${card.tint}`}>
            <Icon name={card.icon} weight="duotone" size={44} className="art__icon" />
          </span>
          <span className="hero-card__name">{card.name}</span>
          <span className="hero-card__price">{card.price}</span>
        </div>
      ))}
    </div>
  );
}

function AisleGrid({ favorites }) {
  const [aisles, setAisles] = useState([]);
  useEffect(() => {
    let alive = true;
    fetchAisles().then((items) => alive && setAisles(items)).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!aisles.length) return null;
  return (
    <section aria-labelledby="aisles-title" className="band band--white">
      <div className="container">
        <h2 id="aisles-title" className="band__title">Shop by aisle</h2>
        <p className="band__subtitle">Find what you need in two clicks</p>
        <ul className="aisle-grid">
          {[...aisles].sort((a, b) => favorites.includes(b.name) - favorites.includes(a.name)).map(({ name, count }) => (
            <li key={name}>
              <Link to={`/aisles/${encodeURIComponent(name)}`} className={`aisle-tile${favorites.includes(name) ? ' aisle-tile--favorite' : ''}`}>
                {favorites.includes(name) && <span className="aisle-tile__badge">Your aisle</span>}
                <AisleArt aisle={name} />
                <span className="aisle-tile__name">{name}</span>
                <span className="aisle-tile__count">{count} products</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const PROMISES = [
  { icon: 'Sparkle', title: 'Suggestions that say why', text: 'Each suggestion comes with its reason: an order you repeat, a product you often forget, what the island buys.' },
  { icon: 'HandHeart', title: 'You stay in control', text: 'Hide any suggestion with "Not now". Personal suggestions stay off until you turn them on.' },
  { icon: 'ShieldCheck', title: 'Your allergies first', text: 'Products with an allergen you declared are flagged, and never suggested to you.' },
  { icon: 'Lightning', title: 'Always open', text: 'If suggestions are down, the store keeps working: search, aisles and cart as usual.' },
];

export default function Home() {
  const { villagerId, profile, setConsent } = useVillager();
  const cart = useCart();
  const navigate = useNavigate();
  const { state } = useLocation();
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
    <>
      <section aria-labelledby="welcome" className="hero">
        <div className="container hero__inner">
          <div className="hero__text">
            <p className="pill"><Icon name="Basket" size={16} weight="bold" />Shopping as {villagerId}</p>
            <h1 id="welcome" className="hero__title">Your weekly shop, ready in one step</h1>
            <p className="hero__lead">Add your usual products in one go, change what you want, then pay. Fresh from the island, every week.</p>
            <div className="row">
              {personal && (
                <button type="button" className="button button--dark button--large" onClick={redoUsualCart}>
                  <Icon name="ClockCounterClockwise" size={20} />Redo my usual cart
                </button>
              )}
              <Link to="/aisles" className="button button--outline button--large">Browse the aisles</Link>
            </div>
            {usualMessage && <p role="status" className="notice">{usualMessage}</p>}
          </div>
          <HeroStack />
        </div>
      </section>

      {state?.notice && (
        <div className="container"><p role="status" className="notice">{state.notice}</p></div>
      )}

      {!profile.onboarded && (
        <section aria-labelledby="first-visit-title" className="container">
          <div className="first-visit">
            <span className="aisle-art art--mint" aria-hidden="true"><Icon name="HandHeart" size={34} weight="duotone" className="art__icon" /></span>
            <div>
              <h2 id="first-visit-title" className="first-visit__title">First visit? Set up your store in one minute</h2>
              <p>Tell us your allergies, your diet and your favourite aisles. Only what you want.</p>
            </div>
            <Link to="/welcome" className="button button--dark">Set up my store</Link>
          </div>
        </section>
      )}

      {!personal && (
        <section aria-labelledby="consent-title" className="container">
          <div className="consent-banner">
            <span className="consent-banner__icon"><Icon name="Sparkle" size={26} weight="duotone" /></span>
            <div>
              <h2 id="consent-title" className="consent-banner__title">Want suggestions made for you?</h2>
              <p>We use only your past orders, never guesses about your health. You can turn it off any time.</p>
            </div>
            <button type="button" className="button button--butter" onClick={() => setConsent('personalization', true)}>
              Turn on personal suggestions
            </button>
          </div>
        </section>
      )}

      {popular.status === 'unavailable' && (
        <div className="container">
          <p role="status" className="notice">Suggestions are not available right now. The store works as usual: browse the aisles or search.</p>
        </div>
      )}

      {personal && (
        <>
          <Suggestions feature="buy_again" title="Don't forget" tone="cream"
            subtitle="Likely in your next order, from your recent purchases"
            params={{ user_id: villagerId, k: 6 }} />
          <Suggestions feature="usual" title="Your usual products" tone="lilac"
            subtitle="What you buy most, recent orders first"
            params={{ user_id: villagerId, k: 6 }} />
        </>
      )}

      <Suggestions feature="popular" title="Popular on the island" tone="peach"
        subtitle="What villagers buy most this month"
        params={{ user_id: villagerId, k: 6 }} />

      <AisleGrid favorites={profile.favoriteAisles} />

      <section aria-labelledby="promises-title" className="band">
        <div className="container">
          <h2 id="promises-title" className="band__title">Why Flowshopper?</h2>
          <ul className="promises">
            {PROMISES.map((promise) => (
              <li key={promise.title} className="promise">
                <span className="promise__icon"><Icon name={promise.icon} size={24} /></span>
                <h3 className="promise__title">{promise.title}</h3>
                <p>{promise.text}</p>
              </li>
            ))}
          </ul>
          <p className="promises__more"><Link to="/account" className="link-strong">Manage my preferences</Link></p>
        </div>
      </section>
    </>
  );
}
