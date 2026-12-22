import { useEffect, useMemo, useState } from 'react';
import type { Departure, LiveStatus, MetroLine, Station, TrafficAlert } from '../types';
import { fetchDepartures, fetchTraffic, LiveDataError } from './navitia';

interface RequestState {
  status: LiveStatus;
  error: string;
  updatedAt?: number;
}

const IDLE: RequestState = { status: 'simulated', error: '' };

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') return '';
  if (error instanceof LiveDataError && (error.status === 401 || error.status === 403)) return 'Clé API refusée. Vérifiez votre clé Navitia.';
  return error instanceof Error ? error.message : 'Service temps réel indisponible';
}

export function useLiveData(token: string, line?: MetroLine, station?: Station, selectedLine = 'all') {
  const [traffic, setTraffic] = useState<RequestState>(IDLE);
  const [departureState, setDepartureState] = useState<RequestState>(IDLE);
  const [alerts, setAlerts] = useState<TrafficAlert[]>([]);
  const [departures, setDepartures] = useState<Departure[]>([]);

  useEffect(() => {
    if (!token || !line) {
      setTraffic(IDLE);
      setAlerts([]);
      return;
    }
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      setTraffic({ status: 'connecting', error: '' });
      try {
        const result = await fetchTraffic(line.routeId, line.id, token, controller.signal);
        if (!active) return;
        setAlerts(result);
        setTraffic({ status: 'live', error: '', updatedAt: Date.now() });
      } catch (error) {
        if (!active || errorMessage(error) === '') return;
        setTraffic({ status: 'error', error: errorMessage(error) });
      }
    };
    load();
    const timer = window.setInterval(load, 300000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [token, line?.routeId, line?.id]);

  const stopRef = useMemo(() => {
    if (!station) return undefined;
    return station.stops.find((ref) => ref.line === selectedLine) ?? station.stops[0];
  }, [station, selectedLine]);

  useEffect(() => {
    if (!token || !stopRef) {
      setDepartureState(IDLE);
      setDepartures([]);
      return;
    }
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      setDepartureState((current) => ({ status: current.status === 'live' ? 'live' : 'connecting', error: '' }));
      try {
        const result = await fetchDepartures(stopRef.stopId, token, controller.signal);
        if (!active) return;
        setDepartures(result);
        setDepartureState({ status: 'live', error: '', updatedAt: Date.now() });
      } catch (error) {
        if (!active || errorMessage(error) === '') return;
        setDepartureState({ status: 'error', error: errorMessage(error) });
      }
    };
    load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [token, stopRef?.stopId]);

  const status: LiveStatus = useMemo(() => {
    if (!token) return 'simulated';
    if (traffic.status === 'live' || departureState.status === 'live') return 'live';
    if (traffic.status === 'connecting' || departureState.status === 'connecting') return 'connecting';
    if (traffic.status === 'error' || departureState.status === 'error') return 'error';
    return 'connecting';
  }, [token, traffic.status, departureState.status]);

  return {
    status,
    alerts,
    departures,
    error: [traffic.error, departureState.error].filter(Boolean).join(' · '),
    updatedAt: Math.max(traffic.updatedAt ?? 0, departureState.updatedAt ?? 0),
  };
}
