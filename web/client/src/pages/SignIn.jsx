// Sign-in and account creation. After either, the villager goes back where they were
// (?next=), and a cart filled while signed out joins their cart.
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useVillager } from '../state/villager.jsx';
import { Icon } from '../visual.jsx';

// Only paths of the store itself, never another site.
function safeNext(next) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export default function SignIn() {
  const { signIn, register, demoSignIn, signedIn, villagerId } = useVillager();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const [error, setError] = useState('');
  const [created, setCreated] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSignIn(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await signIn(String(form.get('villager')).trim(), String(form.get('password')));
      navigate(next, { replace: true });
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }

  async function onRegister(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('new-password') !== form.get('confirm')) {
      setError('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const me = await register(String(form.get('new-password')));
      setCreated(me.villager_id);
      setBusy(false);
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="container page stack narrow">
        <h1 className="title">Bienvenue sur l'île</h1>
        <div role="status" className="order-status order-status--success">
          <Icon name="CheckCircle" size={28} />
          <p>Votre compte est créé. Votre identifiant est <strong>{created}</strong> : notez-le, il sert à vous connecter.</p>
        </div>
        <div className="row">
          <Link to="/welcome" className="button button--dark">Régler ma boutique</Link>
          <Link to={next} className="button button--outline">Continuer mes courses</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container page stack">
      <div className="stack-sm narrow">
        <h1 className="title">Connexion</h1>
        {signedIn && <p className="notice">Vous êtes déjà connecté en tant que {villagerId}.</p>}
        {params.get('next') && !signedIn && <p className="lead">Connectez-vous pour continuer : votre panier est gardé.</p>}
      </div>
      {error && <p role="alert" className="alert narrow">{error}</p>}
      <div className="signin">
        <form className="panel stack-sm" onSubmit={onSignIn} aria-labelledby="signin-title">
          <h2 id="signin-title" className="panel__title">J'ai déjà un compte</h2>
          <label className="field">
            <span>Identifiant villageois</span>
            <input name="villager" required autoComplete="username" placeholder="V-0003" pattern="[Vv]-[0-9]{4,}" />
          </label>
          <label className="field">
            <span>Mot de passe</span>
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
          <button type="submit" className="button button--dark" disabled={busy}>Se connecter</button>
          {demoSignIn && (
            <p className="muted small">Démonstration : les villageois V-0001 à V-1000 du jeu de données se connectent avec le mot de passe de démo, tant qu'ils n'ont pas choisi le leur.</p>
          )}
        </form>
        <form className="panel stack-sm" onSubmit={onRegister} aria-labelledby="register-title">
          <h2 id="register-title" className="panel__title">Je suis nouveau</h2>
          <p className="muted small">Un identifiant vous est donné à la création. Rien d'autre n'est demandé : ni nom, ni adresse e-mail.</p>
          <label className="field">
            <span>Choisissez un mot de passe (8 caractères ou plus)</span>
            <input name="new-password" type="password" required minLength={8} autoComplete="new-password" />
          </label>
          <label className="field">
            <span>Confirmez le mot de passe</span>
            <input name="confirm" type="password" required minLength={8} autoComplete="new-password" />
          </label>
          <button type="submit" className="button button--outline" disabled={busy}>Créer mon compte</button>
        </form>
      </div>
    </div>
  );
}
