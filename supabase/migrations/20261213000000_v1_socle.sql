-- =====================================================================
-- ISIPA IDIOFA — V1 Socle
-- Tables, fonctions d'accès et règles de sécurité (RLS)
-- À exécuter une seule fois dans l'éditeur SQL de Supabase.
--
-- Tout est rangé dans le schéma « isipa » : le projet Supabase peut être
-- partagé avec une autre application sans rien modifier de ses tables.
-- =====================================================================

create schema if not exists isipa;
grant usage on schema isipa to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- Les 3 promotions et leur lien Meet permanent
create table if not exists isipa.promotions (
  id          smallint primary key,
  nom         text not null,
  lien_meet   text,
  ordre       smallint not null default 0
);

insert into isipa.promotions (id, nom, ordre) values
  (1, 'Promotion 1', 1),
  (2, 'Promotion 2', 2),
  (3, 'Promotion 3', 3)
on conflict (id) do nothing;

-- Comptes chef de section (un seul au départ)
create table if not exists isipa.chefs (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  cree_le      timestamptz not null default now()
);

-- Étudiants : la liste est enregistrée TELLE QUE FOURNIE
create table if not exists isipa.etudiants (
  id                  uuid primary key,
  promotion_id        smallint not null references isipa.promotions(id),
  nom_tel_que_fourni  text not null,
  email               text,
  whatsapp            text,
  auth_user_id        uuid unique references auth.users(id) on delete cascade,
  code_empreinte      text not null unique,   -- HMAC du code (le code n'est jamais stocké en clair)
  actif               boolean not null default true,
  session_active      uuid,                   -- une seule session active à la fois
  derniere_connexion  timestamptz,
  cree_le             timestamptz not null default now()
);
create index if not exists etudiants_promotion_idx on isipa.etudiants(promotion_id);

-- Horaires des cours
create table if not exists isipa.horaires (
  id              uuid primary key default gen_random_uuid(),
  promotion_id    smallint not null references isipa.promotions(id),
  date            date not null,
  heure_debut     time not null,
  heure_fin       time not null,
  intitule_cours  text not null,
  enseignant      text,
  cree_le         timestamptz not null default now(),
  constraint horaires_heures_ok check (heure_fin > heure_debut)
);
create index if not exists horaires_promo_date_idx on isipa.horaires(promotion_id, date);

-- Journal des clics « Rejoindre le cours » (base des présences)
create table if not exists isipa.clics_rejoindre (
  id           uuid primary key,              -- généré par l'appareil (évite les doublons hors ligne)
  etudiant_id  uuid not null references isipa.etudiants(id) on delete cascade,
  horaire_id   uuid not null references isipa.horaires(id) on delete cascade,
  horodatage   timestamptz not null,          -- heure réelle du clic (même hors ligne)
  recu_le      timestamptz not null default now()
);
create index if not exists clics_horaire_idx on isipa.clics_rejoindre(horaire_id);

-- Tentatives de connexion (limitation des essais) — accès serveur uniquement
create table if not exists isipa.tentatives (
  id           bigint generated always as identity primary key,
  nom_cle      text not null,
  appareil     text,
  ip           text,
  reussie      boolean not null,
  horodatage   timestamptz not null default now()
);
create index if not exists tentatives_cle_idx on isipa.tentatives(nom_cle, appareil, horodatage);
create index if not exists tentatives_ip_idx  on isipa.tentatives(ip, horodatage);

-- Droits de base (la sécurité fine est assurée par les règles RLS plus bas)
grant all on all tables in schema isipa to service_role;
grant all on all sequences in schema isipa to service_role;
grant select, insert, update, delete on all tables in schema isipa to authenticated;

-- ---------------------------------------------------------------------
-- 2. FONCTIONS D'ACCÈS
-- ---------------------------------------------------------------------

-- Le chef de section doit être dans la table chefs ET avoir validé la 2e étape (aal2)
create or replace function isipa.est_chef()
returns boolean language sql stable security definer set search_path = isipa as $$
  select exists (select 1 from isipa.chefs where auth_user_id = auth.uid())
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- Identifiant de l'étudiant connecté, seulement si actif ET si c'est sa session la plus récente
create or replace function isipa.mon_etudiant_id()
returns uuid language sql stable security definer set search_path = isipa as $$
  select e.id from isipa.etudiants e
  where e.auth_user_id = auth.uid()
    and e.actif
    and e.session_active is not null
    and e.session_active::text = coalesce(auth.jwt() ->> 'session_id', '');
$$;

create or replace function isipa.ma_promotion_id()
returns smallint language sql stable security definer set search_path = isipa as $$
  select e.promotion_id from isipa.etudiants e where e.id = isipa.mon_etudiant_id();
$$;

-- Profil de l'étudiant (null = session expirée, compte ouvert ailleurs ou désactivé)
create or replace function isipa.mon_profil()
returns json language sql stable security definer set search_path = isipa as $$
  select json_build_object(
    'id', e.id,
    'nom', e.nom_tel_que_fourni,
    'promotion', json_build_object('id', p.id, 'nom', p.nom, 'lien_meet', p.lien_meet)
  )
  from isipa.etudiants e join isipa.promotions p on p.id = e.promotion_id
  where e.id = isipa.mon_etudiant_id();
$$;

-- Le compte connecté est-il un chef de section ? (renvoie aussi si un chef existe sans aal2)
create or replace function isipa.suis_je_chef()
returns boolean language sql stable security definer set search_path = isipa as $$
  select exists (select 1 from isipa.chefs where auth_user_id = auth.uid());
$$;

grant execute on function isipa.est_chef, isipa.mon_etudiant_id, isipa.ma_promotion_id,
  isipa.mon_profil, isipa.suis_je_chef to authenticated;

-- ---------------------------------------------------------------------
-- 3. SÉCURITÉ (RLS) — activée partout
-- ---------------------------------------------------------------------
alter table isipa.promotions      enable row level security;
alter table isipa.chefs           enable row level security;
alter table isipa.etudiants       enable row level security;
alter table isipa.horaires        enable row level security;
alter table isipa.clics_rejoindre enable row level security;
alter table isipa.tentatives      enable row level security;
-- chefs et tentatives : aucune règle => inaccessibles depuis l'application (serveur uniquement)

-- Promotions : l'étudiant ne voit QUE la sienne ; le chef voit et modifie tout
drop policy if exists promotions_lecture on isipa.promotions;
create policy promotions_lecture on isipa.promotions for select to authenticated
  using (isipa.est_chef() or id = isipa.ma_promotion_id());
drop policy if exists promotions_modif on isipa.promotions;
create policy promotions_modif on isipa.promotions for update to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());

