# Importer et configurer le dépôt GitHub

Ce guide reprend le modèle de dépôt de **LouxosCorporation** et son application au dépôt Noto. **LouxosCorporation ne crée ni ne publie le dépôt à votre place.** Les sections ci-dessous s'appliquent à Noto tel qu'il existe ; elles servent aussi de référence si le dépôt est dérivé en modèle.

## Préparer les fichiers

1. Vérifier que les documents de [`../README.md`](../README.md) sont complets : instructions, développement, QA, référence, versions.
2. Remplacer les crochets restants par les informations vérifiées du projet ; ne jamais publier une affirmation non vérifiée.
3. Conserver le fichier `LICENSE` à la racine avec le texte officiel intégral de la licence choisie (MIT pour Noto).
4. Compléter les informations de contact sécurité (voir [`../qa/SECURITY.md`](../qa/SECURITY.md)), les versions supportées et les procédures de contribution.
5. Vérifier les liens internes, le changelog, les noms de branche et les fichiers pertinents — `npm run check` le fait pour la documentation.

## Réglages recommandés pour ce dépôt

Adaptez ces réglages au niveau de risque et au mode de collaboration :

- `main` comme branche par défaut.
- Protéger `main` : exiger une PR, une approbation, les vérifications disponibles (workflow `Checks`), et interdire les mises à jour forcées et suppressions si cela convient à l'équipe.
- Accorder les droits d'écriture au minimum nécessaire ; activer l'authentification à deux facteurs pour les membres lorsque possible.
- Activer les alertes de sécurité et les mises à jour de dépendances disponibles, après examen de leur pertinence.
- Activer la détection de secrets et les protections de poussée si disponibles dans le plan et l'organisation.
- Configurer les règles de PR, les vérifications automatiques et les approbations avec les capacités réelles du projet.
- Ne pas activer GitHub Issues par défaut comme gestionnaire de tickets : **LouxosLab** gère projets, tickets et tâches ; GitHub héberge et versionne le code. Activez Issues uniquement si l'équipe a un autre usage documenté.
- Ne configurer un fichier CODEOWNERS, des environnements, des secrets d'action ou des règles avancées que si des responsables sont définis pour les maintenir.

## Utiliser le modèle

Sur GitHub, cliquez sur **Use this template**, puis **Create a new repository** pour dériver ce dépôt si besoin. Choisissez le propriétaire, le nom, la visibilité, et indiquez si les branches doivent être incluses lorsque cette option est proposée. Vérifiez le nouveau dépôt : les liens, contacts, licence, README et paramètres ne sont pas automatiquement adaptés. Remplacez les éléments modèle avant la première publication.

## Contrôle final

Confirmer que la description est exacte, que les documents sont adaptés et que les liens passent `npm run check`. L'activation d'un modèle ne publie pas automatiquement une version logicielle : la publication suit [`../releases/RELEASES.md`](../releases/RELEASES.md).
