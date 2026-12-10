# Versionnement

Les versions utilisent **SemVer** pour communiquer les changements de manière prévisible. Ce document suit le modèle LouxosCorporation et s'applique à Noto.

## Règles de version

- Une **version majeure** peut inclure des changements incompatibles et des fonctionnalités majeures.
- Une **version mineure** peut ajouter des fonctionnalités compatibles.
- Une **version correctif** peut livrer des corrections compatibles.
- Si le numéro majeur est `0.x`, considérez encore que le produit peut évoluer de façon incompatible, sauf décision contraire documentée.
- Le numéro de version et les changements doivent être évalués ensemble : le type de commit ne détermine pas automatiquement la version. Les changements visibles, incompatibles, de migration ou de sécurité sont examinés dans [`../../CHANGELOG.md`](../../CHANGELOG.md) avant de décider.

Ce dépôt adopte SemVer à partir de `v1.0.0`. Dans Noto, l'étape mineure `1.2.2 → 1.3.0` porte les grandes évolutions fonctionnelles ; l'alignement des fichiers de version est contrôlé automatiquement lors de la publication.

## Déclaration des versions

Noto déclare sa version à trois endroits qui doivent rester alignés :

- `package.json` (identité npm et pages),
- `src-tauri/tauri.conf.json` (identité de l'application Tauri),
- `src-tauri/Cargo.toml` (crate Rust).

Le workflow de publication refuse un tag dont la version ne correspond pas au tag poussé.

## Tags Git

Utilisez un tag poussé dont le nom commence par `v`, suivi du numéro SemVer sans texte après le numéro : `v1.3.0`, `v2.0.0`. Évitez `release-1.3.0`, `1.3.0-final` et les suffixes libres. Les tags conservent le numéro et l'ordre des versions ; le commit de publication et le message du tag sont réutilisés dans les notes de version.

## Numéro de version

1. Examiner les changements depuis la dernière version et leur impact réel.
2. Choisir la version majeure, mineure ou correctif selon la nature du changement.
3. Vérifier que `CHANGELOG.md` distingue les changements notables.
4. Préparer `package.json`, `src-tauri/tauri.conf.json` et `src-tauri/Cargo.toml`.
5. Relire les changements, incompatibilités et limites avec les responsables avant publication.

## Avant de créer le tag ou la Release

- Ne créez pas un tag ou une Release avant que le contenu correspondant soit finalisé et vérifié.
- Construire les artefacts selon une procédure reprodable (voir [`RELEASES.md`](RELEASES.md)).
- Réduire les changements non publiés ; reporter un élément qui n'est pas prêt.
- Préparer le message du tag et vérifier la date du changelog.

## Après le tag

Publier la GitHub Release demandée, mettre à jour les instructions de déploiement et notifier les responsables si nécessaire. Les étapes opérationnelles détaillées sont dans [`RELEASES.md`](RELEASES.md).
