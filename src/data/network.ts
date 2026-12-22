import type { Network } from '../types';

let networkPromise: Promise<Network> | undefined;

export function loadNetwork(): Promise<Network> {
  if (!networkPromise) {
    const url = `${import.meta.env.BASE_URL}data/network.json`;
    networkPromise = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Impossible de charger le réseau (${response.status})`);
      return response.json() as Promise<Network>;
    }).catch((error) => {
      networkPromise = undefined;
      throw error;
    });
  }
  return networkPromise;
}
