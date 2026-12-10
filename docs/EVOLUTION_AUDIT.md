# Audit initial d’évolution — Noto (suite documentaire locale)

Date de l’audit : 2 décembre 2026 · Base analysée : `v1.2.2` (`79aac8f`) · Branche : `arena/4669577a-noto`

Cet audit dresse la cartographie exacte de l’existant dans le dépôt `Louxos/Noto` avant l’implémentation de la grande évolution décrite dans le cahier des charges (`prompt`). Conformément aux règles du projet, rien de ce qui fonctionne n’est supprimé ni réécrit gratuitement : les moteurs, composants et tests en place servent de socle direct aux évolutions.

---

## 1. Fonctionnalités existantes et niveau réel de finition

### 1.1. Coque applicative, navigation et distribution (`src/App.tsx`, `src-tauri/`)
- **Shell Tauri 2 & mode navigateur** : ouverture par sélecteur, glisser-déposer, arguments de lancement Windows (`startup_paths`) et instance unique (`noto-open-files`), mode immersion automatique désactivable (`src/lib/launchMode.ts`), plein écran natif (`F11`, `src/lib/fullscreen.ts`). **Finition : stable et testée.**
- **Barre supérieure adaptative** : mesure réelle par `ResizeObserver` (`src/components/useTopbarFit.ts`) évitant tout chevauchement à faible largeur. **Finition : stable.**
- **Onglets, groupes et session** : onglets réorganisables et épinglables (`src/lib/tabs.ts`), groupes locaux de références (`src/lib/groups.ts`), fichiers récents filtrables (`src/lib/preferences.ts`), restauration de session desktop (`src/lib/session.ts`), sauvegarde/import JSON des préférences et groupes (`src/lib/backup.ts`). **Finition : stable.**
- **Mises à jour et installeur** : updater Tauri signé avec TLS/proxy Windows (`src/lib/updater.ts`, `src/components/UpdateDialog.tsx`), installeur NSIS unique sans élévation, 21 icônes `.ico` par famille de formats (`src-tauri/icons/filetypes/`). **Finition : stable (vérifié par CI Windows).**

### 1.2. Lecteurs et éditeurs (`src/components/`)
- **Markdown (`src/components/MarkdownViewer.tsx`)** : rendu GFM sécurisé (sans HTML brut exécuté), coloration de blocs de code, ancres de titres compatibles GitHub avec accents conservés (`src/lib/markdownAnchors.ts`), aperçu de la cible des liens survolés en barre d’état (`src/lib/linkPreview.ts`), édition source / côte à côte / aperçu. **Finition : bonne, mais sans sommaire automatique cliquable, sans barre d’outils d’insertion Markdown ni copie rapide des blocs de code.**
- **Texte et code (`src/components/TextEditor.tsx`, `src/components/CodeViewer.tsx`, `src/components/ProgressiveTextViewer.tsx`)** : coloration syntaxique sur plus de 30 langages pendant la lecture et la frappe (`src/lib/highlighting.ts`, plafonnée à 200 000 caractères), lecture progressive par tranches pour les gros fichiers, recherche/remplacement (`Ctrl+F` / `Ctrl+H`), aller à la ligne (`Ctrl+G`), encodage et fins de ligne au choix dans « Enregistrer sous » (`src/lib/saveFormat.ts`), brouillons locaux opt-in (`src/lib/drafts.ts`). **Finition : bonne, mais sans visualisation des caractères invisibles/Unicode inhabituels, sans sauvegarde automatique configurable ni instantanés locaux de versions.**
- **Lecteur PDF (`src/components/PdfViewer.tsx`)** : rendu `pdfjs-dist` sur canevas, sommaire, signets locaux par fichier (`src/lib/pdfState.ts`), miniatures virtualisées, recherche de texte basique et extraction du texte de la page courante. **Finition : partielle par rapport à l’objectif Chrome — affichage page unique uniquement (pas de défilement continu ni de double page), pas de rotation de vue, pas de saisie de mot de passe intégrée au lecteur pour les PDF protégés, pas de liens internes cliquables sur le canevas, pas de préférences PDF persistantes ni de fond de lecture.**
- **Images (`src/components/ImageViewer.tsx`)** : zoom, ajustement, rotation de vue, navigation entre images voisines du dossier (`adjacent_image_paths`), aperçu de la première page TIFF via `utif`. **Finition : bonne, mais le lecteur TIFF ne permet pas encore de parcourir les pages suivantes d’un TIFF multipage.**
- **CSV/TSV (`src/components/CsvViewer.tsx`), HTML (`src/components/HtmlViewer.tsx`), Présentations (`src/components/PresentationViewer.tsx`), Bureautique/EPUB (`src/components/OfficeDocumentViewer.tsx`)** : lecture locale assainie et bornée (`src/lib/archiveReader.ts`, `src/lib/security.ts`). **Finition : stable.**
- **Impression et mesures (`src/lib/printing.ts`, `src/lib/printJobs.ts`, `src/lib/fileStats.ts`, `src/lib/fileAnalysis.ts`)** : impression locale fidèle via boîte système (`Ctrl+P`) et fenêtre d’informations vérifiées (`Ctrl+I`). **Finition : stable.**

