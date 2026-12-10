# Demandes de fusion

Une Pull Request (PR) propose un changement de code à examiner et à intégrer dans GitHub. Elle ne remplace pas le suivi du travail : créez ou mettez à jour le ticket ou la tâche dans LouxosLab, puis référencez-le dans la PR. GitHub Issues n'est pas imposé comme gestionnaire de tickets.

## Auteur

- Choisir un titre explicite et résumer le problème et la solution.
- Relier le travail LouxosLab et décrire les décisions ou limites pertinentes.
- Garder la PR concentrée ; découper les grands changements lorsque cela clarifie la revue.
- Mettre à jour documentation, tests et [`../../CHANGELOG.md`](../../CHANGELOG.md) si nécessaire.
- Déclarer les changements incompatibles, migrations et impacts sur les plateformes.
- Retirer les secrets, données personnelles et journaux sensibles des commits et pièces jointes.

Le modèle actif se trouve dans [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) ; une copie de référence est conservée dans [`../github/PULL_REQUEST_TEMPLATE.md`](../github/PULL_REQUEST_TEMPLATE.md).

## Revue

Les réviseurs évaluent la justesse, la lisibilité, la sécurité, les impacts et les vérifications (dont `npm run verify`, voir [`../qa/TESTING.md`](../qa/TESTING.md)). Les demandes de changement doivent être précises et respectueuses. Les responsables du dépôt définissent les approbations minimales et contrôles obligatoires dans les paramètres GitHub.

## Fusion

Fusionner seulement quand les approbations et vérifications exigées sont satisfaites, et que le statut du travail LouxosLab est cohérent. La stratégie de fusion (merge, squash ou rebase) est documentée dans [`../development/BRANCHING.md`](../development/BRANCHING.md). La fusion ne publie pas automatiquement une version : suivre [`../releases/RELEASES.md`](../releases/RELEASES.md).
