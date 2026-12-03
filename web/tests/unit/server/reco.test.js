import { describe, expect, it, vi } from 'vitest';
import { createRecoClient } from '../../../server/reco.js';

function answer(status, body) {
  return vi.fn().mockResolvedValue({ status, json: async () => body });
}

describe('recommendation client', () => {
  it('returns the items when the API answers', async () => {
    const fetchImpl = answer(200, { items: [{ product_id: 'FS-0001', reason: 'In 3 of your 3 orders' }] });
    const reco = createRecoClient({ baseUrl: 'http://reco', fetchImpl });
    const result = await reco.recommendations('usual', { user_id: 'V-0003', k: 5, product_id: undefined });
    expect(result).toEqual({ available: true, items: [{ product_id: 'FS-0001', reason: 'In 3 of your 3 orders' }] });
    expect(fetchImpl.mock.calls[0][0]).toBe('http://reco/v1/recommendations/usual?user_id=V-0003&k=5');
  });

  it('treats "not enough history" as a working feature with nothing to show', async () => {
    const reco = createRecoClient({ baseUrl: 'http://reco', fetchImpl: answer(422, { error: { message: 'No order yet.' } }) });
    expect(await reco.recommendations('usual', { user_id: 'V-1001' }))
      .toEqual({ available: true, items: [], message: 'No order yet.' });
  });

  it('falls back to no suggestions on a server error', async () => {
    const reco = createRecoClient({ baseUrl: 'http://reco', fetchImpl: answer(503, null) });
    expect(await reco.recommendations('popular', {})).toMatchObject({ available: false, items: [], message: 'HTTP 503' });
  });

  it('falls back to no suggestions when the API is down', async () => {
    const reco = createRecoClient({ baseUrl: 'http://reco', fetchImpl: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) });
    expect(await reco.recommendations('popular', {})).toMatchObject({ available: false, message: 'ECONNREFUSED' });
  });

  it('stops waiting after the time limit', async () => {
    const neverAnswers = (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
    const reco = createRecoClient({ baseUrl: 'http://reco', timeoutMs: 20, fetchImpl: neverAnswers });
    expect(await reco.recommendations('popular', {})).toMatchObject({ available: false, message: 'no answer within 20 ms' });
  });

  it('forwards events and never throws', async () => {
    const ok = createRecoClient({ baseUrl: 'http://reco', fetchImpl: answer(200, { accepted: 1 }) });
    expect(await ok.sendEvents([{ event_id: 'e1' }])).toEqual({ delivered: true, result: { accepted: 1 } });
    const down = createRecoClient({ baseUrl: 'http://reco', fetchImpl: vi.fn().mockRejectedValue(new Error('down')) });
    expect(await down.sendEvents([{ event_id: 'e1' }])).toEqual({ delivered: false, result: { error: 'down' } });
  });

  it('saves preferences, and declares an unknown villager first', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce({ status: 404, json: async () => ({ error: { code: 'unknown_villager' } }) })
      .mockResolvedValueOnce({ status: 201, json: async () => ({ created: true }) });
    const reco = createRecoClient({ baseUrl: 'http://reco', fetchImpl });
    const preferences = { diets: [], allergens: ['milk'], favorite_categories: [] };
    expect(await reco.savePreferences('V-1001', preferences)).toEqual({ synced: true });
    expect(fetchImpl.mock.calls[0][0]).toBe('http://reco/v1/villagers/V-1001/preferences');
    expect(fetchImpl.mock.calls[0][1].method).toBe('PUT');
    expect(fetchImpl.mock.calls[1][0]).toBe('http://reco/v1/villagers');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual({ user_id: 'V-1001', ...preferences });
  });

  it('reports preferences it could not save', async () => {
    const down = createRecoClient({ baseUrl: 'http://reco', fetchImpl: vi.fn().mockRejectedValue(new Error('down')) });
    expect(await down.savePreferences('V-0003', {})).toEqual({ synced: false, message: 'down' });
    const refused = createRecoClient({ baseUrl: 'http://reco', fetchImpl: answer(400, { error: { message: 'bad' } }) });
    expect(await refused.savePreferences('V-0003', {})).toEqual({ synced: false, message: 'bad' });
  });

  it('erases a villager, and treats an unknown one as already erased', async () => {
    const ok = createRecoClient({ baseUrl: 'http://reco', fetchImpl: answer(200, { erased: true, events_erased: 4 }) });
    expect(await ok.eraseVillager('V-0003')).toEqual({ erased: true, eventsErased: 4 });
    const unknown = createRecoClient({ baseUrl: 'http://reco', fetchImpl: answer(404, null) });
    expect(await unknown.eraseVillager('V-0009')).toEqual({ erased: true, eventsErased: 0 });
    const down = createRecoClient({ baseUrl: 'http://reco', fetchImpl: vi.fn().mockRejectedValue(new Error('down')) });
    expect(await down.eraseVillager('V-0003')).toEqual({ erased: false, message: 'down' });
  });
});
