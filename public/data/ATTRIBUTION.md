# Attributions et licences des données

## Réseau de métro

`network.json` est une base dérivée des données publiées par Île-de-France Mobilités :

- « Tracés des lignes de transport en commun d'Île-de-France (source GTFS) », Île-de-France Mobilités, licence ODbL 1.0 :
  https://data.iledefrance-mobilites.fr/explore/dataset/traces-des-lignes-de-transport-en-commun-idfm/
- « Horaires prévus sur les lignes de transport en commun d'Île-de-France (GTFS Datahub) », Île-de-France Mobilités, Licence Mobilité :
  https://data.iledefrance-mobilites.fr/explore/dataset/offre-horaires-tc-gtfs-idfm/
- Licence Mobilité : https://cloud.fabmob.io/s/eYWWJBdM3fQiFNm

La sélection des missions, la projection des arrêts, la simplification des géométries et le format JSON sont produits par `scripts/build_network.py`. Les parties dérivées des tracés sont fournies sous ODbL 1.0 :
https://opendatacommons.org/licenses/odbl/1-0/

## Fond cartographique

`paris-context.json` contient des géométries dérivées de OpenStreetMap, via l’extrait BBBike Paris :

- © Contributeurs OpenStreetMap : https://www.openstreetmap.org/copyright
- Extrait : https://download.bbbike.org/osm/bbbike/Paris/
- Licence ODbL 1.0 : https://opendatacommons.org/licenses/odbl/1-0/

Le filtrage et la simplification sont produits par `scripts/build_context.py`. Les repères textuels ajoutés manuellement sont des noms de lieux publics.

## Polices

- DM Sans, © The DM Sans Project Authors, SIL Open Font License 1.1. Fichier de licence : `src/assets/fonts/OFL-DMSans.txt`.
- IBM Plex Mono, © IBM Corp., SIL Open Font License 1.1. Fichier de licence : `src/assets/fonts/OFL-IBMPlexMono.txt`.
- Noto Sans, © The Noto Project Authors, SIL Open Font License 1.1. Les glyphes PBF sont diffusés localement pour MapLibre ; licence : `public/fonts/OFL-Noto.txt`.

Les polices sont distribuées sans modification des fichiers de licence. Les glyphes PBF proviennent de la démonstration MapLibre :
https://demotiles.maplibre.org/

## Informations temps réel

Les prochains passages et perturbations sont demandés à l’API Navitia, couverture `idfm`, uniquement avec la clé personnelle configurée par l’utilisateur. Navitia et IDFM ne sont pas affiliés à ce simulateur. Aucun identifiant n’est inclus dans les données versionnées.
