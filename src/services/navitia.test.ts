import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchDepartures, fetchTraffic, loadToken, saveToken } from './navitia';

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('connecteur Navitia', () => {
  it('convertit les prochains départs en modèle du HUD', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({
      departures: [{
        id: 'departure-1',
        display_informations: { code: '1', direction: 'Château de Vincennes' },
        stop_date_time: { departure_date_time: '20261222T183000' },
      }],
    }));
    vi.stubGlobal('fetch', fetchMock);
    const departures = await fetchDepartures('IDFM:123', 'test-token');
    expect(departures).toEqual([{
      id: 'departure-1', line: '1', direction: 'Château de Vincennes',
      time: '18:30', dateTime: '20261222T183000', status: '',
    }]);
    expect(fetchMock.mock.calls[0][0]).toContain('stop_point%3AIDFM%3A123');
    expect(fetchMock.mock.calls[0][0]).toContain('api_key=test-token');
  });

  it('essaie les deux identifiants de ligne et convertit les perturbations', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ error: { message: 'Not found' } }, 404))
      .mockResolvedValueOnce(response({
        traffic_reports: [{
          id: 'alert-1',
          severity: { effect: 'REDUCED_SERVICE', color: '#ffcc00' },
          message: { text: 'Trafic perturbé' },
          application_periods: [{ begin: '20261222T180000', end: '20261222T200000' }],
        }],
      }));
    vi.stubGlobal('fetch', fetchMock);
    const alerts = await fetchTraffic('IDFM:C01371', '1', 'test-token');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(alerts[0]).toMatchObject({
      id: 'alert-1', line: '1', title: 'REDUCED_SERVICE',
      message: 'Trafic perturbé', start: '18:00', end: '20:00',
    });
  });

  it('conserve le statut HTTP des erreurs d’authentification', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ error: { message: 'Unauthorized' } }, 401)));
    const promise = fetchTraffic('IDFM:C01371', '1', 'bad-token');
    await expect(promise).rejects.toMatchObject({ status: 401 });
  });

  it('stocke la clé uniquement dans le sessionStorage fourni', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    };
    vi.stubGlobal('sessionStorage', storage);
    saveToken('personal-token');
    expect(loadToken()).toBe('personal-token');
    saveToken('');
    expect(loadToken()).toBe('');
  });
});
