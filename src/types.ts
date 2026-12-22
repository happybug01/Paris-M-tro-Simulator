export type Coordinates = [number, number];

export interface MetroStop {
  id: string;
  name: string;
  coordinates: Coordinates;
  distance: number;
  arrival: number;
  departure: number;
}

export interface MetroPattern {
  id: string;
  routeId: string;
  line: string;
  direction: number;
  shapeId: string;
  tripId: string;
  serviceId: string;
  headsign: string;
  origin: string;
  destination: string;
  color: string;
  textColor: string;
  shape: Coordinates[];
  stops: MetroStop[];
  distance: number;
  duration: number;
  offTrack: number;
}

export interface MetroLine {
  id: string;
  routeId: string;
  name: string;
  color: string;
  textColor: string;
  patterns: string[];
}

export interface Network {
  meta: {
    name: string;
    source: string;
    sourceUrl: string;
    generatedAt: string;
    feedStart: string;
    feedEnd: string;
    lineCount: number;
    patternCount: number;
    positionData: 'simulated';
  };
  lines: MetroLine[];
  patterns: MetroPattern[];
}

export type ViewMode = 'map' | 'exterior' | 'passenger' | 'driver' | 'station';
export type TrainStatus = 'moving' | 'dwelling' | 'terminated';
export type StopRating = 'perfect' | 'good' | 'ok' | 'acceptable' | 'missed';

export interface Train {
  id: string;
  patternId: string;
  line: string;
  color: string;
  textColor: string;
  position: Coordinates;
  heading: number;
  distance: number;
  speed: number;
  nextStopIndex: number;
  status: TrainStatus;
  doorsOpen: boolean;
  dwellRemaining: number;
  manual: boolean;
  throttle: number;
  brake: number;
  emergency: boolean;
  delay: number;
  missionTime: number;
  stopEnteredAt: number;
  schedulePenalty: number;
  driverScore: number;
  ratedStops: number;
  lastStopError: number;
  lastStopRating: StopRating | null;
  occupancy: number;
  passedStops: number;
  missedStops: number;
  completedRoutes: number;
}

export interface SimulationSnapshot {
  trains: Train[];
  elapsed: number;
  timestamp: number;
  timeScale: number;
  running: boolean;
}

export interface StationStopRef {
  line: string;
  stopId: string;
}

export interface Station {
  key: string;
  name: string;
  coordinates: Coordinates;
  lines: string[];
  stops: StationStopRef[];
}

export interface Departure {
  id: string;
  line: string;
  direction: string;
  time: string;
  dateTime: string;
  status: string;
}

export interface TrafficAlert {
  id: string;
  line: string;
  title: string;
  message: string;
  severity: string;
  start?: string;
  end?: string;
}

export type LiveStatus = 'simulated' | 'connecting' | 'live' | 'error';

export interface JourneyLeg {
  patternId: string;
  line: string;
  color: string;
  textColor: string;
  headsign: string;
  from: string;
  to: string;
  stations: string[];
  stopCount: number;
  seconds: number;
}

export interface Journey {
  from: string;
  to: string;
  seconds: number;
  transfers: number;
  legs: JourneyLeg[];
}