### 1.3. Atelier de traitement, conversion et comparaison (`src/studio/`, `src/lib/operations/`)
- **Registre de 55 opérations (`src/lib/operations/index.ts`)** : opérations PDF (`pdf-lib` + `pdfjs-dist` : fusion, découpe, extraction, réorganisation, rotation, duplication, insertion, imposition, compression, filigrane, en-tête/pied, numérotation, signature image, métadonnées, formulaires, caviardage destructif vérifié, analyse, comparaison), opérations images (`src/lib/image/imageEngine.ts`, `exifr`), OCR et nettoyage de scans (`tesseract.js` avec consentement explicite `src/lib/ocr/ocrConsent.ts`), conversions bureautiques/tableaux (`src/lib/data/docx.ts`, `src/lib/data/xlsx.ts`, `src/lib/documents/pdfRender.ts`), archives ZIP (`src/lib/archiveWriter.ts`), doublons SHA-256 (`src/lib/hash.ts`) et renommage par lots. **Finition : solide et testée.**
- **Comparaison texte (`src/components/TextDiffDialog.tsx`)** : diff côte à côte entre deux onglets texte. **Finition : partielle — manque la vue unifiée, l’export de rapport de diff, et une interface directe unifiant comparaison texte, PDF, images (superposition / différence visuelle) et empreintes SHA-256.**

---

## 2. Fonctionnalités manquantes ou à approfondir

1. **Détecteur universel de contenus cachés et d’instructions suspectes (absent)** :
   - Inspection en lecture seule des contenus dissimulés ou inhabituels (texte blanc/transparent, micro-texte, texte hors page, attributs cachés Word/ODF/HTML/EPUB/RTF, commentaires HTML/Office/PDF, notes de présentation, calques masqués, métadonnées, caractères Unicode invisibles, contrôles bidirectionnels et instructions explicites ciblant une IA).
   - Couverture honnête et explicite par format (PDF, DOCX, Markdown, TXT en priorité, étendue à PPTX, ODT, ODP, HTML, RTF, EPUB, CSV/TSV et métadonnées/OCR d’images).
   - Classification nuancée (`confirmé techniquement`, `suspect`, `inhabituel`), localisation précise avec saut vers la page ou la ligne, et export local du rapport (Markdown, TXT, HTML, PDF).
2. **Analyse automatique à l’ouverture et centre de notifications en bas à droite (absent)** :
   - Lancement automatique non bloquant en arrière-plan à l’ouverture d’un fichier pris en charge, déduplication, invalidation si le document change, annulation possible.
   - Notification discrète en bas à droite (états réels : en attente, en cours, terminée, éléments à examiner, impossible, annulée) avec repli automatique et accès au centre d’historique/notifications.
