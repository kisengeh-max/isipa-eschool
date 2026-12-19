# Installation de la V2 + V3 (replays + messagerie) — pas à pas

Tout se fait depuis le téléphone, sauf l'étape 8 (ordinateur de la salle).
Durée : environ 45 minutes. Tout est **gratuit**.

Dépôt : <https://github.com/kisengeh-max/isipa-eschool> · Application : <https://kisengeh-max.github.io/isipa-eschool/>

---

## Étape 1 — Envoyer la livraison sur GitHub

1. Ouvrir <https://github.com/kisengeh-max/isipa-eschool/upload/main>
2. **choose your files** → choisir le fichier `isipa-eschool-v2-v3.zip` → **Commit changes**.
3. Attendre 3 à 4 minutes : <https://github.com/kisengeh-max/isipa-eschool/actions>
   « Décompresser une livraison », puis « Déploiement GitHub Pages » et « Déploiement des fonctions Supabase » doivent être **verts**.

## Étape 2 — Mettre à jour la base Supabase

1. Ouvrir le fichier : <https://github.com/kisengeh-max/isipa-eschool/blob/main/supabase/migrations/20261218010000_v2_v3.sql>
   → bouton **Copy raw file** (icône de deux carrés, en haut à droite du fichier).
2. <https://supabase.com/dashboard> → projet **orea-orbit** → **SQL Editor** → **New query** → coller → **Run**.
3. Résultat attendu (3 lignes) : `#e8590c` · une date (réveil) · `9 / 9`.

## Étape 3 — Le nouveau réveil Supabase (copier-coller une fois)

GitHub refuse que la livraison modifie les tâches automatiques : ce fichier se remplace à la main.

1. Ouvrir <https://github.com/kisengeh-max/isipa-eschool/blob/main/docs/reveil-supabase.yml> → **Copy raw file**.
2. Ouvrir <https://github.com/kisengeh-max/isipa-eschool/edit/main/.github/workflows/reveil-supabase.yml>
3. Tout sélectionner, supprimer, **coller** → **Commit changes…** → **Commit changes**.
4. Tester : <https://github.com/kisengeh-max/isipa-eschool/actions/workflows/reveil-supabase.yml> → **Run workflow** → **Run workflow**.
   Après 1 minute la ligne devient verte. En l'ouvrant, on lit « réponse Supabase 200 ».

Si un jour le réveil échoue, GitHub vous envoie un email. Le projet en pause se relance gratuitement sur
<https://supabase.com/dashboard> → projet → **Restore project**.

## Étape 4 — Le compte Google de l'école

1. <https://accounts.google.com/signup> → créer **isipa.eschool@gmail.com** (gratuit, 15 Go ≈ 2 000 heures de cours).
2. Noter le mot de passe en lieu sûr.

## Étape 5 — Le dossier Drive des replays

Connecté avec **isipa.eschool@gmail.com** :

1. <https://drive.google.com> → **+ Nouveau** → **Nouveau dossier** → nom : `E-SCHOOL Replays`.
2. Sur le dossier : **⋮** → **Partager** → **Partager** → *Accès général* : **Tous les utilisateurs disposant du lien**, rôle **Lecteur** → **OK**.
3. **⋮** → **Partager** → **Copier le lien**. Garder ce lien pour l'étape 7.

## Étape 6 — La clé Google (gratuite, sans carte bancaire)

Toujours connecté avec **isipa.eschool@gmail.com** :

1. <https://console.cloud.google.com/projectcreate> → nom : `isipa-eschool` → **Créer**.
2. <https://console.cloud.google.com/apis/library/drive.googleapis.com> → vérifier que le projet `isipa-eschool` est choisi en haut → **Activer**.
3. <https://console.cloud.google.com/apis/credentials> → **+ Créer des identifiants** → **Clé API**. Copier la clé (elle commence par `AIza`).
4. Cliquer sur la clé créée (ou **Modifier la clé API**) :
   - *Restrictions relatives aux applications* : **Aucune** ;
   - *Restrictions relatives aux API* : **Restreindre la clé** → cocher **Google Drive API** → **Enregistrer**.

