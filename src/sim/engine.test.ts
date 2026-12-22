import { describe, expect, it } from 'vitest';
import networkJson from '../../public/data/network.json';
import type { Network } from '../types';
import { MetroSimulation, scheduledTimeAtDistance } from './engine';

const network = networkJson as unknown as Network;

describe('données GTFS générées', () => {
  it('contient les 16 lignes et les missions principales', () => {
    expect(network.meta.lineCount).toBe(16);
    expect(network.lines.map((line) => line.id)).toEqual([
      '1', '2', '3', '3bis', '4', '5', '6', '7', '7bis', '8', '9', '10', '11', '12', '13', '14',
    ]);
    expect(network.patterns).toHaveLength(36);
    expect(network.patterns.filter((pattern) => pattern.line === '7')).toHaveLength(4);
    expect(network.patterns.filter((pattern) => pattern.line === '13')).toHaveLength(4);
  });

  it('fournit des tracés et horaires cohérents pour chaque mission', () => {
    for (const pattern of network.patterns) {
      expect(pattern.shape.length).toBeGreaterThan(1);
      expect(pattern.stops.length).toBeGreaterThanOrEqual(4);
      expect(pattern.distance).toBeGreaterThan(0);
      expect(pattern.duration).toBeGreaterThan(0);
      expect(pattern.offTrack).toBeLessThan(180);
      for (let index = 1; index < pattern.stops.length; index += 1) {
        expect(pattern.stops[index].distance).toBeGreaterThanOrEqual(pattern.stops[index - 1].distance);
        expect(pattern.stops[index].arrival).toBeGreaterThanOrEqual(pattern.stops[index - 1].arrival);
      }
    }
  });
});

