-- =====================================================================
-- ISIPA E-SCHOOL — V2 + V3
--  • Corrections : couleur orange de la Promotion III, modification des jours fériés
--  • V2 replays : enregistrements faits en salle, signets, replays (Google Drive), 6 jours
--  • V3 messagerie : messages privés (chef <-> étudiant), annonces (promotion / tous),
--    accusés de réception et de lecture, notifications sur le téléphone
--  • Réveil quotidien de Supabase (évite la mise en pause pendant les vacances)
-- Tout reste dans le schéma « isipa » (ORÉA orbit n'est pas touché).
-- Sans danger s'il est relancé.
-- =====================================================================

-- ---------------------------------------------------------------- 0. Corrections
update isipa.promotions set couleur = '#0047d8' where id = 1;
update isipa.promotions set couleur = '#d99a00' where id = 2;
update isipa.promotions set couleur = '#e8590c' where id = 3;

drop policy if exists feries_modif on isipa.jours_feries;
create policy feries_modif on isipa.jours_feries for update to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());

-- ---------------------------------------------------------------- 1. Réglages
-- Réglages visibles par les chefs (dossier Google Drive, clé Google…)
create table if not exists isipa.reglages (
  cle         text primary key,
  valeur      text,
  modifie_le  timestamptz not null default now()
);
-- Réglages internes (clés des notifications…) : serveur uniquement
create table if not exists isipa.reglages_prives (
  cle         text primary key,
  valeur      text not null,
  cree_le     timestamptz not null default now()
);

