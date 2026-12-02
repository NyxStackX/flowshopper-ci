// Who is shopping, with what they declared and agreed to.
// Temporary: the villager is picked in the footer until the real sign-in exists
// (server and sign-in are another member's part). Only what the villager declares is kept.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { load, save } from './storage.js';

const VillagerContext = createContext(null);

export const DEMO_VILLAGERS = ['V-0001', 'V-0002', 'V-0003', 'V-0004', 'V-0005'];

const EMPTY_PROFILE = {
  consents: { personalization: false, analytics: false },
  diets: [],
  allergens: [],
  display: { largeText: false, largeButtons: false, fewerSuggestions: false },
};

export function VillagerProvider({ children }) {
  const [villagerId, setVillagerId] = useState(() => load('fs.villager', 'V-0003'));
  const [profile, setProfile] = useState(() => load(`fs.profile.${villagerId}`, EMPTY_PROFILE));

  useEffect(() => { save('fs.villager', villagerId); }, [villagerId]);
  useEffect(() => { save(`fs.profile.${villagerId}`, profile); }, [villagerId, profile]);

  const value = useMemo(() => ({
    villagerId,
    profile,
    switchVillager(id) {
      setVillagerId(id);
      setProfile(load(`fs.profile.${id}`, EMPTY_PROFILE));
    },
    updateProfile(change) {
      setProfile((current) => ({ ...current, ...change }));
    },
    setConsent(name, given) {
      setProfile((current) => ({ ...current, consents: { ...current.consents, [name]: given } }));
    },
  }), [villagerId, profile]);

  return <VillagerContext.Provider value={value}>{children}</VillagerContext.Provider>;
}

export function useVillager() {
  const value = useContext(VillagerContext);
  if (!value) throw new Error('useVillager must be used inside VillagerProvider');
  return value;
}
