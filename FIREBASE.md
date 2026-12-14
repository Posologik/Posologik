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
