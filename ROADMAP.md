# Feuille de route de Noto

Cette feuille ne garde que les travaux **non terminés** ou les validations encore manquantes. Les fonctionnalités déjà réalisées ont été retirées. Mise à jour : 15 octobre 2026.

## Obligatoire avant une version stable — P0

- [x] **Constater les icônes par type dans l’Explorateur Windows** : le registre, les fichiers `.ico` et la désinstallation sont contrôlés automatiquement par le workflow **Windows installers**, mais l’apparence réelle (petites tailles 16/24 px, mise à l’échelle 125–200 %, contraste sur fond clair/sombre) et la restitution des associations d’origine après une mise à jour 0.2.0 → 1.0.0 demandent une machine Windows avec une version antérieure installée. Aperçu de référence : `docs/assets/icons-fichiers.png`.
- [ ] **Signature Authenticode** : configurer les secrets du certificat de publication, signer et valider l’installeur NSIS, puis surveiller la réputation SmartScreen. Si aucun certificat n’est configuré, l’installeur publié reste non signé et Windows affiche un avertissement d’éditeur inconnu — `Get-AuthenticodeSignature` le confirme sur le poste. Les sommes SHA-256 et l’explication des avertissements sont, elles, déjà en place. (Le paquet MSI n’existe plus : le NSIS est l’unique installeur.)

## Prioritaire — P1

- [ ] Mesurer les seuils réalistes pour les fichiers volumineux et ajouter, là où c’est utile, la lecture progressive ou la virtualisation.
- [ ] Vérifier après redémarrage la persistance des groupes, réglages, récents et brouillons ; tester aussi stockage plein, mode privé et stockage indisponible.
- [ ] Ajouter des tests d’intégration clavier pour l’éditeur, les menus, la palette, les groupes et les réglages. Vérifier en particulier qu’un clic place correctement le caret/la sélection et que la saisie normale fonctionne.

## Améliorations utiles — P2

### Lecture et édition

- [ ] **Coloration chargée à la demande** : les 30 grammaires sont aujourd’hui embarquées d’avance (+73 ko, +20 ko compressés, mesurés) pour que la coloration soit immédiate ; un chargement par langage, à l’ouverture d’un fichier, réduirait le paquet au prix d’un premier rendu sans couleurs.
- [x] Markdown : sommaire cliquable, copie du code en un clic et barre de mise en forme en édition.
- [ ] JSON : actions explicites pour formater/indenter et minifier, sans modifier la source sans confirmation.
- [ ] Texte/code : replier les blocs et copier le code avec son formatage.

### Gestion des fichiers

- [x] Explorateur local de dossiers intégré (`src/components/FileExplorerScreen.tsx`), révélation dans le gestionnaire du système (`revealInFileManager`) et envoi groupé vers l’Atelier.
- [ ] Glisser un onglet vers un groupe avec un indicateur clair de destination.

### Ergonomie

- [ ] Choisir la police de lecture, la largeur du panneau latéral et la taille des onglets.
- [x] Thème automatique selon le système (`theme: 'system'`), densité d’interface (`comfortable` / `compact`) et modes de lecture PDF clair/sépia/sombre.
- [ ] Ajouter des profils de barre d’outils (Lecture, Édition, Minimal).

### Structure du dépôt

- [ ] Découper les deux plus gros fichiers du dépôt — `src/App.tsx` (≈154 ko) et `src/styles.css` (≈124 ko) : ils concentrent aujourd’hui l’assemblage de l’interface et la mise en forme. Un découpage par domaine (onglets, barre d’état, dialogues, barre d’outils) rendrait les revues plus lisibles, sans changer le comportement. Le tri de la documentation et le test `docsIntegrity` ont été faits ; ce découpage reste à faire.

## Optionnel — P3, seulement si le besoin le justifie

- [ ] Traduction anglaise de l’application avec choix manuel de la langue.
- [ ] Favoris et étiquettes libres, avec recherche locale.
- [ ] Extensions de viewers à permissions limitées, après revue de sécurité.
- [ ] Embarquer le moteur OCR et les modèles dans l’installeur (choix de langue à l’installation) pour supprimer le premier téléchargement. Aujourd’hui, l’OCR demande un accord explicite, télécharge une fois le script de travail et le cœur WebAssembly du moteur (`cdn.jsdelivr.net`, environ 4,6 Mo) ainsi que les modèles choisis (`tessdata.projectnaptha.com`, 11 à 12 Mo par langue), puis les réutilise hors ligne. Tant que ce n’est pas fait, un premier traitement hors ligne est impossible et c’est la seule connexion réseau de l’application.
- [ ] Protéger un PDF par mot de passe en écriture : l’ouverture de documents protégés est prise en charge, mais aucune solution libre et locale n’est retenue pour le chiffrement à l’écriture. La fonction n’est donc pas proposée plutôt que simulée.
- [ ] Synchronisation cloud facultative, jamais activée automatiquement et uniquement après choix explicite du fournisseur et des dossiers.
- [x] Historique local de versions avec limite de stockage et suppression simple (`src/lib/versionHistory.ts`).
- [ ] Actions personnalisées ou modèles de documents, sans exécuter de scripts de fichiers par défaut.
- [x] Paramètres catégorisés avec recherche et raccourcis personnalisables (`src/components/SettingsModal.tsx`).
