// "My data": what the store keeps about the villager, a download, and erasure.
// Erasure asks the recommendation system first; the local copy is erased only when it
// succeeded, so the villager never gets a half-erased profile.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { eraseVillagerData } from '../api.js';
import { ALLERGEN_NAMES, DIET_NAMES, AISLE_NAMES, items } from '../fr.js';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { Icon } from '../visual.jsx';

function names(values, labels) {
  return values.length ? values.map((value) => labels?.[value] || value).join(', ') : 'Aucun';
}

function onOff(value) {
  return value ? 'Activé' : 'Désactivé';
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
      setMessage(`Vos données sont effacées : préférences, panier, historique d'achats utilisé pour les suggestions et ${answer.events_erased} événements enregistrés.`);
      setStep('done');
    } catch (error) {
      setMessage(`Rien n'a été effacé : le système de suggestions est injoignable (${error.message}). Réessayez dans un moment.`);
      setStep('failed');
    }
  }

  return (
    <div className="container page stack narrow">
      <nav aria-label="Fil d'Ariane" className="breadcrumb"><Link to="/account">Votre compte</Link> / Mes données</nav>
      <div className="stack-sm">
        <h1 className="title">Mes données</h1>
        <p className="lead">Tout ce que la boutique garde sur vous, en clair.</p>
      </div>

      <section className="panel" aria-labelledby="kept-title">
        <h2 id="kept-title" className="panel__title">Sur cet appareil</h2>
        <dl className="facts facts--plain">
          <dt>Villageois</dt><dd>{villagerId}</dd>
          <dt>Allergènes à éviter</dt><dd>{names(profile.allergens, ALLERGEN_NAMES)}</dd>
          <dt>Régime</dt><dd>{names(profile.diets, DIET_NAMES)}</dd>
          <dt>Rayons préférés</dt><dd>{names(profile.favoriteAisles, AISLE_NAMES)}</dd>
          <dt>Suggestions personnelles</dt><dd>{onOff(profile.consents.personalization)}</dd>
          <dt>Aider à améliorer la boutique</dt><dd>{onOff(profile.consents.analytics)}</dd>
          <dt>Panier</dt><dd>{items(cart.count)}</dd>
        </dl>
      </section>

      <section className="panel" aria-labelledby="reco-title">
        <h2 id="reco-title" className="panel__title">Dans le système de suggestions</h2>
        <ul className="bullets">
          <li>Vos allergènes, régime et rayons préférés déclarés, pour filtrer ce qu'il suggère.</li>
          <li>Vos commandes passées, pour trouver vos produits habituels.</li>
          <li>Seulement avec les suggestions personnelles : les suggestions vues, ouvertes ou masquées.</li>
        </ul>
        <p className="muted small">Il ne reçoit jamais votre nom et ne devine rien sur votre santé.</p>
      </section>

      <section className="panel stack-sm" aria-labelledby="actions-title">
        <h2 id="actions-title" className="panel__title">Vos droits</h2>
        <div className="row">
          <a className="button button--outline" href={download} download={`flowshopper-${villagerId}.json`}>
            <Icon name="DownloadSimple" size={18} />Télécharger mes données
          </a>
          {step !== 'confirm' && step !== 'erasing' && (
            <button type="button" className="button button--danger" onClick={() => setStep('confirm')}>
              <Icon name="Trash" size={18} />Effacer mes données
            </button>
          )}
        </div>
        {(step === 'confirm' || step === 'erasing') && (
          <div className="confirm" role="group" aria-labelledby="confirm-text">
            <p id="confirm-text"><strong>Tout effacer pour {villagerId} ?</strong> Vos préférences, votre panier, l'historique d'achats utilisé pour les suggestions et les événements enregistrés sont supprimés définitivement. Les suggestions repartent de zéro.</p>
            <div className="row">
              <button type="button" className="button button--danger" onClick={erase} disabled={step === 'erasing'}>
                Oui, tout effacer
              </button>
              <button type="button" className="button button--outline" onClick={() => setStep('idle')}>Annuler</button>
            </div>
          </div>
        )}
        {message && <p role="status" className={step === 'failed' ? 'alert' : 'notice'}>{message}</p>}
      </section>
    </div>
  );
}
