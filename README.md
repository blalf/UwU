# UwU Sport

App mobile pour suivre ses stats de sport. Catégories, sous-catégories, exos et mesures libres, avec une base qu'on ne peut pas supprimer (`js/presets.js`) : Sortie, Musculation et Calisthénie. Les exos peuvent être regroupés en séances. Les données restent sur le téléphone, rien n'est envoyé.

Adresse une fois GitHub Pages activé : https://blalf.github.io/UwU/

## Activer GitHub Pages (une seule fois)

1. Sur GitHub, ouvrir le dépôt UwU, puis **Settings**, puis **Pages** dans le menu de gauche.
2. Dans **Build and deployment**, Source : **Deploy from a branch**.
3. Branch : **main**, dossier **/ (root)**, puis **Save**.
4. Attendre une ou deux minutes, l'adresse s'affiche en haut de la page.

## Installer sur le téléphone

**Android (Chrome)** : ouvrir l'adresse, menu ⋮, **Ajouter à l'écran d'accueil**, puis **Installer**. L'app propose aussi un bouton dans Réglages.

**iPhone (Safari)** : ouvrir l'adresse, bouton Partager, **Sur l'écran d'accueil**. Installer avant de saisir des données : sur iPhone, l'app installée a son propre stockage, séparé de Safari.

Elle marche ensuite hors ligne.

## Données

- Stockées dans IndexedDB, conservées quand l'app se met à jour.
- Perdues si on efface les données du site `blalf.github.io` ou, selon le téléphone, si on désinstalle l'app. D'où **Réglages > Exporter** (fichier `.blalf`, du JSON).
- Une copie automatique par jour (7 gardées) protège des fausses manips, pas d'une désinstallation.

## Développement

Pas de build : HTML, CSS et modules JS servis tels quels. `python3 -m http.server` à la racine suffit pour tester.

- **Version** : la changer dans `js/version.js`, et seulement là. C'est ce qui déclenche la mise à jour sur le téléphone, donc à faire à chaque push. Un nouveau fichier doit être ajouté à la liste de `sw.js`.
- **Format des données** : `SCHEMA` et `MIGRATIONS` dans `js/store.js`. Ne jamais renommer la base `uwu-sport`.
- **Stockage partagé** : toutes les apps de blalf.github.io partagent la même origine. Garder le préfixe `uwu-sport` sur la base et les caches, et ne jamais toucher aux autres.
- **Tests** : `node tests/unit.mjs` , `python3 tests/e2e.py`, `tests/seances.py`, `tests/migration.py`, `tests/abdos.py`, `tests/repare.py` et `tests/champs.py` (Playwright et Chrome).

Police Barlow (OFL), données emoji emojibase (MIT).
