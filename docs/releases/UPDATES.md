# Mises à jour

Ce document accompagne les recommandations de mise à jour de LouxosCorporation ; il est adapté à Noto et à ses plateformes réelles : **Windows** (installeur officiel) et la **version navigateur**. Noto ne produit ni application Android ni application iOS.

## Générique

Utilisez les moyens fournis par le constructeur : services intégrés, gestionnaires d'application du système, téléchargements officiels ou clients signés. Ne remplacez pas les mises à jour par des fichiers trouvés sur un site non officiel ou par un paquet modifié. Vérifiez la source, la version, l'intégrité et le mainteneur avant l'installation. Sauvegardez les données importantes et suivez les instructions de retour de service du constructeur. Lisez les notes de version et confirmez les prérequis. Pour un service critique, testez la mise à jour dans un environnement non critique.

## Noto

- **Installeur Windows officiel** : publiez uniquement via les téléchargements ou procédures officielles du projet. La mise à jour intégrée de l'application Tauri est activée et signée : la signature doit être vérifiée avant l'installation. Les détails de la chaîne de publication (somme SHA-256, `latest.json`, Authenticode) sont dans [`../release-signing.md`](../release-signing.md) et [`../installation.md`](../installation.md).
- **Somme SHA-256** : l'installeur publié est accompagné d'une somme SHA-256 ; l'application fournit aussi l'affichage de l'empreinte attendue (`docs/update-check.md` décrit l'écran et les journaux).
- **Windows et limitations locales** : vérifier les règles de l'antivirus, les droits requis pour l'installation, la présence de place sur le disque et le service d'installation Windows ; ne pas désactiver la sécurité pour contourner un problème de mise à jour.
- **Version navigateur** : servie depuis GitHub Pages — aucune mise à jour client à installer ; une actualisation de la page suffit. Aucun installeur, aucun service d'auto-mise à jour.
- **Mises à jour de dépendances** : examinées par la revue, listées dans les PR de dépendances ; la confidentialité et l'application des règles s'appliquent aux journaux et rapports des outils concernés (voir [`../development/CODING_STANDARDS.md`](../development/CODING_STANDARDS.md)).
