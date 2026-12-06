// Sign-in helpers for the end-to-end tests. The test servers use the demo password and a
// fixed back-office password (playwright.config.js).
export const DEMO_PASSWORD = 'flowshopper';
export const BACKOFFICE_PASSWORD = 'test-backoffice';

// Signs the page's browser context in, through the store's own API.
export async function signIn(page, villagerId = 'V-0003') {
  const response = await page.request.post('/api/auth/login', { data: { villager_id: villagerId, password: DEMO_PASSWORD } });
  if (!response.ok()) throw new Error(`sign-in failed: ${response.status()}`);
}

export async function signInStaff(page) {
  const response = await page.request.post('/api/auth/staff', { data: { password: BACKOFFICE_PASSWORD } });
  if (!response.ok()) throw new Error(`staff sign-in failed: ${response.status()}`);
}
