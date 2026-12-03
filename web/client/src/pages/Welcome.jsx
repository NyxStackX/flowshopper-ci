// First visit: what to avoid, favourite aisles, consents and display, on one page.
// Everything is optional: "Skip for now" opens the store with nothing declared.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { savePreferences } from '../api.js';
import { AisleFields, AllergenFields, ConsentFields, DietFields, DisplayFields } from '../components/PreferenceFields.jsx';
import { useVillager } from '../state/villager.jsx';

export default function Welcome() {
  const { villagerId, profile, updateProfile } = useVillager();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(profile);

  function change(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function finish(event) {
    event.preventDefault();
    const next = { ...draft, onboarded: true };
    updateProfile(next);
    const answer = await savePreferences(villagerId, next);
    navigate('/', {
      state: {
        notice: answer.synced
          ? 'Your store is ready.'
          : 'Your store is ready. Your preferences are saved on this device, and will reach the suggestions once they are back.',
      },
    });
  }

  function skip() {
    updateProfile({ onboarded: true });
  }

  return (
    <div className="container page stack narrow">
      <div className="stack-sm">
        <p className="pill">First visit</p>
        <h1 className="title">Set up your store</h1>
        <p className="lead">One minute, and only what you want to tell us. You can change everything later in your account.</p>
      </div>
      <form className="stack" onSubmit={finish} aria-label="Set up your store">
        <section className="step" aria-labelledby="step-1">
          <h2 id="step-1" className="step__title"><span className="step__number">1</span>What should we avoid?</h2>
          <AllergenFields value={draft.allergens} onChange={(value) => change('allergens', value)} />
          <DietFields value={draft.diets} onChange={(value) => change('diets', value)} />
        </section>
        <section className="step" aria-labelledby="step-2">
          <h2 id="step-2" className="step__title"><span className="step__number">2</span>What do you shop for most?</h2>
          <AisleFields value={draft.favoriteAisles} onChange={(value) => change('favoriteAisles', value)} />
        </section>
        <section className="step" aria-labelledby="step-3">
          <h2 id="step-3" className="step__title"><span className="step__number">3</span>Your choices</h2>
          <ConsentFields value={draft.consents}
            onChange={(name, on) => change('consents', { ...draft.consents, [name]: on })} />
          <DisplayFields value={draft.display}
            onChange={(name, on) => change('display', { ...draft.display, [name]: on })} />
        </section>
        <div className="row">
          <button type="submit" className="button button--dark button--large">Start shopping</button>
          <Link to="/" className="button button--outline button--large" onClick={skip}>Skip for now</Link>
        </div>
      </form>
    </div>
  );
}