-- ---------------------------------------------------------------- 2. Replays (V2)
-- Un enregistrement = un cours enregistré sur le PC de la salle (une ou plusieurs parties d'environ 1 h)
create table if not exists isipa.enregistrements (
  id            uuid primary key,                 -- créé par le PC (fonctionne hors ligne)
  promotion_id  smallint not null references isipa.promotions(id) on delete cascade,
  horaire_id    uuid references isipa.horaires(id) on delete set null,
  titre         text not null,
  enseignant    text,
  debut         timestamptz not null,
  fin           timestamptz,
  parties       jsonb not null default '[]'::jsonb,  -- [{ partie, fichier, duree, taille }]
  cree_par      uuid default auth.uid(),
  cree_le       timestamptz not null default now()
);
create index if not exists enregistrements_promo_idx on isipa.enregistrements(promotion_id, debut);

-- Signets posés pendant le cours (« Marquer ce moment »)
create table if not exists isipa.signets (
  id                 uuid primary key,
  enregistrement_id  uuid not null references isipa.enregistrements(id) on delete cascade,
  partie             smallint not null default 1,
  seconde            integer not null check (seconde >= 0),
  libelle            text not null default 'Moment important',
  cree_le            timestamptz not null default now()
);
create index if not exists signets_enr_idx on isipa.signets(enregistrement_id, partie);

-- Fichiers audio trouvés dans le dossier Google Drive
create table if not exists isipa.replays (
  id                 uuid primary key default gen_random_uuid(),
  drive_id           text not null unique,
  nom_fichier        text not null,
  promotion_id       smallint references isipa.promotions(id) on delete cascade,   -- vide = non reconnu
  enregistrement_id  uuid references isipa.enregistrements(id) on delete set null,
  partie             smallint not null default 1,
  titre              text,
  enseignant         text,
  date_cours         date,
  taille             bigint,
  duree              integer,                    -- secondes
  ajoute_le          timestamptz not null default now(),   -- arrivée sur Drive
  expire_le          timestamptz not null,                 -- ajoute_le + 6 jours
  prolonge_jusqu     timestamptz,                          -- prolongation par le chef
  masque             boolean not null default false
);
create index if not exists replays_promo_idx on isipa.replays(promotion_id, date_cours);

-- ---------------------------------------------------------------- 3. Messagerie (V3)
create table if not exists isipa.messages (
  id            uuid primary key,                  -- créé par l'appareil (envoi différé hors ligne)
  cible         text not null check (cible in ('etudiant', 'promotion', 'tous')),
  etudiant_id   uuid references isipa.etudiants(id) on delete cascade,
  promotion_id  smallint references isipa.promotions(id) on delete cascade,
  de_etudiant   boolean not null default false,   -- true = réponse de l'étudiant
  auteur        uuid not null default auth.uid(),
  contenu       text not null check (char_length(contenu) between 1 and 4000),
  envoye_le     timestamptz not null default now(),
  recu_le       timestamptz not null default now(),
  distribue_le  timestamptz,                       -- arrivé sur l'appareil du destinataire
  lu_le         timestamptz,                       -- lu (double coche bleue)
  notifie_le    timestamptz,                       -- notification envoyée sur les téléphones
  constraint messages_cible_ok check (
    (cible = 'etudiant'  and etudiant_id is not null and promotion_id is null) or
    (cible = 'promotion' and promotion_id is not null and etudiant_id is null) or
    (cible = 'tous'      and etudiant_id is null and promotion_id is null)),
  constraint messages_reponse_ok check (not de_etudiant or cible = 'etudiant')
);
alter table isipa.messages add column if not exists notifie_le timestamptz;
create index if not exists messages_etu_idx  on isipa.messages(etudiant_id, envoye_le);
create index if not exists messages_promo_idx on isipa.messages(promotion_id, envoye_le);
create index if not exists messages_cible_idx on isipa.messages(cible, envoye_le);

-- L'heure d'envoi vient de l'appareil (envoi hors ligne), mais jamais dans le futur
create or replace function isipa.messages_heure()
returns trigger language plpgsql set search_path = isipa as $$
begin
  new.envoye_le := least(coalesce(new.envoye_le, now()), now());
  new.recu_le := now();
  return new;
end;
$$;
drop trigger if exists messages_heure on isipa.messages;
create trigger messages_heure before insert on isipa.messages
  for each row execute function isipa.messages_heure();

-- Lecture des annonces (promotion / tous) par chaque étudiant
create table if not exists isipa.messages_lus (
  message_id   uuid not null references isipa.messages(id) on delete cascade,
  etudiant_id  uuid not null references isipa.etudiants(id) on delete cascade,
  lu_le        timestamptz not null default now(),
  primary key (message_id, etudiant_id)
);

-- Abonnements aux notifications (un par appareil)
create table if not exists isipa.abonnements_push (
  endpoint      text primary key,
  p256dh        text not null,
  auth          text not null,
  auth_user_id  uuid not null references auth.users(id) on delete cascade,
  etudiant_id   uuid references isipa.etudiants(id) on delete cascade,
  est_chef      boolean not null default false,
  cree_le       timestamptz not null default now()
);
create index if not exists abonnements_etu_idx on isipa.abonnements_push(etudiant_id);

-- ---------------------------------------------------------------- 4. Réveil quotidien
create table if not exists isipa.reveils (
  id          bigint generated always as identity primary key,
  horodatage  timestamptz not null default now()
);

-- ---------------------------------------------------------------- 5. Droits
grant all on isipa.reglages, isipa.reglages_prives, isipa.enregistrements, isipa.signets, isipa.replays,
  isipa.messages, isipa.messages_lus, isipa.abonnements_push, isipa.reveils to service_role;
grant all on all sequences in schema isipa to service_role;
grant select, insert, update, delete on isipa.reglages, isipa.enregistrements, isipa.signets to authenticated;
grant select, update, delete on isipa.replays to authenticated;
grant select, insert, delete on isipa.messages to authenticated;
grant select on isipa.messages_lus to authenticated;
revoke all on isipa.reglages, isipa.reglages_prives, isipa.enregistrements, isipa.signets, isipa.replays,
  isipa.messages, isipa.messages_lus, isipa.abonnements_push, isipa.reveils from anon;
revoke all on isipa.reglages_prives, isipa.abonnements_push, isipa.reveils from authenticated;

alter table isipa.reglages         enable row level security;
alter table isipa.reglages_prives  enable row level security;   -- aucune règle : serveur uniquement
alter table isipa.enregistrements  enable row level security;
alter table isipa.signets          enable row level security;
alter table isipa.replays          enable row level security;
alter table isipa.messages         enable row level security;
alter table isipa.messages_lus     enable row level security;
alter table isipa.abonnements_push enable row level security;   -- aucune règle : passe par les fonctions
alter table isipa.reveils          enable row level security;   -- aucune règle : passe par isipa.reveil()

-- Réglages, enregistrements, signets : chefs uniquement
drop policy if exists reglages_chef on isipa.reglages;
create policy reglages_chef on isipa.reglages for all to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());
drop policy if exists enregistrements_chef on isipa.enregistrements;
create policy enregistrements_chef on isipa.enregistrements for all to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());
drop policy if exists signets_chef on isipa.signets;
create policy signets_chef on isipa.signets for all to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());

