import { useCallback, useEffect, useRef, useState } from 'react';
import type { Network, SimulationSnapshot } from '../types';
import { MetroSimulation, type ManualControl } from './engine';

const EMPTY_SNAPSHOT: SimulationSnapshot = {
  trains: [],
  elapsed: 0,
  timestamp: Date.now(),
  timeScale: 1,
  running: true,
};

export function useSimulation(network: Network | null) {
  const engineRef = useRef<MetroSimulation | null>(null);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(EMPTY_SNAPSHOT);

  useEffect(() => {
    if (!network) return;
    const engine = new MetroSimulation(network);
    engineRef.current = engine;
    setSnapshot(engine.snapshot());
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      engine.update((now - previous) / 1000);
      previous = now;
      setSnapshot(engine.snapshot());
    }, 100);
    return () => {
      window.clearInterval(timer);
      engineRef.current = null;
    };
  }, [network]);

  const setTimeScale = useCallback((value: number) => {
    engineRef.current?.setTimeScale(value);
    if (engineRef.current) setSnapshot(engineRef.current.snapshot());
  }, []);

  const setRunning = useCallback((value: boolean) => {
    engineRef.current?.setRunning(value);
    if (engineRef.current) setSnapshot(engineRef.current.snapshot());
  }, []);

  const setManual = useCallback((trainId: string, manual: boolean) => {
    engineRef.current?.setManual(trainId, manual);
    if (engineRef.current) setSnapshot(engineRef.current.snapshot());
  }, []);

  const setManualControl = useCallback((trainId: string, control: ManualControl) => {
    engineRef.current?.setManualControl(trainId, control);
  }, []);

  const toggleDoors = useCallback((trainId: string) => {
    const result = engineRef.current?.toggleDoors(trainId) ?? false;
    if (engineRef.current) setSnapshot(engineRef.current.snapshot());
    return result;
  }, []);

  const setManualAssist = useCallback((value: boolean) => {
    if (engineRef.current) engineRef.current.manualAssist = value;
  }, []);

  return {
    snapshot,
    engine: engineRef.current,
    setTimeScale,
    setRunning,
    setManual,
    setManualControl,
    toggleDoors,
    setManualAssist,
  };
}
