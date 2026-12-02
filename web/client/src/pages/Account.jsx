// First version of the account page: the two separate consents.
// Preferences, display needs and "My data" come in the next step.
import { useVillager } from '../state/villager.jsx';

export default function Account() {
  const { villagerId, profile, setConsent } = useVillager();
  return (
    <div className="container page stack narrow">
      <h1 className="title">Your account</h1>
      <p className="muted">Shopping as {villagerId}.</p>
      <fieldset className="panel">
        <legend className="panel__legend">Your consent</legend>
        <p className="muted small">Two separate choices, off until you turn them on. Your orders work either way.</p>
        <label className="switch-row">
          <span>
            <strong>Personal suggestions</strong>
            <span className="muted small block">Use my orders and clicks to suggest products. Without it, I still see the island's popular products.</span>
          </span>
          <input type="checkbox" role="switch" checked={profile.consents.personalization}
            onChange={(event) => setConsent('personalization', event.target.checked)} />
        </label>
        <label className="switch-row">
          <span>
            <strong>Help improve the store</strong>
            <span className="muted small block">Count which features I use. Nothing about what I buy.</span>
          </span>
          <input type="checkbox" role="switch" checked={profile.consents.analytics}
            onChange={(event) => setConsent('analytics', event.target.checked)} />
        </label>
      </fieldset>
    </div>
  );
}
