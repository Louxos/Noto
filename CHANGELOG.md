# Journal des modifications

Les changements notables sont consignés ici, selon une version simplifiée de Keep a Changelog.

## [Non publié]

### Corrigé
- **Mise à jour intégrée** : la clé publique minisign intégrée au shell (`plugins.updater.pubkey`) contenait la ligne de commentaire `untrusted comment: minisign public key: …` devant le payload base64. Le plugin updater base64-décode cette valeur telle quelle, ce qui provoquait `Invalid symbol 32, offset 9` au moment de vérifier la signature : la mise à jour était proposée puis refusée au clic sur « Télécharger et installer », sans toucher à l’installation en cours. La clé est désormais fournie en base64 brut (sans commentaire), et le workflow de release conserve uniquement la ligne de signature base64 dans `latest.json`, en validant son format avant publication.

### Modifié
- **Popup de mise à jour refondu** (`src/components/UpdateDialog.tsx`) : la boîte de dialogue suit désormais un trace d’étapes numérotées visible en toutes phases — **Téléchargement**, **Vérification de la signature**, **Installation**, **Terminé** — avec coche pour les étapes déjà réalisées, point actif (en cours) pour l’étape courante et en attente pour le reste, afin de savoir exactement à quelle étape on en est. Une nouvelle phase **fait** confirme la fin avec la nouvelle version, les nouveautés (notes de version) restent bien visibles dans l’état « disponible », et le téléchargement est traité en premier avec les octets réellement reçus.
- **Logos de section des Paramètres** (`src/styles.css`) : les icônes des rubriques, présentes dans le titre et les carteaux des sections, bénéficient d’un espacement accru par rapport au texte et d’un alignement sur la ligne du titre, pour ne plus être collées aux textes ou aux bulles.
- **En-tête des Paramètres** (`src/components/SettingsModal.tsx`, `src/styles.css`) : le logo de section n’est plus dupliqué dans chaque carte de section — il reste unique dans l’en-tête, à côté du titre. Les actions (« Tout afficher », « Fermer les paramètres ») sont désormais intégrées sur la même ligne que le titre, en alignement épuré, au lieu d’être décrochées en dessous.

### Amélioré
- **Popup de mise à jour — animations et notes de version** (`src/components/UpdateDialog.tsx`, `src/styles.css`) : le popup s’anime — entrée escaldée des étapes, **coche animée** (cercle qui se trace puis trait qui se dessine) pour chaque étape qui passe à « Fait » et pour l’état « Mise à jour terminée », pop de fin et lueur sur la barre de progression globale. Les notes de version (« À découvrir dans cette version ») sont désormais rendues en **Markdown GFM** (titres, listes, accents, liens) via `react-markdown`, et la barre de progression reste globale sur l’ensemble du flux.
- **Conformité i18n et versionning du popup** (`src/components/UpdateDialog.tsx`, `src/components/UpdateDialog.i18n.test.tsx`, `src/i18n/fr.json`, `src/i18n/en.json`) : toutes les chaînes du popup passent désormais par le catalogue `src/lib/i18n.ts` (`tLang`) au lieu du texte en dur, conformément aux standards de code du projet. Un test de conformité vérifie **en permanence** que chaque clé existe et est traduite en français **et** en anglais, que les deux langues sont couvertes (pas de texte en dur), et que les numéros de version affichés respectent le **SemVer** `vX.Y.Z`.

## [1.3.0] — 2026-12-02

