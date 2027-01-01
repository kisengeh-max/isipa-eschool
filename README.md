# ISIPA E-SCHOOL

Application web installable (PWA) d'appui aux cours en ligne de l'ISIPA Idiofa.
Elle relie chaque **promotion** à son cours Google Meet, conserve un **replay audio** des cours (6 jours),
offre une **messagerie interne** façon WhatsApp avec notifications, et bientôt un **mode examen**.

> Contexte prioritaire : connexion Internet faible ou absente (RDC).
> Toute fonctionnalité doit être pensée **hors ligne d'abord** et **légère en données**.

---

## Sommaire

1. [Vocabulaire](#1-vocabulaire)
2. [Rôles](#2-rôles)
3. [Plan de livraison](#3-plan-de-livraison)
4. [Choix techniques](#4-choix-techniques)
5. [Règles de sécurité (à respecter à chaque commit)](#5-règles-de-sécurité)
6. [Connexion des étudiants](#6-connexion-des-étudiants)
7. [Modèle de données](#7-modèle-de-données)
8. [Fonctionnement hors ligne](#8-fonctionnement-hors-ligne)
9. [Spécifications audio (V2)](#9-spécifications-audio-v2)
10. [Suivi et messagerie (V3)](#10-suivi-et-messagerie-v3)
11. [Mode examen (V4)](#11-mode-examen-v4)
12. [Structure du dépôt](#12-structure-du-dépôt)
13. [Mise en place](#13-mise-en-place)
14. [Méthode de travail (vibe coding)](#14-méthode-de-travail-vibe-coding)
15. [Points à confirmer](#15-points-à-confirmer)
16. [Journal des décisions](#16-journal-des-décisions)

---

## 1. Vocabulaire

| Terme | Signification |
|---|---|
| **Promotion** | Groupe d'étudiants (l'université en compte **3**). Remplace le mot « section » partout. |
| **Chef de section** | Rôle administrateur unique. Lance les cours, gère étudiants, replays, messages, examens. |
| **Code d'accès** | Code personnel de l'étudiant : 2 lettres + 4 chiffres (ex. `KT-4827`). |
| **Replay** | Enregistrement audio compressé d'un cours, découpé en fichiers d'environ 1 h. |

---

## 2. Rôles

### Chef de section (un seul compte pour tout l'établissement)
- Importe la liste des étudiants (telle que fournie) et génère les codes d'accès.
- Saisit les horaires et les liens Meet (un lien permanent par promotion).
- Lance et arrête le cours depuis la salle (PC avec Chrome).
- Gère les replays : suppression avant 5 jours ou prolongation.
- Désactive / réactive un étudiant (négligence, sanction).
- Suit les présences, envoie des messages, organise les examens.
- Dans Meet (en tant qu'organisateur) : retire ou coupe le micro d'un participant.

### Étudiant
- Se connecte avec **son nom + son code**, depuis **n'importe quel appareil**.
- Voit uniquement les horaires et contenus de **sa promotion**.
- Rejoint le cours en un clic, écoute ou télécharge les replays, reçoit les messages.

---

## 3. Plan de livraison

Le plan est **modulable** : toute nouvelle fonctionnalité est ajoutée à la livraison la plus adaptée
et notée dans le [journal des décisions](#16-journal-des-décisions).

### V1 — Socle *(design simple et neutre)* — ✅ codée le 13/12/2026, à tester (voir `docs/INSTALLATION-V1.md`)
- [x] Application installable (PWA) : Android, Windows, iPhone via Safari
- [x] Connexion chef de section (email + mot de passe ; validation en 2 étapes retirée en V1.2)
- [x] Import de la liste des étudiants (Excel / CSV) par promotion
- [x] Génération des codes d'accès + export de la liste + envoi par lien WhatsApp prérempli
- [x] Connexion étudiant : nom + code, tout appareil, une seule session active
- [x] Gestion des 3 promotions et de leur lien Meet (stocké en base, jamais dans le code)
- [x] Horaires par promotion (saisie chef de section, consultation étudiant, visibles hors ligne)
- [x] Bouton « Rejoindre le cours » vers Meet + journal des clics (base des présences)
- [x] Copie des horaires d'une semaine vers la suivante
- [x] V1.1 : plusieurs chefs de section, mot de passe provisoire à remplacer à la 1re connexion, page « Mon compte » (voir `docs/AJOUTER-UN-CHEF.md`)
- [x] Nouveau code, déconnexion forcée, suppression d'un étudiant
- [x] Désactivation / réactivation d'un étudiant
- [x] Déploiement automatique sur GitHub Pages

### V2 + V3 — Replays et messagerie — ✅ codées le 18/12/2026, à tester (voir `docs/INSTALLATION-V2.md`)
- [x] Logo, couleurs, design final (fait en V1.5)
- [x] Enregistrement sur le PC de la salle (Chrome) : micro + son de Meet mélangés, Opus mono 16 kbps (~7 Mo/h)
- [x] Écriture directe dans le dossier **E-SCHOOL** du PC chaque minute, un fichier par heure, durée inscrite dans chaque fichier
- [x] Fenêtre flottante au-dessus de Meet (REC, chrono, niveaux, signets, arrêt), pastille REC dans l'application, écran maintenu allumé
- [x] Signets (« Marquer ce moment »), alertes (silence 2 min, partage Meet coupé), reprise après coupure de courant, 2 PC possibles
- [x] Dépôt **manuel** des fichiers sur le Google Drive de l'institut (isipa.eschool@gmail.com) ; l'application les trouve seule
- [x] Replays par promotion : écoute en ligne (directement depuis Drive), vitesse ×0,75 à ×2, reprise, signets, commandes écran verrouillé
- [x] Téléchargement pour écoute hors ligne (« Mes cours téléchargés », place utilisée)
- [x] Visibles **6 jours**, prolongation / masquage par le chef, liste « À effacer du Drive », fichiers à classer
- [x] Messagerie façon WhatsApp : privée chef <-> étudiant (l'étudiant peut répondre), annonces par promotion / à tous
- [x] Coches : horloge (en attente), 1 coche, 2 coches grises (reçu), 2 coches bleues (lu) ; « Lu par x / y » pour les annonces
- [x] Envoi hors ligne (part au retour du réseau), temps réel, notifications sur le téléphone (Web Push gratuit), secours WhatsApp
- [x] Réveil Supabase renforcé (vraie écriture quotidienne, réactivation automatique, email en cas d'échec)
- [ ] ~~Codes de présence~~ : retirés pour le moment (décision du 18/12/2026)
- [ ] Tableau de bord des présences (à rediscuter)

### V4 — Mode examen
- [ ] Création d'un examen, durée, promotion concernée
- [ ] Téléchargement préalable de l'examen verrouillé
- [ ] Code de déverrouillage annoncé en salle
- [ ] Chronomètre + fermeture automatique
- [ ] Détection et signalement des sorties de l'application
- [ ] Envoi différé des réponses si hors ligne

---

## 4. Choix techniques

| Élément | Choix | Remarque |
|---|---|---|
| Application | PWA — Vite + React + `vite-plugin-pwa` | Installable, fonctionne hors ligne |
| Hébergement | GitHub Pages | Gratuit, HTTPS ; dépôt public (voir §15) |
| Base de données / comptes | Supabase (Postgres + Auth + Edge Functions + Realtime) | Offre gratuite |
| Stockage audio | Google Drive (isipa.eschool@gmail.com), dépôt manuel, lecture par clé Google (API Drive) | V2 |
| Notifications | Web Push (normes VAPID / RFC 8291), clés créées automatiquement | V3 |
| Visioconférence | Google Meet, 1 lien permanent par promotion | Lien stocké en base |
| Tâches planifiées | GitHub Actions | Réveil Supabase, purge Drive (V2) |
| APK / Windows | PWABuilder (optionnel) | N'apporte **aucun droit supplémentaire** par rapport au web |
| Application native (Capacitor) | **Écartée pour la V1** | À reconsidérer si besoin |

### Limites connues de Supabase gratuit
- **Pas de hors-ligne automatique** : cache local (IndexedDB) et file d'envoi à coder nous-mêmes.
- **Mise en pause après environ 7 jours sans activité** : une GitHub Action interroge la base chaque jour.
- GitHub désactive les tâches planifiées d'un dépôt public sans activité depuis 60 jours : faire au moins un commit de temps en temps.

---

## 5. Règles de sécurité

**Ne jamais mettre dans le dépôt GitHub (il est public) :**
- la liste des étudiants (noms, emails, numéros WhatsApp) ;
- les codes d'accès ;
- les liens Meet ;
- les clés secrètes (clé `service_role` Supabase, identifiants Google, etc.).

**À faire :**
- Variables publiques uniquement dans `.env` (non commité) ; modèle dans `.env.example`.
- Secrets dans **GitHub → Settings → Secrets and variables → Actions** et dans les secrets des Edge Functions Supabase.
- `.gitignore` contient : `.env`, `*.xlsx`, `*.csv`, `donnees/`.
- **Row Level Security (RLS) activée sur toutes les tables.** Un étudiant ne lit que sa promotion ;
  emails et téléphones visibles uniquement par le chef de section.
- Comptes chefs de section : mot de passe personnel de 12 caractères minimum, provisoire à la création (V1.2 : sans validation en 2 étapes, choix du 14/12/2026 pour les connexions lentes).

---

## 6. Connexion des étudiants

### Format du code
- **2 lettres + 4 chiffres**, affiché `AB-1234`.
- Lettres sans ambiguïté : `I` et `O` exclues (confusion avec 1 et 0) → 24 lettres.
- 24 × 24 × 10 000 = **5 760 000 combinaisons**, chaque code est **unique**.
- Généré aléatoirement par le serveur (générateur cryptographique), jamais choisi à la main.
- La saisie accepte minuscules, espaces et absence de tiret (`ab1234` = `AB-1234`).

### Vérification
La connexion demande **le nom + le code** :
1. La promotion est déduite du code (pas besoin de la choisir).
2. Le nom est comparé de façon **tolérante** au nom enregistré tel que fourni dans la liste :
   - majuscules / minuscules ignorées, accents ignorés, espaces multiples ignorés ;
   - **ordre des mots indifférent** (nom, postnom, prénom dans n'importe quel ordre) ;
   - les noms de la liste ont des formats variés (nom + postnom + prénom, nom + prénom, nom + postnom) :
     l'étudiant doit saisir **les mêmes mots** que la liste, dans l'ordre qu'il veut.
3. Pas de code PIN (décision du 13/12/2026).

### Garde-fous
- **Tout appareil autorisé** (téléphone déchargé, ordinateur d'un ami, cybercafé).
- **Une seule session active** : une nouvelle connexion déconnecte l'appareil précédent.
- **5 essais ratés → blocage de 15 minutes** pour ce nom et cet appareil.
- Code oublié ou volé → le chef de section **régénère** le code (l'ancien devient invalide).
- Étudiant désactivé → connexion refusée, sessions en cours fermées.

### Mise en œuvre prévue (Supabase)
- À l'import, chaque étudiant reçoit un compte Supabase Auth interne
  (email technique `<id>@etudiants.isipa-idiofa.local`, mot de passe = code). Le code n'est donc stocké que **haché**.
- Edge Function `connexion` : reçoit nom + code → limite les essais → vérifie le nom →
  ouvre la session → ferme les autres sessions → renvoie la session à l'application.
- Le chef de section voit le code **une seule fois** à la génération (export + envoi WhatsApp).

---

## 7. Modèle de données

### V1 (fichier `supabase/migrations/20261213000000_v1_socle.sql`)
```
promotions        id (1..3), nom, lien_meet, ordre
chefs             auth_user_id   (comptes chef de section ; un seul au départ)
etudiants         id, promotion_id, nom_tel_que_fourni, email, whatsapp, auth_user_id,
                  code_empreinte (HMAC du code, jamais le code en clair), actif,
                  session_active (seule session valable), derniere_connexion, cree_le
horaires          id, promotion_id, date, heure_debut, heure_fin, intitule_cours, enseignant
clics_rejoindre   id (créé par l'appareil), etudiant_id, horaire_id, horodatage, recu_le
tentatives        nom_cle, appareil, ip, reussie, horodatage   (limitation des essais)
```
La comparaison des noms se fait au moment de la connexion (pas de colonne « nom normalisé »).

### V2 + V3 (fichier `supabase/migrations/20261218010000_v2_v3.sql`)
```
reglages           cle, valeur                     (lien du dossier Drive, clé Google, dernière lecture)
reglages_prives    cle, valeur                     (clés des notifications — serveur uniquement)
enregistrements    id, promotion_id, horaire_id, titre, enseignant, debut, fin, parties (json)
signets            id, enregistrement_id, partie, seconde, libelle
replays            id, drive_id, nom_fichier, promotion_id, enregistrement_id, partie, titre, date_cours,
                   taille, duree, ajoute_le, expire_le (+6 j), prolonge_jusqu, masque
messages           id, cible (etudiant|promotion|tous), etudiant_id, promotion_id, de_etudiant, auteur,
                   contenu, envoye_le, distribue_le, lu_le, notifie_le
messages_lus       message_id, etudiant_id, lu_le  (lecture des annonces)
abonnements_push   endpoint, p256dh, auth, auth_user_id, etudiant_id, est_chef
reveils            horodatage                       (réveil quotidien)
```
Nom des fichiers enregistrés : `Promo-II_2026-12-18_08h00_Comptabilite_p1_ab12cd34.webm`
(promotion, date, heure, cours, partie, début de l'identifiant de l'enregistrement : sert à retrouver la promotion et les signets).

### Ajouts prévus
```
V4  examens            id, promotion_id, titre, duree_minutes, code_deverrouillage_hache, contenu_chiffre
    copies             id, examen_id, etudiant_id, reponses, debut, fin, envoye_le
    sorties_examen     id, copie_id, debut, duree_secondes, type
```

---

## 8. Fonctionnement hors ligne

Principes valables pour toutes les livraisons :
- L'interface (pages, styles, scripts) est mise en cache par le service worker : l'application s'ouvre sans réseau.
- Les données consultées (horaires, messages, liste des replays) sont copiées dans IndexedDB.
- Toute action faite hors ligne (clic, message, réponse d'examen, code de présence) va dans une **file d'attente**
  envoyée automatiquement au retour du réseau, avec l'heure réelle de l'action.
- Un indicateur visible signale « Hors ligne — données du JJ/MM à HH:MM ».
- Demander `navigator.storage.persist()` pour éviter que le navigateur efface les fichiers.
- **iPhone** : l'application doit être ajoutée à l'écran d'accueil, sinon Safari peut effacer les données.

---

## 9. Spécifications audio (V2)

> La compression est un **point capital** du projet : ne jamais l'abandonner ni l'affaiblir.

| Paramètre | Valeur |
|---|---|
| Format | Opus (WebM), **mono** |
| Débit | **16 kbps** par défaut (voix), 24 kbps en option |
| Poids | environ **7 Mo / heure** à 16 kbps (environ 43 Mo pour un cours de 6 h) |
| Sauvegarde locale | toutes les **minutes** (perte maximale : 1 minute) |
| Fichiers publiés | morceaux d'environ **1 heure** (`Promo1_2026-12-14_partie2.webm`) |
| Envoi Drive | upload **reprenable**, nouvel essai automatique |
| Conservation | **6 jours** visibles dans l'application, puis liste « À effacer du Drive » (suppression manuelle) sauf prolongation |
| Appareil | PC de la salle avec **Chrome** (Meet dans un onglet, enregistrement dans l'application) |

À tester dès le début de la V2 : lecture sur iPhone (Safari). Changer de format si nécessaire.

---

## 10. Suivi et messagerie (V3)

### Présence
- Un clic sur « Rejoindre » ne prouve pas que l'étudiant reste jusqu'à la fin.
- Le chef de section annonce **2 à 3 codes de présence** pendant le cours ; l'étudiant les saisit dans l'application
  (même hors ligne : envoyés plus tard avec l'heure de saisie).
- **Absent** = inscrit dans la liste de la promotion et aucun code validé.
- Le tableau de bord affiche : présents en direct, absents, taux de présence par étudiant et par cours.

### Messagerie
- 3 cibles : **un étudiant**, **une promotion**, **tous**.
- Temps réel (Supabase Realtime) + notifications sur le téléphone.
- Bouton de secours « Envoyer aussi par WhatsApp » (lien `wa.me` prérempli).

### Retrait d'un participant
- Pendant le cours : **dans Meet** (retirer, couper le micro).
- Dans l'application : **désactiver** l'étudiant (plus d'accès au lien, aux replays, aux messages).
- Réglage Meet : activer « demander à rejoindre » ; changer le lien de la promotion en cas de fuite.

---

## 11. Mode examen (V4)

**Réalisable :**
- Détection des sorties de l'application (changement d'application, perte du plein écran) → signalement au chef de section.
- Chronomètre basé sur le temps écoulé de l'appareil (insensible au changement d'heure).
- Fermeture automatique et envoi des réponses à la fin du temps.
- Examen téléchargé à l'avance, déverrouillé par un code annoncé en salle ; fonctionne hors ligne.

**Non réalisable sans application native :**
- Bloquer réellement les autres applications.
- Empêcher l'usage d'un second appareil : la surveillance en salle reste nécessaire.

---

## 12. Structure du dépôt

```
isipa-idiofa/
├── README.md
├── docs/INSTALLATION-V1.md
├── .env.example · .gitignore · index.html · package.json · vite.config.js
├── public/icones/                 icônes provisoires (design final en V2)
├── src/
│   ├── main.jsx · App.jsx · styles.css
│   ├── composants/                Modale, bandeau hors ligne, bouton d'installation
│   ├── lib/
│   │   ├── supabase.js            client + appel des fonctions serveur
│   │   ├── horsligne.js           cache IndexedDB + file d'attente
│   │   ├── codes.js · noms.js     format des codes, comparaison des noms
│   │   ├── whatsapp.js            liens WhatsApp préremplis (+243)
│   │   ├── dates.js · csv.js · session.js
│   │   ├── enregistreur.js · webmDuree.js · dossierPC.js · fenetreFlottante.js   (V2, salle)
│   │   ├── replays.js                                                             (V2, étudiants)
│   │   └── messagerie.js · notifications.js                                       (V3)
│   └── pages/
│       ├── etudiant/              Connexion, Espace (horaires + Rejoindre), Replays, Messages
│       └── chef/                  Connexion (2 étapes), TableauDeBord, Etudiants,
│                                  ImportEtudiants, CodesGeneres, Horaires, Promotions,
│                                  Replays (enregistrer / liste / réglages Drive), Messages
├── supabase/
│   ├── config.toml
│   ├── migrations/20261213000000_v1_socle.sql
│   └── functions/
│       ├── _shared/outils.ts      codes, empreintes, noms, contrôle chef
│       ├── connexion/             nom + code → session (une seule active)
│       ├── import-etudiants/      import + génération des codes
│       └── gerer-etudiant/        nouveau code, déconnexion, suppression + replays et notifications (V2/V3)
│                                  (code dans _shared/espace.ts et _shared/push.ts)
└── .github/workflows/             deploiement · fonctions-supabase · reveil-supabase
```

---

## 13. Mise en place

Guide pas à pas (sans terminal) : **[docs/INSTALLATION-V1.md](docs/INSTALLATION-V1.md)**.

Résumé :
1. Projet Supabase **orea-orbit** (partagé) → exécuter la migration SQL → exposer le schéma `isipa` → créer le compte chef de section.
2. Secret `CODE_PEPPER` dans Supabase (ne jamais le changer).
3. Dépôt GitHub public → secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`.
4. Pages → Source : GitHub Actions → lancer les deux déploiements.

Développement local (facultatif) : `npm install`, copier `.env.example` en `.env`, puis `npm run dev`.

### Automatisations GitHub Actions
| Fichier | Rôle |
|---|---|
| `deploiement.yml` | Construit et publie l'application à chaque envoi sur `main` |
| `fonctions-supabase.yml` | Déploie les fonctions serveur quand `supabase/functions/` change |
| `reveil-supabase.yml` | Écriture quotidienne dans la base (évite la pause de Supabase) et se réactive tout seul |

---

## 14. Méthode de travail (vibe coding)

- **Le maximum de fonctionnalités par livraison**, sans mettre en danger la sécurité ; chaque livraison est testée (voir le guide d'installation de la version).
- Toujours donner à l'IA ce README (ou la section concernée) comme contexte.
- Une branche par fonctionnalité (`v1-connexion`, `v1-horaires`…), fusion dans `main` après test.
- Messages de commit clairs : `v1: ajoute la connexion nom + code`.
- Tester **en mode avion** chaque fonctionnalité qui doit marcher hors ligne.
- Tester sur un téléphone Android d'entrée de gamme et sur un iPhone.
- Cocher les cases du [plan de livraison](#3-plan-de-livraison) et compléter le [journal](#16-journal-des-décisions).
- Avant chaque commit : vérifier qu'aucune donnée de la §5 n'est incluse.

---

## 15. Points à confirmer

| # | Question | Hypothèse retenue en attendant |
|---|---|---|
| 3 | Effectif par promotion ? | Quelques centaines au total |
| 4 | Compte Google utilisé pour Meet et Drive ? | Un compte de l'institut |
| 5 | Qui saisit les horaires, à quelle fréquence ? Cours simultanés pour les 3 promotions ? | Le chef de section, chaque semaine |
| 6 | Équipement de la salle (PC, Chrome, micro, Internet) ? | PC portable + Chrome + connexion faible |
| 7 | Type d'examens (QCM, texte, photo de copie) et correction ? | QCM corrigés automatiquement + questions ouvertes corrigées par l'enseignant |
| 8 | Accord pour un dépôt GitHub public ? | Oui, sans aucune donnée sensible |

---

## 16. Journal des décisions

| Date | Décision |
|---|---|
| 13/12/2026 | Nom de l'application : **ISIPA IDIOFA** ; PWA hébergée sur GitHub Pages |
| 13/12/2026 | « Section » remplacé par **promotion** (3 promotions) ; rôle admin = **chef de section** (compte unique) |
| 13/12/2026 | **Un lien Meet permanent par promotion**, stocké en base (pas dans le code) |
| 13/12/2026 | Audio compressé obligatoire ; fichiers d'environ **1 h**, sauvegarde locale chaque minute |
| 13/12/2026 | Replays conservés **5 jours**, suppression automatique, prolongation possible |
| 13/12/2026 | **Supabase** retenu à la place de Firebase |
| 13/12/2026 | Connexion **nom + code** (2 lettres + 4 chiffres), tout appareil, une session active, **sans PIN** |
| 13/12/2026 | Liste des étudiants enregistrée **telle que fournie** (formats de noms variés) |
| 13/12/2026 | **Capacitor écarté** pour la V1 |
| 13/12/2026 | Plan en **4 livraisons** modulables ; design et logo en **V2** |
| 13/12/2026 | Accord des enseignants non requis (cours en ligne déjà organisés par l'université) |
| 13/12/2026 | V1 codée : React + Vite, connexion par fonction serveur, codes stockés en empreinte HMAC, une session active contrôlée par la base |
| 13/12/2026 | Fonctions Supabase déployées par GitHub Actions (aucun terminal nécessaire) |
| 14/12/2026 | Projet Supabase **partagé avec ORÉA orbit** (limite de 2 projets gratuits) : toutes les données ISIPA dans le schéma **`isipa`** ; aucun réglage d'authentification global modifié (connexion Google/Drive d'ORÉA préservée) |
| 14/12/2026 | V2 : le Drive ISIPA utilisera le compte Google de l'institut, séparé de la configuration Google d'ORÉA orbit |
| 14/12/2026 | V1.1 : **plusieurs chefs de section** possibles, mêmes droits ; création avec mot de passe **provisoire** remplacé obligatoirement à la 1re connexion (l'assistant ne connaît jamais le mot de passe du chef) |
| 14/12/2026 | V1.2 : **validation en 2 étapes supprimée** (connexions lentes, codes de 30 s) ; chefs de section par email + mot de passe de 12 caractères minimum ; comptes existants conservés |
| 14/12/2026 | V1.3 : nom de l'application **ISIPA E-SCHOOL** (modifiable dans `src/config.js`) ; page **Chefs de section** (ajout avec mot de passe provisoire, mot de passe oublié, retrait) ; mise à jour automatique de l'application sur les téléphones |
| 14/12/2026 | V1.4 : **filières** dans les promotions (Promotion 1 : L1 IG, L1 TMR, L1 MARK, L1 CPTE, L1 FISC ; Promotion 2 : L2 IG, L2 TMR, L2 MARK, L2 CPTE, L2 FISC), renommables ; listes vides affichées ; **import intelligent** (toutes les feuilles, colonne filière, nom de feuille ou ligne-titre) qui **complète** les étudiants existants (email, WhatsApp, filière) au lieu de créer des doublons |
| 15/12/2026 | Règle de design pour TOUTE l'application : **jamais d'emoji**, toujours des **icônes SVG** |
| 15/12/2026 | Design validé (maquette `ISIPA-E-SCHOOL-maquette-etudiant.html`) : thème **clair par défaut** + thème sombre ; couleurs du blason (bleu, jaune, argent) ; titre « E-SCHOOL » seul (ISIPA figure déjà sur le logo) ; logo animé en **flottement doux (haut/bas)** ; fond en **rivière de lignes fines** animée ; transitions douces entre écrans ; indicateur hors ligne = petit bouton en haut à droite |
| 15/12/2026 | V1.5 : **design validé appliqué** à toute l'application (thèmes clair/sombre, logo officiel, rivière de lignes animée, transitions, icônes SVG) ; **chef de section principal** (`percepteur.orea@gmail.com`) : lui seul voit la page « Chefs de section » et peut ajouter, réinitialiser ou retirer les autres chefs ; les autres chefs gardent tous les autres droits |
| 15/12/2026 | V1.6 : promotions en **chiffres romains** avec **couleur fixe** (I bleu, II doré, III orange — non modifiable depuis le 15/12), suppression avec double sécurité (saisir SUPPRIMER), ajout de promotion ; **filières ouvrables** (liste des étudiants, renommer, supprimer) ; fiche étudiant (modifier, **changement de nom avec avertissement**, **blocage daté avec motif**) ; **codes en attente d'envoi** (chiffrés, effacés à la 1re connexion) ; **envoi en file** WhatsApp / SMS et **fiches imprimables** (pas d'envoi email automatique) ; **import PDF** ; **calendrier** avec dimanches et **jours fériés de la RDC** (modifiables) ; répétition hebdomadaire des cours ; fenêtres et notifications au style E-SCHOOL ; bouton lune/soleil à la place de l'avatar |
| 18/12/2026 | Livraisons : **le maximum de fonctionnalités par livraison**, tant que la sécurité est assurée (fin de la règle « une fonctionnalité par demande ») |
| 18/12/2026 | Correction : Promotion III en **orange** aussi dans la base ; jours fériés modifiables (règle de sécurité ajoutée) |
| 18/12/2026 | Replays : enregistrement **uniquement audio** (même pour les cours en vidéo) ; fichiers écrits dans le dossier **E-SCHOOL** du PC de la salle, puis **déposés à la main** sur Google Drive par le chef de section (pas de connexion Google à paramétrer) |
| 18/12/2026 | Compte Google dédié **isipa.eschool@gmail.com** (gratuit, 15 Go) ; dossier Drive partagé « tous les utilisateurs disposant du lien » (partage entre étudiants accepté) ; étudiants sans compte Google |
| 18/12/2026 | Durée de visibilité des replays : **6 jours** (au lieu de 5) |
| 18/12/2026 | V3 avancée dans la même livraison : messagerie façon WhatsApp (l'étudiant peut répondre), notifications ; **codes de présence supprimés pour le moment** |
| 18/12/2026 | Supabase : réveil quotidien par une vraie écriture + réactivation automatique du réveil (GitHub coupe les tâches après 60 jours) + email en cas d'échec |
| 18/12/2026 | Nouvelles actions serveur regroupées dans `gerer-etudiant` (aucune modification du fichier de déploiement des fonctions) |
| 01/01/2027 | V2.1 : barre du bas façon FALCORA (fond clair : barre bleue + rond blanc ; fond sombre : barre blanche + rond bleu), éventail d'outils au centre, onglet « Compte » pour l'étudiant |
| 01/01/2027 | V2.1 : « Assistance vidéo » bien visible en bas de l'accueil (chef et étudiant), « Premiers pas » du chef, message de bienvenue automatique (modifiable), rappel 10 min avant chaque cours (pg_cron + pg_net), ménage de 3 fichiers inutilisés |
| 01/01/2027 | Vidéos : 4 au total (3 chefs + 1 étudiants), voix produite par l'utilisateur à partir des textes découpés ; aucune mention du chef principal ni de Google Cloud |
| 01/01/2027 | Travail direct sur le dépôt et sur Supabase par Claude (plus de zip) |
