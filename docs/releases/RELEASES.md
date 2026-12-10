# Publication d'une version

Procédure de publication de Noto, adaptée du modèle LouxosCorporation. La version, l'ordre des tags et les règles SemVer sont définis dans [`VERSIONING.md`](VERSIONING.md) ; le journal des modifications est [`../../CHANGELOG.md`](../../CHANGELOG.md).

## Préparation

1. Confirmer les changements, corrections, mises à jour de dépendances et décisions concernées.
2. Vérifier les avertissements connus, les changements de comportement, les incompatibilités, les prérequis et les migrations — avec les plateformes affectées (ici : Windows et la version navigateur).
3. Réduire les changements non publiés ; reporter ce qui n'est pas prêt.
4. Préparer les notes de version pour chaque plateforme concernée : visibilité de l'utilisateur, commandes, formats, prérequis, limites connues et actions nécessaires.
5. Mettre à jour `package.json`, `src-tauri/tauri.conf.json` et `src-tauri/Cargo.toml` (alignement contrôlé par le workflow).

## Intégrer

6. Vérifier la conformité de la branche avec la stratégie documentée dans [`../development/BRANCHING.md`](../development/BRANCHING.md).
7. Obtenir les approbations et vérifications prévues par GitHub (workflow `Checks`).
8. Fusionner dans `main` après la revue ; une publication n'est pas une fusion de travail non approuvé.

## Publier

9. Vérifier l'état du projet depuis `main`, le tag et le message prévus ; exécuter `npm run verify` complet (analyse, types, tests, construction) — localement sous Windows pour l'installeur.
10. Construire les artefacts selon une procédure reprodable : pour Noto, le push du tag `vX.Y.Z` déclenche le workflow de publication qui construit l'**installeur NSIS** sous Windows, contrôle l'alignement des trois fichiers de version et prépare les artefacts de mise à jour (`latest.json`, somme SHA-256 ; signature Authenticode décrite dans [`../release-signing.md`](../release-signing.md)). Aucun installeur MSI n'est produit.
11. Vérifier les artefacts produits : nom de fichier, identité de version, archivage, intégrité et lancement de l'application ; conserver les journaux de build pertinents.
12. Pousser le tag `vX.Y.Z` uniquement sur le commit finalisé et vérifié.
13. Vérifier que la branche publiée, le tag, le changelog et les notes correspondent.
14. Si une Release GitHub est demandée, vérifier le nom, la description, les artefacts et les restrictions de plateforme. Les artefacts temporaires de build ne doivent pas être présentés comme des mises à jour permanentes ; les artefacts permanents sont ceux publiés par le workflow et couverts par les sommes de contrôle.

## Après publication

15. Vérifier les fichiers de changelog, la page d'installation et la documentation de mise à jour.
16. Vérifier la procédure de mise à jour et le contrôle de version (voir [`UPDATES.md`](UPDATES.md) et [`../update-check.md`](../update-check.md)).
17. Informer les utilisateurs et les équipes concernées ; mettre à jour les décisions internes si nécessaire.
18. Surveiller les rapports de régression et les problèmes de compatibilité ; suivre le canal de correction de [`../qa/SECURITY.md`](../qa/SECURITY.md) pour un défaut de sécurité.
19. Reporter toute décision de correction, de réétiquetage ou de retrait.

## Retour arrière

Si une erreur est détectée après publication : documenter la version et le problème, déterminer si un correctif ou une nouvelle version est nécessaire, et ne pas réutiliser un tag déjà publié. La reprise suit [`VERSIONING.md`](VERSIONING.md).
