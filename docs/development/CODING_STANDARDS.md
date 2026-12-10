# Standards de code

Ces règles s'appliquent à Noto (TypeScript, React, Tauri 2, Rust pour la couche native) et complètent le modèle technologiquement neutre de LouxosCorporation.

## Lisibilité

- Choisir des noms explicites et cohérents avec le vocabulaire du domaine (fichier, viewer, atelier, inspection…).
- Préférer des unités de code petites et à responsabilité compréhensible : la logique de traitement vit dans `src/lib/`, les composants consomment des modules testés.
- Éviter la duplication inutile et les abstractions sans besoin concret.
- Documenter les décisions non évidentes, les contrats publics et les limites ; les commentaires expliquent le *pourquoi*.
- Utiliser l'encodage UTF-8 et respecter `.editorconfig`.
- Les chaînes d'interface passent par les catalogues de `src/lib/i18n.ts` (français par défaut, anglais cohérent) ; ne pas dupliquer du texte en dur dans les composants lorsqu'une clé existe.

## Fiabilité et sécurité

- Valider les données aux frontières de confiance (commandes Tauri, fichiers d'entrée, archives) et traiter explicitement les erreurs : une mesure impossible est expliquée, jamais inventée.
- Traiter tout contenu de fichier comme non fiable : HTML sandboxé, Markdown assaini, archives avec bornes de taille, de nombre d'entrées et de profondeur (voir [`../qa/SECURITY.md`](../qa/SECURITY.md)).
- Réduire les permissions et accès au strict nécessaire ; exposer le moins de commandes natives possible.
- Ne jamais inscrire de secret ou de donnée sensible dans le code, les tests ou les journaux.
- Examiner les nouvelles dépendances, leur provenance, leur maintenance et leurs licences.

## Fiabilité des fonctionnalités

- Aucune interface factice : pas de bouton décoratif, de résultat simulé ou de barre de progression inventée.
- Annoncer une fonction uniquement lorsqu'elle traite réellement les fichiers et affiche ses erreurs ; vérifier un format produit avant de l'annoncer.
- Préserver l'existant : les fonctionnalités en place ne sont ni supprimées ni réécrites sans raison forte.

## Dépendances et compatibilité

Prérequis vérifiés : Node.js 22 (`.nvmrc`), npm, Rust stable uniquement pour la fenêtre de bureau. Les changements incompatibles sont déclarés dans [`../../CHANGELOG.md`](../../CHANGELOG.md). Les règles d'analyse statique sont celles du dépôt : `npm run lint` (ESLint, erreurs réelles — aucun style imposé artificiellement).

## Revue

Les changements doivent être compréhensibles et accompagnés d'explications et de vérifications adaptées (`npm run verify`, voir [`../qa/TESTING.md`](../qa/TESTING.md)). Une dérogation motivée peut être acceptée par les responsables ; consignez-la si elle a un impact durable.
