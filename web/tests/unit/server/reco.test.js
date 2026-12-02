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
});
