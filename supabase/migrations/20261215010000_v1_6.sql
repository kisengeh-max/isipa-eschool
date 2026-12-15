-- =====================================================================
-- ISIPA E-SCHOOL — V1.6
--  • promotions : chiffres romains, couleur propre, ajout / suppression
--  • étudiants : blocage daté avec motif, codes « en attente d'envoi », statut d'envoi
--  • jours fériés de la RDC (Ordonnance n° 23/042 du 30 mars 2023), modifiables
-- Sans danger s'il est relancé.
-- =====================================================================

-- ---------------------------------------------------------------- Promotions
alter table isipa.promotions add column if not exists couleur text;
update isipa.promotions set nom = 'Promotion I',   couleur = coalesce(couleur, '#0047d8') where id = 1;
update isipa.promotions set nom = 'Promotion II',  couleur = coalesce(couleur, '#d99a00') where id = 2;
update isipa.promotions set nom = 'Promotion III', couleur = coalesce(couleur, '#16a064') where id = 3;

drop policy if exists promotions_ajout on isipa.promotions;
create policy promotions_ajout on isipa.promotions for insert to authenticated with check (isipa.est_chef());
-- (la suppression passe par la fonction serveur, qui supprime aussi les comptes des étudiants)

-- ---------------------------------------------------------------- Étudiants
alter table isipa.etudiants add column if not exists bloque_jusqu   timestamptz;  -- blocage temporaire (sanction)
alter table isipa.etudiants add column if not exists motif_blocage  text;
alter table isipa.etudiants add column if not exists code_en_attente text;        -- code chiffré, effacé à la 1re connexion
alter table isipa.etudiants add column if not exists code_envoye_le  timestamptz;
alter table isipa.etudiants add column if not exists code_envoye_par text;        -- whatsapp | sms | fiche

grant update (nom_tel_que_fourni, bloque_jusqu, motif_blocage, code_envoye_le, code_envoye_par) on isipa.etudiants to authenticated;

-- Un étudiant bloqué (jusqu'à une date) perd l'accès immédiatement
create or replace function isipa.mon_etudiant_id()
returns uuid language sql stable security definer set search_path = isipa as $$
  select e.id from isipa.etudiants e
  where e.auth_user_id = auth.uid()
    and e.actif
    and (e.bloque_jusqu is null or e.bloque_jusqu <= now())
    and e.session_active is not null
    and e.session_active::text = coalesce(auth.jwt() ->> 'session_id', '');
$$;

-- ---------------------------------------------------------------- Jours fériés
create table if not exists isipa.jours_feries (
  id         integer generated always as identity primary key,
  date       date not null,           -- pour un jour annuel, seule la date (jour et mois) compte
  nom        text not null,
  annuel     boolean not null default false,
  cree_le    timestamptz not null default now(),
  unique (date, nom)
);

insert into isipa.jours_feries (date, nom, annuel) values
  ('2000-01-01', 'Nouvel An', true),
  ('2000-01-04', 'Journée des Martyrs de l''indépendance', true),
  ('2000-01-16', 'Journée de Laurent-Désiré Kabila', true),
  ('2000-01-17', 'Journée de Patrice Emery Lumumba', true),
  ('2000-04-06', 'Journée du combat de Simon Kimbangu', true),
  ('2000-05-01', 'Fête du Travail', true),
  ('2000-05-17', 'Journée de la Libération', true),
  ('2000-06-30', 'Fête de l''indépendance de la RDC', true),
  ('2000-08-01', 'Fête des Parents', true),
  ('2000-08-02', 'Journée du génocide congolais (Genocost)', true),
  ('2000-12-25', 'Noël', true)
on conflict (date, nom) do nothing;

grant all on isipa.jours_feries to service_role;
grant select, insert, update, delete on isipa.jours_feries to authenticated;
revoke all on isipa.jours_feries from anon;
alter table isipa.jours_feries enable row level security;
drop policy if exists feries_lecture on isipa.jours_feries;
create policy feries_lecture on isipa.jours_feries for select to authenticated using (true);
drop policy if exists feries_ajout on isipa.jours_feries;
create policy feries_ajout on isipa.jours_feries for insert to authenticated with check (isipa.est_chef());
drop policy if exists feries_suppr on isipa.jours_feries;
create policy feries_suppr on isipa.jours_feries for delete to authenticated using (isipa.est_chef());

-- ---------------------------------------------------------------- Vérification
select p.nom as promotion, p.couleur,
       (select count(*) from isipa.filieres f where f.promotion_id = p.id) as filieres,
       (select count(*) from isipa.jours_feries) as jours_feries
from isipa.promotions p order by p.ordre;
