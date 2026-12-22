import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Activity, AlertTriangle, Armchair, ArrowLeft, Camera, CheckCircle2, ChevronRight,
  Clock3, DoorClosed, DoorOpen, Gauge, Info, Keyboard, Map as MapIcon, Menu, Pause, Play,
  Radio, Route, Settings, ShieldCheck, TrainFront, UserRound, UsersRound, Volume2, VolumeX, Wifi, WifiOff, X, Zap,
} from 'lucide-react';
import type {
  Departure, Journey, LiveStatus, MetroLine, MetroPattern, SimulationSnapshot, Station, StopRating, Train, TrafficAlert, ViewMode,
} from '../types';
import { formatDelay, trainProgress } from '../sim/geometry';
import type { ManualControl } from '../sim/engine';
import { LineBadge } from './LineSidebar';

const timeFormatter = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function liveLabel(status: LiveStatus): string {
  if (status === 'live') return 'INFO VOYAGEURS DIRECTE';
  if (status === 'connecting') return 'CONNEXION IDFM…';
  if (status === 'error') return 'DIRECT INDISPONIBLE';
  return 'MODE SIMULATION';
}

const STOP_RATING_LABELS: Record<StopRating, string> = {
  perfect: 'Arrêt parfait',
  good: 'Bon arrêt',
  ok: 'Arrêt correct',
  acceptable: 'Arrêt limite',
  missed: 'Station manquée',
};

function formatStopError(error: number): string {
  const sign = error > 0 ? '+' : error < 0 ? '−' : '±';
  return `${sign}${Math.abs(error).toFixed(1).replace('.', ',')} m`;
}

