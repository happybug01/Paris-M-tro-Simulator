# Paris Métro Simulator

Simulateur 3D du métro parisien jouable dans le navigateur, avec les 16 lignes, 36 missions issues du GTFS Île-de-France Mobilités, une carte vectorielle locale et un HUD de supervision.

## Fonctionnalités

- Tracés géographiques et arrêts réels des lignes 1 à 14, 3bis et 7bis, y compris les branches principales des lignes 7 et 13.
- Circulation de plus de 100 rames avec accélération, freinage, horaires et temps d’arrêt GTFS, occupation simulée et retard calculé par mission.
- Carte MapLibre hors ligne : voirie, Seine, parcs, correspondances et positions des rames.
- Vue extérieure des rames, intérieur voyageur, quais et cabine de conduite en Three.js avec matériaux PBR et textures procédurales.
- Mode passager avec visite libre de la rame et descente sur le quai.
- Mode conducteur avec traction, frein, assistance, interverrouillage des portes, freinage d’urgence et score de précision des arrêts.
- Calculateur d’itinéraire avec correspondances, temps GTFS, liste des arrêts et embarquement dans la première rame.
- Ambiance sonore procédurale, signal des portes et annonces d’arrêt en français, désactivés par défaut.
- Préréglages de caméra et mode photo sans HUD avec raccourci `P`.
- Prochains passages et messages de perturbation Navitia / IDFM lorsqu’une clé API personnelle est configurée.
- Interface française adaptative, commandes clavier et boutons tactiles.

## Limites importantes

**Les positions des rames, leurs retards et leur occupation sont simulés.** IDFM ne fournit pas dans ce projet de flux GPS ouvert permettant de localiser chaque rame de métro. Une clé API active uniquement les informations voyageurs réelles : prochains passages et perturbations. L’interface distingue toujours ces deux catégories.

Le rendu 3D est procédural et détaillé, pas une reproduction photogrammétrique des matériels RATP. Les missions GTFS principales sont incluses ; les variantes temporaires liées à des travaux ne sont pas toutes simulées. Les itinéraires sont des estimations hors attente et ne constituent pas un calculateur de transport public. Les annonces utilisent la synthèse vocale française du navigateur lorsqu’elle est disponible. Ce projet n’est ni affilié à la RATP ni à IDFM et ne doit pas être utilisé pour préparer un déplacement réel.

## Démarrer

Prérequis : Node.js 22+ et npm.

```bash
npm ci
npm run dev
```

Le serveur de développement écoute uniquement sur `127.0.0.1`. Ouvrir l’URL affichée par Vite dans le navigateur.

```bash
npm test        # tests unitaires Vitest
npm run build   # typecheck TypeScript + build de production
npm run preview # prévisualisation locale du build
```

## Commandes

| Action | Commande |
| --- | --- |
| Sélectionner une rame | Clic sur son marqueur ou dans la liste |
| Monter comme passager | Double-clic sur la rame ou bouton « Passager » |
| Regarder autour de soi | Glisser dans la vue 3D |
| Calculer un trajet | Bouton « Itinéraire » sur la carte |
| Activer le son et les annonces | Bouton haut-parleur dans la barre supérieure |
| Changer de caméra | Boutons « Profil », « Face » et « Plongée » |
| Activer / quitter le mode photo | `P` ou bouton « Photo » |
| Traction | `W` ou flèche haut |
| Freiner | `S` ou flèche bas |
| Ouvrir / fermer les portes | `T` |
| Freinage d’urgence | `Espace` |
| Quitter la cabine | `Échap` |
| Pause / reprise | Bouton dans la barre supérieure |
| Accélérer la simulation | Sélecteur `0,5×` à `8×` |

## Horaires et score de conduite

Chaque rame suit une horloge de mission interpolée entre les heures de départ et d’arrivée GTFS de ses arrêts. Les arrêts automatiques utilisent la durée d’attente prévue par la mission, avec un plancher de 8 secondes. La vitesse automatique reste limitée par la physique du modèle et peut s’ajuster modérément pour résorber un retard. Le retard affiché est la différence avec cet horaire simulé, jamais une donnée d’exploitation en direct.

