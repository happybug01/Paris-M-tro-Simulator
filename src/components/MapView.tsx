import { useEffect, useRef, useState } from 'react';
import maplibregl, { AttributionControl, Map as MapLibreMap, Marker, NavigationControl, ScaleControl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { Layers3, MousePointer2 } from 'lucide-react';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MetroPattern, Network, Station, Train, ViewMode } from '../types';

interface MapViewProps {
  network: Network;
  stations: Station[];
  trains: Train[];
  selectedLine: string;
  selectedTrainId?: string;
  selectedStationKey?: string;
  onSelectLine: (line: string) => void;
  onSelectTrain: (trainId: string) => void;
  onSelectStation: (stationKey: string) => void;
  onAction: (trainId: string, mode: ViewMode) => void;
}

const MAP_STYLE: StyleSpecification = {
  version: 8,
  glyphs: `${import.meta.env.BASE_URL}fonts/{fontstack}/{range}.pbf`,
  sources: {},
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#080d14' } },
  ],
};

function lineCollection(patterns: MetroPattern[], selectedLine: string): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: patterns.map((pattern) => ({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: pattern.shape },
      properties: {
        id: pattern.id,
        line: pattern.line,
        color: pattern.color,
        selected: selectedLine === pattern.line,
        width: selectedLine === 'all' ? 2.8 : selectedLine === pattern.line ? 5 : 1.8,
        opacity: selectedLine === 'all' ? 0.82 : selectedLine === pattern.line ? 1 : 0.16,
      },
    })),
  };
}

function stationCollection(stations: Station[], lines: Network['lines'], selectedLine: string, selectedStationKey?: string): FeatureCollection {
  const colorMap = new Map(lines.map((line) => [line.id, line.color]));
  return {
    type: 'FeatureCollection',
    features: stations.map((station) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: station.coordinates },
      properties: {
        key: station.key,
        name: station.name,
        lineCount: station.lines.length,
        color: station.lines.length > 1 ? '#f3f6fa' : colorMap.get(station.lines[0]) ?? '#f3f6fa',
        visible: selectedLine === 'all' || station.lines.includes(selectedLine),
        selected: selectedStationKey === station.key,
      },
    })),
  };
}

