// "My data": what the store keeps about the villager, a download, and erasure.
// Erasure asks the recommendation system first; the local copy is erased only when it
// succeeded, so the villager never gets a half-erased profile.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { eraseVillagerData } from '../api.js';
import { ALLERGEN_NAMES, DIET_NAMES } from '../components/PreferenceFields.jsx';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { Icon } from '../visual.jsx';

function names(values, labels) {
  return values.length ? values.map((value) => labels?.[value] || value).join(', ') : 'None';
}

function onOff(value) {
  return value ? 'On' : 'Off';
}

export default function MyData() {
  const { villagerId, profile, resetProfile } = useVillager();
  const cart = useCart();
  const [step, setStep] = useState('idle');
  const [message, setMessage] = useState('');

  const exportData = {
    villager: villagerId,
    profile,
    cart: cart.lines.map(({ product, quantity }) => ({ product_id: product.id, name: product.name, quantity })),
  };
  const download = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(exportData, null, 2))}`;

  async function erase() {
    setStep('erasing');
    try {
      const answer = await eraseVillagerData(villagerId);
      cart.clear();
      resetProfile();
      setMessage(`Your data is erased: preferences, cart, purchase history used for suggestions and ${answer.events_erased} recorded events.`);
      setStep('done');
    } catch (error) {
      setMessage(`Nothing was erased: the suggestion system could not be reached (${error.message}). Try again in a moment.`);
      setStep('failed');
    }
  }

  return (
    <div className="container page stack narrow">
      <nav aria-label="Breadcrumb" className="breadcrumb"><Link to="/account">Your account</Link> / My data</nav>
      <div className="stack-sm">
        <h1 className="title">My data</h1>
        <p className="lead">Everything the store keeps about you, in plain words.</p>
      </div>

      <section className="panel" aria-labelledby="kept-title">
        <h2 id="kept-title" className="panel__title">On this device</h2>
        <dl className="facts facts--plain">
          <dt>Villager</dt><dd>{villagerId}</dd>
          <dt>Allergens to avoid</dt><dd>{names(profile.allergens, ALLERGEN_NAMES)}</dd>
          <dt>Diet</dt><dd>{names(profile.diets, DIET_NAMES)}</dd>
          <dt>Favourite aisles</dt><dd>{names(profile.favoriteAisles)}</dd>
          <dt>Personal suggestions</dt><dd>{onOff(profile.consents.personalization)}</dd>
          <dt>Help improve the store</dt><dd>{onOff(profile.consents.analytics)}</dd>
          <dt>Cart</dt><dd>{cart.count} {cart.count === 1 ? 'item' : 'items'}</dd>
        </dl>
      </section>

      <section className="panel" aria-labelledby="reco-title">
        <h2 id="reco-title" className="panel__title">In the suggestion system</h2>
        <ul className="bullets">
          <li>Your declared allergens, diet and favourite aisles, to filter what it suggests.</li>
          <li>Your past orders, to find your usual products.</li>
          <li>Only with personal suggestions on: the suggestions you saw, clicked or hid.</li>
        </ul>
        <p className="muted small">It never receives your name or guesses anything about your health.</p>
      </section>

      <section className="panel stack-sm" aria-labelledby="actions-title">
        <h2 id="actions-title" className="panel__title">Your rights</h2>
        <div className="row">
          <a className="button button--outline" href={download} download={`flowshopper-${villagerId}.json`}>
            <Icon name="DownloadSimple" size={18} />Download my data
          </a>
          {step !== 'confirm' && step !== 'erasing' && (
            <button type="button" className="button button--danger" onClick={() => setStep('confirm')}>
              <Icon name="Trash" size={18} />Erase my data
            </button>
          )}
        </div>
        {(step === 'confirm' || step === 'erasing') && (
          <div className="confirm" role="group" aria-labelledby="confirm-text">
            <p id="confirm-text"><strong>Erase everything about {villagerId}?</strong> Your preferences, cart, purchase history used for suggestions and recorded events are deleted for good. Suggestions start again from zero.</p>
            <div className="row">
              <button type="button" className="button button--danger" onClick={erase} disabled={step === 'erasing'}>
                Yes, erase everything
              </button>
              <button type="button" className="button button--outline" onClick={() => setStep('idle')}>Cancel</button>
            </div>
          </div>
        )}
        {message && <p role="status" className={step === 'failed' ? 'alert' : 'notice'}>{message}</p>}
      </section>
    </div>
  );
}
