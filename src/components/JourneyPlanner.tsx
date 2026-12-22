import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock3, Footprints, MapPin, Route, TrainFront, X } from 'lucide-react';
import type { Journey, MetroPattern, Station } from '../types';
import { normalizeStationName } from '../sim/geometry';
import { formatJourneyDuration, planJourney } from '../sim/journey';
import { LineBadge } from './LineSidebar';

interface JourneyPlannerProps {
  open: boolean;
  stations: Station[];
  patterns: MetroPattern[];
  onClose: () => void;
  onStart: (journey: Journey) => void;
}

export function JourneyPlanner({ open, stations, patterns, onClose, onStart }: JourneyPlannerProps) {
  const [from, setFrom] = useState('La Défense');
  const [to, setTo] = useState("Aéroport d'Orly");
  const [journey, setJourney] = useState<Journey | null>(null);
  const [error, setError] = useState('');
  const stationMap = useMemo(() => new Map(stations.map((station) => [station.key, station])), [stations]);

  useEffect(() => {
    if (!open) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [open, onClose]);

  if (!open) return null;

  const calculate = () => {
    const origin = stationMap.get(normalizeStationName(from));
    const destination = stationMap.get(normalizeStationName(to));
    if (!origin || !destination) {
      setError('Choisissez deux stations dans les suggestions.');
      setJourney(null);
      return;
    }
    if (origin.key === destination.key) {
      setError('La station de départ et d’arrivée doit être différente.');
      setJourney(null);
      return;
    }
    const result = planJourney(patterns, origin.key, destination.key);
    if (!result) {
      setError('Aucun itinéraire disponible entre ces stations.');
      setJourney(null);
      return;
    }
    setError('');
    setJourney(result);
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
    setJourney(null);
    setError('');
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="journey-modal glass-panel" role="dialog" aria-modal="true" aria-labelledby="journey-title">
        <div className="sidebar-heading">
          <div><span className="eyebrow">VOYAGEUR</span><h2 id="journey-title"><Route size={19} /> Calculer un itinéraire</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Fermer l’itinéraire"><X size={19} /></button>
        </div>
        <p className="journey-intro">Itinéraire calculé sur les missions GTFS, avec les temps de parcours et deux minutes par correspondance. L’attente sur le quai n’est pas incluse.</p>
        <form className="journey-form" onSubmit={(event) => { event.preventDefault(); calculate(); }}>
          <div className="journey-inputs">
            <label><span>Départ</span><div><MapPin size={16} /><input value={from} onChange={(event) => { setFrom(event.target.value); setJourney(null); }} list="journey-stations" placeholder="Station de départ" autoComplete="off" /></div></label>
            <button type="button" className="journey-swap" onClick={swap} aria-label="Inverser départ et arrivée"><ArrowLeftRight size={17} /></button>
            <label><span>Arrivée</span><div><MapPin size={16} /><input value={to} onChange={(event) => { setTo(event.target.value); setJourney(null); }} list="journey-stations" placeholder="Station d’arrivée" autoComplete="off" /></div></label>
          </div>
          <datalist id="journey-stations">{stations.map((station) => <option key={station.key} value={station.name}>{station.lines.join(', ')}</option>)}</datalist>
          <button className="primary-button journey-calculate" type="submit"><Route size={16} />Calculer le trajet</button>
        </form>
        {error && <div className="journey-error" role="alert">{error}</div>}
        {journey && (
          <div className="journey-results">
            <div className="journey-summary">
              <div><span className="eyebrow">TEMPS ESTIMÉ</span><strong><Clock3 size={20} />{formatJourneyDuration(journey.seconds)}</strong></div>
              <span>{journey.transfers === 0 ? 'Trajet direct' : `${journey.transfers} correspondance${journey.transfers > 1 ? 's' : ''}`}</span>
            </div>
            <div className="journey-route-label"><span>{journey.from}</span><Route size={15} /><span>{journey.to}</span></div>
            <div className="journey-legs">
              {journey.legs.map((leg, index) => (
                <div className="journey-leg-wrap" key={`${leg.patternId}-${index}`}>
                  {index > 0 && <div className="journey-transfer"><Footprints size={15} /><span>Correspondance · 2 min estimées</span></div>}
                  <article className="journey-leg" style={{ '--line-color': leg.color } as React.CSSProperties}>
                    <LineBadge line={leg.line} color={leg.color} textColor={leg.textColor} />
                    <div className="journey-leg-copy"><span>Ligne {leg.line} · direction {leg.headsign}</span><strong>{leg.from} → {leg.to}</strong><small>{leg.stopCount} arrêt{leg.stopCount > 1 ? 's' : ''} · {formatJourneyDuration(leg.seconds)}</small></div>
                    <details className="journey-stops"><summary>Arrêts</summary><p>{leg.stations.join(' · ')}</p></details>
                  </article>
                </div>
              ))}
            </div>
            <button className="primary-button journey-board" onClick={() => onStart(journey)}><TrainFront size={17} />Monter dans la première rame</button>
            <small className="journey-simulated-note">La rame choisie est simulée : elle peut se trouver à un autre point de la ligne.</small>
          </div>
        )}
      </section>
    </div>
  );
}
