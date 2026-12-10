# Contribuer à Noto

Merci de contribuer aux projets de **LouxosCorporation**. Ce document décrit le processus de contribution ; l'environnement technique, les commandes et les principes du produit sont détaillés dans [`CONTRIBUTING.md`](../../CONTRIBUTING.md) à la racine et dans [`../contributing.md`](../contributing.md).

## Organisation du travail

**LouxosLab** gère les projets, tickets et tâches. **GitHub** héberge et versionne le code. Avant de commencer, consultez l'élément LouxosLab pertinent ou demandez aux responsables comment enregistrer le travail. Ce dépôt ne requiert pas l'utilisation de GitHub Issues pour les tickets.

## Préparer un changement

1. Vérifier les instructions, la branche cible et les prérequis du projet (Node.js 22, npm ; Rust et les prérequis Tauri 2 uniquement pour la fenêtre de bureau).
2. Clarifier l'objectif et les critères d'acceptation dans LouxosLab.
3. Créer une branche dédiée depuis `main` à jour, en suivant [`../development/BRANCHING.md`](../development/BRANCHING.md).
4. Suivre [`../development/CODING_STANDARDS.md`](../development/CODING_STANDARDS.md) et [`../development/COMMIT_CONVENTION.md`](../development/COMMIT_CONVENTION.md).
5. Ajouter ou adapter les vérifications pertinentes et suivre [`../qa/TESTING.md`](../qa/TESTING.md) : une contribution n'est prête que si `npm run verify` passe.
6. Mettre à jour [`../../CHANGELOG.md`](../../CHANGELOG.md) (section « Non publié ») et la documentation concernée lorsque le changement l'exige.
7. Ouvrir une PR à l'aide de [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) et suivre [`PULL_REQUESTS.md`](PULL_REQUESTS.md).

## Signaler un défaut ou proposer une amélioration

Utilisez le canal LouxosLab indiqué par l'équipe. Fournissez le contexte, les étapes de reproduction, le résultat attendu et observé, ainsi que les versions et environnements pertinents. Pour les vulnérabilités, suivez exclusivement la procédure de [`../qa/SECURITY.md`](../qa/SECURITY.md).

## Contributions externes et droits

Avant d'accepter des contributions, les responsables définissent les conditions de contribution, les droits nécessaires, la licence du dépôt et le processus d'approbation. Ne soumettez pas de contenu que vous n'êtes pas autorisé à partager. Noto est distribué sous licence MIT (voir [`../../LICENSE`](../../LICENSE)) : en proposant une contribution, vous acceptez qu'elle soit distribuée sous cette licence.

## Revue et intégration

Les responsables indiquent les approbations et contrôles requis dans GitHub. Les PR sont discutées avec respect selon [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). La publication d'une version suit [`../releases/RELEASES.md`](../releases/RELEASES.md).
