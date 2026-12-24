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
| `pseudos/{clé}` | membres connectés, un pseudo à la fois (pas de liste) | réservé par son propriétaire (email confirmé), impossible à voler, 3 à 16 caractères autorisés |
| `classement/{uid}` | tout le monde depuis le lundi 14/12/2026 0h (Paris), top 10 max par requête | le joueur seulement (email confirmé) : 6 points max par jour, jour en cours, pseudo vérifié |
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

Nécessite Java (21+ ; firebase-tools 15 demande Java 25, sinon utiliser `firebase-tools@14`) :
```bash
npm install --no-save firebase-tools @firebase/rules-unit-testing firebase
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/firestore-rules.test.mjs firestore.rules"
```
Le script vérifie 36 cas (éditeur, membre, anonyme, vol de pseudo, etc.).
Pour le classement (plafond de 6 points par jour, usurpation de pseudo, dates, calcul des périodes) :
```bash
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/classement-rules.test.mjs firestore.rules"
```

## Classement

Chaque joueur avec un pseudo a un document `classement/{uid}` : 1 point par bonne réponse
aux 5 questions du jour, +1 pour la question bonus. Les compteurs par période
(`w<lundi>`, `m<aaaamm>`, `q<aaaat>`, `s<aaaas>`, `y<aaaa>`) permettent d'afficher le top 10
avec une simple requête triée, sans index composite à créer. Les ex æquo partagent le même rang ;
ceux de la 10e place sont lus par une seconde requête (10 documents max par page).
Le quiz étant corrigé dans le navigateur, les règles ne peuvent pas prouver qu'un point est
mérité : elles empêchent en revanche de dépasser 6 points par jour, de toucher aux jours passés
ou d'utiliser le pseudo d'un autre.

Le classement compte les points depuis le lundi 14 décembre 2026 (0h, Paris) : les règles publiées
sur Firebase doivent toujours être celles de `firestore.rules`.

## Tests automatiques

À chaque PR, GitHub lance `.github/workflows/tests.yml` :
- `tests/site-smoke.cjs` : données (`questions.json`, `flash.json`), accueil, quiz du jour,
  signalement sans compte, page À propos, aucune erreur JavaScript ;
- les tests des règles Firestore ci-dessus, sur l'émulateur.

Une PR en rouge ne doit pas être publiée. En local : `npm install --no-save playwright && node tests/site-smoke.cjs`.

## Sécurité : ce qui est public, ce qui est protégé

- **La configuration Firebase de `js/firebase.js` (dont `apiKey`) est publique par conception** :
  elle identifie le projet, elle ne donne aucun droit. Elle est protégée par : les règles Firestore
  ci-dessus, la restriction de la clé aux domaines de Posologik (console Google Cloud), et App Check.
- **Ne jamais mettre dans ce dépôt** (il est public) ni dans le code du site : mot de passe, clé
  secrète d'un service de paiement ou d'emailing, clé de compte de service (`.json`), jeton GitHub.
  Ces secrets ne vivent que dans la console du service concerné ou dans un serveur.
- **Identification** : à la création d'un compte email + mot de passe (8 caractères minimum), un lien
  de confirmation est envoyé. Tant que l'adresse n'est pas confirmée, le compte peut jouer et
  synchroniser sa progression, mais pas réserver de pseudo ni marquer de points au classement.
  Une fenêtre le rappelle à chaque visite. Les comptes Google sont confirmés d'office.
- **Page** : politique de sécurité du contenu (CSP) dans `index.html` et `a-propos.html` (seuls
  Firebase, reCAPTCHA et GoatCounter peuvent être chargés ; les polices sont hébergées dans `fonts/`), et refus d'être affiché
  dans le cadre d'un autre site (`js/bridge.js`). Si un nouveau service externe est ajouté, l'ajouter
  à la CSP **et** à `confidentialite.html` (liste des prestataires, transferts hors UE).

### App Check (anti-robots)

1. Console Google Cloud > reCAPTCHA > Créer une clé (type Site web, domaines `posologik.fr`).
2. Console Firebase > App Check > Applications > l'app web > reCAPTCHA Enterprise > coller la clé > Enregistrer.
3. Coller la même clé de site dans `APPCHECK_SITE_KEY` de `js/firebase.js` et publier le site.
4. Attendre quelques jours que les métriques App Check montrent ~100 % de requêtes vérifiées,
   puis seulement **Appliquer** (Enforce) pour Cloud Firestore et Authentication.

## Données personnelles (RGPD)

- Politique : `confidentialite.html` ; mentions légales et conditions d'utilisation : `mentions-legales.html`.
- « Mon compte » > « Mes données » : export JSON (`exportData()` de `js/app.js`) et suppression du compte
  (`wipeCloud()` efface `classement`, `errata`, `avis`, `data/users/<uid>/progress` et le pseudo, puis
  `PKAUTH.deleteAccount()` supprime le compte après reconnexion). Toute nouvelle collection liée à un membre
  doit être ajoutée à `myCloudData()` et `wipeCloud()`.
- Statistiques GoatCounter chargées par `js/stats.js`, sauf refus (`skipgc`), Global Privacy Control ou Do Not Track.
- Activer App Check avec reCAPTCHA envoie des données à Google à chaque visite : mettre à jour la politique
  de confidentialité avant (et vérifier s'il faut un consentement).