-- Étudiants : lecture et modification par le chef uniquement
-- (création, nouveau code et suppression passent par les fonctions serveur)
drop policy if exists etudiants_lecture on isipa.etudiants;
create policy etudiants_lecture on isipa.etudiants for select to authenticated
  using (isipa.est_chef());
drop policy if exists etudiants_modif on isipa.etudiants;
create policy etudiants_modif on isipa.etudiants for update to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());
-- le chef ne peut modifier que ces colonnes (jamais le code ni la session)
revoke update on isipa.etudiants from authenticated, anon;
grant update (actif, email, whatsapp) on isipa.etudiants to authenticated;

-- Horaires : l'étudiant lit ceux de sa promotion ; le chef gère tout
drop policy if exists horaires_lecture on isipa.horaires;
create policy horaires_lecture on isipa.horaires for select to authenticated
  using (isipa.est_chef() or promotion_id = isipa.ma_promotion_id());
drop policy if exists horaires_ajout on isipa.horaires;
create policy horaires_ajout on isipa.horaires for insert to authenticated
  with check (isipa.est_chef());
drop policy if exists horaires_modif on isipa.horaires;
create policy horaires_modif on isipa.horaires for update to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());
drop policy if exists horaires_suppr on isipa.horaires;
create policy horaires_suppr on isipa.horaires for delete to authenticated
  using (isipa.est_chef());

-- Clics : l'étudiant enregistre les siens (pour un cours de sa promotion) ; le chef les lit
drop policy if exists clics_ajout on isipa.clics_rejoindre;
create policy clics_ajout on isipa.clics_rejoindre for insert to authenticated
  with check (
    etudiant_id = isipa.mon_etudiant_id()
    and exists (select 1 from isipa.horaires h
                where h.id = horaire_id and h.promotion_id = isipa.ma_promotion_id())
  );
drop policy if exists clics_lecture on isipa.clics_rejoindre;
create policy clics_lecture on isipa.clics_rejoindre for select to authenticated
  using (isipa.est_chef());

-- Aucun accès anonyme aux tables
revoke all on all tables in schema isipa from anon;

-- ---------------------------------------------------------------------
-- 4. APRÈS EXÉCUTION
-- ---------------------------------------------------------------------
-- A) Project Settings > Data API > Exposed schemas : ajouter « isipa » puis Save.
-- B) Déclarer le chef de section :
-- 1) Authentication > Users > Add user : email + mot de passe du chef de section
-- 2) Exécuter (en remplaçant l'email) :
--    insert into isipa.chefs (auth_user_id)
--    select id from auth.users where email = 'chef@exemple.com';
