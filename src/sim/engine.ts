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

const STOP_POINTS = { perfect: 100, good: 85, ok: 65, acceptable: 40, missed: 0 } as const;

export function scheduledTimeAtDistance(pattern: MetroPattern, distance: number): number {
  const stops = pattern.stops;
  if (distance <= 0 || stops.length < 2) return 0;
  for (let index = 1; index < stops.length; index += 1) {
    const previous = stops[index - 1];
    const next = stops[index];
    if (distance <= next.distance) {
      const segmentDistance = next.distance - previous.distance;
      if (segmentDistance <= 0) return next.arrival;
      const ratio = clamp((distance - previous.distance) / segmentDistance, 0, 1);
      return previous.departure + (next.arrival - previous.departure) * ratio;
    }
  }
  return stops[stops.length - 1].arrival;
}

function scheduledTimeForMovingTrain(pattern: MetroPattern, train: Train): number {
  const previous = pattern.stops[Math.max(0, train.nextStopIndex - 1)];
  if (previous && Math.abs(train.distance - previous.distance) < 0.5) return previous.departure;
  return scheduledTimeAtDistance(pattern, train.distance);
}

function ratingForError(error: number): NonNullable<Train['lastStopRating']> {
  const absoluteError = Math.abs(error);
  if (absoluteError <= 1.5) return 'perfect';
  if (absoluteError <= 4) return 'good';
  if (absoluteError <= 8) return 'ok';
  return 'acceptable';
}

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
        const delay = (hash(`${id}-delay`) % 240) - 45;
        const missionTime = scheduledTimeAtDistance(pattern, distance) + delay;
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
          delay,
          missionTime,
          stopEnteredAt: missionTime,
          schedulePenalty: 0,
          driverScore: 100,
          ratedStops: 0,
          lastStopError: 0,
          lastStopRating: null,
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
    if (manual) {
      train.lastStopError = 0;
      train.lastStopRating = null;
    } else {
      train.doorsOpen = false;
      if (train.status === 'terminated') this.resetTrain(train);
      else if (train.status === 'dwelling') {
        const stop = this.getPattern(train.patternId).stops[train.nextStopIndex];
        const scheduledDwell = Math.max(8, stop.departure - stop.arrival);
        train.dwellRemaining = Math.min(train.dwellRemaining || scheduledDwell, scheduledDwell);
      }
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
    const opening = !train.doorsOpen;
    if (opening && train.manual && train.status === 'moving') {
      this.registerManualStop(train, target.distance);
    }
    train.doorsOpen = opening;
    if (opening) {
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
      train.missionTime += delta;
      if (train.manual) this.updateManual(train, delta);
      else this.updateAutomatic(train, delta);
      this.updatePosition(train);
      this.updateScheduleDeviation(train);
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
    const previous = pattern.stops[Math.max(0, train.nextStopIndex - 1)];
    const remaining = Math.max(0, target.distance - train.distance);
    const segmentDistance = Math.max(1, target.distance - previous.distance);
    const segmentTime = Math.max(20, target.arrival - previous.departure);
    const scheduledSpeed = segmentDistance / segmentTime;
    const lineMaximum = MAX_SPEEDS[train.line] ?? 16;
    const scheduleFactor = 1 + clamp(train.delay / 180, -0.15, 0.25);
    const maximumSpeed = clamp(Math.max(6, scheduledSpeed * 1.3) * scheduleFactor, 4, lineMaximum);
    const brakingCurve = Math.sqrt(Math.max(0, 2 * 1.05 * Math.max(0, remaining - 3)));
    const desiredSpeed = remaining > 0 ? Math.max(0.75, Math.min(maximumSpeed, brakingCurve + (remaining > 5 ? 1.5 : 0))) : 0;
    const acceleration = desiredSpeed > train.speed ? 0.72 : -1.25;
    train.speed = clamp(train.speed + acceleration * delta, 0, lineMaximum);
    train.distance = Math.min(target.distance, train.distance + train.speed * delta);
    if (train.distance >= target.distance - 0.15 && train.speed < 2.2) {
      this.arriveAutomatic(train, target.distance);
    } else if (train.distance >= target.distance) {
      train.distance = target.distance;
      this.arriveAutomatic(train, target.distance);
    }
  }

  private arriveAutomatic(train: Train, distance: number): void {
    const pattern = this.getPattern(train.patternId);
    const stop = pattern.stops[train.nextStopIndex];
    train.distance = distance;
    train.speed = 0;
    train.status = 'dwelling';
    train.doorsOpen = true;
    train.stopEnteredAt = train.missionTime;
    train.dwellRemaining = Math.max(8, stop.departure - stop.arrival);
    train.lastStopError = 0;
    train.lastStopRating = null;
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

    const stopError = train.distance - target.distance;
    const stoppedAtPlatform = train.speed < 0.75 && Math.abs(stopError) <= 12
      && (stopError >= 0 || train.speed < 0.15);
    if (stoppedAtPlatform) {
      this.registerManualStop(train, target.distance);
    } else if (stopError > 22) {
      this.registerMissedStop(train, target.distance);
    }
  }

  private registerManualStop(train: Train, targetDistance: number): void {
    const pattern = this.getPattern(train.patternId);
    const stop = pattern.stops[train.nextStopIndex];
    const error = train.distance - targetDistance;
    this.applyStopRating(train, ratingForError(error), error);
    train.distance = targetDistance;
    train.speed = 0;
    train.status = 'dwelling';
    train.throttle = 0;
    train.brake = 1;
    train.stopEnteredAt = train.missionTime;
    train.dwellRemaining = Math.max(8, stop.departure - stop.arrival);
    train.passedStops += 1;
    if (train.nextStopIndex === pattern.stops.length - 1) train.status = 'terminated';
  }

  private registerMissedStop(train: Train, targetDistance: number): void {
    const pattern = this.getPattern(train.patternId);
    const error = train.distance - targetDistance;
    this.applyStopRating(train, 'missed', error);
    train.missedStops += 1;
    train.schedulePenalty += 45;
    if (train.nextStopIndex < pattern.stops.length - 1) {
      train.nextStopIndex += 1;
    } else {
      train.distance = targetDistance;
      train.speed = 0;
      train.status = 'terminated';
    }
  }

  private applyStopRating(train: Train, rating: NonNullable<Train['lastStopRating']>, error: number): void {
    const points = STOP_POINTS[rating];
    train.driverScore = (train.driverScore * train.ratedStops + points) / (train.ratedStops + 1);
    train.ratedStops += 1;
    train.lastStopError = error;
    train.lastStopRating = rating;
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
    train.delay = 0;
    train.missionTime = 0;
    train.stopEnteredAt = 0;
    train.schedulePenalty = 0;
    train.driverScore = 100;
    train.ratedStops = 0;
    train.lastStopError = 0;
    train.lastStopRating = null;
    train.passedStops = 0;
    train.missedStops = 0;
  }

  private updateScheduleDeviation(train: Train): void {
    const pattern = this.getPattern(train.patternId);
    let scheduledTime: number;
    if (train.status === 'dwelling' || train.status === 'terminated') {
      const stop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
      const scheduledDwell = Math.max(0, stop.departure - stop.arrival);
      const actualDwell = Math.max(0, train.missionTime - train.stopEnteredAt);
      scheduledTime = stop.arrival + Math.min(actualDwell, scheduledDwell);
    } else {
      scheduledTime = scheduledTimeForMovingTrain(pattern, train);
    }
    train.delay = clamp(train.missionTime - scheduledTime + train.schedulePenalty, -300, 900);
  }

  private updatePosition(train: Train): void {
    const pattern = this.getPattern(train.patternId);
    const metrics = this.getMetrics(train.patternId);
    const point = pointAtDistance(pattern, metrics, train.distance);
    train.position = point.position;
    train.heading = point.heading;
  }
}
