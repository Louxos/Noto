# Modèle de Pull Request

Copie de référence du modèle actif dans [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md), à conserver en cohérence avec lui. Il combine les exigences du modèle LouxosCorporation et les vérifications propres à Noto.

## Ce que règle cette pull request

<!-- Le problème observé, pour qui, dans quelles conditions. Suivre le ticket ou la tâche LouxosLab. -->

## Ce qui change pour l'utilisateur

<!-- Comportement visible : écrans, commandes, raccourcis, messages d'erreur. Mentionner les changements de comportement, d'interface ou de compatibilité. -->

## Suivi

- [ ] Ticket ou tâche LouxosLab créé ou mis à jour
- [ ] Branche créée depuis `main` à jour

## Risque et retours

<!-- Dépendances, migrations, données locales, plateformes, performances. Décrire la façon de revenir à la version précédente si nécessaire. -->

## Vérifications exécutées

- [ ] `npm run verify` (analyse statique, types, tests, construction)
- [ ] `npm run coverage` si des tests ont été ajoutés ou modifiés
- [ ] `npm run tauri:build` si la configuration Tauri, l'installeur ou les crochets NSIS changent (Windows)

Résultats obtenus : <!-- nombre de fichiers/tests, commandes exactes, échecs connus -->

## Documentation

- [ ] `CHANGELOG.md` mis à jour (section « Non publié »)
- [ ] Documentation concernée mise à jour, ou raison de ne pas le faire
- [ ] Aucune affirmation non vérifiée (fonction factice, signature inexistante, résultat simulé)