-- Replays : les chefs voient et gèrent tout (les étudiants passent par isipa.mes_replays())
drop policy if exists replays_lecture on isipa.replays;
create policy replays_lecture on isipa.replays for select to authenticated using (isipa.est_chef());
drop policy if exists replays_modif on isipa.replays;
create policy replays_modif on isipa.replays for update to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());
drop policy if exists replays_suppr on isipa.replays;
create policy replays_suppr on isipa.replays for delete to authenticated using (isipa.est_chef());

-- Messages : chacun ne voit que ce qui le concerne
drop policy if exists messages_lecture on isipa.messages;
create policy messages_lecture on isipa.messages for select to authenticated using (
  isipa.est_chef()
  or (cible = 'etudiant'  and etudiant_id = isipa.mon_etudiant_id())
  or (cible = 'promotion' and promotion_id = isipa.ma_promotion_id())
  or (cible = 'tous'      and isipa.mon_etudiant_id() is not null)
);
drop policy if exists messages_ajout_chef on isipa.messages;
create policy messages_ajout_chef on isipa.messages for insert to authenticated
  with check (isipa.est_chef() and not de_etudiant and auteur = auth.uid());
drop policy if exists messages_ajout_etudiant on isipa.messages;
create policy messages_ajout_etudiant on isipa.messages for insert to authenticated
  with check (de_etudiant and cible = 'etudiant' and etudiant_id = isipa.mon_etudiant_id() and auteur = auth.uid());
drop policy if exists messages_suppr on isipa.messages;
create policy messages_suppr on isipa.messages for delete to authenticated using (isipa.est_chef());

drop policy if exists messages_lus_lecture on isipa.messages_lus;
create policy messages_lus_lecture on isipa.messages_lus for select to authenticated
  using (isipa.est_chef() or etudiant_id = isipa.mon_etudiant_id());

-- ---------------------------------------------------------------- 6. Fonctions
-- Replays visibles par l'étudiant connecté (sa promotion, pas encore expirés) + signets
create or replace function isipa.mes_replays()
returns json language sql stable security definer set search_path = isipa as $$
  select json_build_object(
    'cle', (select valeur from isipa.reglages where cle = 'google_cle'),
    'replays', coalesce((
      select json_agg(json_build_object(
        'id', r.id, 'drive_id', r.drive_id, 'titre', coalesce(r.titre, r.nom_fichier), 'enseignant', r.enseignant,
        'date_cours', r.date_cours, 'partie', r.partie, 'taille', r.taille, 'duree', r.duree,
        'enregistrement_id', r.enregistrement_id, 'ajoute_le', r.ajoute_le,
        'fin_le', greatest(r.expire_le, coalesce(r.prolonge_jusqu, r.expire_le)),
        'nb_parties', (select count(*) from isipa.replays x
                       where x.enregistrement_id is not null and x.enregistrement_id = r.enregistrement_id),
        'signets', coalesce((
          select json_agg(json_build_object('seconde', s.seconde, 'libelle', s.libelle) order by s.seconde)
          from isipa.signets s where s.enregistrement_id = r.enregistrement_id and s.partie = r.partie), '[]'::json)
      ) order by r.date_cours desc nulls last, r.ajoute_le desc, r.partie)
      from isipa.replays r
      where r.promotion_id = isipa.ma_promotion_id()
        and not r.masque
        and greatest(r.expire_le, coalesce(r.prolonge_jusqu, r.expire_le)) > now()
    ), '[]'::json)
  )
  where isipa.mon_etudiant_id() is not null;
$$;

-- Accusés de réception (distribue = true) et de lecture (lu = true)
create or replace function isipa.marquer_messages(ids uuid[], lu boolean)
returns void language plpgsql security definer set search_path = isipa as $$
declare
  moi uuid := isipa.mon_etudiant_id();
begin
  if moi is not null then
    update isipa.messages
       set distribue_le = coalesce(distribue_le, now()),
           lu_le = case when lu then coalesce(lu_le, now()) else lu_le end
     where id = any(ids) and cible = 'etudiant' and etudiant_id = moi and not de_etudiant;
    if lu then
      insert into isipa.messages_lus (message_id, etudiant_id)
      select m.id, moi from isipa.messages m
       where m.id = any(ids)
         and ((m.cible = 'promotion' and m.promotion_id = isipa.ma_promotion_id()) or m.cible = 'tous')
      on conflict do nothing;
    end if;
  elsif isipa.est_chef() then
    update isipa.messages
       set distribue_le = coalesce(distribue_le, now()),
           lu_le = case when lu then coalesce(lu_le, now()) else lu_le end
     where id = any(ids) and de_etudiant;
  end if;