describe('moteur de simulation', () => {
  it('crée des rames sur toutes les lignes', () => {
    const engine = new MetroSimulation(network);
    const snapshot = engine.snapshot();
    expect(snapshot.trains.length).toBeGreaterThan(100);
    for (const line of network.lines) {
      expect(snapshot.trains.some((train) => train.line === line.id)).toBe(true);
    }
  });

  it('respecte la pause et la vitesse de simulation', () => {
    const engine = new MetroSimulation(network);
    engine.setRunning(false);
    const before = engine.snapshot();
    engine.update(1);
    expect(engine.snapshot().timestamp).toBe(before.timestamp);
    expect(engine.snapshot().trains[0].distance).toBe(before.trains[0].distance);
    engine.setRunning(true);
    engine.setTimeScale(4);
    engine.update(0.25);
    expect(engine.snapshot().elapsed).toBe(1);
    engine.setTimeScale(100);
    expect(engine.snapshot().timeScale).toBe(8);
  });

  it('fait progresser les rames automatiques sans les bloquer avant les quais', () => {
    const engine = new MetroSimulation(network);
    engine.setTimeScale(8);
    for (let index = 0; index < 400; index += 1) engine.update(0.5);
    const snapshot = engine.snapshot();
    expect(snapshot.trains.reduce((sum, train) => sum + train.passedStops, 0)).toBeGreaterThan(20);
    const previous = new Map(snapshot.trains.map((train) => [train.id, train]));
    engine.update(0.5);
    const stuck = engine.snapshot().trains.filter((train) => {
      const before = previous.get(train.id);
      return train.status === 'moving' && train.speed === 0 && train.distance > 0
        && before?.status === 'moving' && before.speed === 0
        && before.distance === train.distance && before.nextStopIndex === train.nextStopIndex;
    });
    expect(stuck).toEqual([]);
    for (const train of engine.snapshot().trains) {
      expect(train.position[0]).toBeGreaterThan(1);
      expect(train.position[0]).toBeLessThan(3);
      expect(train.position[1]).toBeGreaterThan(48);
      expect(train.position[1]).toBeLessThan(49.5);
    }
  });

  it('applique l’interverrouillage des portes et autorise le départ', () => {
    const engine = new MetroSimulation(network);
    const train = engine.snapshot().trains[0];
    const mutable = engine.getTrain(train.id)!;
    const pattern = engine.getPattern(train.patternId);
    engine.setManual(train.id, true);
    mutable.status = 'dwelling';
    mutable.speed = 0;
    mutable.nextStopIndex = 1;
    mutable.distance = pattern.stops[1].distance;
    mutable.doorsOpen = false;
    expect(engine.toggleDoors(train.id)).toBe(true);
    expect(mutable.doorsOpen).toBe(true);
    engine.setManualControl(train.id, { throttle: 1, brake: 0 });
    engine.update(0.5);
    expect(mutable.speed).toBe(0);
    expect(mutable.nextStopIndex).toBe(1);
    expect(engine.toggleDoors(train.id)).toBe(true);
    engine.setManualControl(train.id, { throttle: 1, brake: 0 });
    expect(mutable.doorsOpen).toBe(false);
    expect(mutable.nextStopIndex).toBe(2);
    engine.update(0.5);
    expect(mutable.speed).toBeGreaterThan(0);
  });

  it('freine une rame manuelle en urgence', () => {
    const engine = new MetroSimulation(network);
    const train = engine.snapshot().trains[0];
    const mutable = engine.getTrain(train.id)!;
    engine.setManual(train.id, true);
    mutable.status = 'moving';
    mutable.speed = 10;
    mutable.distance = 0;
    mutable.nextStopIndex = 1;
    engine.setManualControl(train.id, { emergency: true, throttle: 0, brake: 0 });
    engine.update(0.5);
    expect(mutable.speed).toBeLessThan(10);
    expect(mutable.emergency).toBe(true);
  });

  it('interpole le temps de mission entre les départs et arrivées GTFS', () => {
    const pattern = network.patterns.find((item) => item.id === '1-0-124')!;
    const first = pattern.stops[0];
    const second = pattern.stops[1];
    const third = pattern.stops[2];
    expect(scheduledTimeAtDistance(pattern, first.distance)).toBe(first.departure);
    expect(scheduledTimeAtDistance(pattern, second.distance)).toBe(second.arrival);
    expect(scheduledTimeAtDistance(pattern, (first.distance + second.distance) / 2)).toBe(37.5);
    const betweenSecondAndThird = second.distance + (third.distance - second.distance) / 2;
    expect(scheduledTimeAtDistance(pattern, betweenSecondAndThird)).toBe((second.departure + third.arrival) / 2);
  });

  it('utilise les 25 secondes d’attente GTFS à Esplanade de la Défense', () => {
    const engine = new MetroSimulation(network);
    const train = engine.snapshot().trains.find((item) => item.patternId === '1-0-124')!;
    const mutable = engine.getTrain(train.id)!;
    const stop = engine.getPattern(train.patternId).stops[1];
    mutable.status = 'moving';
    mutable.nextStopIndex = 1;
    mutable.distance = stop.distance;
    mutable.speed = 0;
    mutable.missionTime = stop.arrival;
    engine.update(0.1);
    expect(mutable.status).toBe('dwelling');
    expect(mutable.dwellRemaining).toBe(25);
    expect(stop.departure - stop.arrival).toBe(25);
    expect(mutable.delay).toBeCloseTo(0.1);
  });

  it('note la précision réelle d’un arrêt manuel avant recentrage sur le quai', () => {
    const engine = new MetroSimulation(network);
    const train = engine.snapshot().trains[0];
    const mutable = engine.getTrain(train.id)!;
    const stop = engine.getPattern(train.patternId).stops[1];
    engine.setManual(train.id, true);
    mutable.status = 'moving';
    mutable.nextStopIndex = 1;
    mutable.distance = stop.distance + 3;
    mutable.speed = 0.5;
    mutable.throttle = 0;
    mutable.brake = 1;
    mutable.missionTime = stop.arrival + 5;
    engine.update(0.1);
    expect(mutable.lastStopRating).toBe('good');
    expect(mutable.lastStopError).toBeGreaterThan(3);
    expect(mutable.lastStopError).toBeLessThan(3.1);
    expect(mutable.driverScore).toBe(85);
    expect(mutable.ratedStops).toBe(1);
    expect(mutable.distance).toBe(stop.distance);
    expect(mutable.status).toBe('dwelling');
  });

  it('note aussi un arrêt en retrait lors de l’ouverture des portes', () => {
    const engine = new MetroSimulation(network);
    const train = engine.snapshot().trains[0];
    const mutable = engine.getTrain(train.id)!;
    const stop = engine.getPattern(train.patternId).stops[1];
    engine.setManual(train.id, true);
    mutable.status = 'moving';
    mutable.nextStopIndex = 1;
    mutable.distance = stop.distance - 2;
    mutable.speed = 0;
    mutable.doorsOpen = false;
    expect(engine.toggleDoors(train.id)).toBe(true);
    expect(mutable.doorsOpen).toBe(true);
    expect(mutable.lastStopRating).toBe('good');
    expect(mutable.lastStopError).toBe(-2);
    expect(mutable.driverScore).toBe(85);
  });

  it('pénalise une station manquée sans effacer le calcul de retard', () => {
    const engine = new MetroSimulation(network);
    const train = engine.snapshot().trains[0];
    const mutable = engine.getTrain(train.id)!;
    const stop = engine.getPattern(train.patternId).stops[1];
    engine.setManual(train.id, true);
    mutable.status = 'moving';
    mutable.nextStopIndex = 1;
    mutable.distance = stop.distance + 23;
    mutable.speed = 5;
    mutable.throttle = 0;
    mutable.brake = 0;
    mutable.missionTime = stop.arrival + 30;
    engine.update(0.1);
    expect(mutable.lastStopRating).toBe('missed');
    expect(mutable.driverScore).toBe(0);
    expect(mutable.missedStops).toBe(1);
    expect(mutable.schedulePenalty).toBe(45);
    expect(mutable.delay).toBeGreaterThanOrEqual(45);
    expect(mutable.nextStopIndex).toBe(2);
  });
});
