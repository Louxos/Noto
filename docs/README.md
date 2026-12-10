# Documentation Noto

Toute la documentation de référence vit dans `docs/`. Ce fichier en est l’index : chaque document y figure avec ce qu’il couvre réellement. Les liens sont vérifiés par un test (`src/lib/docsIntegrity.test.ts`), pas seulement à la main.

## Utiliser Noto

- [Guide utilisateur](user-guide.md) — ouvrir, lire, éditer, enregistrer, imprimer, mesurer, liens et sections, raccourcis, limites de chaque format.
- [L’atelier](atelier.md) — l’espace de traitement local : accès, trois colonnes, familles d’outils, niveaux de prise en charge, rapports, réseau et confidentialité.
- [Recherche indexée locale](local-search.md) — index à la demande, limites de parcours, persistance locale et effacement.
- [Langues de l’interface](language.md) — état réel des catalogues français/anglais et règles d’ajout de chaînes.
- [Mises à jour](update-check.md) — vérification au démarrage, installation Tauri signée, progression réelle et première mise à jour manuelle.
- [Icônes par type de fichier sous Windows](icons-fichiers.md) — fonctionnement, table des 21 classes, limites, régénération des `.ico`.
- [Installation et téléchargement Windows](installation.md) — release publiée, vérification SHA-256, build de test, construction depuis le dépôt, dépannage.
- [Script PowerShell pour fermer Noto avant sa désinstallation](../scripts/fermer-noto.ps1) — le fichier peut s’afficher en texte dans GitHub ; consultez la [commande de lancement et les précautions](installation.md#dépannage).
- [Signer l’installeur Windows](release-signing.md) — secrets d’Actions attendus, vérification Authenticode et configuration sécurisée.

## Développer

- [Architecture](architecture.md) — couches, flux d’ouverture, moteurs, shell Tauri.
- [Ajouter un viewer](adding-a-viewer.md) — étapes d’intégration d’un nouveau format, règles de sécurité.
- [Build Windows](build-windows.md) — prérequis, développement desktop, installeur NSIS.
- [Contribuer](contributing.md) — environnement, vérifications avant pull request, principes.
- [Tests et vérifications](tests.md) — commandes, ce qui est réellement vérifié, ce qui ne peut l’être que sous Windows, couverture.

## Gouvernance et processus

Documents issus du modèle de dépôt **LouxosCorporation**, adaptés à Noto ; les sections ci-dessus restent les guides techniques du produit.

### Instructions

| Document | Objet |
| --- | --- |
| [`instructions/CONTRIBUTING.md`](instructions/CONTRIBUTING.md) | Processus de contribution (LouxosLab → branche → PR). |
| [`instructions/CODE_OF_CONDUCT.md`](instructions/CODE_OF_CONDUCT.md) | Application du code de conduite ; le texte complet est à la racine. |
| [`instructions/PULL_REQUESTS.md`](instructions/PULL_REQUESTS.md) | Créer, revue, fusion des pull requests. |
| [`instructions/DOCUMENTATION.md`](instructions/DOCUMENTATION.md) | Écrire et maintenir la documentation. |
| [`instructions/GITHUB_TEMPLATE_SETUP.md`](instructions/GITHUB_TEMPLATE_SETUP.md) | Importer et configurer le dépôt GitHub (protection de `main`, tickets LouxosLab). |

### Développement — processus

| Document | Objet |
| --- | --- |
| [`development/ARCHITECTURE.md`](development/ARCHITECTURE.md) | Synthèse d'architecture ; le détail est dans [architecture.md](architecture.md). |
| [`development/BRANCHING.md`](development/BRANCHING.md) | Noms de branches, flux de travail, exceptions. |
| [`development/CODING_STANDARDS.md`](development/CODING_STANDARDS.md) | Lisibilité, fiabilité, sécurité, dépendances. |
| [`development/COMMIT_CONVENTION.md`](development/COMMIT_CONVENTION.md) | `type(portée): résumé` et portées du dépôt. |

### Qualité et sécurité

| Document | Objet |
| --- | --- |
| [`qa/TESTING.md`](qa/TESTING.md) | Commandes de vérification et ce que couvrent les tests (complète [tests.md](tests.md)). |
| [`qa/SECURITY.md`](qa/SECURITY.md) | Politique de sécurité et signalement (complète [`SECURITY.md`](../SECURITY.md) et [security.md](security.md)). |

### Référence

| Document | Objet |
| --- | --- |
| [`reference/LICENSE.md`](reference/LICENSE.md) | Licence retenue (MIT) et conditions de changement. |

### Versions et distribution

| Document | Objet |
| --- | --- |
| [`releases/VERSIONING.md`](releases/VERSIONING.md) | SemVer, tags `vX.Y.Z`, déclaration des versions. |
| [`releases/CHANGELOG.md`](releases/CHANGELOG.md) | Emplacement canonique du journal : [`CHANGELOG.md`](../CHANGELOG.md). |
| [`releases/RELEASES.md`](releases/RELEASES.md) | Procédure de publication (workflow d'installeur, notes, artefacts). |
| [`releases/UPDATES.md`](releases/UPDATES.md) | Mises à jour Windows et navigateur, intégrité, dépendances. |

### GitHub

| Document | Objet |
| --- | --- |
| [`github/PULL_REQUEST_TEMPLATE.md`](github/PULL_REQUEST_TEMPLATE.md) | Copie de référence du modèle actif, dans [`.github/PULL_REQUEST_TEMPLATE.md`](../.github/PULL_REQUEST_TEMPLATE.md). |

## Suivi, sécurité et historique

- [Politique de sécurité](security.md) — modèle de sécurité détaillé de l’application ; la politique publique (versions prises en charge, signalement, périmètre) est dans [`../SECURITY.md`](../SECURITY.md).
- [Inventaire des fonctionnalités et audit de suppression du MSI](inventaire-et-migration.md) — état daté du passage à l’installeur NSIS unique, conservé comme trace vérifiable.
- [Audit d’évolution de la suite documentaire](EVOLUTION_AUDIT.md) — cartographie initiale de l’existant, des écarts, des risques et du plan d’implémentation.
- [Feuille de route](../ROADMAP.md) — uniquement les travaux non terminés et les validations restantes.
- [Journal des changements](../CHANGELOG.md) — ce qui a changé, version par version.
- [Rapport d’exécution](../RAPPORT.md) — ce qui est livré et vérifié, ce qui reste partiel, commandes et résultats.
- [Cahier des charges d’origine](cahier-des-charges.md) — le texte qui a piloté l’évolution de Noto, conservé tel quel (il ne décrit pas l’état courant).

## Fichiers de la racine

| Fichier | Rôle |
| --- | --- |
| [`README.md`](../README.md) | Présentation, fonctionnalités, formats, développement. |
| [`INSTALLATION.md`](../INSTALLATION.md) | Raccourci vers [installation.md](installation.md). |
| [`CONTRIBUTING.md`](../CONTRIBUTING.md) | Guide de contribution ; la référence détaillée est [contributing.md](contributing.md). |
| [`SECURITY.md`](../SECURITY.md) | Politique de sécurité publique. |
| [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md) | Règles de conduite. |
| [`CHANGELOG.md`](../CHANGELOG.md), [`ROADMAP.md`](../ROADMAP.md), [`RAPPORT.md`](../RAPPORT.md) | Journal des changements, travaux restants, rapport d’exécution. |
| [`LICENSE`](../LICENSE) | Licence MIT. |
| [`examples/`](../examples) | Fichiers d’essai : Markdown, CSV, JSON, HTML (dont un script volontairement bloqué par le bac à sable). |