### Ajouté
- **Lecteur PDF complet** (`src/components/PdfViewer.tsx`) : défilement continu virtualisé et vue double page côte à côte, surlignage visuel des correspondances de recherche sur chaque page avec compteur et navigation, couche de texte sélectionnable, modes de lecture clair/sépia/sombre, déverrouillage par mot de passe, propriétés détaillées et export d’une copie pivotée sans toucher à l’original.
- **Détecteur universel de contenus cachés et d’instructions suspectes** (`src/lib/docSecurity/`, `src/components/SecurityReportDialog.tsx`, `src/components/NotificationTray.tsx`) : inspection statique locale multi-format (PDF, DOCX/PPTX/ODT/ODP/EPUB/XLSX/RTF, Markdown, HTML/SVG, CSV/texte/code, métadonnées d’images), détection des caractères Unicode invisibles et contrôles bidirectionnels, repérage heuristique bilingue (FR/EN) des instructions d’injection destinées à une IA avec qualification explicite du niveau de preuve, analyse automatique non bloquante et annulable à l’ouverture, opération dédiée dans l’Atelier (`security.analyze`, `pdf.accessibility`) et export du rapport en `.md`, `.txt`, `.html` et `.pdf`.
- **Explorateur de fichiers local intégré** (`src/components/FileExplorerScreen.tsx`, `src/lib/fileExplorer.ts`, commandes Tauri confinées dans `src-tauri/src/main.rs`) : ouverture de dossiers locaux, fil d’Ariane, favoris/épingles, vues liste et grille, aperçu latéral, opérations confirmées et actions groupées vers l’Atelier et l’inspection de sécurité.
- **Éditeur, Markdown, convertisseur rapide et comparateur multi-format** : barre de mise en forme Markdown (`src/components/MarkdownToolbar.tsx`), sommaire latéral repliable et bouton de copie sur les blocs de code (`src/components/MarkdownViewer.tsx`), inspection des caractères invisibles et historique local de versions (`src/lib/versionHistory.ts`), navigation multi-pages TIFF (`src/components/ImageViewer.tsx`), convertisseur local rapide (`src/components/QuickConverterDialog.tsx`) et comparateur étendu aux vues unifiées, PDF, images et empreintes binaires SHA-256 (`src/components/TextDiffDialog.tsx`).
- **Paramètres restructurés en 12 rubriques** (`src/components/SettingsModal.tsx`) : recherche instantanée dans les réglages, thème système automatique, densité d’interface, préférences PDF/éditeur/images/sécurité/notifications, sauvegarde automatique opt-in et personnalisation des raccourcis avec détection de conflits.

### Modifié
- **Paramètres en page plein écran** : la popup de réglages est remplacée par une vraie page de l’espace de travail ; la barre latérale se transforme en menu de rubriques à la Chrome, la recherche de réglage est collée en haut, la carte du thème est élevée avec pastille d’aperçu interactive et la lecture des sections est réglable.
- **Rapport d’inspection épuré** : les constats sont repliés par défaut en tableau compact, les actions du dossier (explorer, ouvrir, copier le résumé) passent en icônes, la mise en garde se limite à un texte discret — et un bouton « Tout révéler » déplie tous les constats, active l’inspection des caractères invisibles dans l’éditeur avec surlignage des marqueurs ; l’état reste visible dans les Paramètres.
- **Notifications** : toasts avec bouton « Annuler » pour les analyses, ouvertures de fichiers, comparaisons et sauvegardes ; aucune notification pour l’ouverture d’un fichier ou le changement de page.
- **Accueil** : le bouton de démonstration « Tester fichiers piégés » a été retiré — les exemples restent dans `examples/` et dans le moteur d’inspection — ; l’écran d’accueil propose « Ouvrir un dossier » (`Ctrl+Maj+E`) et rappelle le glisser-déposer.
- **Design System** : environ 1 800 lignes de styles pour les notifications, le rapport, le convertisseur, l’explorateur, les viewers PDF/images/comparaison et les barres de recherche, en thème clair comme en thème sombre.
- **Documentation** : gouvernance adaptée au modèle de dépôt LouxosCorporation (`docs/instructions/`, `docs/development/`, `docs/qa/`, `docs/reference/`, `docs/releases/`, `docs/github/`), index et README mis à jour, modèle de pull request complété par le suivi LouxosLab.

## [1.2.2] — 2026-10-20

