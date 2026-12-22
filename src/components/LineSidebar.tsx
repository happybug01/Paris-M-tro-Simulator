import { useMemo, useState } from 'react';
import { Activity, ChevronRight, MapPin, Search, TrainFront, X } from 'lucide-react';
import type { MetroLine, Network, Station } from '../types';
import { normalizeStationName } from '../sim/geometry';

interface LineSidebarProps {
  network: Network;
  lines: MetroLine[];
  stations: Station[];
  selectedLine: string;
  trainCount: number;
  averageSpeed: number;
  onTime: number;
  onSelectLine: (line: string) => void;
  onSelectStation: (station: Station) => void;
  onClose: () => void;
}

export function LineBadge({ line, color, textColor, small = false }: { line: string; color: string; textColor: string; small?: boolean }) {
  return <span className={`line-badge${small ? ' line-badge--small' : ''}`} style={{ backgroundColor: color, color: textColor }}>{line}</span>;
}

export function LineSidebar({
  network,
  lines,
  stations,
  selectedLine,
  trainCount,
  averageSpeed,
  onTime,
  onSelectLine,
  onSelectStation,
  onClose,
}: LineSidebarProps) {
  const [query, setQuery] = useState('');
  const normalizedQuery = normalizeStationName(query);
  const filteredLines = useMemo(() => lines.filter((line) => normalizeStationName(line.name).includes(normalizedQuery)), [lines, normalizedQuery]);
  const filteredStations = useMemo(() => normalizedQuery.length > 1
    ? stations.filter((station) => normalizeStationName(station.name).includes(normalizedQuery)).slice(0, 8)
    : [], [stations, normalizedQuery]);
  const patterns = useMemo(() => new Map(network.patterns.map((pattern) => [pattern.id, pattern])), [network]);

  return (
    <aside className="line-sidebar glass-panel">
      <div className="sidebar-heading">
        <div>
          <span className="eyebrow">RÉSEAU FERRÉ</span>
          <h2>Lignes & stations</h2>
        </div>
        <button className="icon-button sidebar-close" onClick={onClose} aria-label="Fermer le panneau"><X size={18} /></button>
      </div>

      <label className="search-field">
        <Search size={17} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ligne ou station…" aria-label="Rechercher une ligne ou une station" />
        {query && <button onClick={() => setQuery('')} aria-label="Effacer la recherche"><X size={14} /></button>}
      </label>

      <div className="network-stats">
        <div><TrainFront size={15} /><strong>{trainCount}</strong><span>{trainCount > 1 ? 'rames' : 'rame'}</span></div>
        <div><Activity size={15} /><strong>{Math.round(averageSpeed)}</strong><span>km/h</span></div>
        <div><span className="status-dot" /><strong>{Math.round(onTime)}%</strong><span>à l’heure</span></div>
      </div>

      <div className="sidebar-scroll">
        {filteredStations.length > 0 && (
          <section className="station-results">
            <span className="section-label">STATIONS</span>
            {filteredStations.map((station) => (
              <button key={station.key} className="station-result" onClick={() => onSelectStation(station)}>
                <MapPin size={16} />
                <span><strong>{station.name}</strong><small>{station.lines.length} correspondance{station.lines.length > 1 ? 's' : ''}</small></span>
                <span className="station-line-dots">{station.lines.slice(0, 5).map((line) => {
                  const data = lines.find((item) => item.id === line);
                  return <i key={line} style={{ backgroundColor: data?.color }} title={`Ligne ${line}`} />;
                })}</span>
                <ChevronRight size={15} />
              </button>
            ))}
          </section>
        )}

        <section className="line-results">
          <span className="section-label">LIGNES DE MÉTRO</span>
          <button className={`all-lines-button${selectedLine === 'all' ? ' active' : ''}`} onClick={() => onSelectLine('all')}>
            <span className="all-lines-icon"><TrainFront size={17} /></span>
            <span><strong>Toutes les lignes</strong><small>Vue d’ensemble du réseau</small></span>
            <ChevronRight size={15} />
          </button>
          {filteredLines.map((line) => {
            const linePatterns = line.patterns.map((id) => patterns.get(id)).filter((pattern) => pattern !== undefined);
            const stopCount = new Set(linePatterns.flatMap((pattern) => pattern.stops.map((stop) => stop.name))).size;
            const destinations = [...new Set(linePatterns.map((pattern) => pattern.destination))].slice(0, 2);
            return (
              <button key={line.id} className={`line-result${selectedLine === line.id ? ' active' : ''}`} onClick={() => onSelectLine(line.id)} style={{ '--line-color': line.color } as React.CSSProperties}>
                <LineBadge line={line.name} color={line.color} textColor={line.textColor} />
                <span className="line-result-copy"><strong>Ligne {line.name}</strong><small>{destinations.join(' ↔ ')}</small></span>
                <span className="line-stop-count">{stopCount}<small>arrêts</small></span>
                <ChevronRight size={15} />
              </button>
            );
          })}
        </section>
      </div>

      <footer className="sidebar-footer">
        <span className="status-dot status-dot--amber" />
        <span>Tracés GTFS IDFM<br /><small>Positions des rames simulées</small></span>
      </footer>
    </aside>
  );
}