export function TopBar({
  timestamp, running, timeScale, liveStatus, viewMode, onToggleRunning, onTimeScale,
  onSettings, onToggleSidebar, onMap, onOpenJourney, soundEnabled, onToggleSound, photoMode, onTogglePhoto,
}: {
  timestamp: number;
  running: boolean;
  timeScale: number;
  liveStatus: LiveStatus;
  viewMode: ViewMode;
  onToggleRunning: () => void;
  onTimeScale: (value: number) => void;
  onSettings: () => void;
  onToggleSidebar: () => void;
  onMap: () => void;
  onOpenJourney: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  photoMode: boolean;
  onTogglePhoto: () => void;
}) {
  return (
    <header className="top-bar">
      <div className="brand-block">
        {viewMode === 'map' && <button className="icon-button menu-button" onClick={onToggleSidebar} aria-label="Afficher les lignes"><Menu size={20} /></button>}
        <span className="brand-mark">M</span>
        <div className="brand-copy"><strong>PARIS MÉTRO</strong><span>SIMULATEUR 3D</span></div>
      </div>
      <div className={`live-pill live-pill--${liveStatus}`} title="Les positions des rames sont toujours simulées">
        {liveStatus === 'live' ? <Radio size={14} /> : liveStatus === 'error' ? <WifiOff size={14} /> : <Wifi size={14} />}
        <span>{liveLabel(liveStatus)}</span>
      </div>
      <div className="top-actions">
        {viewMode === 'map' && <button className="top-action journey-button" onClick={onOpenJourney} aria-label="Itinéraire" title="Calculer un itinéraire"><Route size={16} /><span>Itinéraire</span></button>}
        {viewMode !== 'map' && <button className={`top-action${photoMode ? ' active' : ''}`} onClick={onTogglePhoto} aria-label="Photo" title="Mode photo (P)"><Camera size={16} /><span>Photo</span></button>}
        {viewMode !== 'map' && <button className="top-action top-action--map" onClick={onMap} aria-label="Carte" title="Retour à la carte"><MapIcon size={16} /><span>Carte</span></button>}
        <button className={`icon-button sound-button${soundEnabled ? ' active' : ''}`} onClick={onToggleSound} aria-label={soundEnabled ? 'Couper le son' : 'Activer le son'} title={soundEnabled ? 'Couper le son' : 'Activer les ambiances et annonces'}>{soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
        <span className="simulation-clock"><Clock3 size={15} /><span>{timeFormatter.format(timestamp)}</span><small>Paris</small></span>
        <button className="icon-button" onClick={onToggleRunning} aria-label={running ? 'Mettre en pause' : 'Reprendre'}>{running ? <Pause size={17} /> : <Play size={17} />}</button>
        <select className="speed-select" value={timeScale} onChange={(event) => onTimeScale(Number(event.target.value))} aria-label="Vitesse de simulation">
          {[0.5, 1, 2, 4, 8].map((value) => <option key={value} value={value}>{value}×</option>)}
        </select>
        <button className="icon-button" onClick={onSettings} aria-label="Ouvrir les paramètres"><Settings size={18} /></button>
      </div>
    </header>
  );
}

export function MapHud({
  snapshot, train, pattern, onAction,
}: {
  snapshot: SimulationSnapshot;
  train?: Train;
  pattern?: MetroPattern;
  onAction: (mode: ViewMode) => void;
}) {
  if (!train || !pattern) {
    return (
      <div className="map-hud map-hud--empty glass-panel">
        <span className="hud-icon"><TrainFront size={22} /></span>
        <div><strong>Prenez place dans le réseau</strong><span>Sélectionnez une rame sur la carte pour monter à bord ou prendre les commandes.</span></div>
        <span className="key-hint">CLIC</span>
      </div>
    );
  }
  const nextStop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
  const remaining = Math.max(0, nextStop.distance - train.distance);
  const status = train.status === 'terminated' ? 'Terminus' : train.status === 'dwelling' ? train.doorsOpen ? 'À quai · portes ouvertes' : 'À quai' : train.manual ? 'Conduite manuelle' : 'En ligne';
  return (
    <div className="map-hud glass-panel">
      <div className="selected-train-heading">
        <LineBadge line={train.line} color={train.color} textColor={train.textColor} />
        <div><span className="eyebrow">RAME SÉLECTIONNÉE</span><strong>{train.id}</strong></div>
        <span className={`train-status${train.doorsOpen ? ' train-status--doors' : ''}`}><i />{status}</span>
      </div>
      <div className="journey-destination"><span>Direction</span><strong>{pattern.headsign}</strong></div>
      <div className="train-metrics">
        <div><NavigationIcon /><span>Prochain arrêt<strong>{nextStop.name}</strong></span><small>{remaining > 1000 ? `${(remaining / 1000).toFixed(1)} km` : `${Math.round(remaining)} m`}</small></div>
        <div><Gauge size={17} /><span>Vitesse<strong>{Math.round(train.speed * 3.6)} km/h</strong></span></div>
        <div><Clock3 size={17} /><span>Régularité<strong>{formatDelay(train.delay)}</strong></span></div>
        <div><UsersRound size={17} /><span>Occupation<strong>{Math.round(train.occupancy * 100)} %</strong></span></div>
      </div>
      <div className="journey-progress"><i style={{ width: `${trainProgress(train, pattern) * 100}%`, backgroundColor: train.color }} /><span style={{ left: `${trainProgress(train, pattern) * 100}%` }} /></div>
      <div className="journey-progress-labels"><span>{pattern.origin}</span><span>{pattern.destination}</span></div>
      <div className="hud-actions">
        <button onClick={() => onAction('exterior')}><Camera size={17} /><span>Extérieur</span></button>
        <button onClick={() => onAction('passenger')}><Armchair size={17} /><span>Passager</span></button>
        <button className="primary-button" onClick={() => onAction('driver')}><TrainFront size={17} /><span>Conduire</span></button>
      </div>
      <div className="simulation-meta"><span>{snapshot.running ? 'Simulation en cours' : 'Simulation en pause'}</span><span>{snapshot.timeScale}× · positions simulées</span></div>
    </div>
  );
}

function NavigationIcon() {
  return <span className="navigation-icon">↑</span>;
}

export function TrafficPanel({
  lines, trains, selectedLine, selectedTrainId, station, departures, alerts, liveStatus, liveError,
  onSelectTrain, onAction, onCloseStation, onOpenStation, onOpenSettings,
}: {
  lines: MetroLine[];
  trains: Train[];
  selectedLine: string;
  selectedTrainId?: string;
  station?: Station;
  departures: Departure[];
  alerts: TrafficAlert[];
  liveStatus: LiveStatus;
  liveError: string;
  onSelectTrain: (train: Train) => void;
  onAction: (train: Train, mode: ViewMode) => void;
  onCloseStation: () => void;
  onOpenStation: () => void;
  onOpenSettings: () => void;
}) {
  const [tab, setTab] = useState<'trains' | 'trafic'>('trains');
  const lineMap = new Map(lines.map((line) => [line.id, line]));
  return (
    <aside className="traffic-panel glass-panel">
      <div className="traffic-heading"><div><span className="eyebrow">SUPERVISION</span><h2>Trafic du réseau</h2></div><span className={`live-dot live-dot--${liveStatus}`} title={liveLabel(liveStatus)} /></div>
      {station && (
        <div className="selected-station-card">
          <div><span className="eyebrow">STATION</span><strong>{station.name}</strong><span className="station-card-lines">{station.lines.map((line) => {
            const data = lineMap.get(line);
            return data ? <LineBadge key={line} line={line} color={data.color} textColor={data.textColor} small /> : null;
          })}</span></div>
          <button className="icon-button" onClick={onCloseStation} aria-label="Fermer la station"><X size={16} /></button>
          <div className="departure-list">
            <div className="departure-title"><Clock3 size={14} /><span>Prochains passages</span><small>{liveStatus === 'live' ? 'DIRECT' : 'SIMULÉ'}</small></div>
            {departures.length > 0 ? departures.slice(0, 5).map((departure) => (
              <div className="departure-row" key={departure.id}><strong>{departure.time}</strong><span>{departure.direction || `Ligne ${departure.line}`}</span><small>{departure.line}</small></div>
            )) : <p>{liveStatus === 'live' ? 'Aucun départ annoncé pour le moment.' : 'Connectez une clé API pour afficher les horaires réels.'}</p>}
          </div>
          <button className="station-3d-button" onClick={onOpenStation}><Camera size={14} />Explorer le quai en 3D</button>
        </div>
      )}
      <div className="panel-tabs" role="tablist">
        <button className={tab === 'trains' ? 'active' : ''} onClick={() => setTab('trains')} role="tab">Rames <span>{trains.length}</span></button>
        <button className={tab === 'trafic' ? 'active' : ''} onClick={() => setTab('trafic')} role="tab">Info trafic {alerts.length > 0 && <span>{alerts.length}</span>}</button>
      </div>
      {tab === 'trains' ? (
        <div className="train-list">
          <div className="list-caption"><span>{selectedLine === 'all' ? 'TOUTES LES LIGNES' : `LIGNE ${selectedLine}`}</span><small>Cliquez pour localiser</small></div>
          {trains.map((train) => {
            const line = lineMap.get(train.line);
            return (
              <div className={`train-list-row${selectedTrainId === train.id ? ' active' : ''}`} key={train.id} style={{ '--line-color': train.color } as React.CSSProperties}>
                <button className="train-list-main" onClick={() => onSelectTrain(train)}>
                  {line && <LineBadge line={train.line} color={line.color} textColor={line.textColor} small />}
                  <span><strong>{train.id}</strong><small>{train.status === 'dwelling' ? 'À quai' : `${Math.round(train.speed * 3.6)} km/h`} · {formatDelay(train.delay)}</small></span>
                  <ChevronRight size={14} />
                </button>
                <div className="train-row-actions"><button onClick={() => onAction(train, 'passenger')} title="Monter comme passager" aria-label={`Passager dans ${train.id}`}><UserRound size={14} /></button><button onClick={() => onAction(train, 'driver')} title="Prendre les commandes" aria-label={`Conduire ${train.id}`}><TrainFront size={14} /></button></div>
              </div>
            );
          })}
          {trains.length === 0 && <div className="empty-state"><TrainFront size={24} /><span>Aucune rame sur ce filtre.</span></div>}
        </div>
      ) : (
        <div className="alerts-list">
          <div className={`data-mode-note data-mode-note--${liveStatus}`}>
            {liveStatus === 'live' ? <CheckCircle2 size={17} /> : <Info size={17} />}
            <span>{liveStatus === 'live' ? 'Messages voyageurs connectés. Les positions restent simulées.' : 'Les messages affichés sont simulés tant que le service temps réel n’est pas connecté.'}</span>
          </div>
          {liveError && <div className="error-note"><AlertTriangle size={15} />{liveError}</div>}
          {alerts.map((alert) => <article className="traffic-alert" key={alert.id}><div><AlertTriangle size={15} /><strong>{alert.title}</strong><LineBadge line={alert.line} color={lineMap.get(alert.line)?.color ?? '#666'} textColor="#fff" small /></div><p>{alert.message}</p>{alert.end && <small>Fin annoncée : {alert.end}</small>}</article>)}
          {alerts.length === 0 && liveStatus === 'live' && <div className="empty-state"><CheckCircle2 size={25} /><strong>Trafic normal</strong><span>Aucun message sur la ligne sélectionnée.</span></div>}
          {liveStatus !== 'live' && <button className="secondary-button" onClick={onOpenSettings}><Radio size={15} />Connecter le temps réel</button>}
          <div className="simulated-alerts"><span className="section-label">ÉVÉNEMENTS SIMULÉS</span><article><Zap size={14} /><div><strong>Fluidité du réseau</strong><p>Les temps de parcours et les attentes suivent les horaires GTFS de chaque mission.</p></div></article><article><Activity size={14} /><div><strong>Régularité calculée</strong><p>Le retard est calculé par rapport à l’horaire simulé, pas à l’exploitation RATP.</p></div></article></div>
        </div>
      )}
      <footer className="traffic-footer"><ShieldCheck size={13} /><span>Ne pas utiliser pour un déplacement réel</span></footer>
    </aside>
  );
}

export function DriverHud({
  train, pattern, assist, onAssistChange, onControl, onDoors, onExit,
}: {
  train: Train;
  pattern: MetroPattern;
  assist: boolean;
  onAssistChange: (value: boolean) => void;
  onControl: (control: ManualControl) => void;
  onDoors: () => void;
  onExit: () => void;
}) {
  const latest = useRef({ train, onControl, onDoors, onExit });
  latest.current = { train, onControl, onDoors, onExit };
  const nextStop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
  const remaining = Math.max(0, nextStop.distance - train.distance);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
      if (event.repeat && ['KeyT', 'Space', 'Escape'].includes(event.code)) return;
      if (event.code === 'ArrowUp' || event.code === 'KeyW') latest.current.onControl({ throttle: 1, brake: 0, emergency: false });
      else if (event.code === 'ArrowDown' || event.code === 'KeyS') latest.current.onControl({ throttle: 0, brake: 1 });
      else if (event.code === 'KeyT') latest.current.onDoors();
      else if (event.code === 'Space') latest.current.onControl({ emergency: !latest.current.train.emergency });
      else if (event.code === 'Escape') latest.current.onExit();
    };
    const up = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(event.code)) latest.current.onControl({ throttle: 0, brake: 0 });
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [train.id]);

  const hold = (control: ManualControl) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      latest.current.onControl(control);
    },
    onPointerUp: () => latest.current.onControl({ throttle: 0, brake: 0 }),
    onPointerCancel: () => latest.current.onControl({ throttle: 0, brake: 0 }),
  });

  return (
    <div className="driver-hud">
      <div className="driver-top glass-panel">
        <button className="icon-button" onClick={onExit} aria-label="Quitter la cabine"><ArrowLeft size={19} /></button>
        <LineBadge line={train.line} color={train.color} textColor={train.textColor} />
        <div><span className="eyebrow">CABINE DE CONDUITE</span><strong>{train.id} · {pattern.headsign}</strong></div>
        <span className={`interlock${train.doorsOpen ? ' interlock--open' : ''}`}>{train.doorsOpen ? <DoorOpen size={15} /> : <DoorClosed size={15} />}{train.doorsOpen ? 'PORTES OUVERTES' : 'PORTES VERROUILLÉES'}</span>
      </div>
      <div className="driver-speed glass-panel">
        <span>VITESSE</span><strong>{Math.round(train.speed * 3.6)}</strong><small>km/h</small>
        <div className="speed-track"><i style={{ width: `${Math.min(100, train.speed * 3.6 / 80 * 100)}%` }} /></div><small className="speed-limit">V. max. 80</small>
        <div className="driver-score"><span>SCORE CONDUITE</span><div><strong>{Math.round(train.driverScore)}</strong><small>/ 100</small></div><small>{train.ratedStops} arrêt{train.ratedStops > 1 ? 's' : ''} noté{train.ratedStops > 1 ? 's' : ''}</small></div>
        {train.lastStopRating && <div className={`stop-rating stop-rating--${train.lastStopRating}`} aria-live="polite"><strong>{STOP_RATING_LABELS[train.lastStopRating]}</strong><span>{formatStopError(train.lastStopError)}</span></div>}
      </div>
      <div className="driver-next glass-panel"><span className="eyebrow">{train.status === 'terminated' ? 'TERMINUS' : train.status === 'dwelling' ? 'ARRÊT ACTUEL' : 'PROCHAIN ARRÊT'}</span><strong>{nextStop.name}</strong><span>{train.status === 'dwelling' ? 'Autorisez le départ portes fermées' : `${Math.round(remaining)} m · ${formatDelay(train.delay)}`}</span><div className="driver-progress"><i style={{ width: `${trainProgress(train, pattern) * 100}%` }} /></div><small>{pattern.origin} — {pattern.destination}</small></div>
      <div className="driver-controls glass-panel">
        <div className="traction-bars"><div><span>TRACTION</span><i><b style={{ height: `${train.throttle * 100}%` }} /></i><strong>{Math.round(train.throttle * 100)}%</strong></div><div><span>FREIN</span><i><b style={{ height: `${train.brake * 100}%` }} /></i><strong>{Math.round(train.brake * 100)}%</strong></div></div>
        <div className="drive-buttons"><button className="traction-button" {...hold({ throttle: 1, brake: 0, emergency: false })}><Zap size={20} /><span>Traction</span><kbd>W</kbd></button><button className="brake-button" {...hold({ throttle: 0, brake: 1 })}><Gauge size={20} /><span>Freiner</span><kbd>S</kbd></button></div>
        <div className="drive-secondary"><button onClick={onDoors} disabled={train.speed > 0.25}>{train.doorsOpen ? <DoorClosed size={17} /> : <DoorOpen size={17} />}{train.doorsOpen ? 'Fermer' : 'Ouvrir'} <kbd>T</kbd></button><button className={train.emergency ? 'emergency-active' : ''} onClick={() => onControl({ emergency: !train.emergency })}><AlertTriangle size={17} />Urgence <kbd>ESPACE</kbd></button></div>
        <label className="assist-toggle"><input type="checkbox" checked={assist} onChange={(event) => onAssistChange(event.target.checked)} /><ShieldCheck size={14} />Assistance au freinage</label>
      </div>
      <div className="keyboard-hint glass-panel"><Keyboard size={15} /><span><kbd>W</kbd>/<kbd>S</kbd> traction & frein · <kbd>T</kbd> portes · <kbd>ESPACE</kbd> urgence · <kbd>ESC</kbd> quitter</span></div>
      {train.missedStops > 0 && <div className="missed-stop-warning"><AlertTriangle size={16} />{train.missedStops} arrêt{train.missedStops > 1 ? 's' : ''} manqué{train.missedStops > 1 ? 's' : ''}</div>}
    </div>
  );
}