Cette clé permet seulement de **lire les fichiers déjà publics** : elle ne donne accès à rien d'autre.

## Étape 7 — Brancher le Drive dans l'application

1. <https://kisengeh-max.github.io/isipa-eschool/#/chef/replays?onglet=reglages>
   (téléphone : menu **Plus** → **Replays** → onglet **Réglages Drive**).
2. Coller le **lien du dossier** (étape 5) et la **clé Google** (étape 6) → **Enregistrer et tester**.
3. Message attendu : « Connexion réussie : 0 fichier(s) audio trouvé(s) » (le dossier est encore vide).

## Étape 8 — L'ordinateur de la salle (une seule fois)

Sur le PC, avec **Google Chrome** :

1. Ouvrir <https://kisengeh-max.github.io/isipa-eschool/#/chef/replays> → se connecter (chef de section).
2. Conseillé : installer l'application (icône d'installation à droite de la barre d'adresse).
3. **Choisir le dossier E-SCHOOL** → choisir **Documents** → **Autoriser les modifications**.
   Le dossier `Documents\E-SCHOOL` est créé. Si Chrome propose « Autoriser à chaque visite », l'accepter.
4. **Essai de 2 minutes** : ouvrir le cours Meet dans un autre onglet, revenir sur E-SCHOOL →
   **Démarrer l'enregistrement** → choisir l'onglet **Meet** + cocher **Partager aussi l'audio de l'onglet** → **Partager**.
   La petite fenêtre flottante apparaît au-dessus de Meet (sinon : bouton **Fenêtre flottante**).
   Parler, appuyer sur **Marquer ce moment**, puis **Arrêter** → **Confirmer**.
5. Le fichier est dans `Documents\E-SCHOOL`. Ouvrir le dossier Drive (bouton **Ouvrir le dossier Google Drive**)
   et y **glisser le fichier**. Dans l'application, onglet **Replays** → **Actualiser depuis Drive** : le replay apparaît,
   et le fichier passe à « Sur Drive » dans la liste du PC.

Avec 2 ordinateurs : refaire l'étape 8 sur le second (chacun a son dossier E-SCHOOL).

## Étape 9 — Notifications

- Étudiant : onglet **Messages** → **Activer**. Chef : page **Messages** → **Activer**.
- iPhone : l'application doit d'abord être **ajoutée à l'écran d'accueil** (Safari → Partager → Sur l'écran d'accueil).

## Étape 10 — Ménage (3 anciens fichiers inutilisés)

Pour chaque lien : **Commit changes…** → **Commit changes**.

- <https://github.com/kisengeh-max/isipa-eschool/delete/main/src/pages/chef/Filieres.jsx>
- <https://github.com/kisengeh-max/isipa-eschool/delete/main/src/composants/BandeauHorsLigne.jsx>
- <https://github.com/kisengeh-max/isipa-eschool/delete/main/src/composants/Panneau.jsx>

---

## Tests avant d'annoncer la nouveauté aux étudiants

- [ ] Promotion III orange partout
- [ ] Un replay déposé sur Drive apparaît chez un étudiant de la **bonne promotion** seulement, avec ses signets
- [ ] L'étudiant écoute, change la vitesse, ferme puis rouvre : l'écoute reprend au bon endroit
- [ ] Télécharger un replay, passer en **mode avion**, l'écouter
- [ ] Le chef écrit à un étudiant : notification sur le téléphone de l'étudiant, coches grises puis **bleues** quand il lit
- [ ] L'étudiant répond en **mode avion** : petite horloge, puis le message part tout seul au retour du réseau
- [ ] Annonce à une promotion : « Lu par x / y » augmente
- [ ] Débrancher le PC pendant un essai d'enregistrement, le rallumer → **Réparer et continuer le cours**
- [ ] Prolonger un replay (+3 jours) ; un replay de plus de 6 jours passe dans « À effacer du Drive »
- [ ] Le lendemain : <https://github.com/kisengeh-max/isipa-eschool/actions/workflows/reveil-supabase.yml> est vert
