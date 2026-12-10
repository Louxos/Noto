<p align="center"><img src="assets/noto-logo.svg" alt="Noto" width="210" /></p>

<p align="center"><strong>Ouvrez. Consultez. Modifiez, si besoin.</strong></p>

<p align="center">
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%20%2B-7772d8?logo=windows&logoColor=white" />
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white" />
  <img alt="Licence MIT" src="https://img.shields.io/badge/Licence-MIT-6b9c85" />
</p>

<p align="center">
  <a href="https://github.com/Louxos/Noto/actions/workflows/ci.yml"><img alt="Vérifications" src="https://github.com/Louxos/Noto/actions/workflows/ci.yml/badge.svg" /></a>
  <a href="https://github.com/Louxos/Noto/actions/workflows/security.yml"><img alt="Sécurité" src="https://github.com/Louxos/Noto/actions/workflows/security.yml/badge.svg" /></a>
  <a href="https://github.com/Louxos/Noto/actions/workflows/release.yml"><img alt="Installeurs Windows" src="https://github.com/Louxos/Noto/actions/workflows/release.yml/badge.svg" /></a>
</p>

**Noto** est une suite documentaire locale pour Windows qui réunit lecture, édition, impression et traitement des fichiers courants. Développé avec React, TypeScript et Tauri 2, Noto fonctionne sans compte ni cloud : vos documents restent sur votre appareil. Gratuit et open source, sous licence MIT. Découvrez le [site officiel de Noto](https://louxos.github.io/Noto/).

> **Installation Windows — état vérifié le 20 octobre 2026 :** la version stable **1.2.2** est publiée sur la page [Releases](https://github.com/Louxos/Noto/releases/latest), avec l’installeur NSIS `Noto_1.2.2_x64-setup.exe`, sa signature Tauri, `latest.json` et `SHA256SUMS.txt`. Elle corrige le débordement du bouton de vérification des mises à jour et accompagne la refonte du site public ; la 1.2.1 avait amélioré la connexion Windows via le magasin de certificats et le proxy système, sans assouplir la validation cryptographique. Si la recherche échoue encore dans Noto 1.2.0, installez la 1.2.2 manuellement depuis la page officielle ; vos préférences et données locales sont conservées. Les versions antérieures à 1.2.0, dont la 1.1.0, doivent être remplacées manuellement une première fois, car elles ne contenaient pas l’updater. L’installeur s’exécute sans droits administrateur et ne supprime jamais vos données locales, sauf si vous cochez explicitement la case dédiée à la désinstallation. L’artefact `noto-windows-installers` du workflow [Windows installers](https://github.com/Louxos/Noto/actions/workflows/release.yml) reste une archive temporaire de test (30 jours), pas une release. Authenticode n’est pas revendiqué sans vérification du certificat. Consultez le [guide d’installation](docs/installation.md).

## Fonctionnalités

- **Mise à jour intégrée (depuis 1.2.0, fiabilisée en 1.2.1 et affinée en 1.2.2) :** vérification stable au démarrage, annonce non intrusive, téléchargement après accord, progression fondée sur les octets reçus et signature Tauri vérifiée avant l’installation. Sous Windows, le client respecte le magasin de certificats et le proxy système ; le bouton de contrôle reste lisible à faible largeur ; la version navigateur ne prétend pas installer l’application.
- **Lecteur PDF avancé (inspiré de Chrome)** : défilement vertical continu virtualisé ou page unique, vue une page ou double page côte à côte, zoom fluide (`+`/`-`, paliers, ajustement largeur/page, `Ctrl+molette`), rotation d’affichage et export d’une copie pivotée, couche de texte sélectionnable, recherche incrémentale avec surlignage sur les pages et compteur d’occurrences, volet latéral (miniatures, sommaire, repères, annotations), modes de lecture clair/sépia/sombre, déverrouillage des PDF protégés par mot de passe, propriétés du document, impression et envoi direct vers l’Atelier.
- **Détection universelle des contenus cachés et instructions suspectes** (`Ctrl+Maj+Y`) : inspection locale en lecture seule exécutée automatiquement et sans blocage à l’ouverture (désactivable dans les Paramètres), avec indicateur discret en bas à droite lorsqu’un signalement notable est relevé. Couvre les PDF (texte invisible/transparent, blanc sur fond clair, taille microscopique, texte hors page, couches masquées, annotations, champs cachés, métadonnées), DOCX/PPTX/ODT/ODP/EPUB/XLSX/RTF (texte masqué `w:vanish`, notes de présentation, commentaires/révisions, feuilles masquées), HTML/SVG/Markdown/CSV/texte/code (blocs masqués CSS, commentaires, caractères Unicode invisibles, contrôles bidirectionnels, formules actives) et images (segments texte PNG/JPEG, EXIF/XMP, OCR local uniquement en mode approfondi après consentement), ainsi que le repérage heuristique prudent d’instructions destinées à une IA (FR/EN) et l’export du rapport (`.md`, `.txt`, `.html`, `.pdf`).
- **Explorateur de fichiers local intégré** (`Ctrl+Maj+E`) : navigation par dossiers choisis par l’utilisateur (bureau Tauri confiné aux racines autorisées, ou mode navigateur avec sélecteur de dossier), fil d’Ariane, dossiers récents et épinglés, vues liste et grille, tri/filtrage, panneau d’aperçu et d’actions rapides, opérations confirmées et envoi groupé vers l’Atelier ou l’inspection de sécurité.
- **Édition, Markdown, convertisseur rapide et comparaison étendue** : barre d’outils Markdown, sommaire repliable et copie des blocs de code en un clic, barre d’état de l’éditeur avec inspection des caractères invisibles, historique local de versions borné et sauvegarde automatique strictement opt-in, convertisseur rapide (`Ctrl+Maj+C`) limité aux conversions locales réelles, et comparateur (`Ctrl+Maj+D`) prenant en charge vues côte à côte/unifiée, texte extrait de PDF, comparaison visuelle d’images et empreintes SHA-256.
- **Lecture :** Markdown, texte, nombreux formats de code/configuration, HTML sandboxé, CSV/TSV, PDF, images (dont navigation multi-pages TIFF et signalement des images animées), présentations `.pptx`/`.odp`, documents `.docx`/`.odt`/`.rtf` et livres `.epub`.
- **Coloration syntaxique :** le code est coloré à la lecture **et pendant la frappe**, avec la palette GitHub de `highlight.js` (thèmes clair et sombre) et plus de trente langages, dont JSON avec commentaires (JSON5), Terraform/HCL, Solidity et Pkl. Les langages sans grammaire connue restent en texte simple, et la coloration s’efface au-delà de 200 000 caractères pour ne jamais ralentir la saisie.
- **Diaporamas :** navigation au clavier et par boutons, mode plein écran, extraction locale du texte et des images courants. Les animations, transitions et mises en page complexes ne sont pas fidèlement reproduites.
- **Bureautique et EPUB :** aperçu en lecture seule, reconstruit à partir du texte intégré ; Noto ne modifie pas le fichier source.
- **Édition :** Markdown, texte, code, HTML source et CSV ; sélection et curseur natifs, indentation, tabulation, recherche/remplacement, **Enregistrer sous** avec encodage/fins de ligne au choix et récupération locale de brouillons opt-in.
- **Liens et renvois :** l’adresse d’un lien survolé s’affiche en bas de la fenêtre, comme dans un navigateur, avec sa nature (site, fichier local, section) ; un renvoi interne mène réellement au titre visé, chaque titre portant un identifiant unique à la manière de GitHub — accents compris. Une section introuvable est annoncée.
- **Impression :** boutons **Imprimer** (barre d’outils, barre d’état, menu **Fichier**, palette de commandes, `Ctrl+P`). Noto imprime ce qu’il affiche : texte et code mis en page par Noto (numéros de ligne en option), tableau CSV, rendu Markdown, aperçu HTML assaini, image affichée, pages de PDF rendues à 96/150/300 ppp (page affichée ou document entier) et diapositives. L’impression passe par la boîte de dialogue du système : aucun aperçu simulé, aucune ressource distante chargée.
- **Informations et mesures** (`Ctrl+I`) : nombre de pages, caractères, mots, lignes, paragraphes, fins de ligne, lignes/colonnes d’un tableau, dimensions et pixels d’une image, métadonnées PDF, diapositives, parties de document — mesurés sur l’appareil, copiables en Markdown, et complétés dans la barre d’état du fichier ouvert. Une mesure impossible est expliquée, jamais inventée.
- **Navigation et organisation :** sommaire, signets, miniatures et reprise locale de page PDF ; images avec zoom/rotation ; onglets, fichiers récents et groupes locaux qui référencent les originaux.
- **Recherche locale :** recherchez ponctuellement dans un dossier ou construisez, à votre demande, un index de noms et de texte pour un dossier explicitement choisi. L’index est local, effaçable et soumis à des plafonds ; aucun parcours ne s’exécute en arrière-plan.
- **Comparaison :** diff côte à côte de deux fichiers texte/code ouverts ; les originaux ne sont jamais modifiés par la comparaison.
- **Prise en main :** écran de démarrage discret, puis guide affiché au premier lancement et accessible ensuite par Aide ; association de fichiers Windows gérée par l’utilisateur dans les paramètres du système.
- **Renommage complet :** nom **et extension** modifiables depuis le dialogue de renommage, avec refus expliqué des noms impossibles sous Windows et avertissement lorsque l’extension change le lecteur utilisé.
- **Clic droit :** menu contextuel Noto dans l’espace de travail, les fichiers, les textes et les viewers ; actions de copie/recherche, classement, renommage ou déplacement (application de bureau), navigation et zoom selon le contenu.
- **Personnalisation :** thèmes, couleur d’accent, tailles de texte, numéros de lignes, retour à la ligne et commandes réorganisables.
- **Installateur Windows :** un seul installeur NSIS aux couleurs Noto (installation par utilisateur, sans élévation), en français, dont l’écran d’accueil reprend le logo, le nom et le slogan « Noto. Vos fichiers, vos outils, un seul espace. ». Le parcours propose la licence MIT, le dossier d’installation, le menu Démarrer, puis la création éventuelle d’un raccourci Bureau et le lancement de Noto. La désinstallation ne supprime aucun document personnel sans un choix explicite. Noto peut recevoir les fichiers ouverts depuis l’Explorateur, sans remplacer silencieusement les applications par défaut.
- **Explorateur Windows :** chaque famille de formats affiche **sa propre icône** (Markdown, texte, configuration, LaTeX, code, web, scripts, JSON, XML, YAML, tableaux, PDF, images, bureautique) au lieu du logo unique de Noto. Un fichier ouvert par double-clic s’affiche en **mode immersion**, et la désinstallation restaure vos associations d’origine.

### Formats

| Famille | Formats reconnus |
| --- | --- |
| Markdown | `.md`, `.markdown`, `.mdown`, `.mkd` |
| Texte et documentation | `.txt`, `.text`, `.log`, `.diff`, `.patch`, `.tex`, `.rst`, `.adoc`, `.asciidoc`, licences et fichiers sans extension connus |
| Code et configuration | JavaScript/TypeScript, JSX, HTML/CSS, JSON, XML, YAML, TOML, Python, Java, C/C++, C#, PHP, SQL, shell/PowerShell, Rust, Go, Ruby, Swift, Kotlin, Vue, Svelte, Astro, R, Lua, Scala, Dart, Haskell, Elixir, Erlang, GraphQL, protobuf, Terraform, Docker/Make/CMake et formats apparentés |
| Tableaux | `.csv`, `.tsv` |
| PDF | `.pdf` |
| Images | PNG/APNG, JPEG, GIF, WebP, BMP, SVG, ICO, TIFF, AVIF |
| Présentations | `.pptx`, `.odp` (texte/images extraits ; rendu simplifié) |
| Documents | `.docx`, `.odt`, `.rtf` (texte extrait en lecture seule) |
| Livres numériques | `.epub` (chapitres et navigation, texte extrait) |

Les formats Office hérités `.ppt` et `.doc` ne sont pas annoncés comme pris en charge. Pour les archives bureautiques, Noto limite la taille et le volume décompressés et n’exécute jamais les éléments incorporés.

## Développement

Prérequis : Node.js 22 et npm. Pour lancer l’interface web :

```bash
git clone https://github.com/Louxos/Noto.git
cd Noto
npm ci
npm run dev
```

Vite écoute sur `http://localhost:1420`. Pour la fenêtre native Tauri, installez les prérequis Windows dans le [guide de build](docs/build-windows.md), puis lancez `npm run tauri:dev`.

```bash
npm run verify      # analyse statique + types + tests + construction
npm run coverage    # les mêmes tests avec rapport de couverture
npm run tauri:build # installeur NSIS (à compiler sous Windows)
```

## Documentation

- [Index complet de la documentation](docs/README.md)
- [Guide utilisateur et formats](docs/user-guide.md) et [l’atelier](docs/atelier.md)
- [Icônes par type de fichier (Windows)](docs/icons-fichiers.md)
- [Installation Windows](docs/installation.md)
- [Architecture](docs/architecture.md), [politique de sécurité](SECURITY.md) et [modèle de sécurité](docs/security.md)
- [Ajouter un viewer](docs/adding-a-viewer.md), [construire sous Windows](docs/build-windows.md)
- [Contribuer](docs/contributing.md), [tests et vérifications](docs/tests.md)
- [Feuille de route](ROADMAP.md), [journal des changements](CHANGELOG.md) et [rapport d’exécution](RAPPORT.md)
- Gouvernance : [processus de contribution](docs/instructions/CONTRIBUTING.md), [pull requests](docs/instructions/PULL_REQUESTS.md), [standards de code](docs/development/CODING_STANDARDS.md), [convention de commits](docs/development/COMMIT_CONVENTION.md) et [vérifications et tests](docs/qa/TESTING.md)

## Versionnement et gestion du travail

Noto suit **SemVer** : tags `vX.Y.Z`, journal daté et procédure de publication, décrits dans le [versionnement](docs/releases/VERSIONING.md), la [procédure de publication](docs/releases/RELEASES.md) et la page [mises à jour](docs/releases/UPDATES.md). Chaque changement notable est consigné dans le [journal des changements](CHANGELOG.md) avant publication.

**GitHub** héberge et versionne le code ; **LouxosLab** gère les projets, tickets et tâches — les pull requests y sont reliées (modèle actif dans [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md)). GitHub Issues n’est pas requis pour suivre le travail.

## Contribution, sécurité et licence

Une question, une faille à signaler ou une proposition : voir [CONTRIBUTING.md](CONTRIBUTING.md), la [politique de sécurité](SECURITY.md) et le [code de conduite](CODE_OF_CONDUCT.md). Noto est distribué sous licence [MIT](LICENSE) ; le texte officiel du fichier `LICENSE` fait foi, résumé dans [docs/reference/LICENSE.md](docs/reference/LICENSE.md).

Des exemples sont disponibles dans [`examples/`](examples/).
