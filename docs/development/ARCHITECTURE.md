# Architecture

## Objectif et périmètre

Noto est une suite documentaire locale pour Windows : lecture, édition, impression et traitement des fichiers courants, sans compte, sans cloud et sans télémétrie. Sont hors périmètre : la synchronisation en ligne, la collaboration multi-utilisateurs, l'exécution de macros ou de scripts contenus dans les documents, et tout traitement qui enverrait un document hors de l'appareil.

## Vue d'ensemble

L'application est une interface **React + TypeScript** construite par **Vite**, empaquetée par **Tauri 2** pour la fenêtre de bureau Windows et servie aussi en version navigateur.

- `src/App.tsx` : shell applicatif — barre latérale, barre d'onglets, barre d'outils, pages (accueil, récents, groupes, explorateur, atelier, paramètres) et dialogues.
- `src/components/` : viewers et dialogues (PDF, Markdown, images, CSV, explorateur, rapport d'inspection, notifications, convertisseur, comparateur…).
- `src/lib/` : logique métier testée — moteurs de fichiers, `docSecurity/` (inspection des contenus cachés), `fileExplorer.ts`, opérations de l'Atelier, préférences, notifications de tâches.
- `src-tauri/src/main.rs` : commandes natives confinées (ouverture de dossiers, système de fichiers) ; le front-end ne reçoit que des résultats validés.

## Flux principaux

1. Ouverture d'un fichier (sélecteur, glisser-déposer, explorateur, raccourci Windows) → lecture et typage dans `src/lib/`.
2. Affichage par le viewer correspondant au format ; la logique de traitement reste dans `src/lib/`, l'interface consomme des modules testés.
3. Inspection de sécurité à l'ouverture (non bloquante, annulable) → signalements qualifiés → rapport détaillé avec saut vers l'emplacement.
4. Opérations de l'Atelier : entrées en mémoire, sortie vérifiée, fichier d'origine jamais modifié.

Frontières de confiance : tout contenu externe (fichier, archive, HTML, métadonnées) est traité comme non fiable ; l'HTML est rendu dans une iframe sandboxée avec une CSP restrictive ; les commandes Tauri valident leurs entrées. Les seules connexions réseau possibles sont le contrôle de mise à jour et l'OCR après accord explicite — voir [`../security.md`](../security.md).

## Décisions et contraintes

- **Local d'abord** : aucune donnée de document ne quitte l'appareil ; c'est un engagement produit, pas une option.
- **Aucune interface factice** : un bouton n'existe que s'il fait réellement quelque chose et affiche ses erreurs.
- **Installeur unique NSIS** : le MSI n'est plus produit (voir [`../inventaire-et-migration.md`](../inventaire-et-migration.md)).
- **Mises à jour signées** : la signature Tauri est vérifiée avant installation ; la chaîne de publication est décrite dans [`../release-signing.md`](../release-signing.md).
- Windows 10+ est la cible principale ; la version navigateur ne prétend pas installer l'application.

## Données et évolutions

Les préférences, récents, groupes, brouillons et index de recherche restent en stockage local (localStorage / fichiers choisis par l'utilisateur), avec des durées de rétention configurables pour les brouillons et les sauvegardes. Aucune donnée sensible réelle n'est placée dans ce document. Les formats de données et migrations sont décrits près du code concerné (`src/lib/preferences.ts`, `src/lib/drafts.ts`).

## Maintenir ce document

Mettez à jour cette synthèse lorsque les frontières ou flux changent ; les détails d'implémentation volatils restent dans [`../architecture.md`](../architecture.md), guide technique complet, et près du code concerné.
