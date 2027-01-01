-- =====================================================================
-- ISIPA E-SCHOOL — V2.1
--  • Rappel automatique 10 minutes avant chaque cours (notification étudiants + chefs)
--    La base vérifie chaque minute (pg_cron) et appelle la fonction serveur (pg_net).
--  • Message de bienvenue : les messages automatiques ne créent pas de discussion chez le chef
-- Tout reste dans le schéma « isipa ». Sans danger s'il est relancé.
-- =====================================================================
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists isipa.rappels_envoyes (
  horaire_id  uuid primary key references isipa.horaires(id) on delete cascade,
  envoye_le   timestamptz not null default now()
);
alter table isipa.rappels_envoyes enable row level security;   -- aucune règle : serveur uniquement
revoke all on isipa.rappels_envoyes from anon, authenticated;
grant all on isipa.rappels_envoyes to service_role;

-- Jeton secret partagé entre la base et la fonction serveur (créé une seule fois)
insert into isipa.reglages_prives (cle, valeur)
values ('rappel_jeton', md5(random()::text || clock_timestamp()::text) || md5(random()::text || pg_backend_pid()::text))
on conflict (cle) do nothing;
insert into isipa.reglages_prives (cle, valeur)
values ('url_fonctions', 'https://ihxfbfnqjfxkcieujnbx.supabase.co/functions/v1')
on conflict (cle) do update set valeur = excluded.valeur;

-- Cours qui commencent dans 4 à 11 minutes (heure de Kinshasa / Idiofa) et pas encore rappelés
create or replace function isipa.lancer_rappels()
returns integer language plpgsql security definer set search_path = isipa, extensions as $$
declare
  ids uuid[];
  adresse text;
  jeton text;
begin
  select coalesce(array_agg(h.id), '{}') into ids
    from isipa.horaires h
   where ((h.date + h.heure_debut) at time zone 'Africa/Kinshasa')
         between now() + interval '4 minutes' and now() + interval '11 minutes'
     and not exists (select 1 from isipa.rappels_envoyes r where r.horaire_id = h.id);
  if cardinality(ids) = 0 then return 0; end if;

  insert into isipa.rappels_envoyes (horaire_id) select unnest(ids) on conflict do nothing;
  select valeur into adresse from isipa.reglages_prives where cle = 'url_fonctions';
  select valeur into jeton from isipa.reglages_prives where cle = 'rappel_jeton';
  perform net.http_post(
    url := adresse || '/gerer-etudiant',
    body := jsonb_build_object('action', 'rappels', 'jeton', jeton, 'horaires', to_jsonb(ids)),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 30000
  );
  delete from isipa.rappels_envoyes where envoye_le < now() - interval '30 days';
  return cardinality(ids);
end;
$$;
revoke execute on function isipa.lancer_rappels() from public, anon, authenticated;

-- Vérification chaque minute + petit ménage quotidien du journal des tâches
do $$
begin
  if exists (select 1 from cron.job where jobname = 'isipa-rappels') then perform cron.unschedule('isipa-rappels'); end if;
  if exists (select 1 from cron.job where jobname = 'isipa-menage-cron') then perform cron.unschedule('isipa-menage-cron'); end if;
end $$;
select cron.schedule('isipa-rappels', '* * * * *', 'select isipa.lancer_rappels()');
select cron.schedule('isipa-menage-cron', '17 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);

-- Discussions du chef : le message automatique de bienvenue ne compte pas comme une discussion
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
      and m.auteur <> '00000000-0000-0000-0000-000000000000'
    order by m.etudiant_id, m.envoye_le desc
  ) c;
$$;
