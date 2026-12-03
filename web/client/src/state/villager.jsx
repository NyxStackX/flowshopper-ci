// Who is shopping, with what they declared and agreed to.
// Temporary: the villager is picked in the footer until the real sign-in exists
// (server and sign-in are another member's part). Only what the villager declares is kept.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { load, save } from './storage.js';

const VillagerContext = createContext(null);

export const DEMO_VILLAGERS = ['V-0001', 'V-0002', 'V-0003', 'V-0004', 'V-0005'];

export const EMPTY_PROFILE = {
  // false until the villager has been through the first visit (or skipped it).
  onboarded: false,
  consents: { personalization: false, analytics: false },
  diets: [],
  allergens: [],
  favoriteAisles: [],
  display: { largeText: false, largeButtons: false, fewerSuggestions: false },
};

// Profiles saved by an older version miss the newer fields.
function withDefaults(profile) {
  return {
    ...EMPTY_PROFILE,
    ...profile,
    consents: { ...EMPTY_PROFILE.consents, ...profile?.consents },
    display: { ...EMPTY_PROFILE.display, ...profile?.display },
  };
}

export function VillagerProvider({ children }) {
  const [villagerId, setVillagerId] = useState(() => load('fs.villager', 'V-0003'));
  const [profile, setProfile] = useState(() => withDefaults(load(`fs.profile.${villagerId}`, EMPTY_PROFILE)));

  useEffect(() => { save('fs.villager', villagerId); }, [villagerId]);
  useEffect(() => { save(`fs.profile.${villagerId}`, profile); }, [villagerId, profile]);

  const value = useMemo(() => ({
    villagerId,
    profile,
    switchVillager(id) {
      setVillagerId(id);
      setProfile(withDefaults(load(`fs.profile.${id}`, EMPTY_PROFILE)));
    },
    updateProfile(change) {
      setProfile((current) => ({ ...current, ...change }));
    },
    setConsent(name, given) {
      setProfile((current) => ({ ...current, consents: { ...current.consents, [name]: given } }));
    },
    setDisplay(name, on) {
      setProfile((current) => ({ ...current, display: { ...current.display, [name]: on } }));
    },
    // "My data": back to an empty profile, as on a first visit.
    resetProfile() {
      setProfile(EMPTY_PROFILE);
    },
  }), [villagerId, profile]);

  return <VillagerContext.Provider value={value}>{children}</VillagerContext.Provider>;
}

export function useVillager() {
  const value = useContext(VillagerContext);
  if (!value) throw new Error('useVillager must be used inside VillagerProvider');
  return value;
}