### Corrigé
- **Bouton de mise à jour** : le libellé « Vérifier les mises à jour » reste entièrement contenu dans le bouton et la ligne s’adapte aux fenêtres étroites.

### Amélioré
- **Site public Noto** : typographie et contraste renforcés, présentation plus soignée, données structurées pour les moteurs de recherche, plan du site et prise en charge de la configuration GitHub Pages actuelle sans toucher à l’entrée Vite de l’application.
- **Accessibilité du site** : le contenu reste visible si JavaScript ou les animations d’apparition sont indisponibles ; le respect de `prefers-reduced-motion` est conservé.

## [1.2.1] — 2026-10-20

### Corrigé
- **Connexion de l’updater sous Windows** : recours au magasin de certificats et au proxy système de Windows, sans désactiver la validation TLS ni la vérification de signature Tauri.
- **Diagnostic de recherche** : affichage du motif technique renvoyé par Tauri, avec suppression des paramètres temporaires des URL ; délai de contrôle porté de 15 à 30 secondes.

## [1.2.0] — 2026-10-19

### Ajouté
- **Mises à jour intégrées Tauri** : contrôle discret des releases stables au démarrage, annonce soignée avec notes de version et installation uniquement après confirmation.
- **Progression honnête** : pourcentage fondé sur les octets réellement reçus lorsque la taille totale est connue, compteur d’octets lorsqu’elle ne l’est pas ; l’installeur NSIS affiche ensuite sa propre progression réelle.
- **Vérification cryptographique** : la signature Tauri est contrôlée avant l’installation ; un artefact absent ou invalide est refusé, sans renvoi vers une installation manuelle qui contournerait ce contrôle.
- **Publication signée** : le workflow vérifie l’alignement du tag et des versions, garde la clé privée dans les secrets d’Actions, re-signe l’installeur final après l’éventuelle signature Authenticode et publie `latest.json`, la signature et les sommes SHA-256.

### Migration
- La 1.1.0, publiée avant l’updater, nécessite une installation manuelle de la 1.2.0. Les versions intégrant l’updater pourront ensuite être mises à jour depuis Noto.

## [1.1.0] — 2026-10-18

### Ajouté
- **Recherche indexée locale à la demande** : choix explicite d’un dossier, index conservé localement dans IndexedDB, recherche par nom et contenu, limites de parcours et effacement manuel. L’index ne stocke pas le corps complet ; pour le moment, les 16 000 premiers caractères de chaque fichier sont recherchés.
- **Langue anglaise (couverture initiale)** : sélection français/anglais persistante ; accueil, navigation, récents et paramètres sont traduits. Les menus, lecteurs et l’atelier restent à traduire.
- **Vérification manuelle des versions** : Paramètres compare la version à la dernière release stable ; l’installation reste explicite via GitHub, aucun téléchargement en arrière-plan.
- **Site produit GitHub Pages** : présentation responsive, liens de téléchargement mis à jour depuis les métadonnées publiques de Releases, documentation, FAQ et visuels clairement identifiés.

### Sécurité et publication
- Guide de configuration Authenticode et guide des prérequis d’un futur updater Tauri signé. La signature Windows reste conditionnée à un certificat et les mises à jour automatiques ne sont pas encore activées.

## [1.0.1] — 2026-10-18

