# Règles de sécurité Firebase

Les règles Firestore de Posologik sont versionnées dans `firestore.rules`.
Le contrôle « éditeur » fait dans `index.html` (`window.PK_EDITORS`) ne sert qu'à afficher
l'interface d'édition : c'est **Firestore qui refuse** les écritures non autorisées.

| Collection | Lecture | Écriture |
|---|---|---|
| `edits/{id}` | tout le monde | éditeurs uniquement (email vérifié de la liste) |
| `errata/{uid}` | l'auteur + éditeurs | l'auteur seulement, 200 signalements max |
| `avis/{uid}` | l'auteur + éditeurs | l'auteur seulement, 50 avis max |
| `data/users/{uid}/progress` | le membre seulement | le membre seulement |
| `pseudos/{clé}` | membres connectés, un pseudo à la fois (pas de liste) | réservé par son propriétaire, impossible à voler |
| `classement/{uid}` | tout le monde depuis le lundi 14/12/2026 0h (Paris), top 10 max par requête | le joueur seulement : 6 points max par jour, jour en cours, pseudo vérifié |
| tout le reste | fermé | fermé |

**Ajouter un éditeur** : ajouter son email dans `isEditor()` de `firestore.rules`
**et** dans `window.PK_EDITORS` de `index.html`, puis redéployer les règles.

## Déployer

Option 1, console (sans rien installer) :
1. Ouvrir https://console.firebase.google.com/project/posologik-49cea/firestore/rules
2. Remplacer tout le contenu par celui de `firestore.rules`, puis **Publier**.

Option 2, ligne de commande :
```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules   # le projet posologik-49cea est déjà dans .firebaserc
```

Les règles prennent effet en environ une minute.

## Tester avant de déployer

Nécessite Java (11+) :
```bash
npm install --no-save firebase-tools @firebase/rules-unit-testing firebase
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/firestore-rules.test.mjs firestore.rules"
```
Le script vérifie 32 cas (éditeur, membre, anonyme, vol de pseudo, etc.).
Pour le classement (plafond de 6 points par jour, usurpation de pseudo, dates, calcul des périodes) :
```bash
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/classement-rules.test.mjs firestore.rules"
```

## Classement

Chaque joueur avec un pseudo a un document `classement/{uid}` : 1 point par bonne réponse
aux 5 questions du jour, +1 pour la question bonus. Les compteurs par période
(`w<lundi>`, `m<aaaamm>`, `q<aaaat>`, `s<aaaas>`, `y<aaaa>`) permettent d'afficher le top 5
avec une simple requête triée, sans index composite à créer.
Le quiz étant corrigé dans le navigateur, les règles ne peuvent pas prouver qu'un point est
mérité : elles empêchent en revanche de dépasser 6 points par jour, de toucher aux jours passés
ou d'utiliser le pseudo d'un autre.

Le classement compte les points depuis le lundi 14 décembre 2026 (0h, Paris) : tant que ces règles
ne sont pas publiées sur Firebase, les points ne sont pas enregistrés (ou, si la base est encore
en mode test, n'importe qui peut écrire n'importe quoi). Les publier dès que possible.

## Tests automatiques

À chaque PR, GitHub lance `.github/workflows/tests.yml` :
- `tests/site-smoke.cjs` : données (`questions.json`, `flash.json`), accueil, quiz du jour,
  signalement sans compte, page À propos, aucune erreur JavaScript ;
- les tests des règles Firestore ci-dessus, sur l'émulateur.

Une PR en rouge ne doit pas être publiée. En local : `npm install --no-save playwright && node tests/site-smoke.cjs`.
