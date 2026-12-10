# Vérifications et tests

Les règles générales du modèle : écrire des tests pour les risques importants, les règles métier et les corrections ; fournir des entrées, comportements attendus et résultats observables ; utiliser des données d'exemple non sensibles ; ne pas simuler la vérification d'un résultat que l'on ne peut pas observer.

## Commandes de ce dépôt

| Commande | Rôle |
| --- | --- |
| `npm ci` | Installe les dépendances exactes de `package-lock.json`. |
| `npm run lint` | Analyse statique ESLint. |
| `npm run check` | Types TypeScript (`tsc -b`) puis **tous** les tests (unitaires, intégration, documentaires). |
| `npm run test` | Tests en environnement Node. |
| `npm run coverage` | Tests avec rapport de couverture dans `coverage/`. |
| `npm run pages:check` | Vérifie la synchronisation des entrées GitHub Pages (`docs/index.html`). |
| `npm run verify` | Le contrôle complet obligatoire : `pages:check`, `lint`, `check`, puis construction `build`. |
| `npm run build` | Construction de l'interface web dans `dist/`. |
| `npm run tauri:build` | Installeur NSIS — Windows uniquement. |

Une contribution n'est prête que si `npm run verify` passe.

## Ce que les tests de Noto vérifient

- Les **artefacts réels** : contenu du PDF produit, fichier DOCX dézippé, octets d'une image, octets des convertisseurs — pas seulement l'absence d'exception.
- L'inspection des contenus cachés (qualifications, rapport, saut d'emplacement), l'atelier, l'éditeur, les viewers, les notifications et les préférences.
- La cohérence du produit : conformité Design System des surfaces, absence d'interface factice, index de la documentation (`src/lib/docsIntegrity.test.ts` : liens, ancres et chemins réels), configuration Tauri (installeur NSIS unique).

## Environnements

Windows 10+ est la cible principale. L'interface web se vérifie partout ; l'installeur NSIS, les raccourcis système et les commandes natives ne se vérifient que sous Windows (localement ou dans le workflow `Checks` du dépôt). Les workflows automatisés sont décrits dans [`.github/workflows/`](../../.github/workflows/).

## Limites des vérifications

- Le passage de `verify` ne prouve pas l'absence de défaut : il vérifie les comportements couverts.
- Les changements sans couverture nouvelle peuvent être risqués ; demandez la vérification adaptée au changement.
- Un build vert sous Windows est requis avant de publier un installeur (voir [`../releases/RELEASES.md`](../releases/RELEASES.md)).

Le guide d'écriture des tests du produit est [`../tests.md`](../tests.md).
