// Account: declared preferences, display needs, consents, and a link to "My data".
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { changePassword, savePreferences } from '../api.js';
import { AisleFields, AllergenFields, ConsentFields, DietFields, DisplayFields } from '../components/PreferenceFields.jsx';
import { useVillager } from '../state/villager.jsx';
import { Icon } from '../visual.jsx';

export default function Account() {
  const { villagerId, profile, updateProfile, setConsent, setDisplay, signOut } = useVillager();
  const navigate = useNavigate();
  const [passwordStatus, setPasswordStatus] = useState('');
  const [draft, setDraft] = useState({
    allergens: profile.allergens, diets: profile.diets, favoriteAisles: profile.favoriteAisles,
  });
  const [status, setStatus] = useState('');

  async function save(event) {
    event.preventDefault();
    updateProfile({ ...draft, onboarded: true });
    setStatus('Enregistrement...');
    const answer = await savePreferences(villagerId, { ...profile, ...draft });
    setStatus(answer.synced
      ? 'Préférences enregistrées.'
      : 'Préférences enregistrées sur cet appareil. Les suggestions les utiliseront dès leur retour : enregistrez à nouveau plus tard.');
  }

  async function savePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await changePassword(String(new FormData(form).get('password')));
      setPasswordStatus('Mot de passe changé.');
      form.reset();
    } catch (cause) {
      setPasswordStatus(cause.message);
    }
  }

  async function leave() {
    await signOut();
    navigate('/');
  }

  return (
    <div className="container page stack narrow">
      <div className="stack-sm">
        <h1 className="title">Votre compte</h1>
        <p className="muted">Connecté en tant que {villagerId}.</p>
      </div>

      <form className="panel stack-sm" onSubmit={save} aria-labelledby="preferences-title">
        <h2 id="preferences-title" className="panel__title">Vos préférences</h2>
        <AllergenFields value={draft.allergens} onChange={(value) => setDraft({ ...draft, allergens: value })} />
        <DietFields value={draft.diets} onChange={(value) => setDraft({ ...draft, diets: value })} />
        <AisleFields value={draft.favoriteAisles} onChange={(value) => setDraft({ ...draft, favoriteAisles: value })} />
        <div className="row">
          <button type="submit" className="button button--dark">Enregistrer mes préférences</button>
          <p role="status" className="muted">{status}</p>
        </div>
      </form>

      <DisplayFields value={profile.display} onChange={setDisplay} />
      <ConsentFields value={profile.consents} onChange={setConsent} />

      <Link to="/account/data" className="data-link">
        <span className="promise__icon"><Icon name="ShieldCheck" size={24} /></span>
        <span>
          <strong className="block">Mes données</strong>
          <span className="muted small">Voir ce que la boutique garde sur vous, le télécharger ou l'effacer.</span>
        </span>
        <Icon name="ArrowRight" size={22} />
      </Link>

      <form className="panel stack-sm" onSubmit={savePassword} aria-labelledby="password-title">
        <h2 id="password-title" className="panel__title">Mot de passe</h2>
        <label className="field">
          <span>Nouveau mot de passe (8 caractères ou plus)</span>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" />
        </label>
        <div className="row">
          <button type="submit" className="button button--outline">Changer mon mot de passe</button>
          <p role="status" className="muted">{passwordStatus}</p>
        </div>
      </form>

      <div className="row">
        <button type="button" className="button button--outline" onClick={leave}>Se déconnecter</button>
      </div>
    </div>
  );
}
