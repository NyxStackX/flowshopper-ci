// The preferences a villager can declare: allergens, diets and favourite aisles.
// Used on the first visit and on the account page. Values follow CONTRACT.md, section 6.
import { AISLES } from './Header.jsx';
import { AisleArt, Icon } from '../visual.jsx';
import { ALLERGEN_NAMES, DIET_NAMES, aisleName } from '../fr.js';

export { ALLERGEN_NAMES, DIET_NAMES } from '../fr.js';

function toggle(list, value, on) {
  return on ? [...new Set([...list, value])] : list.filter((item) => item !== value);
}

function ChipGroup({ legend, hint, options, selected, onChange }) {
  return (
    <fieldset className="choice-group">
      <legend className="choice-group__legend">{legend}</legend>
      {hint && <p className="muted small">{hint}</p>}
      <div className="chips">
        {Object.entries(options).map(([value, label]) => {
          const on = selected.includes(value);
          return (
            <label key={value} className={`chip${on ? ' chip--on' : ''}`}>
              <input type="checkbox" checked={on} onChange={(event) => onChange(toggle(selected, value, event.target.checked))} />
              {on && <Icon name="CheckCircle" size={18} weight="fill" />}
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function AllergenFields({ value, onChange }) {
  return (
    <ChipGroup legend="Allergènes à éviter" options={ALLERGEN_NAMES} selected={value} onChange={onChange}
      hint="Les produits qui en contiennent sont signalés et jamais suggérés. Les produits aux allergènes inconnus sont signalés aussi." />
  );
}

export function DietFields({ value, onChange }) {
  return <ChipGroup legend="Votre régime" options={DIET_NAMES} selected={value} onChange={onChange} />;
}

export function AisleFields({ value, onChange }) {
  return (
    <fieldset className="choice-group">
      <legend className="choice-group__legend">Vos rayons préférés</legend>
      <p className="muted small">Ils passent en premier sur la page d'accueil.</p>
      <div className="aisle-choices">
        {AISLES.map((aisle) => {
          const on = value.includes(aisle);
          return (
            <label key={aisle} className={`aisle-choice${on ? ' aisle-choice--on' : ''}`}>
              <input type="checkbox" checked={on} onChange={(event) => onChange(toggle(value, aisle, event.target.checked))} />
              <AisleArt aisle={aisle} />
              <span>{aisleName(aisle)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const DISPLAY_OPTIONS = [
  ['largeText', 'Texte plus grand', 'Tous les textes de la boutique sont plus grands.'],
  ['largeButtons', 'Boutons plus grands', 'Les boutons et les champs sont plus faciles à toucher.'],
  ['fewerSuggestions', 'Moins de suggestions', 'Trois produits par rangée de suggestions au lieu de six.'],
];

export function DisplayFields({ value, onChange }) {
  return (
    <fieldset className="panel">
      <legend className="panel__legend">Affichage</legend>
      {DISPLAY_OPTIONS.map(([name, title, text]) => (
        <label key={name} className="switch-row">
          <span><strong>{title}</strong><span className="muted small block">{text}</span></span>
          <input type="checkbox" role="switch" checked={value[name]} onChange={(event) => onChange(name, event.target.checked)} />
        </label>
      ))}
    </fieldset>
  );
}

export function ConsentFields({ value, onChange }) {
  return (
    <fieldset className="panel">
      <legend className="panel__legend">Vos consentements</legend>
      <p className="muted small">Deux choix séparés, éteints tant que vous ne les activez pas. Vos commandes fonctionnent dans tous les cas.</p>
      <label className="switch-row">
        <span>
          <strong>Suggestions personnelles</strong>
          <span className="muted small block">Utiliser mes commandes et mes clics pour me suggérer des produits. Sans cela, je vois quand même les produits populaires de l'île.</span>
        </span>
        <input type="checkbox" role="switch" checked={value.personalization}
          onChange={(event) => onChange('personalization', event.target.checked)} />
      </label>
      <label className="switch-row">
        <span>
          <strong>Aider à améliorer la boutique</strong>
          <span className="muted small block">Compter les pages et fonctions que j'utilise. Rien sur ce que j'achète.</span>
        </span>
        <input type="checkbox" role="switch" checked={value.analytics}
          onChange={(event) => onChange('analytics', event.target.checked)} />
      </label>
    </fieldset>
  );
}
