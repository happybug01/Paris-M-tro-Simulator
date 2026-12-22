import type { Coordinates, MetroPattern, Station, Train } from '../types';

export interface PathMetrics {
  distances: number[];
  total: number;
}

export interface PathPosition {
  position: Coordinates;
  heading: number;
  segmentIndex: number;
}

export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const meanLat = ((a[1] + b[1]) / 2) * Math.PI / 180;
  const x = (b[0] - a[0]) * Math.PI / 180 * 6371000 * Math.cos(meanLat);
  const y = (b[1] - a[1]) * Math.PI / 180 * 6371000;
  return Math.hypot(x, y);
}

export function buildPathMetrics(pattern: MetroPattern): PathMetrics {
  const distances = [0];
  for (let index = 1; index < pattern.shape.length; index += 1) {
    distances.push(distances[index - 1] + distanceMeters(pattern.shape[index - 1], pattern.shape[index]));
  }
  return { distances, total: distances[distances.length - 1] };
}

export function pointAtDistance(pattern: MetroPattern, metrics: PathMetrics, distance: number): PathPosition {
  const target = Math.max(0, Math.min(metrics.total, distance));
  let low = 0;
  let high = metrics.distances.length - 1;
  while (low < high - 1) {
    const middle = Math.floor((low + high) / 2);
    if (metrics.distances[middle] <= target) low = middle;
    else high = middle;
  }
  const start = pattern.shape[low];
  const end = pattern.shape[Math.min(low + 1, pattern.shape.length - 1)];
  const segmentLength = metrics.distances[low + 1] - metrics.distances[low] || 1;
  const fraction = Math.max(0, Math.min(1, (target - metrics.distances[low]) / segmentLength));
  const position: Coordinates = [
    start[0] + (end[0] - start[0]) * fraction,
    start[1] + (end[1] - start[1]) * fraction,
  ];
  const meanLat = ((start[1] + end[1]) / 2) * Math.PI / 180;
  const x = (end[0] - start[0]) * Math.cos(meanLat);
  const y = end[1] - start[1];
  const heading = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
  return { position, heading, segmentIndex: low };
}

export function nextStopIndexAtDistance(pattern: MetroPattern, distance: number): number {
  const index = pattern.stops.findIndex((stop, stopIndex) => stopIndex > 0 && stop.distance > distance + 0.5);
  return index === -1 ? pattern.stops.length - 1 : index;
}

export function trainProgress(train: Train, pattern: MetroPattern): number {
  return Math.max(0, Math.min(1, train.distance / pattern.distance));
}

export function normalizeStationName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildStationIndex(patterns: MetroPattern[]): Station[] {
  const stations = new Map<string, Station>();
  for (const pattern of patterns) {
    for (const stop of pattern.stops) {
      const key = normalizeStationName(stop.name);
      const existing = stations.get(key);
      if (existing) {
        if (!existing.lines.includes(pattern.line)) existing.lines.push(pattern.line);
        if (!existing.stops.some((ref) => ref.line === pattern.line && ref.stopId === stop.id)) {
          existing.stops.push({ line: pattern.line, stopId: stop.id });
        }
      } else {
        stations.set(key, {
          key,
          name: stop.name,
          coordinates: [...stop.coordinates],
          lines: [pattern.line],
          stops: [{ line: pattern.line, stopId: stop.id }],
        });
      }
    }
  }
  return [...stations.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export function formatDuration(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return `${minutes} min ${String(remainder).padStart(2, '0')} s`;
}

export function formatDelay(seconds: number): string {
  if (Math.abs(seconds) < 30) return 'À l’heure';
  const sign = seconds > 0 ? '+' : '−';
  return `${sign}${Math.abs(Math.round(seconds / 60))} min`;
}
