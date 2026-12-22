import type { Departure, TrafficAlert } from '../types';

const TOKEN_KEY = 'paris-metro-navitia-token';
const API_BASE = 'https://api.navitia.io/v1/coverage/idfm';

interface NavitiaResponse {
  departures?: Array<Record<string, unknown>>;
  traffic_reports?: Array<Record<string, unknown>>;
  error?: { message?: string };
}

export class LiveDataError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

export function loadToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveToken(token: string): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    return;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

async function request(path: string, token: string, signal?: AbortSignal): Promise<NavitiaResponse> {
  const separator = path.includes('?') ? '&' : '?';
  const response = await fetch(`${API_BASE}${path}${separator}api_key=${encodeURIComponent(token)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  const body = await response.json().catch(() => ({})) as NavitiaResponse;
  if (!response.ok) {
    throw new LiveDataError(body.error?.message || `Service temps réel indisponible (${response.status})`, response.status);
  }
  return body;
}

function formatTime(dateTime: string): string {
  const match = dateTime.match(/T(\d{2})(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : '—';
}

export async function fetchDepartures(stopId: string, token: string, signal?: AbortSignal): Promise<Departure[]> {
  const id = encodeURIComponent(`stop_point:${stopId}`);
  const body = await request(`/stop_points/${id}/departures?count=8`, token, signal);
  return (body.departures ?? []).map((departure, index) => {
    const display = asRecord(departure.display_informations);
    const stopDateTime = asRecord(departure.stop_date_time);
    const dateTime = asString(stopDateTime.departure_date_time) || asString(stopDateTime.arrival_date_time);
    return {
      id: asString(departure.id, `departure-${index}`),
      line: asString(display.code) || asString(display.name),
      direction: asString(display.direction) || asString(display.description),
      time: formatTime(dateTime),
      dateTime,
      status: asString(departure.status) || asString(display.status),
    };
  });
}

function parseAlert(report: Record<string, unknown>, line: string, index: number): TrafficAlert {
  const severity = asRecord(report.severity);
  const message = asRecord(report.message);
  const channel = asRecord(message.channel);
  const channelContent = asRecord(channel.content);
  const periods = Array.isArray(report.application_periods) ? report.application_periods : [];
  const firstPeriod = asRecord(periods[0]);
  const begin = asString(firstPeriod.begin);
  const end = asString(firstPeriod.end);
  return {
    id: asString(report.id, `alert-${index}`),
    line,
    title: asString(severity.effect, 'Information trafic'),
    message: asString(message.text) || asString(channelContent.text) || asString(message.title) || 'Consulter le détail sur Île-de-France Mobilités.',
    severity: asString(severity.color) || asString(severity.priority),
    start: begin ? formatTime(begin) : undefined,
    end: end ? formatTime(end) : undefined,
  };
}

export async function fetchTraffic(routeId: string, line: string, token: string, signal?: AbortSignal): Promise<TrafficAlert[]> {
  const candidates = [`line:${routeId}`, routeId];
  let lastError: LiveDataError | undefined;
  for (const candidate of candidates) {
    try {
      const body = await request(`/lines/${encodeURIComponent(candidate)}/traffic_reports`, token, signal);
      return (body.traffic_reports ?? []).map((report, index) => parseAlert(report, line, index));
    } catch (error) {
      if (error instanceof LiveDataError && error.status === 404) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw lastError ?? new LiveDataError('Ligne temps réel introuvable', 404);
}
