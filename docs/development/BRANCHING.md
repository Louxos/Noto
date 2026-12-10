# Branches et flux de travail

## Principes

La branche par défaut **`main`** est protégée, intégrable et documentée. Les branches sont courtes et décrivent un changement ou une correction. Noms retenus pour ce dépôt :

- `feature/<sujet>` — fonctionnalité ;
- `fix/<sujet>` — correction ;
- `docs/<sujet>` — documentation ;
- `release/X.Y.Z` — préparation d'une publication ;
- `arena/*` — branches de travail ponctuelles de l'environnement Arena, rattachées à `main`.

Exemple : `fix/pdf-recherche-surlignage`.

## Flux proposé

1. Consulter le ticket ou la tâche LouxosLab et clarifier son périmètre.
2. Créer une branche depuis `main` à jour.
3. Commiter des changements cohérents en suivant [`COMMIT_CONVENTION.md`](COMMIT_CONVENTION.md) et garder la branche compréhensible.
4. Ouvrir une Pull Request vers `main`, en ajoutant le lien LouxosLab (modèle : [`../instructions/PULL_REQUESTS.md`](../instructions/PULL_REQUESTS.md)).
5. Effectuer la revue et les vérifications prévues par le dépôt (workflow `Checks` : analyse, types, tests, construction).
6. Corriger les retours puis fusionner selon la stratégie retenue par l'équipe (merge, squash ou rebase — à documenter ici dès qu'elle est choisie).
7. Supprimer la branche fusionnée si elle n'est plus utile.

## Exceptions

- Les correctifs de sécurité suivent le canal privé de [`../qa/SECURITY.md`](../qa/SECURITY.md) : la branche et la PR peuvent rester privées jusqu'à la publication coordonnée.
- Les publications suivent [`../releases/RELEASES.md`](../releases/RELEASES.md) : le tag `vX.Y.Z` est posé sur le commit finalisé et vérifié, jamais sur un travail en cours.
