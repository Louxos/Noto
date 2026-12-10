# Documentation

## Principes

La documentation explique à qui s'adresse le projet, ce qu'il fait, comment l'installer, comment l'utiliser et quelles limites s'appliquent. Distinguez les faits vérifiés des éléments prévus. Maintenez les exemples en phase avec le code et ne publiez pas de secrets ou de données réelles sensibles. Ne laissez jamais croire qu'une fonction ou une compatibilité existe sans vérification.

## Emplacements

- `README.md` : présentation, démarrage rapide, liens et statut.
- `docs/` : guides détaillés, décisions et procédures propres au projet ; l'index est [`docs/README.md`](../README.md).
- `CHANGELOG.md` : changements notables ordonnés par version.
- `releases/RELEASES.md` : procédure de publication.
- `releases/UPDATES.md` : conseils génériques de mise à jour et limites des plateformes.

## Rédaction et maintenance

Utilisez des titres hiérarchisés, des étapes ordonnées et des exemples complets. Expliquez les prérequis, entrées, sorties, erreurs courantes et versions concernées. Vérifiez les liens et commandes lors des changements pertinents. Pour une procédure risquée, indiquez les sauvegardes et conditions de retour arrière réellement disponibles.

Dans ce dépôt, l'intégrité de la documentation est vérifiée automatiquement : le test `src/lib/docsIntegrity.test.ts` contrôle que chaque lien relatif et ancre pointe vers une cible réelle, que les chemins de code cités existent et que l'index `docs/README.md` référence chaque document de premier niveau. Un lien cassé fait donc échouer `npm run check`, au même titre qu'un test de code.

Les documents de ce modèle sont un point de départ : remplacez les crochets et exemples, supprimez les consignes non pertinentes et ajoutez la documentation propre aux fonctionnalités.
