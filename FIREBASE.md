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
| `pseudos/{clé}` | membres connectés, un pseudo à la fois (pas de liste) | réservé par son propriétaire (email confirmé), impossible à voler, 3 à 16 caractères autorisés |
| `classement/{uid}` | tout le monde à partir du 21/12/2026 6h00 (top 10 max par requête) | le joueur seulement (email confirmé) : 6 points max par jour, jour en cours, pseudo vérifié |
| `officines/{id}` | une officine précise (via son code) ; liste : éditeurs | éditeurs uniquement |
| `codes/{CODE}` | un code précis (membres connectés) ; liste : éditeurs | éditeurs uniquement |
| `membres/{uid}` | le joueur + éditeurs | le joueur, avec un code valide d’une officine ouverte ; retrait par l’éditeur |
| `concours/{id}` | membres d’une équipe + éditeurs | éditeurs uniquement |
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

Nécessite Java (21+ ; firebase-tools 15 demande Java 25, sinon utiliser `firebase-tools@14`) :
```bash
npm install --no-save firebase-tools @firebase/rules-unit-testing firebase
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/firestore-rules.test.mjs firestore.rules"
```
Le script vérifie 36 cas (éditeur, membre, anonyme, vol de pseudo, etc.).
Pour le classement (33 cas : plafond de 6 points par jour, usurpation de pseudo, dates, calcul des périodes) :
```bash
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/classement-rules.test.mjs firestore.rules"
```

Pour les équipes officinales (57 cas : groupes privés, codes, adhésion, équipe usurpée, retrait d’un membre, concours) :
```bash
npx firebase emulators:exec --only firestore --project demo-posologik "node tests/equipes-rules.test.mjs firestore.rules"
```

## Équipes officinales

Les équipes sont des groupes privés : seuls les invités (lien reçu), les membres et l’éditeur les voient ;
un membre ne lit que le classement de sa propre équipe. Seul l’éditeur crée les officines (nom affiché, au choix un surnom) et leurs codes d’invitation,
depuis l’espace éditeurs → « Officines et concours ». Un joueur connecté avec un pseudo rejoint son
équipe avec le code, ou le lien `https://posologik.fr/?equipe=CODE`. Son équipe est recopiée dans
`classement/{uid}.o` : les règles vérifient qu’elle correspond à `membres/{uid}`. Le classement de
l’équipe lit ses membres (`where o == …`, 60 max) ; le classement entre officines (moyenne des
points par membre) est prêt mais masqué (`EQ_INTER` dans `js/app.js`) ; l’activer demandera d’ouvrir les règles en conséquence. Les concours portent sur une période du classement (mois ou semaine).
Les pages équipe sont visibles du public à partir du lundi 1er février 2027 à 0h (Paris), tout de
suite pour l’éditeur. Les règles doivent être déployées **avant** d’utiliser l’espace « Officines et concours ».

## Classement

Chaque joueur avec un pseudo a un document `classement/{uid}` : 1 point par bonne réponse
aux 5 questions du jour, +1 pour la question bonus. Les compteurs par période
(`w<lundi>`, `m<aaaamm>`, `q<aaaat>`, `s<aaaas>`, `y<aaaa>`) permettent d'afficher le top 5
avec une simple requête triée, sans index composite à créer.
Le quiz étant corrigé dans le navigateur, les règles ne peuvent pas prouver qu'un point est
mérité : elles empêchent en revanche de dépasser 6 points par jour, de toucher aux jours passés
ou d'utiliser le pseudo d'un autre. Les règles doivent être déployées **avant** le lundi
21 décembre 2026 à 6h00.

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
  Les comptes Google sont confirmés d'office.
- **Page** : politique de sécurité du contenu (CSP) dans `index.html` et `a-propos.html` (seuls
  Firebase, Google Fonts, reCAPTCHA et GoatCounter peuvent être chargés), et refus d'être affiché
  dans le cadre d'un autre site (`js/bridge.js`). Si un nouveau service externe est ajouté, l'ajouter
  à la CSP.

### App Check (anti-robots)

1. Console Google Cloud > reCAPTCHA > Créer une clé (type Site web, domaines `posologik.fr`).
2. Console Firebase > App Check > Applications > l'app web > reCAPTCHA Enterprise > coller la clé > Enregistrer.
3. Coller la même clé de site dans `APPCHECK_SITE_KEY` de `js/firebase.js` et publier le site.
4. Attendre quelques jours que les métriques App Check montrent ~100 % de requêtes vérifiées,
   puis seulement **Appliquer** (Enforce) pour Cloud Firestore et Authentication.
