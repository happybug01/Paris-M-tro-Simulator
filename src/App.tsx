import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, LoaderCircle, RotateCcw, TrainFront, X } from 'lucide-react';
import { loadNetwork } from './data/network';
import type { Departure, Journey, MetroPattern, Network, Station, Train, ViewMode } from './types';
import { buildStationIndex, normalizeStationName } from './sim/geometry';
import { useSimulation } from './sim/useSimulation';
import { loadToken, saveToken } from './services/navitia';
import { useLiveData } from './services/useLiveData';
import { MetroSound } from './services/sound';
import { LineSidebar } from './components/LineSidebar';
import { JourneyPlanner } from './components/JourneyPlanner';
import { MapView } from './components/MapView';
import { SettingsModal } from './components/SettingsModal';
import { DriverHud, MapHud, PassengerHud, StationHud, Toast, TopBar, TrafficPanel } from './components/Hud';

const Scene3D = lazy(() => import('./components/Scene3D').then((module) => ({ default: module.Scene3D })));

const LINE_COLORS = ['#ffbe00', '#0055c8', '#6e6e00', '#82c8e6', '#a0006e', '#ff5a00', '#82dc73', '#ff82b4'];

function simulatedDepartures(station: Station | undefined, patterns: MetroPattern[], timestamp: number): Departure[] {
  if (!station) return [];
  return station.stops.slice(0, 5).map((ref, index) => {
    const pattern = patterns.find((item) => item.line === ref.line && item.stops.some((stop) => stop.id === ref.stopId)) ?? patterns.find((item) => item.line === ref.line);
    const date = new Date(timestamp + (index * 2 + 2) * 60000);
    return {
      id: `simulated-${station.key}-${ref.line}-${index}`,
      line: ref.line,
      direction: pattern?.headsign ?? 'Direction à confirmer',
      time: new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(date),
      dateTime: date.toISOString(),
      status: 'simulated',
    };
  });
}

function LoadingScreen() {
  return (
    <main className="loading-screen">
      <div className="loading-brand"><span className="brand-mark">M</span><div><strong>PARIS MÉTRO</strong><span>SIMULATEUR 3D</span></div></div>
      <div className="loading-lines">{LINE_COLORS.map((color, index) => <i key={color} style={{ backgroundColor: color, animationDelay: `${index * 90}ms` }} />)}</div>
      <LoaderCircle className="spin" size={25} />
      <p>Chargement des tracés officiels et des missions…</p>
      <small>16 lignes · Île-de-France Mobilités GTFS</small>
    </main>
  );
}

