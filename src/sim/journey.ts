import type { Journey, JourneyLeg, MetroPattern } from '../types';
import { normalizeStationName } from './geometry';

interface StopState {
  key: string;
  pattern: MetroPattern;
  index: number;
  stationKey: string;
  stationName: string;
}

interface PreviousState {
  key: string;
  kind: 'ride' | 'transfer';
  seconds: number;
}

interface QueueItem {
  key: string;
  cost: number;
}

class MinHeap {
  private items: QueueItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: QueueItem): void {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].cost <= item.cost) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }

  pop(): QueueItem | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (!first || !last || this.items.length === 0) return first;
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= this.items.length) break;
      const child = right < this.items.length && this.items[right].cost < this.items[left].cost ? right : left;
      if (this.items[child].cost >= last.cost) break;
      this.items[index] = this.items[child];
      index = child;
    }
    this.items[index] = last;
    return first;
  }
}

function rideSeconds(pattern: MetroPattern, index: number): number {
  const current = pattern.stops[index];
  const next = pattern.stops[index + 1];
  const scheduled = next.arrival - current.departure;
  if (scheduled > 0) return scheduled;
  return Math.max(15, (next.distance - current.distance) / 12);
}

export function planJourney(patterns: MetroPattern[], originKey: string, destinationKey: string, transferSeconds = 120): Journey | null {
  if (originKey === destinationKey) return null;
  const states = new Map<string, StopState>();
  const stationStates = new Map<string, StopState[]>();
  for (const pattern of patterns) {
    pattern.stops.forEach((stop, index) => {
      const state: StopState = {
        key: `${pattern.id}:${index}`,
        pattern,
        index,
        stationKey: normalizeStationName(stop.name),
        stationName: stop.name,
      };
      states.set(state.key, state);
      const list = stationStates.get(state.stationKey) ?? [];
      list.push(state);
      stationStates.set(state.stationKey, list);
    });
  }

  const distances = new Map<string, number>();
  const previous = new Map<string, PreviousState>();
  const queue = new MinHeap();
  for (const state of stationStates.get(originKey) ?? []) {
    distances.set(state.key, 0);
    queue.push({ key: state.key, cost: 0 });
  }
  if (queue.size === 0 || !stationStates.has(destinationKey)) return null;

  let goal: StopState | undefined;
  while (queue.size > 0) {
    const item = queue.pop();
    if (!item || item.cost !== distances.get(item.key)) continue;
    const state = states.get(item.key);
    if (!state) continue;
    if (state.stationKey === destinationKey) {
      goal = state;
      break;
    }
    const relax = (next: StopState, cost: number, kind: 'ride' | 'transfer', seconds: number) => {
      if (cost >= (distances.get(next.key) ?? Number.POSITIVE_INFINITY)) return;
      distances.set(next.key, cost);
      previous.set(next.key, { key: state.key, kind, seconds });
      queue.push({ key: next.key, cost });
    };
    if (state.index < state.pattern.stops.length - 1) {
      const next = states.get(`${state.pattern.id}:${state.index + 1}`);
      const seconds = rideSeconds(state.pattern, state.index);
      if (next) relax(next, item.cost + seconds, 'ride', seconds);
    }
    for (const next of stationStates.get(state.stationKey) ?? []) {
      if (next.pattern.id !== state.pattern.id) relax(next, item.cost + transferSeconds, 'transfer', transferSeconds);
    }
  }
  if (!goal) return null;

  const path: Array<{ state: StopState; previous: PreviousState }> = [];
  let cursor = goal;
  while (true) {
    const step = previous.get(cursor.key);
    if (!step) break;
    const prior = states.get(step.key);
    if (!prior) return null;
    path.unshift({ state: cursor, previous: step });
    cursor = prior;
  }

  const legs: JourneyLeg[] = [];
  let originName = '';
  for (const step of path) {
    if (step.previous.kind === 'transfer') continue;
    const pattern = step.state.pattern;
    const fromState = states.get(step.previous.key);
    if (!fromState) return null;
    if (!originName) originName = fromState.stationName;
    let leg = legs[legs.length - 1];
    if (!leg || leg.patternId !== pattern.id) {
      leg = {
        patternId: pattern.id,
        line: pattern.line,
        color: pattern.color,
        textColor: pattern.textColor,
        headsign: pattern.headsign,
        from: fromState.stationName,
        to: step.state.stationName,
        stations: [fromState.stationName, step.state.stationName],
        stopCount: 1,
        seconds: step.previous.seconds,
      };
      legs.push(leg);
    } else {
      leg.to = step.state.stationName;
      leg.stations.push(step.state.stationName);
      leg.stopCount += 1;
      leg.seconds += step.previous.seconds;
    }
  }
  if (legs.length === 0) return null;
  return {
    from: originName,
    to: goal.stationName,
    seconds: distances.get(goal.key) ?? legs.reduce((sum, leg) => sum + leg.seconds, 0),
    transfers: Math.max(0, legs.length - 1),
    legs,
  };
}

export function formatJourneyDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}