Mise à jour de correction : retrait du badge **BÊTA** de la barre latérale (1.0 stable) et ajout d’une section **Remerciements** dans les paramètres — présentation de **Louis — Louxos** / Louxos Corporation avec liens vers [louxos-corporation.netlify.app](https://louxos-corporation.netlify.app) et [l’équipe](https://louxos-corporation.netlify.app/#equipe). Aucun changement de fonctionnalité, de dépendance ou de format.


## [1.0.0] — 2026-10-16

**Première version stable.** Aucun changement de code depuis la 0.2.1 : la 1.0.0 marque l’engagement de stabilité — ce qui fonctionne dans cette version continuera de fonctionner, les corrections arrivent en 1.0.x sans rien casser, et seuls des changements incompatibles donneraient une version majeure supérieure.

Contenu depuis la 0.2.0 publiée : impression réelle par la boîte de dialogue du système, informations et mesures sur tout fichier ouvert, renommage du nom **et** de l’extension, aperçu de la destination d’un lien au survol et renvois vers une section du Markdown, test relisant la documentation du dépôt.

## [0.2.1] — 2026-10-16

Impression réelle, mesures sur tout fichier, renommage avec l’extension, liens cliquables, documentation vérifiée : une version d’essai avant la 1.0.0.

### Ajouté
- **Aperçu du lien survolé** : l’adresse du lien apparaît en bas à gauche de la fenêtre pendant le survol, comme dans un navigateur — adresse complète pour un site, adresse écrite pour un fichier local, section visée pour un renvoi interne. La nature du lien est nommée et l’infobulle porte l’adresse complète. Un écouteur unique couvre tous les lecteurs : Markdown aujourd’hui, tout futur lecteur de texte enrichi ensuite.
- **Liens vers une section du Markdown** : chaque titre reçoit un identifiant unique selon la règle de GitHub (accents conservés, ponctuation retirée, doublons suffixés `-1`, `-2`), et cliquer sur un renvoi interne amène réellement au titre — défilement dans le lecteur, focus sur le titre, repère visuel temporaire, sans rechargement. L’écriture reste indulgente (casse, accents, espaces) et un renvoi vers une section inexistante est **annoncé** dans l’aperçu du survol au lieu de passer inaperçu.
- **Impression réelle** : bouton **Imprimer** dans la barre d’outils, dans la barre d’état d’un fichier ouvert, dans le menu **Fichier… → Imprimer…**, dans la palette de commandes et par `Ctrl+P`. Noto imprime ce qu’il affiche : le texte, le code (avec numéros de ligne en option) et les tableaux sont mis en page par Noto ; le **rendu Markdown**, l’**aperçu HTML** et l’**image affichée** sont copiés tels quels ; les **PDF** et les images sont rendus en pages, avec le choix de l’étendue (page affichée ou document) et de la résolution (96, 150 ou 300 ppp). L’impression passe par la boîte de dialogue du système : Noto ne simule aucun aperçu.
- **Informations sur le fichier** (`Ctrl+I` / bouton **Informations**) : mesures réelles du fichier affiché, sans envoi en ligne — nom, type, extension, taille, emplacement, date, encodage, part chargée, puis selon le format : caractères, caractères hors espaces, mots, lignes, paragraphes, ligne la plus longue, fins de ligne ; lignes, colonnes, cellules et séparateur d’un tableau ; pages, dimensions de page, orientation et métadonnées d’un PDF ; dimensions, nombre de pixels et format d’une image (lues dans l’en-tête) ; diapositives d’une présentation ; parties et mots d’un document ou d’un livre. Chaque groupe explique ce qu’il ne mesure pas, et une mesure impossible est annoncée comme telle au lieu d’être inventée.
- **Barre d’état enrichie** : le nombre de pages, la page affichée, les dimensions, les caractères ou les lignes du fichier ouvert apparaissent en permanence, lus auprès du lecteur concerné (le lecteur PDF, par exemple, rapporte lui-même ses pages).
- **Renommage avec l’extension** : le dialogue de renommage sépare le nom et l’extension, tous deux modifiables. Les noms impossibles sous Windows (caractères interdits, noms réservés, point final, longueur) sont refusés avant l’écriture, avec l’explication, et un changement d’extension qui modifie le lecteur utilisé est annoncé avant d’appliquer.
- **Mode immersion à l’ouverture depuis Windows** : un fichier transmis par l’Explorateur — double-clic sur un format associé à Noto, ou **Ouvrir avec** — s’affiche seul, sans barre latérale, menus ni onglets. Le réglage **Ouvrir en mode immersion depuis Windows** (activé par défaut, dans *Paramètres → Windows & associations*) rétablit le comportement classique ; les fichiers choisis depuis Noto ne changent rien à l’affichage.
- **Icônes par type de fichier dans l’Explorateur** : Markdown, texte, comparaison, configuration, LaTeX, code, web, scripts, JSON, XML, YAML, CSV, TSV, PDF, images, Word/ODT/RTF, PowerPoint/ODP et EPUB ont chacun leur icône, au lieu de l’icône unique de Noto. Les 21 icônes (7 tailles chacune, de 16 à 256 px) sont générées sans dépendance ni ressource tierce (`src-tauri/icons/filetypes/generate_filetype_icons.py`) et posées dans le registre par l’installeur NSIS après la création des associations ; les extensions qui changent de classe sont reprises une par une afin que la désinstallation rende bien l’application d’origine. Détails et limites : [`docs/icons-fichiers.md`](docs/icons-fichiers.md).
- **Coloration syntaxique dans l’éditeur** : le texte est coloré pendant la frappe, dans la même palette que la lecture, avec les 21 familles supplémentaires de `highlight.js` (Rust, Go, Scala, Lua, Elixir, Erlang, Haskell, Elm, Clojure, F#, Protobuf, GraphQL, Less, LaTeX, AsciiDoc, diff…) et deux grammaires écrites ici pour ce que `highlight.js` ne fournit pas (JSON avec commentaires et JSON5 ; HCL/Terraform), plus Solidity et Pkl. La coloration renonce d’elle-même au-delà de 200 000 caractères ou 20 000 lignes, sans jamais retarder la frappe.
- **Plein écran de la fenêtre** : `F11`, bouton en haut à droite, menu **Affichage** et palette de commandes. Dans l’application de bureau, c’est la fenêtre Tauri qui bascule ; dans un navigateur, l’API plein écran du document. L’état affiché est relu du système, et aucune commande n’apparaît là où le plein écran n’existe pas.
- **Mode immersion** (`Ctrl+Maj+F`) : la barre latérale, les menus et les onglets s’effacent au profit du document, avec une sortie visible et `Échap`.
- **Réduction progressive de la barre supérieure** : les libellés laissent la place aux icônes (infobulles et libellés accessibles conservés), puis les menus se regroupent dans un bouton **Tous les menus** où aucune commande n’est perdue.
- **Garde-fou de la documentation** : un test relit les documents Markdown du dépôt — liens relatifs, ancres, chemins cités, index de `docs/`, cohérence avec la configuration réelle de l’installeur. Un renommage ou un lien mort fait échouer `npm run check` au lieu de passer inaperçu.
- Analyse statique **ESLint** (`npm run lint`, `npm run verify`) et rapport de **couverture** (`npm run coverage`), exécutés par la nouvelle vérification continue **Checks**.
- Workflow **Security** : analyse CodeQL et contrôle des avis de vulnérabilité des dépendances.
- Ossature de dépôt : `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, modèles d’issue et de pull request, `CODEOWNERS`, `dependabot.yml` (npm, Cargo, GitHub Actions), `.editorconfig`, `.gitattributes`, `.nvmrc`, et documentation des tests.

### Corrigé
- **Icônes superposées dans la barre du haut** : la zone des menus pouvait être comprimée sous sa largeur naturelle, et son contenu débordait par-dessus les actions — surtout en édition, avec le sélecteur de mode et toute la barre d’outils. Les zones fixes conservent désormais leur largeur (plus aucun chevauchement possible), et l’adaptation repose sur une mesure réelle de la mise en page, avec un retour en arrière prudent qui évite tout clignotement.
- Dépendances de hooks signalées par ESLint (`closeWelcome` mémoïsé, lignes de comparaison mémoïsées).
- Délai des tests rendu explicite : le délai par défaut de 5 s était trop court sur un exécuteur Windows pour le test de division d’un PDF page par page, qui construit et relit de vrais documents. Porté à 20 s, puis à 60 s après un second échec réel de l’exécuteur Windows sur ce même test.
- **Lien relatif mort** dans `src-tauri/windows/installer/README.md` (un niveau de dossier manquant vers `docs/icons-fichiers.md`), et une phrase fautive dans `docs/atelier.md`.

### Modifié
- **Documentation triée et alignée sur la réalité** : `docs/README.md` devient un index complet (chaque document de `docs/` y figure, avec les fichiers de la racine et leur rôle) ; le cahier des charges d’origine, laissé à la racine sous le nom `prompt`, devient `docs/cahier-des-charges.md` avec une note rappelant qu’il décrit la demande, pas l’état livré ; le raccourci racine `INSTALLATION.md` passe en français ; l’inventaire du passage au NSIS est daté et distingue ses chiffres de l’époque des compteurs actuels ; le chiffre de couverture est remis à jour ; l’exemple `examples/config.json` ne cite plus un numéro de version figé.
- **`Ctrl+P` imprime** (convention des suites documentaires) et la palette de commandes passe à **`Ctrl+Maj+P`** ; `Ctrl+I` ouvre les informations du fichier. Les libellés de la palette et la fenêtre des raccourcis suivent ce changement.
- Les **archives bureautiques** (DOCX, ODT, PPTX, ODP, EPUB) restent lues à la demande : l’impression et les mesures ne les chargent que si l’on agit sur un fichier de ce type, pour ne pas alourdir le paquet principal.
- **Palette de coloration** : les couleurs viennent désormais du thème officiel **GitHub** de `highlight.js` (clair) et de sa variante sombre, au lieu de teintes propres à Noto. La lecture et l’édition partagent exactement la même palette, posée en variables CSS.
- **Classes de fichiers affinées** : 21 classes au lieu de 14 (comparaison, configuration, LaTeX, web, scripts en ligne de commande, JSON, XML, YAML), afin que les icônes distinguent réellement les formats. Aucune extension n’est perdue et les extensions qui changent de classe voient leur sauvegarde d’association reprise à l’installation.
- `package.json` documenté : description, licence, dépôt, signaux d’anomalie, mots-clés, version de Node requise.

## [0.2.0] — 2026-10-14

Noto devient une suite documentaire locale : un atelier réunit des outils réels de traitement PDF, image, OCR, conversion et archivage, exécutés sur l’appareil, sans compte ni envoi en ligne.

### Ajouté
- **Atelier de traitement** : espace unique accessible depuis la barre latérale, le menu Affichage, la palette de commandes et le menu contextuel d’un fichier. Il n’affiche que les outils réellement capables de traiter les fichiers présents, expose les réglages (avancés masqués par défaut), la nature exacte du travail et ses limites, puis montre la progression réelle, l’état de chaque fichier, les mesures avant/après, les avertissements et un rapport exportable.
- **Registre unique de 55 opérations** (`src/lib/operations/`), réutilisé par l’atelier et par les futurs traitements par lots et workflows. Chaque opération déclare ses entrées, ses sorties, ses paramètres, ses limites et sa nature (modification native, calque, reconstruction, analyse).
- **Atelier PDF** : fusion, découpe par plages ou segments, extraction, suppression, rotation, réordonnancement, duplication, insertion, imposition 2/4/6/9 ; compression en six modes annoncés avec tailles mesurées ; filigrane, en-tête et pied de page, numérotation, signature d’image ; lecture et écriture des métadonnées ; inspection et remplissage des formulaires ; conversion vers images, texte, Markdown, Word, HTML et extraction des images ; images vers PDF ; analyse du document (pages, polices, pages numérisées) ; comparaison visuelle avec compte rendu par page.
- **Caviardage destructif vérifié** : les pages concernées sont reconstruites sans le contenu masqué, puis le texte retiré est recherché dans le fichier produit pour confirmer la suppression réelle.
- **Atelier images** : conversion, optimisation par profil, édition (rotation, retournement, recadrage, redimensionnement, luminosité/contraste/saturation, niveaux de gris, bordure, filigrane), planches-contacts, collages, découpage en tuiles, variantes, lecture et suppression des métadonnées EXIF/IPTC, comparaison perceptuelle. Les formats d’écriture sont testés avant l’annonce du résultat.
- **OCR local** : reconnaissance du texte d’images et de PDF numérisés, création de PDF interrogeable (image d’origine + couche de texte invisible), nettoyage de scan (redressement estimé par analyse des lignes, contraste, marges, débruitage, niveaux de gris), assemblage de scans en PDF.
- **Consentement explicite pour l’OCR** : ni le moteur (script de travail et cœur WebAssembly) ni les modèles de langue ne sont embarqués ou téléchargés silencieusement. L’atelier affiche langue, taille estimée, origine exacte et licence, attend un accord explicite — révocable — puis met les modèles en cache local. Un échec de chargement nomme les adresses concernées au lieu de laisser remonter une erreur réseau brute.
- **Conversion universelle** : texte/Markdown vers PDF, Word, HTML et texte brut ; CSV/TSV vers XLSX, PDF tabulaire et Markdown ; XLSX vers CSV ; DOCX, ODT, RTF, PPTX, ODP et EPUB vers PDF reconstruit ou vers texte, sans jamais exécuter de macro.
- **Archives ZIP sûres** : création avec noms uniques et compression réglable, extraction protégée contre les chemins dangereux (`..`, chemins absolus, lecteurs) et bornes de nombre d’entrées et de taille.
- **Analyse de lots** : doublons strictement identiques détectés par empreinte SHA-256 (avec espace récupérable), rapprochement prudent par nom présenté comme une simple ressemblance, filtres, tri et plan de renommage en série sans écrasement.
- **Exécution vérifiée** : progression fondée sur le travail effectué, annulation coopérative, erreurs détaillées fichier par fichier, écriture relue pour comparer la taille réellement écrite, historique local des traitements (noms, tailles, réglages — aucun contenu de document) exportable en Markdown.
- **Commande système `reveal_path`** pour ouvrir l’emplacement d’un fichier produit (Windows, macOS, Linux).
- **Test anti-dérive de version** : l’interface, le paquet npm, l’installeur Tauri et la définition Cargo doivent annoncer la même version, sinon la vérification continue échoue.

### Modifié
- **Slogan officiel** « Noto. Vos fichiers, vos outils, un seul espace. » affiché sur l’écran de démarrage et repris dans les visuels de l’installeur, sans troncature.
- **Écran de démarrage** : les messages correspondent à des étapes réellement franchies (préférences locales, préparation, interface prête), avec mise en garde honnête en cas d’attente prolongée ou de fichier d’interface manquant.
- **Installeur NSIS français** (`installMode: currentUser`, sans élévation, compression LZMA) : vérification réelle de l’installation, confirmation explicite avant désinstallation rappelant que les documents personnels sont conservés, et aucun dialogue en mode silencieux.
- Documentation alignée sur la réalité : guide de l’atelier, inventaire des fonctionnalités préservées, audit de la suppression du MSI, guide d’installation et notes de version.

### Corrigé
- « Convertir du Markdown en texte » retire désormais réellement le balisage (plus de `#` en début de titre, puces normalisées).
- L’outil d’édition d’image déclare le réglage de qualité qu’il utilisait en silence et aplatit la transparence sur un fond choisi avant tout encodage JPEG.
- La reconstruction PDF normalise les caractères non pris en charge par les polices standard et signale les remplacements.

### Supprimé
- **Génération du paquet MSI** : `bundle.targets` ne contient plus que `nsis`. La configuration WiX, les visuels WiX, leur code de génération, les tests de fumée MSI, la signature, les empreintes, les artefacts et les fichiers publiés par le workflow ont été retirés. L’installeur NSIS est l’unique canal de distribution. Détail : `docs/inventaire-et-migration.md`.

## [0.1.0] — 2026-10-13

### Ajouté
- Première version de Noto : application Tauri 2 avec interface React/Vite.
- Viewers Markdown, code/texte, HTML isolé, PDF, image et CSV.
- Édition texte simple, aperçu Markdown en direct, sauvegarde locale, recherche et raccourcis.
- Onglets, glisser-déposer, fichiers récents, thèmes et paramètres locaux.
- Configuration d’installateur Windows, associations de formats, tests et workflows GitHub Actions.
- Écran de démarrage Noto léger, cohérent avec la charte de l’application, avec indicateur de progression, prise en charge des préférences d’apparence et message après une attente prolongée.
- Workflow Windows : génération de sommes SHA-256 pour les installateurs et signature Authenticode conditionnelle lorsque le certificat des mainteneurs est configuré.
- Guide de première ouverture, rappelable depuis le menu Aide, avec raccourcis, formats, épinglage de dossiers locaux et accès aux associations Windows.
- Recherche plein texte locale à la demande dans un dossier explicitement choisi, avec emplacements épinglés, progression, annulation et plafonds de sécurité.
- Comparaison côte à côte de fichiers texte/code ouverts, avec lignes ajoutées, supprimées ou modifiées et défilement synchronisé ; comparaison en lecture seule.
- Navigation PDF enrichie : sommaire, miniatures, signets locaux, reprise à la dernière page et panneau de texte sélectionnable/copier.
- Ouverture des fichiers transmis par Windows dans la fenêtre Noto existante, et accès explicite aux paramètres Windows d’applications par défaut.
- Menus contextuels Noto dans l’espace de travail, les fichiers et les viewers : copie/recherche de sélection, classement, chemin, renommage/déplacement desktop, commandes PDF/présentation/image.
- Lecture des présentations `.pptx`/`.odp` avec navigation clavier, boutons et plein écran ; extraction locale limitée du texte et des images raster.
- Lecture seule des `.docx`, `.odt`, `.rtf` et `.epub`, avec navigation par chapitre EPUB.
- Prise en charge élargie des extensions de code/configuration, TSV, AVIF et APNG.
- PDF pilotable avec les flèches gauche/droite et PageUp/PageDown.
- Filtre et tri des lignes CSV/TSV par colonne.
- Tri de fichiers dans les groupes, ouverture de tous les fichiers d’un groupe et assignation rapide depuis le clic droit.
- Renommage/déplacement desktop avec extension préservée, confirmation anti-écrasement et synchronisation des chemins dans récents/groupes/onglets.
- Avertissement avant l’enregistrement si le fichier a été modifié en dehors de Noto.
- **Enregistrer sous** avec UTF-8, UTF-16LE ou Windows-1252, fins de ligne préservées ou choisies, extension conservée et erreurs affichées si le texte ne peut pas être encodé.
- Récupération locale des brouillons texte, désactivée par défaut, avec demande de restauration, rétention réglable (1/7/30 jours), confirmation avant désactivation/effacement et limites de taille documentées.
- Réglage de la limite des fichiers récents (4/8/12/20) et option pour masquer les chemins visibles.
- Retrait groupé de plusieurs références d’un groupe sans supprimer ni déplacer les fichiers originaux.
- Installateurs NSIS et MSI personnalisés aux couleurs Noto : licence MIT, dossier d’installation, menu Démarrer, raccourci Bureau et lancement facultatifs dans l’assistant NSIS.
- Restauration de session desktop facultative (chemins uniquement, désactivée par défaut) et export/import local des groupes/réglages sans contenu de document.
- Index documentaire centralisé dans `docs/` avec guide utilisateur et description des limites de rendu.

### Corrigé
- Éditeur : le texte visible est désormais celui du `<textarea>` natif, ce qui aligne exactement le caret et la sélection sur le clic ; insertion de tabulations et auto-indentation à Entrée.

