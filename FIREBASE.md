# Règles de sécurité Firebase

Les règles Firestore de Posologik sont versionnées dans `firestore.rules`.
Le contrôle « éditeur » fait dans `index.html` (`window.PK_EDITORS`) ne sert qu'à afficher
l'interface d'édition : c'est **Firestore qui refuse** les écritures non autorisées.

| Collection | Lecture | Écriture |
|---|---|---|
| `edits/{id}` | tout le monde | éditeurs uniquement (email vérifié de la liste) |
| `errata/{uid}` | l'auteur + éditeurs + robot | l'auteur seulement, 200 signalements max |
| `avis/{uid}` | l'auteur + éditeurs + robot | l'auteur seulement, 50 avis max |
| `data/users/{uid}/progress` | le membre seulement | le membre seulement |
| `pseudos/{clé}` | membres connectés, un pseudo à la fois (pas de liste) | réservé par son propriétaire, impossible à voler |
| `classement/{uid}` | tout le monde à partir du 21/12/2026 6h00 (top 10 max par requête) | le joueur seulement : 6 points max par jour, jour en cours, pseudo vérifié |
| tout le reste | fermé | fermé |

**Ajouter un éditeur** : ajouter son email dans `isEditor()` de `firestore.rules`
**et** dans `window.PK_EDITORS` de `index.html`, puis redéployer les règles.

## Compte robot (récapitulatif des signalements)

`robot-errata@posologik.fr` peut **lire** `errata` et `avis`, rien d'autre (aucune écriture).
Il sert à la tâche planifiée du mercredi (`scripts/errata-recap.mjs`).
1. Console Firebase > Authentication > Utilisateurs > **Ajouter un utilisateur** : cette adresse et un mot de passe long.
2. Mettre ce mot de passe dans la variable `PK_ROBOT_PASSWORD` de l'environnement cloud Claude.
Ne pas supprimer ce compte sans retirer aussi `isErrataReader()` des règles.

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
Pour le classement (33 cas : plafond de 6 points par jour, usurpation de pseudo, dates, calcul des périodes) :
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
ou d'utiliser le pseudo d'un autre. Les règles doivent être déployées **avant** le lundi
21 décembre 2026 à 6h00.
