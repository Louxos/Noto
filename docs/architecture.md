# Architecture de Noto

Noto est une application locale composée d’une interface React/Vite et d’un shell Tauri 2. L’interface peut aussi être lancée dans un navigateur ; les accès système restent derrière les sélecteurs explicites.

## Couches

- `index.html` et `public/boot.css`/`public/boot.js` affichent un écran de démarrage autonome avant React, puis le retirent à la première image de l’application ; les chargements d’opérations longs annoncent une aide après un délai.
- `src/App.tsx` orchestre onglets, récents, groupes, menus applicatifs et contextuels, éditeur, recherche, inspection automatique en tâche de fond et opérations de fichiers.
- `src/components/SettingsModal.tsx` structure les préférences en douze rubriques thématiques avec recherche instantanée ; `src/components/QuickConverterDialog.tsx` propose les conversions locales rapides appuyées sur le registre d’opérations.
- `src/components/FileExplorerScreen.tsx` et `src/lib/fileExplorer.ts` portent l’explorateur de dossiers intégré (commandes Tauri confinées aux racines autorisées dans `src-tauri/src/main.rs`, API File System Access ou repli d’import navigateur).
- `src/lib/docSecurity/` (`analyzer.ts`, `pdfScanner.ts`, `officeScanner.ts`, `textScanner.ts`, `unicodeScanner.ts`, `promptScanner.ts`), `src/components/SecurityReportDialog.tsx` et `src/components/NotificationTray.tsx` assurent l’inspection locale en lecture seule des contenus cachés et instructions suspectes ainsi que les notifications non bloquantes (`src/lib/taskNotifications.ts`).
- `src/components/MarkdownToolbar.tsx` et `src/lib/versionHistory.ts` complètent l’édition Markdown/texte et les instantanés locaux bornés.
- `src/components/FolderSearchDialog.tsx`, `src/components/TextDiffDialog.tsx` et `src/components/WelcomeDialog.tsx` portent l’accueil, la recherche locale à la demande et la comparaison multi-format (texte côte à côte/unifié, PDF, images, binaire SHA-256).
- `src/lib/folderSearch.ts` borne la recherche aux dossiers choisis et formats texte ; `src/lib/searchFolders.ts` ne mémorise que les emplacements épinglés. `src/lib/textDiff.ts` compare les lignes avec un plafond de calcul.
- `src/lib/pdfState.ts` persiste uniquement page courante et pages signet, sous une clé locale hachée ; le contenu du PDF n’est pas enregistré.
- `src/components/WorkspaceTools.tsx` regroupe menus, menu contextuel accessible, palette, dialogues de groupes et aide des raccourcis.
- `src/components/` contient les viewers dédiés ; ils reçoivent un modèle `OpenDocument` et n’ouvrent pas eux-mêmes de chemins.
- `src/lib/fileTypes.ts` classe les extensions, libellés, MIME et langages (`LANGUAGE_BY_EXTENSION` est la table unique extension → grammaire, partagée par la lecture et l’édition).
- `src/lib/launchMode.ts` décide, à part de l’interface, si un geste d’ouverture (`launch`, `handoff`, `dialog`, `drop`) doit activer le mode immersion.
- `src/lib/files.ts` charge les documents via Tauri ou File API, impose les limites de taille et enregistre le texte éditable.
- `src/lib/fileOperations.ts` effectue renommage/déplacement uniquement dans le shell desktop, après sélection utilisateur et extension temporaire du scope Tauri.
- `src/lib/archiveReader.ts` extrait les chaînes XML/images des formats PPTX, ODP, DOCX, ODT et EPUB en mémoire avec limites par entrée et totales ; RTF est converti en texte. Aucun élément Office n’est exécuté.
- `src/lib/csv.ts`, `src/lib/highlighting.ts`, `src/lib/security.ts` et `src/lib/textFormat.ts` centralisent parsing CSV, coloration, règles de sécurité et formatage.
- `src/lib/fileName.ts` valide les noms de fichiers selon les règles de Windows (caractères interdits, noms réservés, point final, longueur) et décrit ce qu’un renommage change réellement, extension et lecteur compris. Le dialogue de renommage refuse un nom impossible **avant** l’écriture.
- `src/lib/fileStats.ts` mesure ce qui se lit directement (texte, tableau, en-tête d’image) ; `src/lib/fileAnalysis.ts` complète avec ce qui demande une lecture (PDF via `pdf-lib`, présentation et document via `archiveReader`) et agrège les groupes de mesures. Chaque mesure impossible est annoncée dans le groupe concerné, jamais remplacée par une valeur inventée.
- `src/lib/printing.ts` construit la page imprimée (en-tête, styles, échappement, politique de sécurité sans script), copie le contenu déjà rendu à l’écran et pilote l’iframe d’impression ; `src/lib/printJobs.ts` choisit ce qui est imprimé selon le format (texte, tableau, HTML assaini, image, pages de PDF rendues à la résolution demandée, diapositives, parties de document). Les formats lourds sont chargés à la demande.
- `src/lib/markdownAnchors.ts` fabrique les identifiants de titres (règle de GitHub, accents conservés, doublons suffixés) et retrouve la cible d’un renvoi interne, de la correspondance exacte à la plus indulgente. `src/lib/linkPreview.ts` publie l’adresse du lien survolé (magasin minuscule lu par `useSyncExternalStore`) : un seul écouteur sur le document suffit pour tous les lecteurs, et la barre d’état affiche l’aperçu à gauche, comme un navigateur.
- `src/components/FileTools.tsx` porte la fenêtre **Informations sur le fichier** et la fenêtre **Imprimer** ; la barre d’état (`viewerReadout`) reçoit ses chiffres des lecteurs eux-mêmes, qui seuls connaissent la page ou la diapositive affichée.
- `src/lib/preferences.ts`, `src/lib/groups.ts` et `src/lib/session.ts` stockent localement les préférences, références de groupes et, si activée, les chemins de session (sans contenu de document). `src/lib/drafts.ts` conserve séparément les brouillons texte uniquement sur activation explicite, avec rétention et plafonds de taille.
- `src-tauri/` contient le shell, les commandes d’accès au scope, les permissions et associations Windows. `tauri-plugin-single-instance` remet les fichiers ouverts par une seconde instance à la fenêtre existante ; la page Windows par défaut reste contrôlée par l’utilisateur.