export function PassengerHud({ train, pattern, journey, onExit, onAlight, onDriver }: { train: Train; pattern: MetroPattern; journey?: Journey; onExit: () => void; onAlight: () => void; onDriver: () => void }) {
  const nextStop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
  return (
    <div className="passenger-hud glass-panel">
      <div className="passenger-heading"><button className="icon-button" onClick={onExit} aria-label="Quitter la rame"><ArrowLeft size={18} /></button><LineBadge line={train.line} color={train.color} textColor={train.textColor} /><div><span className="eyebrow">VOUS ÊTES À BORD</span><strong>Direction {pattern.headsign}</strong></div><span className="passenger-count"><UsersRound size={15} />{Math.round(train.occupancy * 100)}%</span></div>
      {journey && <div className="active-journey"><Route size={14} /><span>{journey.from} → {journey.to}</span><small>{journey.transfers === 0 ? 'Direct' : `${journey.transfers} correspondance${journey.transfers > 1 ? 's' : ''}`}</small></div>}
      <div className="passenger-next"><span>Prochain arrêt</span><strong>{nextStop.name}</strong><small>{train.status === 'dwelling' ? 'Portes ouvertes · descente possible' : `Dans ${Math.max(0, Math.round((nextStop.distance - train.distance) / Math.max(train.speed, 4)))} s environ`}</small></div>
      <div className="journey-progress"><i style={{ width: `${trainProgress(train, pattern) * 100}%`, backgroundColor: train.color }} /></div>
      <div className="passenger-actions"><button className="primary-button" onClick={onAlight} disabled={train.status === 'terminated'}><MapIcon size={16} />Descendre à {nextStop.name}</button><button onClick={onDriver}><TrainFront size={16} />Prendre les commandes</button></div>
      <span className="look-hint"><Camera size={13} />Glissez dans la vue pour regarder autour de vous</span>
    </div>
  );
}