export default function App() {
  const [network, setNetwork] = useState<Network | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selectedLine, setSelectedLine] = useState('1');
  const [selectedTrainId, setSelectedTrainId] = useState<string>();
  const [selectedStationKey, setSelectedStationKey] = useState<string>();
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [activeJourney, setActiveJourney] = useState<Journey>();
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const soundRef = useRef<MetroSound | null>(null);
  const [token, setToken] = useState(loadToken);
  const [assist, setAssist] = useState(true);
  const [quality, setQuality] = useState<'high' | 'balanced'>(() => window.innerWidth < 800 ? 'balanced' : 'high');
  const [toast, setToast] = useState('');
  const {
    snapshot, setTimeScale, setRunning, setManual, setManualControl, toggleDoors, setManualAssist,
  } = useSimulation(network);

  useEffect(() => {
    loadNetwork().then(setNetwork).catch((error) => setLoadError(error instanceof Error ? error.message : 'Erreur de chargement'));
  }, []);

  const stations = useMemo(() => network ? buildStationIndex(network.patterns) : [], [network]);
  const patternMap = useMemo(() => new Map(network?.patterns.map((pattern) => [pattern.id, pattern]) ?? []), [network]);
  const lineMap = useMemo(() => new Map(network?.lines.map((line) => [line.id, line]) ?? []), [network]);
  const selectedLineData = selectedLine === 'all' ? undefined : lineMap.get(selectedLine);
  const liveLine = selectedLineData ?? network?.lines[0];
  const live = useLiveData(token, liveLine, stations.find((station) => station.key === selectedStationKey), selectedLine);
  const selectedTrain = snapshot.trains.find((train) => train.id === selectedTrainId);
  const selectedStation = stations.find((station) => station.key === selectedStationKey);
  const stationPattern = selectedStation && viewMode === 'station'
    ? network?.patterns.find((pattern) => pattern.stops.some((stop) => normalizeStationName(stop.name) === selectedStation.key))
    : undefined;
  const selectedPattern = stationPattern ?? (selectedTrain ? patternMap.get(selectedTrain.patternId) : selectedLineData?.patterns.length ? patternMap.get(selectedLineData.patterns[0]) : network?.patterns[0]);
  const nextStopName = selectedTrain && selectedPattern
    ? selectedPattern.stops[Math.min(selectedTrain.nextStopIndex, selectedPattern.stops.length - 1)].name
    : '';
  const visibleTrains = useMemo(() => selectedLine === 'all' ? snapshot.trains : snapshot.trains.filter((train) => train.line === selectedLine), [snapshot.trains, selectedLine]);
  const averageSpeed = snapshot.trains.length ? snapshot.trains.reduce((sum, train) => sum + train.speed * 3.6, 0) / snapshot.trains.length : 0;
  const onTime = snapshot.trains.length ? snapshot.trains.filter((train) => train.delay < 180).length / snapshot.trains.length * 100 : 100;
  const fallbackDepartures = useMemo(() => simulatedDepartures(selectedStation, network?.patterns ?? [], snapshot.timestamp), [selectedStation, network, snapshot.timestamp]);
  const departures = live.status === 'live' && live.departures.length ? live.departures : fallbackDepartures;

  useEffect(() => {
    if (!snapshot.trains.length) return;
    if (!selectedTrainId || !snapshot.trains.some((train) => train.id === selectedTrainId)) {
      const first = snapshot.trains.find((train) => train.line === selectedLine) ?? snapshot.trains[0];
      setSelectedTrainId(first.id);
    }
  }, [snapshot.trains, selectedTrainId, selectedLine]);

  useEffect(() => setManualAssist(assist), [assist, setManualAssist]);

  useEffect(() => {
    soundRef.current?.update(selectedTrain?.speed ?? 0, viewMode);
  }, [snapshot.trains, selectedTrain?.speed, viewMode, soundEnabled]);

  useEffect(() => {
    soundRef.current?.resetAnnouncement();
  }, [selectedTrainId]);

  useEffect(() => {
    if (soundEnabled && nextStopName) soundRef.current?.announce(nextStopName, viewMode);
  }, [nextStopName, viewMode, soundEnabled]);

  useEffect(() => {
    if (soundEnabled && selectedTrain) soundRef.current?.doors(selectedTrain.doorsOpen);
  }, [selectedTrain?.doorsOpen, soundEnabled]);

  useEffect(() => () => soundRef.current?.dispose(), []);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.code !== 'KeyP' || event.repeat || viewMode === 'map' || settingsOpen || journeyOpen) return;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      event.preventDefault();
      setPhotoMode((value) => !value);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [viewMode, settingsOpen, journeyOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (viewMode === 'station' && !selectedStation) setViewMode('map');
  }, [viewMode, selectedStation]);

  const selectLine = (line: string) => {
    setSelectedLine(line);
    setSelectedStationKey(undefined);
    setViewMode('map');
    const first = snapshot.trains.find((train) => line === 'all' || train.line === line);
    setSelectedTrainId(first?.id);
    if (window.innerWidth < 800) setSidebarOpen(false);
  };

  const selectTrain = (trainId: string) => {
    setSelectedTrainId(trainId);
    setSelectedStationKey(undefined);
  };

  const trainAction = (trainId: string, mode: ViewMode) => {
    const train = snapshot.trains.find((item) => item.id === trainId);
    if (!train) return;
    setSelectedTrainId(trainId);
    setSelectedLine(train.line);
    setSelectedStationKey(undefined);
    setActiveJourney(undefined);
    setPhotoMode(false);
    setManual(trainId, mode === 'driver');
    setViewMode(mode);
    if (window.innerWidth < 800) setSidebarOpen(false);
  };

  const selectedAction = (mode: ViewMode) => {
    if (selectedTrainId) trainAction(selectedTrainId, mode);
  };

  const startJourney = (journey: Journey) => {
    const firstLeg = journey.legs[0];
    const train = snapshot.trains.find((item) => item.patternId === firstLeg.patternId)
      ?? snapshot.trains.find((item) => item.line === firstLeg.line);
    if (!train) {
      setToast('Aucune rame simulée disponible pour cette mission.');
      return;
    }
    setActiveJourney(journey);
    setSelectedLine(firstLeg.line);
    setSelectedTrainId(train.id);
    setSelectedStationKey(undefined);
    setManual(train.id, false);
    setPhotoMode(false);
    setJourneyOpen(false);
    setViewMode('passenger');
    setToast(`Itinéraire activé : ${journey.from} → ${journey.to}.`);
  };

  const showMap = () => {
    if (selectedTrainId) setManual(selectedTrainId, false);
    setActiveJourney(undefined);
    setPhotoMode(false);
    setViewMode('map');
  };

  const selectStation = (stationKey: string) => {
    const station = stations.find((item) => item.key === stationKey);
    const line = station?.lines[0];
    if (line) {
      setSelectedLine(line);
      setSelectedTrainId(snapshot.trains.find((train) => train.line === line)?.id);
    }
    setSelectedStationKey(stationKey);
    setViewMode(window.innerWidth < 1080 ? 'station' : 'map');
    if (window.innerWidth < 800) setSidebarOpen(false);
  };

  const openStation = () => {
    if (selectedStationKey) setViewMode('station');
  };

  const alight = () => {
    if (!selectedTrain || !selectedPattern) return;
    const stop = selectedPattern.stops[Math.min(selectedTrain.nextStopIndex, selectedPattern.stops.length - 1)];
    const station = stations.find((item) => item.key === normalizeStationName(stop.name));
    if (station) setSelectedStationKey(station.key);
    setViewMode('station');
    setToast(`Vous quittez la rame à ${stop.name}.`);
  };

  const changeDoors = () => {
    if (!selectedTrainId) return;
    const changed = toggleDoors(selectedTrainId);
    setToast(changed ? 'Commande des portes acceptée.' : 'Ouverture impossible : rapprochez-vous du quai et arrêtez la rame.');
  };

  const updateToken = (value: string) => {
    saveToken(value);
    setToken(value);
    setToast(value ? 'Clé enregistrée pour cet onglet. Connexion au service voyageurs…' : 'Clé supprimée. Retour au mode simulation.');
  };

  const toggleSound = async () => {
    const next = !soundEnabled;
    try {
      if (!soundRef.current) soundRef.current = new MetroSound();
      await soundRef.current.setEnabled(next);
      setSoundEnabled(next);
      setToast(next ? 'Ambiance sonore et annonces activées.' : 'Son coupé.');
    } catch {
      setSoundEnabled(false);
      setToast('L’audio est indisponible dans ce navigateur.');
    }
  };

  if (loadError) {
    return <main className="loading-screen"><AlertTriangle size={35} /><h1>Réseau indisponible</h1><p>{loadError}</p><button className="primary-button" onClick={() => window.location.reload()}><RotateCcw size={16} />Réessayer</button></main>;
  }
  if (!network) return <LoadingScreen />;

  return (
    <main className={`app-shell app-shell--${viewMode}${photoMode ? ' app-shell--photo' : ''}`}>
      <TopBar
        timestamp={snapshot.timestamp}
        running={snapshot.running}
        timeScale={snapshot.timeScale}
        liveStatus={live.status}
        viewMode={viewMode}
        onToggleRunning={() => setRunning(!snapshot.running)}
        onTimeScale={setTimeScale}
        onSettings={() => setSettingsOpen(true)}
        onToggleSidebar={() => setSidebarOpen((value) => !value)}
        onMap={showMap}
        onOpenJourney={() => setJourneyOpen(true)}
        soundEnabled={soundEnabled}
        onToggleSound={() => void toggleSound()}
        photoMode={photoMode}
        onTogglePhoto={() => setPhotoMode((value) => !value)}
      />

      {viewMode === 'map' ? (
        <MapView
          network={network}
          stations={stations}
          trains={visibleTrains}
          selectedLine={selectedLine}
          selectedTrainId={selectedTrainId}
          selectedStationKey={selectedStationKey}
          onSelectLine={selectLine}
          onSelectTrain={selectTrain}
          onSelectStation={selectStation}
          onAction={trainAction}
        />
      ) : selectedPattern ? (
        <Suspense fallback={<div className="scene-loading"><span className="loading-spinner" /><strong>Chargement du moteur 3D</strong></div>}>
          <Scene3D mode={viewMode} train={selectedTrain} pattern={selectedPattern} station={selectedStation} quality={quality} />
        </Suspense>
      ) : null}

      {viewMode === 'map' && sidebarOpen && (
        <LineSidebar
          network={network}
          lines={network.lines}
          stations={stations}
          selectedLine={selectedLine}
          trainCount={visibleTrains.length}
          averageSpeed={averageSpeed}
          onTime={onTime}
          onSelectLine={selectLine}
          onSelectStation={(station) => selectStation(station.key)}
          onClose={() => setSidebarOpen(false)}
        />
      )}

      {viewMode === 'map' && (
        <TrafficPanel
          lines={network.lines}
          trains={visibleTrains}
          selectedLine={selectedLine}
          selectedTrainId={selectedTrainId}
          station={selectedStation}
          departures={departures}
          alerts={live.alerts}
          liveStatus={live.status}
          liveError={live.error}
          onSelectTrain={(train: Train) => selectTrain(train.id)}
          onAction={(train, mode) => trainAction(train.id, mode)}
          onCloseStation={() => setSelectedStationKey(undefined)}
          onOpenStation={openStation}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {(viewMode === 'map' || viewMode === 'exterior') && (
        <MapHud snapshot={snapshot} train={selectedTrain} pattern={selectedPattern} onAction={selectedAction} />
      )}
      {viewMode === 'passenger' && selectedTrain && selectedPattern && (
        <PassengerHud train={selectedTrain} pattern={selectedPattern} journey={activeJourney} onExit={showMap} onAlight={alight} onDriver={() => selectedAction('driver')} />
      )}
      {viewMode === 'driver' && selectedTrain && selectedPattern && (
        <DriverHud
          train={selectedTrain}
          pattern={selectedPattern}
          assist={assist}
          onAssistChange={setAssist}
          onControl={(control) => setManualControl(selectedTrain.id, control)}
          onDoors={changeDoors}
          onExit={showMap}
        />
      )}
      {viewMode === 'station' && selectedStation && (
        <StationHud station={selectedStation} lines={network.lines} departures={departures} liveStatus={live.status} onMap={showMap} onBoard={selectedTrainId ? () => selectedAction('passenger') : undefined} />
      )}

      <SettingsModal open={settingsOpen} token={token} assist={assist} quality={quality} onClose={() => setSettingsOpen(false)} onSaveToken={updateToken} onAssistChange={setAssist} onQualityChange={setQuality} />
      <JourneyPlanner open={journeyOpen} stations={stations} patterns={network.patterns} onClose={() => setJourneyOpen(false)} onStart={startJourney} />
      {photoMode && <button className="photo-exit glass-panel" onClick={() => setPhotoMode(false)}><X size={16} />Quitter le mode photo <kbd>P</kbd></button>}
      {toast && <Toast message={toast} />}
      <div className="simulation-disclaimer"><TrainFront size={12} />Simulation non affiliée à la RATP · Positions simulées</div>
    </main>
  );
}