end;
$$;

-- Liste des discussions privées (pour les chefs), la plus récente en premier
create or replace function isipa.conversations_chef()
returns json language sql stable security definer set search_path = isipa as $$
  select coalesce(json_agg(c order by c.dernier_le desc), '[]'::json) from (
    select distinct on (m.etudiant_id)
      m.etudiant_id, e.nom_tel_que_fourni as nom, e.promotion_id, e.whatsapp,
      m.contenu as dernier, m.envoye_le as dernier_le, m.de_etudiant, m.lu_le, m.distribue_le,
      (select count(*) from isipa.messages x
        where x.etudiant_id = m.etudiant_id and x.de_etudiant and x.lu_le is null) as non_lus
    from isipa.messages m
    join isipa.etudiants e on e.id = m.etudiant_id
    where isipa.est_chef() and m.cible = 'etudiant'
    order by m.etudiant_id, m.envoye_le desc
  ) c;
$$;

-- Nombre de lectures des annonces : { "<id>": { "lus": 12, "total": 45 } }
create or replace function isipa.lectures_annonces(ids uuid[])
returns json language sql stable security definer set search_path = isipa as $$
  select coalesce(json_object_agg(m.id, json_build_object(
    'lus', (select count(*) from isipa.messages_lus l where l.message_id = m.id),
    'total', (select count(*) from isipa.etudiants e
              where e.actif and (m.cible = 'tous' or e.promotion_id = m.promotion_id))
  )), '{}'::json)
  from isipa.messages m
  where isipa.est_chef() and m.id = any(ids) and m.cible in ('promotion', 'tous');
$$;

-- Notifications : enregistre l'appareil de la personne connectée
create or replace function isipa.enregistrer_abonnement(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = isipa as $$
declare
  moi uuid := isipa.mon_etudiant_id();
begin
  if moi is not null then
    -- une seule session étudiante à la fois : un seul appareil reçoit les notifications
    delete from isipa.abonnements_push where etudiant_id = moi and endpoint <> p_endpoint;
    insert into isipa.abonnements_push (endpoint, p256dh, auth, auth_user_id, etudiant_id, est_chef)
    values (p_endpoint, p_p256dh, p_auth, auth.uid(), moi, false)
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
      auth_user_id = excluded.auth_user_id, etudiant_id = excluded.etudiant_id, est_chef = false;
  elsif isipa.est_chef() then
    insert into isipa.abonnements_push (endpoint, p256dh, auth, auth_user_id, etudiant_id, est_chef)
    values (p_endpoint, p_p256dh, p_auth, auth.uid(), null, true)
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
      auth_user_id = excluded.auth_user_id, etudiant_id = null, est_chef = true;
  else
    raise exception 'Session invalide';
  end if;
end;
$$;

create or replace function isipa.retirer_abonnement(p_endpoint text)
returns void language sql security definer set search_path = isipa as $$
  delete from isipa.abonnements_push where endpoint = p_endpoint and auth_user_id = auth.uid();
$$;

-- Réveil quotidien (appelé par GitHub Actions) : une vraie écriture dans la base
create or replace function isipa.reveil()
returns timestamptz language sql volatile security definer set search_path = isipa as $$
  delete from isipa.reveils where horodatage < now() - interval '60 days';
  insert into isipa.reveils default values returning horodatage;
$$;

grant execute on function isipa.mes_replays, isipa.marquer_messages, isipa.conversations_chef,
  isipa.lectures_annonces, isipa.enregistrer_abonnement, isipa.retirer_abonnement to authenticated;
grant execute on function isipa.reveil to anon, authenticated;

-- ---------------------------------------------------------------- 7. Temps réel (messages instantanés)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'isipa' and tablename = 'messages') then
      alter publication supabase_realtime add table isipa.messages;
    end if;
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'isipa' and tablename = 'messages_lus') then
      alter publication supabase_realtime add table isipa.messages_lus;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------- 8. Vérification
select 'Promotion III en orange' as controle, (select couleur from isipa.promotions where id = 3) as resultat
union all select 'Réveil', isipa.reveil()::text
union all select 'Tables V2 + V3', (select count(*)::text from information_schema.tables
  where table_schema = 'isipa' and table_name in ('reglages', 'enregistrements', 'signets', 'replays',
    'messages', 'messages_lus', 'abonnements_push', 'reveils', 'reglages_prives')) || ' / 9';
