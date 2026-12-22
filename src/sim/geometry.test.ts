import { describe, expect, it } from 'vitest';
import type { MetroPattern } from '../types';
import {
  buildPathMetrics, buildStationIndex, distanceMeters, formatDelay, nextStopIndexAtDistance,
  normalizeStationName, pointAtDistance, trainProgress,
} from './geometry';

function pattern(line = '1'): MetroPattern {
  return {
    id: `${line}-test`, routeId: `route-${line}`, line, direction: 0, shapeId: 'shape', tripId: 'trip',
    serviceId: 'service', headsign: 'Terminus', origin: 'Châtelet', destination: 'Terminus',
    color: '#ffbe00', textColor: '#000000', shape: [[2, 48], [2, 48.001], [2.001, 48.001]],
    stops: [
      { id: `${line}-a`, name: 'Châtelet', coordinates: [2, 48], distance: 0, arrival: 0, departure: 0 },
      { id: `${line}-b`, name: 'Gare du Nord', coordinates: [2, 48.001], distance: 111.2, arrival: 60, departure: 80 },
      { id: `${line}-c`, name: 'Terminus', coordinates: [2.001, 48.001], distance: 185, arrival: 150, departure: 150 },
    ],
    distance: 185, duration: 150, offTrack: 0,
  };
}

describe('géométrie du réseau', () => {
  it('calcule une distance géodésique approximative', () => {
    expect(distanceMeters([2, 48], [2, 49])).toBeCloseTo(111194.9, 0);
    expect(distanceMeters([2, 48], [2, 48])).toBe(0);
  });

  it('construit les distances cumulées du tracé', () => {
    const value = pattern();
    const metrics = buildPathMetrics(value);
    expect(metrics.distances).toHaveLength(3);
    expect(metrics.total).toBeCloseTo(185.1, 0);
  });

  it('interpole une position et un cap sur le tracé', () => {
    const value = pattern();
    const metrics = buildPathMetrics(value);
    expect(pointAtDistance(value, metrics, 0).position).toEqual([2, 48]);
    expect(pointAtDistance(value, metrics, metrics.total).position[0]).toBeCloseTo(2.001, 6);
    expect(pointAtDistance(value, metrics, 20).heading).toBeCloseTo(0, 0);
    expect(pointAtDistance(value, metrics, metrics.total - 10).heading).toBeCloseTo(90, 0);
  });

  it('borne la progression et trouve le prochain arrêt', () => {
    const value = pattern();
    expect(nextStopIndexAtDistance(value, 0)).toBe(1);
    expect(nextStopIndexAtDistance(value, 120)).toBe(2);
    expect(nextStopIndexAtDistance(value, 500)).toBe(2);
    expect(trainProgress({ distance: 500 } as never, value)).toBe(1);
    expect(trainProgress({ distance: -10 } as never, value)).toBe(0);
  });

  it('regroupe les correspondances malgré les accents', () => {
    const first = pattern('1');
    const second = pattern('4');
    second.stops[0].name = 'Chatelet';
    second.stops[0].id = '4-a';
    const stations = buildStationIndex([first, second]);
    const chatelet = stations.find((station) => station.name === 'Châtelet');
    expect(normalizeStationName('Châtelet')).toBe('chatelet');
    expect(chatelet?.lines).toEqual(['1', '4']);
    expect(chatelet?.stops).toHaveLength(2);
  });

  it('formate la régularité', () => {
    expect(formatDelay(0)).toBe('À l’heure');
    expect(formatDelay(180)).toBe('+3 min');
    expect(formatDelay(-120)).toBe('−2 min');
  });
});