export function StationHud({ station, lines, departures, liveStatus, onMap, onBoard }: { station: Station; lines: MetroLine[]; departures: Departure[]; liveStatus: LiveStatus; onMap: () => void; onBoard?: () => void }) {
  return (
    <div className="station-hud glass-panel">
      <div className="passenger-heading"><button className="icon-button" onClick={onMap} aria-label="Retour à la carte"><ArrowLeft size={18} /></button><div><span className="eyebrow">QUAI · VUE 3D</span><strong>{station.name}</strong></div><span className="station-card-lines">{station.lines.map((line) => {
        const data = lines.find((item) => item.id === line);
        return data ? <LineBadge key={line} line={line} color={data.color} textColor={data.textColor} small /> : null;
      })}</span></div>
      <div className="station-departures"><span><Clock3 size={14} />Prochains passages · {liveStatus === 'live' ? 'direct' : 'simulé'}</span><div>{departures.length ? departures.slice(0, 3).map((departure) => <p key={departure.id}><strong>{departure.time}</strong>{departure.direction}<small>{departure.line}</small></p>) : <p>Aucun horaire temps réel configuré.</p>}</div></div>
      <div className="passenger-actions"><button className="primary-button" onClick={onMap}><MapIcon size={16} />Choisir une rame</button>{onBoard && <button onClick={onBoard}><TrainFront size={16} />Réintégrer</button>}</div>
    </div>
  );
}

export function Toast({ message }: { message: string }) {
  return <div className="toast" role="status"><Info size={16} />{message}</div>;
}