## Flux d’ouverture et de lecture

1. L’utilisateur choisit, dépose ou passe un fichier à Noto. Les chemins de démarrage sont lus au lancement ; une seconde instance relaie ensuite les nouveaux chemins à la fenêtre existante.
2. L’extension sélectionne le viewer. Les types inconnus sont distingués du texte probable en inspectant un échantillon.
3. Le contenu est lu localement en mémoire ; les textes volumineux sont avertis ou tronqués, les binaires volumineux demandent confirmation.
4. Les archives bureautiques sont filtrées pendant la décompression : seuls les XML et images raster utiles sont lus, avec plafonds de taille. Les diaporamas sont reconstruits de façon simplifiée, les documents bureautiques sont en lecture seule.
5. L’édition ne s’applique qu’aux familles texte annoncées ; l’enregistrement est explicite et détecte les changements externes lorsque métadonnées système sont disponibles.
6. La recherche de dossier n’accorde un scope récursif qu’après sélection explicite ; nombre de fichiers, profondeur, taille par fichier, volume total et résultats sont plafonnés.

## Impression et mesures

L’impression ne quitte jamais l’appareil : `printJobs` transforme le document affiché en sections HTML, `printing` les assemble dans une page autonome (CSP `default-src 'none'`, images `blob:`/`data:` uniquement) et l’écrit dans une iframe hors écran, puis demande l’impression au système. Aucun aperçu n’est simulé : celui qui s’affiche est celui du système. Les PDF sont rendus en images à la résolution choisie par `pdf/pdfEngine`, les archives bureautiques ne sont décompressées que si l’on imprime réellement, et le HTML est assaini (scripts, formulaires, ressources distantes retirés) avant d’entrer dans la page.

Les mesures suivent la même règle : `fileStats` lit ce qui est immédiatement disponible, `fileAnalysis` ajoute ce qui demande un décodage à la demande. Chaque groupe expose ce qu’il ne mesure pas, et une mesure en échec (PDF illisible, en-tête tronqué, fichier au-dessus du plafond d’analyse) est expliquée au lieu d’être arrondie ou inventée.

## Éditeur

`TextEditor` utilise un unique `<textarea>` visible : aucun calque de texte transparent ne peut désaligner le caret du texte affiché. Le code garde la coloration syntaxique dans le viewer de lecture ; l’éditeur priorise la correspondance exacte entre clic, sélection et curseur. Le gutter suit le défilement vertical. Tabulation, indentation et remplacement restaurent explicitement le point d’insertion.

## Shell et sécurité

Les permissions Tauri activent seulement dialogues, lecture/écriture, métadonnées, lecture de répertoires et opérations de renommage nécessaires. À l’ouverture, le shell accorde le scope au fichier sélectionné ; pour déplacer, le dossier choisi est accordé au scope non récursif. La recherche locale accorde un scope récursif uniquement au dossier choisi par l’utilisateur et conserve des plafonds de profondeur et de lecture. Les documents HTML sont sandboxés et soumis à une CSP sans scripts ni réseau. Le Markdown ne rend pas de HTML brut.

L’ouverture d’une archive n’écrit aucun fichier sur disque. Les chemins d’archives ne sont jamais extraits vers le système de fichiers. Macros, scripts et objets actifs ne sont pas lancés. Les menus de fichiers limitent les opérations destructrices aux fichiers desktop sélectionnés ; les groupes restent de simples références.

## Développement et vérifications

- `npm run check` : TypeScript et tests unitaires, y compris la relecture des documents Markdown (`src/lib/docsIntegrity.test.ts` : liens, ancres, chemins cités, index de `docs/`).
- `npm run build` : bundle web.
- `npm run tauri:dev` / `npm run tauri:build` : shell et installateurs Windows sur une machine avec la toolchain Tauri.

Les tests couvrent les parseurs, détection des formats, archives/RTF simples, groupes, préférences et sécurité. Les interactions clavier et les builds de packages Windows doivent aussi être validés sur Windows avant publication stable.
