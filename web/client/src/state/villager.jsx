// Who is shopping, with what they declared and agreed to.
// The session comes from the server (an httpOnly cookie, see server/auth.js). Signed out,
// the visitor can browse and fill a cart; paying and personal pages need an account.
// Only what the villager declares is kept.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authRequest, fetchSession } from '../api.js';
import { load, save } from './storage.js';

const VillagerContext = createContext(null);
const SIGNED_OUT = { status: 'ready', villagerId: null, role: null, demo: false };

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

// initialSession lets tests start signed in without a server.
export function VillagerProvider({ children, initialSession }) {
  const [session, setSession] = useState(() => (initialSession
    ? { status: 'ready', demo: false, role: 'villager', ...initialSession }
    : { ...SIGNED_OUT, status: 'loading' }));
  const villagerId = session.villagerId;
  const key = `fs.profile.${villagerId || 'guest'}`;
  const [profile, setProfile] = useState(() => withDefaults(load(key, EMPTY_PROFILE)));

  useEffect(() => {
    if (initialSession) return;
    fetchSession()
      .then((me) => setSession({ status: 'ready', villagerId: me.villager_id, role: me.role, demo: me.demo_sign_in }))
      .catch(() => setSession(SIGNED_OUT));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The profile follows the account.
  useEffect(() => { setProfile(withDefaults(load(key, EMPTY_PROFILE))); }, [key]);
  useEffect(() => { save(key, profile); }, [key, profile]);

  const start = useCallback((me) => {
    setSession((current) => ({ ...current, status: 'ready', villagerId: me.villager_id, role: me.role }));
    return me;
  }, []);

  const value = useMemo(() => ({
    villagerId,
    role: session.role,
    signedIn: Boolean(villagerId),
    sessionReady: session.status === 'ready',
    demoSignIn: session.demo,
    profile,
    signIn: (id, password) => authRequest('/api/auth/login', { villager_id: id, password }).then(start),
    register: (password) => authRequest('/api/auth/register', { password }).then(start),
    staffSignIn: (password) => authRequest('/api/auth/staff', { password }).then(start),
    async signOut() {
      await authRequest('/api/auth/logout', {}).catch(() => {});
      setSession((current) => ({ ...current, villagerId: null, role: null }));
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
  }), [villagerId, session, profile, start]);

  return <VillagerContext.Provider value={value}>{children}</VillagerContext.Provider>;
}

export function useVillager() {
  const value = useContext(VillagerContext);
  if (!value) throw new Error('useVillager must be used inside VillagerProvider');
  return value;
}