3. **Lecteur PDF inspiré de Google Chrome (à enrichir fortement)** :
   - Défilement continu virtualisé et mode page par page, vue simple et double page, rotation de la vue (distincte d’un enregistrement permanent, avec option d’export pivoté), saisie de mot de passe pour les PDF chiffrés, surlignage visuel et navigation occurrence par occurrence dans la recherche PDF, liens internes cliquables, thèmes de fond de lecture, actions rapides (impression, copie/téléchargement, plein écran, Atelier PDF) et préférences PDF persistantes.
4. **Gestionnaire de fichiers local intégré (absent en tant qu’explorateur)** :
   - Actuellement limité à la recherche ponctuelle (`FolderSearchDialog`) et aux récents/groupes. Il manque un véritable écran **Explorateur** parcourant uniquement les dossiers explicitement autorisés ou épinglés, avec fil d’Ariane, tri (nom, type, taille, date), filtres par format, favoris, panneau d’aperçu rapide et opérations locales sécurisées (créer un dossier, renommer, copier, déplacer, supprimer avec confirmation explicite, révéler dans l’Explorateur).
5. **Éditeurs Markdown et texte améliorés** :
   - Sommaire automatique cliquable en lecture/aperçu Markdown, barre d’insertion rapide Markdown (titres, gras, italique, liens, images, tableaux, blocs de code, listes), copie en un clic des blocs de code, affichage optionnel des caractères invisibles et séquences Unicode inhabituelles, formatage/minification JSON dans l’éditeur, sauvegarde automatique opt-in et historique local léger de versions.
6. **Convertisseur universel, comparaison multi-formats et outils PDF/images complémentaires** :
   - Vue dédiée **Convertisseur universel** (matrice source → cible compatible avec avertissements honnêtes sur la fidélité) connectée au registre d’opérations existant.
   - Fenêtre/espace **Comparaison complète** (Texte côte à côte + unifié + export, PDF texte/visuel, Images côte à côte + superposition + différence pixel à tolérance réglable, Fichiers & doublons exacts SHA-256).
   - Navigation multipage TIFF et détection GIF animé avec avertissement explicite avant conversion, redimensionnement du canevas d’image, contrôle d’accessibilité PDF de base et annotations/notes PDF locales.
7. **Paramètres centralisés et thème système** :
   - Organisation claire des paramètres en sections thématiques (Général, Apparence avec thème Système et densité, Navigation et raccourcis, Fichiers et ouverture, Éditeurs, Lecteur PDF, Images et conversion, Analyse et sécurité, Notifications, Historique et stockage, Confidentialité, À propos).

---

## 3. Dépendances existantes réutilisables (aucun ajout lourd ou payant requis)

Toutes les briques nécessaires sont déjà présentes dans `package.json`, gratuites, locales et sous licences permissives :
- `pdfjs-dist` (Apache-2.0) : rendu PDF, opérateurs graphiques (`getOperatorList`), coordonnées/tailles de texte (`getTextContent`), annotations/liens (`getAnnotations`), calques (`getOptionalContentConfig`), champs et métadonnées.
- `pdf-lib` (MIT) : écriture PDF locale, rotation permanente sur copie, annotations, rapports PDF (`src/lib/documents/pdfRender.ts`).
- `fflate` (MIT) : inspection XML en mémoire des archives Office (`.docx`, `.pptx`, `.odt`, `.odp`, `.epub`) et création/extraction ZIP bornée.
- `diff` (BSD-3-Clause) : comparaison de lignes et génération de vues côte à côte et unifiées.
- `exifr` (MIT) et `utif` (MIT) : métadonnées d’images et décodage multipage TIFF.
- `tesseract.js` (Apache-2.0) : OCR local soumis au consentement explicite existant (`src/lib/ocr/ocrConsent.ts`).
- `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js`, `minisearch`, `lucide-react`.

Aucune nouvelle dépendance externe n’est nécessaire, ce qui préserve la légèreté du bundle, la sécurité de la chaîne logistique et le fonctionnement 100 % hors ligne.

---

## 4. Risques identifiés et garde-fous