export function MapView({
  network, stations, trains, selectedLine, selectedTrainId, selectedStationKey,
  onSelectLine, onSelectTrain, onSelectStation, onAction,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const trainsRef = useRef(trains);
  const callbacksRef = useRef({ onSelectLine, onSelectTrain, onSelectStation, onAction });
  const [ready, setReady] = useState(false);
  trainsRef.current = trains;
  callbacksRef.current = { onSelectLine, onSelectTrain, onSelectStation, onAction };

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: [2.3522, 48.8566],
      zoom: 11.4,
      minZoom: 10,
      maxZoom: 19,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new AttributionControl({ compact: true, customAttribution: 'Fond © Contributeurs OpenStreetMap' }), 'bottom-right');
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-right');

    const initialize = () => {
      if (map.getSource('metro-lines')) return;
      map.addSource('paris-context', { type: 'geojson', data: `${import.meta.env.BASE_URL}data/paris-context.json` });
      map.addLayer({
        id: 'context-parks', type: 'fill', source: 'paris-context',
        filter: ['==', ['get', 'kind'], 'park'],
        paint: { 'fill-color': '#172a22', 'fill-opacity': 0.85 },
      });
      map.addLayer({
        id: 'context-water-fill', type: 'fill', source: 'paris-context',
        filter: ['all', ['==', ['get', 'kind'], 'water'], ['==', ['geometry-type'], 'Polygon']],
        paint: { 'fill-color': '#123a50', 'fill-opacity': 0.95 },
      });
      map.addLayer({
        id: 'context-water-line', type: 'line', source: 'paris-context',
        filter: ['all', ['==', ['get', 'kind'], 'water'], ['==', ['geometry-type'], 'LineString']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#123a50',
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4, 14, 12, 18, 22],
          'line-opacity': 0.95,
        },
      });
      map.addLayer({
        id: 'context-road-casing', type: 'line', source: 'paris-context',
        filter: ['==', ['get', 'kind'], 'road'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#070c12',
          'line-width': ['match', ['get', 'class'], 'motorway', 7, 'trunk', 7, 'primary', 5.5, 4],
          'line-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'context-roads', type: 'line', source: 'paris-context',
        filter: ['==', ['get', 'kind'], 'road'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get', 'class'], 'motorway', '#2b3742', 'trunk', '#2b3742', 'primary', '#25313c', '#1c2832'],
          'line-width': ['match', ['get', 'class'], 'motorway', 4.5, 'trunk', 4.5, 'primary', 3.2, 1.8],
          'line-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'context-landmarks', type: 'symbol', source: 'paris-context',
        filter: ['==', ['get', 'kind'], 'landmark'],
        layout: {
          'text-field': ['get', 'name'], 'text-font': ['NotoSansRegular'], 'text-size': 11,
          'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true,
        },
        paint: { 'text-color': '#657686', 'text-halo-color': '#080d14', 'text-halo-width': 1.4 },
        minzoom: 12,
      });
      map.addSource('metro-lines', { type: 'geojson', data: lineCollection(network.patterns, selectedLine) });
      map.addLayer({
        id: 'metro-line-casing', type: 'line', source: 'metro-lines',
        filter: ['==', ['get', 'selected'], true],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#03070c', 'line-width': 9, 'line-opacity': 0.85 },
      });
      map.addLayer({
        id: 'metro-line', type: 'line', source: 'metro-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      });
      map.addSource('metro-stations', { type: 'geojson', data: stationCollection(stations, network.lines, selectedLine, selectedStationKey) });
      map.addLayer({
        id: 'metro-station', type: 'circle', source: 'metro-stations',
        filter: ['==', ['get', 'visible'], true],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 14, 5, 17, 8],
          'circle-color': ['case', ['==', ['get', 'selected'], true], '#ffffff', ['get', 'color']],
          'circle-opacity': 0.95,
          'circle-stroke-color': '#070d14',
          'circle-stroke-width': ['case', ['>', ['get', 'lineCount'], 1], 2.5, 1.5],
        },
      });
      map.addLayer({
        id: 'metro-station-label', type: 'symbol', source: 'metro-stations',
        filter: ['all', ['==', ['get', 'visible'], true], ['>', ['get', 'lineCount'], 1]],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['NotoSansRegular'],
          'text-size': 11,
          'text-offset': [0, 1.25],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': '#e8edf4', 'text-halo-color': '#070c12', 'text-halo-width': 1.5 },
        minzoom: 13,
      });

      map.on('click', 'metro-line', (event) => {
        const line = event.features?.[0]?.properties?.line;
        if (typeof line === 'string') callbacksRef.current.onSelectLine(line);
      });
      map.on('click', 'metro-station', (event) => {
        const key = event.features?.[0]?.properties?.key;
        if (typeof key === 'string') callbacksRef.current.onSelectStation(key);
      });
      for (const layer of ['metro-line', 'metro-station']) {
        map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
      }
      setReady(true);
    };
    map.on('style.load', initialize);
    if (map.isStyleLoaded()) initialize();

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [network]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const lineSource = map.getSource('metro-lines') as GeoJSONSource | undefined;
    const stationSource = map.getSource('metro-stations') as GeoJSONSource | undefined;
    lineSource?.setData(lineCollection(network.patterns, selectedLine));
    stationSource?.setData(stationCollection(stations, network.lines, selectedLine, selectedStationKey));
  }, [ready, network, stations, selectedLine, selectedStationKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const visibleIds = new Set(trains.map((train) => train.id));
    for (const [id, marker] of markersRef.current) {
      if (!visibleIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }
    for (const train of trains) {
      let marker = markersRef.current.get(train.id);
      if (!marker) {
        const element = document.createElement('button');
        element.className = 'train-marker';
        element.type = 'button';
        element.style.setProperty('--train-color', train.color);
        element.style.setProperty('--train-text', train.textColor);
        const line = document.createElement('span');
        line.textContent = train.line;
        const arrow = document.createElement('i');
        element.append(line, arrow);
        element.addEventListener('click', (event) => {
          event.stopPropagation();
          callbacksRef.current.onSelectTrain(train.id);
        });
        element.addEventListener('dblclick', (event) => {
          event.stopPropagation();
          callbacksRef.current.onAction(train.id, 'passenger');
        });
        marker = new Marker({ element, anchor: 'center' }).setLngLat(train.position).addTo(map);
        markersRef.current.set(train.id, marker);
      }
      marker.setLngLat(train.position);
      const element = marker.getElement();
      element.classList.toggle('train-marker--selected', selectedTrainId === train.id);
      element.classList.toggle('train-marker--dwelling', train.status === 'dwelling');
      element.classList.toggle('train-marker--manual', train.manual);
      element.setAttribute('aria-label', `Rame ${train.id}, ligne ${train.line}, ${Math.round(train.speed * 3.6)} kilomètres par heure`);
      const arrow = element.querySelector('i');
      if (arrow instanceof HTMLElement) arrow.style.transform = `rotate(${train.heading}deg)`;
    }
  }, [trains, ready, selectedTrainId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const selectedPatterns = selectedLine === 'all' ? network.patterns : network.patterns.filter((pattern) => pattern.line === selectedLine);
    const coordinates = selectedPatterns.flatMap((pattern) => pattern.shape);
    if (!coordinates.length) return;
    const bounds = coordinates.reduce((result, coordinate) => result.extend(coordinate), new maplibregl.LngLatBounds(coordinates[0], coordinates[0]));
    const compact = window.innerWidth < 800;
    map.fitBounds(bounds, {
      padding: compact ? { top: 90, bottom: 230, left: 45, right: 45 } : { top: 100, bottom: 260, left: 360, right: 360 },
      duration: 1100,
      maxZoom: selectedLine === 'all' ? 12 : 14,
    });
  }, [selectedLine, ready, network]);

  useEffect(() => {
    const map = mapRef.current;
    const train = trainsRef.current.find((item) => item.id === selectedTrainId);
    if (!map || !ready || !train) return;
    map.flyTo({ center: train.position, zoom: Math.max(map.getZoom(), 14.2), duration: 900 });
  }, [selectedTrainId, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const station = stations.find((item) => item.key === selectedStationKey);
    if (!map || !ready || !station) return;
    map.flyTo({ center: station.coordinates, zoom: Math.max(map.getZoom(), 15), duration: 900 });
  }, [selectedStationKey, ready, stations]);

  return (
    <div className="map-view">
      <div ref={containerRef} className="map-canvas" />
      <div className="map-legend glass-panel"><Layers3 size={15} /><span><strong>{network.meta.lineCount} lignes</strong> · {network.meta.patternCount} missions GTFS</span></div>
      <div className="map-hint glass-panel"><MousePointer2 size={14} /><span>Cliquez sur une rame · double-cliquez pour monter</span></div>
    </div>
  );
}
