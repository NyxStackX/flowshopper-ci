// The preferences a villager can declare: allergens, diets and favourite aisles.
// Used on the first visit and on the account page. Values follow CONTRACT.md, section 6.
import { AISLES } from './Header.jsx';
import { AisleArt, Icon } from '../visual.jsx';

export const ALLERGEN_NAMES = {
  celery: 'Celery', crustaceans: 'Crustaceans', eggs: 'Eggs', fish: 'Fish', gluten: 'Gluten',
  milk: 'Milk', molluscs: 'Molluscs', mustard: 'Mustard', nuts: 'Tree nuts', peanuts: 'Peanuts',
  sesame: 'Sesame', soy: 'Soy', sulphites: 'Sulphites',
};

export const DIET_NAMES = { vegetarian: 'Vegetarian', vegan: 'Vegan', gluten_free: 'Gluten-free' };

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
    <ChipGroup legend="Allergens to avoid" options={ALLERGEN_NAMES} selected={value} onChange={onChange}
      hint="Products that contain them are flagged and never suggested to you. Products with unknown allergens are flagged too." />
  );
}

export function DietFields({ value, onChange }) {
  return <ChipGroup legend="Your diet" options={DIET_NAMES} selected={value} onChange={onChange} />;
}

export function AisleFields({ value, onChange }) {
  return (
    <fieldset className="choice-group">
      <legend className="choice-group__legend">Your favourite aisles</legend>
      <p className="muted small">They come first on the home page.</p>
      <div className="aisle-choices">
        {AISLES.map((aisle) => {
          const on = value.includes(aisle);
          return (
            <label key={aisle} className={`aisle-choice${on ? ' aisle-choice--on' : ''}`}>
              <input type="checkbox" checked={on} onChange={(event) => onChange(toggle(value, aisle, event.target.checked))} />
              <AisleArt aisle={aisle} />
              <span>{aisle}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const DISPLAY_OPTIONS = [
  ['largeText', 'Larger text', 'Every text on the store is bigger.'],
  ['largeButtons', 'Larger buttons', 'Buttons and fields are easier to tap.'],
  ['fewerSuggestions', 'Fewer suggestions', 'Three products per row of suggestions instead of six.'],
];

export function DisplayFields({ value, onChange }) {
  return (
    <fieldset className="panel">
      <legend className="panel__legend">Display</legend>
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
      <legend className="panel__legend">Your consent</legend>
      <p className="muted small">Two separate choices, off until you turn them on. Your orders work either way.</p>
      <label className="switch-row">
        <span>
          <strong>Personal suggestions</strong>
          <span className="muted small block">Use my orders and clicks to suggest products. Without it, I still see the island's popular products.</span>
        </span>
        <input type="checkbox" role="switch" checked={value.personalization}
          onChange={(event) => onChange('personalization', event.target.checked)} />
      </label>
      <label className="switch-row">
        <span>
          <strong>Help improve the store</strong>
          <span className="muted small block">Count which features I use. Nothing about what I buy.</span>
        </span>
        <input type="checkbox" role="switch" checked={value.analytics}
          onChange={(event) => onChange('analytics', event.target.checked)} />
      </label>
    </fieldset>
  );
}
