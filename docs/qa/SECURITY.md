# Sécurité

Politique de sécurité de Noto, adaptée du modèle de gouvernance LouxosCorporation. Le détail de la protection des données et des mesures techniques se trouve dans [`../security.md`](../security.md) ; le canal de signalement effectif est celui de la [`SECURITY.md`](../../SECURITY.md) de la racine.

## Objectif et périmètre

Protéger les utilisateurs, les documents traités localement et les comptes de mainteneurs. Sont couverts : vulnérabilités du code, contournement de contrôle d'accès, fuite de données, mauvaise validation des contenus d'entrée, et dépendances dangereuses. Sont hors périmètre : le contenu créé par l'utilisateur (texte, images, documents importés) lorsqu'il reste local et n'exploite pas une faille de l'application.

## Versions

- La dernière version stable publiée reçoit les correctifs de sécurité.
- Les versions antérieures ne reçoivent pas automatiquement de correctifs, sauf décision explicite des responsables ; l'état daté des versions est dans [`SECURITY.md`](../../SECURITY.md).
- Les corrections non publiées restent confidentielles jusqu'à la publication coordonnée.

## Signaler une vulnérabilité

1. **Canal GitHub privé** : utiliser le « Report a vulnerability » de l'onglet Sécurité du dépôt (`github.com/Louxos/Noto/security`) — c'est le canal en place sur ce dépôt.
2. Décrire le risque, les versions concernées, les conditions nécessaires, la preuve ou les étapes de reproduction, les contenus d'éventuelles vulnérabilités connues et les solutions proposées.
3. Ne pas publier un défaut tant qu'il n'est pas corrigé, ne pas tester sur des données réelles et ne pas inclure de contenu utilisateur sensible.
4. Les mainteneurs confirment la réception sous quelques jours, évaluent la gravité et l'impact, coordonnent la correction et la publication, puis proposent un remerciement ou une contribution selon le cas.

Le formulaire GitHub privé ne remplace pas LouxosLab : les corrections liées à une vulnérabilité y sont suivies séparément, avec un accès restreint aux personnes directement concernées. Les issues publiques ne sont pas un canal de sécurité.

## Règles pour les contributions

- Préférer l'isolation des composants à la confiance.
- Traiter tout contenu de fichier comme non fiable (voir [`../development/CODING_STANDARDS.md`](../development/CODING_STANDARDS.md)).
- Examiner la provenance et la maintenance des dépendances ; les mises à jour automatisées sont listées et examinées avant fusion.
- Ne pas inscrire de secret, clé, jeton, phrase secrète ou donnée personnelle dans le code, les tests, l'historique Git ou les journaux.
- Vérifier que les contrôles d'accès, validations de données et protections de confidentialité ne sont pas affaiblis.

## Journal et contact

Aucun défaut n'est publié avant une correction disponible, sauf décision contraire des responsables. Les coordonnées de contact sont celles du profil GitHub des mainteneurs. Les mises à jour de dépendances et les délais de correction s'inscrivent dans la procédure de [`../releases/UPDATES.md`](../releases/UPDATES.md).
