# Convention de commits

Écrivez des messages courts qui expliquent l'intention du changement. La forme retenue pour ce dépôt est :

`type(portée): résumé à l'impératif`

Exemples :

- `feat(pdf): ajouter la recherche surlignée sur les pages`
- `fix(explorer): corriger le fil d'Ariane après déplacement`
- `docs: préciser la procédure de publication`
- `refactor(securite): simplifier la qualification des constats`
- `test(notifications): couvrir l'annulation d'une analyse`
- `chore(release): préparer la version 1.3.0`

Types courants : `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `build`, `ci`. Les portées utiles dans ce dépôt : `pdf`, `explorer`, `securite`, `atelier`, `settings`, `ui`, `notifications`, `diff`, `release`.

Utilisez `!` après la portée ou un pied de message `BREAKING CHANGE:` pour signaler une incompatibilité. Le type de commit aide à préparer le changelog mais ne détermine pas à lui seul le numéro SemVer : les responsables évaluent l'impact réel (règles dans [`../releases/VERSIONING.md`](../releases/VERSIONING.md)). Évitez les messages vagues comme `fix`, `update` ou `changes`.
