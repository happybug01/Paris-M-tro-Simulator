import { describe, expect, it } from 'vitest';
import networkJson from '../../public/data/network.json';
import type { Network } from '../types';
import { normalizeStationName } from './geometry';
import { formatJourneyDuration, planJourney } from './journey';

const network = networkJson as unknown as Network;

describe('calculateur d’itinéraire', () => {
  it('trouve un trajet direct avec les arrêts et le temps GTFS', () => {
    const journey = planJourney(network.patterns, normalizeStationName('La Défense'), normalizeStationName('Château de Vincennes'));
    expect(journey).not.toBeNull();
    expect(journey?.legs).toHaveLength(1);
    expect(journey?.legs[0].line).toBe('1');
    expect(journey?.legs[0].stopCount).toBe(24);
    expect(journey?.legs[0].stations[0]).toBe('La Défense');
    expect(journey?.legs[0].stations.at(-1)).toBe('Château de Vincennes');
    expect(journey?.seconds).toBeGreaterThan(1500);
    expect(journey?.transfers).toBe(0);
  });

  it('trouve une correspondance entre les lignes 1 et 14', () => {
    const journey = planJourney(network.patterns, normalizeStationName('La Défense'), normalizeStationName("Aéroport d'Orly"));
    expect(journey).not.toBeNull();
    expect(journey?.legs.length).toBeGreaterThanOrEqual(2);
    expect(journey?.legs.map((leg) => leg.line)).toEqual(['1', '14']);
    expect(journey?.legs[0].to).toBe('Châtelet');
    expect(journey?.legs[1].from).toBe('Châtelet');
    expect(journey?.transfers).toBe(1);
    expect(journey?.seconds).toBeGreaterThan(journey!.legs.reduce((sum, leg) => sum + leg.seconds, 0));
  });

  it('gère les navettes courtes et refuse les stations identiques', () => {
    const shuttle = planJourney(network.patterns, normalizeStationName('Gambetta'), normalizeStationName('Porte des Lilas'));
    expect(shuttle?.legs).toHaveLength(1);
    expect(shuttle?.legs[0].line).toBe('3bis');
    expect(shuttle?.legs[0].stopCount).toBe(3);
    expect(planJourney(network.patterns, 'chatelet', 'chatelet')).toBeNull();
  });

  it('formate les durées longues', () => {
    expect(formatJourneyDuration(240)).toBe('4 min');
    expect(formatJourneyDuration(3660)).toBe('1 h 01');
  });
});
