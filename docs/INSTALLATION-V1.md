# Installation de la V1 — pas à pas

Tout se fait depuis le navigateur (Supabase + GitHub). Aucun terminal n'est nécessaire.
Durée : environ 1 heure la première fois.

---

## Étape 1 — Le projet Supabase (partagé avec ORÉA orbit)

ISIPA utilise le projet existant **orea-orbit** (offre gratuite limitée à 2 projets).
Toutes les données ISIPA sont rangées dans un espace séparé, le schéma **`isipa`** :
les tables et réglages d'ORÉA orbit ne sont pas modifiés.

**⚠ Règles pour ne pas casser ORÉA orbit :**
- ne **pas** modifier *Authentication → URL Configuration* (Site URL, Redirect URLs) : la connexion Google / Drive d'ORÉA en dépend ;
- ne **pas** désactiver *Allow new users to sign up* ;
- ne **pas** toucher au fournisseur **Google** ni aux durées de session ;
- ne rien modifier dans le schéma `public`.

Noter dans **Project Settings → API** : la **Project URL** et la clé publique **anon** (ou *publishable*),
et dans **Project Settings → General** : le **Reference ID**.

Vérifier dans **Edge Functions** qu'aucune fonction ne s'appelle déjà `connexion`, `import-etudiants` ou `gerer-etudiant`.

## Étape 2 — Créer les tables ISIPA

1. Menu **SQL Editor → New query**.
2. Copier tout le contenu de `supabase/migrations/20261213000000_v1_socle.sql`, coller, puis **Run**.
3. **Project Settings → Data API → Exposed schemas** : ajouter **`isipa`** (garder `public` et les autres), puis **Save**.
4. Vérifier dans **Table Editor**, en choisissant le schéma **isipa** en haut à gauche :
   `promotions` (3 lignes), `etudiants`, `horaires`, `clics_rejoindre`, `chefs`, `tentatives`.

## Étape 3 — Authentification

1. **Authentication → Multi-Factor** : vérifier que **TOTP** est activé (sans effet sur les utilisateurs d'ORÉA :
   la validation en 2 étapes n'est imposée qu'au chef de section par l'application ISIPA).
2. Rien d'autre à modifier.

## Étape 4 — Créer le compte chef de section

1. **Authentication → Users → Add user → Create new user** : email + mot de passe solide, cocher *Auto confirm*.
   Utiliser de préférence un email **différent** de celui utilisé dans ORÉA orbit.
2. **SQL Editor**, exécuter (en remplaçant l'email) :
   ```sql
   insert into isipa.chefs (auth_user_id)
   select id from auth.users where email = 'chef@exemple.com';
   ```

## Étape 5 — Le secret des codes (CODE_PEPPER)

1. Générer une suite aléatoire d'**au moins 40 caractères** (lettres et chiffres), par exemple avec un gestionnaire de mots de passe.
2. **Edge Functions → Secrets → Add new secret** : nom `CODE_PEPPER`, valeur = cette suite.
3. ⚠ **Ne jamais modifier ni perdre ce secret** : s'il change, plus aucun code étudiant ne fonctionne
   (il faudrait régénérer tous les codes). Le garder dans un endroit sûr, hors de GitHub.

## Étape 6 — Mettre le code sur GitHub

1. Sur GitHub : **New repository** → nom `isipa-idiofa` → **Public** → *Create*.
2. **Add file → Upload files** : déposer **le contenu** du dossier `isipa-idiofa` (pas le dossier lui-même).
3. Vérifier que le dossier **`.github/workflows`** apparaît bien dans le dépôt (les dossiers commençant par un point
   sont parfois ignorés par le glisser-déposer). Sinon, utiliser **GitHub Desktop**, ou créer les 3 fichiers à la main
   avec **Add file → Create new file** en tapant `.github/workflows/deploiement.yml` comme nom, puis coller le contenu.

## Étape 7 — Les secrets GitHub et la publication

1. Dans le dépôt : **Settings → Secrets and variables → Actions → New repository secret**, créer :

   | Nom | Valeur |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL (étape 1) |
   | `VITE_SUPABASE_ANON_KEY` | clé publique anon / publishable (étape 1) |
   | `SUPABASE_PROJECT_REF` | Reference ID (étape 1) |
   | `SUPABASE_ACCESS_TOKEN` | jeton créé sur <https://supabase.com/dashboard/account/tokens> |

2. **Settings → Pages → Build and deployment → Source : GitHub Actions**.
3. Onglet **Actions** :
   - lancer **Déploiement des fonctions Supabase** (*Run workflow*) ;
   - lancer **Déploiement GitHub Pages** (*Run workflow*).
4. Quand les deux sont verts ✅, l'application est en ligne à :
   `https://VOTRE-COMPTE.github.io/isipa-idiofa/`

Ensuite, **chaque modification envoyée sur `main` est publiée automatiquement**.

## Étape 8 — Première utilisation (chef de section)

1. Ouvrir l'application → **Espace chef de section** → email + mot de passe.
2. Scanner le QR code avec **Google Authenticator** et saisir le code à 6 chiffres
   (à chaque connexion suivante, seul le code à 6 chiffres sera demandé).
3. **Promotions** : renommer les 3 promotions et coller leur lien Meet permanent.
4. **Étudiants → Importer une liste** : choisir la promotion, le fichier Excel, vérifier les colonnes, importer.
5. **Exporter les codes** immédiatement (ils ne sont affichés qu'une fois), puis les envoyer par **WhatsApp**.
6. **Horaires** : saisir la semaine, puis utiliser **Copier vers la semaine suivante** les semaines suivantes.

## Étape 9 — Tests avant d'ouvrir aux étudiants

- [ ] Connexion étudiant avec le nom dans un autre ordre et sans accents → acceptée
- [ ] 5 mauvais codes → blocage de 15 minutes
- [ ] Connexion sur un 2e téléphone → le 1er est déconnecté au retour du réseau
- [ ] Étudiant désactivé → déconnecté et connexion refusée
- [ ] Nouveau code → l'ancien ne marche plus
- [ ] Mode avion : l'application s'ouvre et affiche les horaires déjà chargés
- [ ] Clic « Rejoindre » → Meet s'ouvre ; le chef voit le clic dans Horaires
- [ ] Un étudiant ne voit que les horaires de sa promotion
- [ ] Installation : Android (bouton « Installer »), Windows (Chrome/Edge), iPhone (Partager → Sur l'écran d'accueil)

## En cas de problème

| Symptôme | Cause probable |
|---|---|
| Page « Configuration manquante » | Secrets `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` absents → relancer le déploiement |
| Page blanche sur GitHub Pages | Le dépôt ne s'appelle pas `isipa-idiofa` → le déploiement utilise automatiquement son nom, relancer |
| « Erreur du serveur » à l'import ou à la connexion | Fonctions non déployées, ou secret `CODE_PEPPER` absent / trop court |
| « Ce compte n'est pas un compte chef de section » | Étape 4.2 non faite |
| Erreur « schema must be one of… » ou « isipa not found » | Étape 2.3 non faite (schéma `isipa` non exposé) |
| Le chef ne voit aucune donnée | Validation en 2 étapes non terminée → se reconnecter |
| Supabase en pause | Le projet a été inactif ; le réveil quotidien (Actions) doit rester actif |