1. **Non-régression des tests et contrats existants** :
   - `src/lib/preferences.test.ts` vérifie les valeurs par défaut (`theme: 'light'`, ordre exact de `TOOLBAR_ACTIONS`). Les nouvelles préférences doivent conserver ces valeurs par défaut exactes et normaliser proprement toute sauvegarde existante.
   - `src/App.launch.test.tsx` interroge `screen.getByRole('status')` : le centre de notifications en bas à droite doit utiliser une région `aria-live="polite"` dédiée sans dupliquer `role="status"`.
   - `src/lib/docsIntegrity.test.ts` vérifie tous les liens, ancres, chemins cités entre accents graves et l’index `docs/README.md`.
   - `src/lib/installerIcons.test.ts` vérifie la cohérence stricte entre `src-tauri/tauri.conf.json`, `hooks.nsh` et les `.ico`.
2. **Performance et mémoire** :
   - Le défilement continu PDF ne doit rendre sur canevas que les pages visibles (plus une petite marge), afin de ne pas saturer la mémoire sur les longs documents.
   - L’analyse automatique à l’ouverture doit s’exécuter de façon asynchrone, coopérative (découpage par lots de pages/nœuds + `AbortController`), plafonnée en taille en mode rapide, sans jamais bloquer la lecture ou la frappe.
3. **Sécurité et honnêteté de l’analyse documentaire** :
   - Lecture seule absolue sur les fichiers analysés.
   - Prudence rédactionnelle : distinguer une couche OCR légitime d’un texte caché suspect, expliquer les usages légitimes (commentaires HTML, espaces insécables, notes de diaporama) et détailler explicitement les limites de couverture par format.
4. **Toolchain Rust absente de l’environnement Linux local** :
   - Toute évolution de `src-tauri/src/main.rs` doit rester minimale, écrite uniquement avec la bibliothèque standard Rust et rigoureusement vérifiée pour garantir la compilation CI Windows.

---

## 5. Ordre d’implémentation retenu

1. **Phase A — Audit et fondations** : cet audit (`docs/EVOLUTION_AUDIT.md`), extension rétrocompatible des préférences (`thème système`, densité, réglages PDF, éditeur, sécurité, notifications, raccourcis), magasin et composant de notifications/tâches en bas à droite.
2. **Phase B — Lecteur PDF inspiré de Google Chrome** : défilement continu virtualisé, double page, rotation de vue + export pivoté, déverrouillage par mot de passe en mémoire, recherche avec compteur d’occurrences et surlignage visuel, liens internes, thèmes de lecture et préférences PDF persistantes.
3. **Phase C — Détecteur universel de contenus cachés & analyse automatique** : moteurs d’inspection (Unicode/contrôle, instructions IA, PDF, DOCX/Office/EPUB/RTF, Markdown/HTML/TXT/CSV, métadonnées images), rapport détaillé exportable (MD, TXT, HTML, PDF) avec saut vers l’emplacement, déclenchement automatique à l’ouverture, notification en bas à droite et opération d’atelier.
4. **Phase D — Gestionnaire de fichiers intégré et favoris** : écran Explorateur sur dossiers explicitement autorisés/épinglés, tri, filtres, aperçu rapide, favoris et actions fichiers sécurisées.
5. **Phase E — Éditeurs Markdown et texte** : sommaire automatique Markdown, barre d’outils Markdown, copie des blocs de code, affichage des caractères invisibles/Unicode, outils JSON, sauvegarde automatique opt-in et instantanés locaux de versions.
6. **Phase F & G — PDF, images, convertisseur universel et comparaison complète** : navigation TIFF multipage et alertes GIF/TIFF, contrôle d’accessibilité et annotations PDF, vue Convertisseur universel, comparaison unifiée (texte côte à côte/unifié + export, PDF, images avant/après & diff pixel, doublons SHA-256).
7. **Phase H — Paramètres centralisés, tests, documentation et rapport final** : refonte structurée des Paramètres en 12 rubriques, suite de tests unitaires et d’intégration, mise à jour complète de la documentation et exécution de `npm run verify`.
