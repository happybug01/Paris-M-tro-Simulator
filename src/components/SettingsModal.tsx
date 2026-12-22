import { useEffect, useState } from 'react';
import { Database, KeyRound, Monitor, ShieldCheck, X } from 'lucide-react';

interface SettingsModalProps {
  open: boolean;
  token: string;
  assist: boolean;
  quality: 'high' | 'balanced';
  onClose: () => void;
  onSaveToken: (token: string) => void;
  onAssistChange: (value: boolean) => void;
  onQualityChange: (value: 'high' | 'balanced') => void;
}

export function SettingsModal({ open, token, assist, quality, onClose, onSaveToken, onAssistChange, onQualityChange }: SettingsModalProps) {
  const [draft, setDraft] = useState(token);

  useEffect(() => {
    if (open) setDraft(token);
  }, [open, token]);

  useEffect(() => {
    if (!open) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="settings-modal glass-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="sidebar-heading">
          <div><span className="eyebrow">CONFIGURATION</span><h2 id="settings-title">Paramètres</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Fermer les paramètres"><X size={19} /></button>
        </div>

        <div className="settings-section">
          <div className="settings-section-title"><Monitor size={18} /><div><strong>Expérience 3D</strong><small>Adaptez le rendu à votre machine</small></div></div>
          <label className="settings-row"><span>Qualité de rendu</span><select value={quality} onChange={(event) => onQualityChange(event.target.value as 'high' | 'balanced')}><option value="high">Élevée</option><option value="balanced">Équilibrée</option></select></label>
          <label className="settings-row"><span>Assistance au freinage<small>Freine automatiquement à l’approche des stations</small></span><input type="checkbox" checked={assist} onChange={(event) => onAssistChange(event.target.checked)} /></label>
        </div>

        <form className="settings-section" onSubmit={(event) => { event.preventDefault(); onSaveToken(draft.trim()); onClose(); }}>
          <div className="settings-section-title"><KeyRound size={18} /><div><strong>Données temps réel</strong><small>Prochains passages et perturbations Navitia / IDFM</small></div></div>
          <p className="settings-description">Sans clé, le réseau reste jouable avec des positions et horaires simulés. Avec une clé, seules les informations voyageurs sont réelles : les positions GPS des rames restent simulées.</p>
          <label className="token-field"><span>Clé API Navitia</span><input type="password" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Coller votre clé personnelle" autoComplete="off" /></label>
          <div className="settings-actions"><a href="https://www.navitia.io/" target="_blank" rel="noreferrer">Obtenir une clé</a><button type="submit" className="primary-button">Connecter</button></div>
          {token && <button type="button" className="text-button danger-text" onClick={() => { onSaveToken(''); setDraft(''); }}>Supprimer la clé de cet onglet</button>}
          <div className="security-note"><ShieldCheck size={15} /><span>Stockage limité à cet onglet via <code>sessionStorage</code>. Utilisez un proxy serveur pour un déploiement public multi-utilisateurs.</span></div>
        </form>

        <div className="settings-section data-credits">
          <div className="settings-section-title"><Database size={18} /><div><strong>Sources ouvertes</strong><small>Réseau géométrique et horaires théoriques</small></div></div>
          <a href="https://data.iledefrance-mobilites.fr/explore/dataset/traces-des-lignes-de-transport-en-commun-idfm/" target="_blank" rel="noreferrer">Tracés des lignes IDFM <span>↗</span></a>
          <a href="https://data.iledefrance-mobilites.fr/explore/dataset/offre-horaires-tc-gtfs-idfm/" target="_blank" rel="noreferrer">Horaires GTFS IDFM <span>↗</span></a>
          <a href="https://doc.transport.data.gouv.fr/le-point-d-acces-national/cadre-juridique/conditions-dutilisation-des-donnees/licence-odbl" target="_blank" rel="noreferrer">Licence ODbL et attributions <span>↗</span></a>
        </div>
      </section>
    </div>
  );
}
