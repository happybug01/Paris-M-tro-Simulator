import type { Coordinates, MetroPattern, Network, SimulationSnapshot, Train } from '../types';
import { buildPathMetrics, nextStopIndexAtDistance, pointAtDistance, type PathMetrics } from './geometry';

const HEADWAYS: Record<string, number> = {
  '1': 125, '2': 160, '3': 180, '3bis': 300, '4': 135, '5': 180, '6': 240,
  '7': 190, '7bis': 300, '8': 240, '9': 190, '10': 300, '11': 240, '12': 240,
  '13': 180, '14': 125,
};

const MAX_SPEEDS: Record<string, number> = {
  '1': 17, '2': 15, '3': 15, '3bis': 12, '4': 16, '5': 15, '6': 14, '7': 16,
  '7bis': 12, '8': 16, '9': 15, '10': 14, '11': 15, '12': 15, '13': 16, '14': 22,
};

export interface ManualControl {
  throttle?: number;
  brake?: number;
  emergency?: boolean;
}

function hash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return Math.abs(result >>> 0);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export class MetroSimulation {
  private patterns = new Map<string, MetroPattern>();
  private metrics = new Map<string, PathMetrics>();
  private trains: Train[] = [];
  private elapsed = 0;
  private startedAt = Date.now();
  private timeScale = 1;
  private running = true;
  manualAssist = true;

  constructor(network: Network) {
    for (const pattern of network.patterns) {
      this.patterns.set(pattern.id, pattern);
      this.metrics.set(pattern.id, buildPathMetrics(pattern));
      const headway = HEADWAYS[pattern.line] ?? 240;
      const count = clamp(Math.round(pattern.duration / (headway * 2)), 2, 6);
      for (let index = 0; index < count; index += 1) {
        const id = `${pattern.id}-${String(index + 1).padStart(2, '0')}`;
        const distance = pattern.distance * (index + 0.35) / count;
        const train: Train = {
          id,
          patternId: pattern.id,
          line: pattern.line,
          color: pattern.color,
          textColor: pattern.textColor,
          position: [...pattern.shape[0]],
          heading: 0,
          distance,
          speed: 7 + hash(id) % 5,
          nextStopIndex: nextStopIndexAtDistance(pattern, distance),
          status: 'moving',
          doorsOpen: false,
          dwellRemaining: 0,
          manual: false,
          throttle: 0,
          brake: 0,
          emergency: false,
          delay: (hash(`${id}-delay`) % 240) - 45,
          occupancy: 0.18 + (hash(`${id}-load`) % 68) / 100,
          passedStops: 0,
          missedStops: 0,
          completedRoutes: 0,
        };
        this.updatePosition(train);
        this.trains.push(train);
      }
    }
  }

  getPattern(patternId: string): MetroPattern {
    const pattern = this.patterns.get(patternId);
    if (!pattern) throw new Error(`Mission inconnue: ${patternId}`);
    return pattern;
  }

  getTrain(trainId: string): Train | undefined {
    return this.trains.find((train) => train.id === trainId);
  }

  getMetrics(patternId: string): PathMetrics {
    const metrics = this.metrics.get(patternId);
    if (!metrics) throw new Error(`Tracé inconnu: ${patternId}`);
    return metrics;
  }

  snapshot(): SimulationSnapshot {
    return {
      trains: this.trains.map((train) => ({ ...train, position: [...train.position] as Coordinates })),
      elapsed: this.elapsed,
      timestamp: this.startedAt + this.elapsed * 1000,
      timeScale: this.timeScale,
      running: this.running,
    };
  }

  setTimeScale(value: number): void {
    this.timeScale = clamp(value, 0.25, 8);
  }

  setRunning(value: boolean): void {
    this.running = value;
  }

  setManual(trainId: string, manual: boolean): void {
    const train = this.getTrain(trainId);
    if (!train) return;
    train.manual = manual;
    train.throttle = 0;
    train.brake = manual ? 0.15 : 0;
    train.emergency = false;
    if (!manual) {
      train.doorsOpen = false;
      if (train.status === 'terminated') this.resetTrain(train);
      else if (train.status === 'dwelling') train.dwellRemaining = Math.min(train.dwellRemaining || 12, 12);
    }
  }

  setManualControl(trainId: string, control: ManualControl): void {
    const train = this.getTrain(trainId);
    if (!train?.manual) return;
    if (control.throttle !== undefined) train.throttle = clamp(control.throttle, 0, 1);
    if (control.brake !== undefined) train.brake = clamp(control.brake, 0, 1);
    if (control.emergency !== undefined) train.emergency = control.emergency;
    if (train.throttle > 0 && train.status === 'dwelling' && !train.doorsOpen) this.departManual(train);
  }

  toggleDoors(trainId: string): boolean {
    const train = this.getTrain(trainId);
    if (!train) return false;
    const pattern = this.getPattern(train.patternId);
    const target = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
    const atPlatform = train.status === 'dwelling' || Math.abs(train.distance - target.distance) < 12;
    if (train.speed > 0.25 || !atPlatform) return false;
    train.doorsOpen = !train.doorsOpen;
    if (train.doorsOpen) {
      train.throttle = 0;
      train.status = 'dwelling';
    }
    return true;
  }

  update(realDelta: number): void {
    if (!this.running) return;
    const delta = Math.min(realDelta, 0.5) * this.timeScale;
    this.elapsed += delta;
    for (const train of this.trains) {
      if (train.manual) this.updateManual(train, delta);
      else this.updateAutomatic(train, delta);
      this.updatePosition(train);
    }
  }

  private updateAutomatic(train: Train, delta: number): void {
    const pattern = this.getPattern(train.patternId);
    if (train.status === 'terminated') {
      this.resetTrain(train);
      return;
    }
    if (train.status === 'dwelling') {
      train.speed = 0;
      train.doorsOpen = true;
      train.dwellRemaining -= delta;
      train.occupancy = clamp(train.occupancy + ((hash(`${train.id}-${Math.floor(this.elapsed / 20)}`) % 9) - 4) / 100, 0.08, 0.98);
      if (train.dwellRemaining <= 0) {
        if (train.nextStopIndex >= pattern.stops.length - 1) {
          train.completedRoutes += 1;
          this.resetTrain(train);
        } else {
          train.nextStopIndex += 1;
          train.status = 'moving';
          train.doorsOpen = false;
        }
      }
      return;
    }

    const target = pattern.stops[train.nextStopIndex];
    const remaining = Math.max(0, target.distance - train.distance);
    const maximumSpeed = MAX_SPEEDS[train.line] ?? 16;
    const brakingCurve = Math.sqrt(Math.max(0, 2 * 1.05 * Math.max(0, remaining - 3)));
    const desiredSpeed = remaining > 0 ? Math.max(0.75, Math.min(maximumSpeed, brakingCurve + (remaining > 5 ? 1.5 : 0))) : 0;
    const acceleration = desiredSpeed > train.speed ? 0.72 : -1.25;
    train.speed = clamp(train.speed + acceleration * delta, 0, maximumSpeed);
    train.distance = Math.min(target.distance, train.distance + train.speed * delta);
    train.delay = clamp(train.delay + ((hash(`${train.id}-${Math.floor(this.elapsed / 30)}`) % 5) - 2) * delta * 0.08, -90, 420);
    if (train.distance >= target.distance - 0.15 && train.speed < 2.2) {
      this.arriveAutomatic(train, target.distance);
    } else if (train.distance >= target.distance) {
      train.distance = target.distance;
      this.arriveAutomatic(train, target.distance);
    }
  }

  private arriveAutomatic(train: Train, distance: number): void {
    train.distance = distance;
    train.speed = 0;
    train.status = 'dwelling';
    train.doorsOpen = true;
    train.dwellRemaining = 16 + hash(`${train.id}-${train.nextStopIndex}-${train.completedRoutes}`) % 14;
    train.passedStops += 1;
  }

  private updateManual(train: Train, delta: number): void {
    const pattern = this.getPattern(train.patternId);
    if (train.status === 'terminated') {
      train.speed = 0;
      return;
    }
    if (train.status === 'dwelling') {
      train.speed = 0;
      return;
    }
    const target = pattern.stops[train.nextStopIndex];
    const remaining = Math.max(0, target.distance - train.distance);
    let throttle = train.doorsOpen ? 0 : train.throttle;
    let brake = Math.max(train.brake, train.doorsOpen ? 1 : 0);
    if (train.emergency) {
      throttle = 0;
      brake = 1;
    }
    if (this.manualAssist && remaining < 180 && !train.emergency) {
      const assistedSpeed = Math.sqrt(Math.max(0, 2 * 0.9 * Math.max(0, remaining - 2)));
      if (train.speed > assistedSpeed) brake = Math.max(brake, 0.72);
    }
    const acceleration = throttle * 0.82 - brake * 1.35 - (throttle === 0 && brake === 0 ? 0.055 : 0);
    train.speed = clamp(train.speed + acceleration * delta, 0, MAX_SPEEDS[train.line] ?? 16);
    train.distance += train.speed * delta;

    if (train.distance >= target.distance) {
      const overshoot = train.distance - target.distance;
      if (train.speed < 0.75 && overshoot < 12) {
        train.distance = target.distance;
        train.speed = 0;
        train.status = 'dwelling';
        train.throttle = 0;
        train.brake = 1;
        train.passedStops += 1;
        if (train.nextStopIndex === pattern.stops.length - 1) train.status = 'terminated';
      } else if (overshoot > 22 || train.distance >= target.distance + 22) {
        train.missedStops += 1;
        train.delay += 45;
        if (train.nextStopIndex < pattern.stops.length - 1) train.nextStopIndex += 1;
        else {
          train.distance = target.distance;
          train.speed = 0;
          train.status = 'terminated';
        }
      }
    }
  }

  private departManual(train: Train): void {
    const pattern = this.getPattern(train.patternId);
    if (train.nextStopIndex >= pattern.stops.length - 1) {
      train.status = 'terminated';
      return;
    }
    train.nextStopIndex += 1;
    train.status = 'moving';
    train.brake = 0;
  }

  private resetTrain(train: Train): void {
    train.distance = 0;
    train.speed = 0;
    train.nextStopIndex = 1;
    train.status = 'moving';
    train.doorsOpen = false;
    train.dwellRemaining = 0;
    train.throttle = 0;
    train.brake = 0;
    train.passedStops = 0;
    train.missedStops = 0;
  }

  private updatePosition(train: Train): void {
    const pattern = this.getPattern(train.patternId);
    const metrics = this.getMetrics(train.patternId);
    const point = pointAtDistance(pattern, metrics, train.distance);
    train.position = point.position;
    train.heading = point.heading;
  }
}