En conduite manuelle, le score est la moyenne des arrêts évalués pendant la mission. L’erreur signée est mesurée avant le recentrage graphique sur le quai :

| Résultat | Critère | Points |
| --- | --- | ---: |
| Arrêt parfait | écart absolu ≤ 1,5 m | 100 |
| Bon arrêt | écart absolu ≤ 4 m | 85 |
| Arrêt correct | écart absolu ≤ 8 m | 65 |
| Arrêt limite | écart absolu ≤ 12 m | 40 |
| Station manquée | dépassement > 22 m | 0, plus 45 s de pénalité |

Un arrêt en retrait est également évaluable lorsqu’il est immobilisé ou que les portes s’ouvrent. Le score affiche 100 tant qu’aucun arrêt n’a été noté, puis se réinitialise au départ d’une nouvelle mission.

## Données temps réel

1. Créer une clé personnelle sur [Navitia](https://www.navitia.io/).
2. Ouvrir les paramètres de l’application et coller la clé.
3. Sélectionner une ligne pour les perturbations et une station pour les prochains départs.

La clé est conservée uniquement dans le `sessionStorage` de l’onglet et n’est jamais écrite dans le dépôt. Les appels sont effectués par le navigateur vers la couverture `idfm` de Navitia. Pour un déploiement public multi-utilisateurs, utiliser un proxy serveur avec quotas, cache et secret côté backend plutôt que de distribuer une clé.

Sans clé, l’application reste entièrement jouable avec des données simulées clairement identifiées.

## Régénérer les données

Les fichiers générés sont versionnés dans `public/data` : ils ne sont pas nécessaires à télécharger pendant le build.

### Réseau GTFS

```bash
npm run data:build -- --input /tmp/idfm-gtfs.zip
```

Sans fichier local, `scripts/build_network.py` télécharge le GTFS IDFM (environ 163 Mo), sélectionne les missions principales, projette les arrêts sur les tracés et simplifie la géométrie. Python 3 suffit, sans paquet tiers.

### Fond cartographique

```bash
sudo apt install osmium-tool
npm run data:context
```

`scripts/build_context.py` utilise l’extrait BBBike/OpenStreetMap de Paris (environ 234 Mo si absent de `/tmp`), filtre les routes, l’hydrographie et les parcs avec `osmium`, puis produit `public/data/paris-context.json`. Une version déjà filtrée peut être fournie avec `--input /tmp/paris-context.geojsonseq`.

## Structure

```text
scripts/                 Génération GTFS et fond OpenStreetMap
public/data/             Réseau et contexte vectoriel versionnés
public/fonts/            Glyphes MapLibre locaux
src/components/          Carte, scènes 3D et HUD
src/sim/                 Moteur physique et géométrie
src/services/            Connecteur Navitia et cycle de vie temps réel
src/three/               Modèles, matériaux et textures procédurales
src/assets/fonts/        Polices locales et licences OFL
```

## Déploiement

Le workflow `.github/workflows/pages.yml` publie le contenu de `dist` sur GitHub Pages après `npm ci` et `npm run build`. Le chemin de base Vite est relatif pour fonctionner sur une URL de projet GitHub Pages.

## Sources et licences

- [Tracés des lignes IDFM](https://data.iledefrance-mobilites.fr/explore/dataset/traces-des-lignes-de-transport-en-commun-idfm/) — ODbL.
- [Horaires GTFS IDFM](https://data.iledefrance-mobilites.fr/explore/dataset/offre-horaires-tc-gtfs-idfm/) — Licence Mobilité.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) et extrait BBBike — ODbL.
- DM Sans, IBM Plex Mono et Noto Sans — SIL Open Font License.

Voir [`public/data/ATTRIBUTION.md`](public/data/ATTRIBUTION.md) pour le détail des bases dérivées et des attributions.
