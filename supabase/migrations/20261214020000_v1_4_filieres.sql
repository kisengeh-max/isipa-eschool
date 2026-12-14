-- =====================================================================
-- ISIPA E-SCHOOL — V1.4 : filières (listes) à l'intérieur des promotions
-- Promotion 1 : L1 IG, L1 TMR, L1 MARK, L1 CPTE, L1 FISC
-- Promotion 2 : L2 IG, L2 TMR, L2 MARK, L2 CPTE, L2 FISC
-- Les noms affichés sont modifiables ensuite par le chef de section.
-- À exécuter une seule fois dans l'éditeur SQL de Supabase.
-- =====================================================================

create table if not exists isipa.filieres (
  id            integer generated always as identity primary key,
  promotion_id  smallint not null references isipa.promotions(id),
  code          text not null unique,   -- libellé d'origine, sert à reconnaître la filière dans les fichiers
  nom           text not null,          -- nom affiché, modifiable (ex. « FISCALITÉ »)
  ordre         smallint not null default 0,
  cree_le       timestamptz not null default now()
);

insert into isipa.filieres (promotion_id, code, nom, ordre) values
  (1, 'L1 IG',   'L1 IG',   1), (1, 'L1 TMR', 'L1 TMR', 2), (1, 'L1 MARK', 'L1 MARK', 3),
  (1, 'L1 CPTE', 'L1 CPTE', 4), (1, 'L1 FISC', 'L1 FISC', 5),
  (2, 'L2 IG',   'L2 IG',   1), (2, 'L2 TMR', 'L2 TMR', 2), (2, 'L2 MARK', 'L2 MARK', 3),
  (2, 'L2 CPTE', 'L2 CPTE', 4), (2, 'L2 FISC', 'L2 FISC', 5)
on conflict (code) do nothing;

-- Chaque étudiant appartient à une filière ; sa promotion en découle automatiquement
alter table isipa.etudiants add column if not exists filiere_id integer references isipa.filieres(id);
create index if not exists etudiants_filiere_idx on isipa.etudiants(filiere_id);

create or replace function isipa.promotion_depuis_filiere()
returns trigger language plpgsql set search_path = isipa as $$
begin
  if new.filiere_id is not null then
    select promotion_id into new.promotion_id from isipa.filieres where id = new.filiere_id;
  end if;
  return new;
end;
$$;

drop trigger if exists etudiants_promotion_filiere on isipa.etudiants;
create trigger etudiants_promotion_filiere
  before insert or update of filiere_id on isipa.etudiants
  for each row execute function isipa.promotion_depuis_filiere();

-- Droits
grant all on isipa.filieres to service_role;
grant select, insert, update, delete on isipa.filieres to authenticated;
revoke all on isipa.filieres from anon;
grant update (filiere_id) on isipa.etudiants to authenticated;

alter table isipa.filieres enable row level security;
drop policy if exists filieres_lecture on isipa.filieres;
create policy filieres_lecture on isipa.filieres for select to authenticated
  using (isipa.est_chef() or promotion_id = isipa.ma_promotion_id());
drop policy if exists filieres_ajout on isipa.filieres;
create policy filieres_ajout on isipa.filieres for insert to authenticated with check (isipa.est_chef());
drop policy if exists filieres_modif on isipa.filieres;
create policy filieres_modif on isipa.filieres for update to authenticated
  using (isipa.est_chef()) with check (isipa.est_chef());
drop policy if exists filieres_suppr on isipa.filieres;
create policy filieres_suppr on isipa.filieres for delete to authenticated using (isipa.est_chef());

-- Le profil de l'étudiant indique aussi sa filière
create or replace function isipa.mon_profil()
returns json language sql stable security definer set search_path = isipa as $$
  select json_build_object(
    'id', e.id,
    'nom', e.nom_tel_que_fourni,
    'filiere', (select f.nom from isipa.filieres f where f.id = e.filiere_id),
    'promotion', json_build_object('id', p.id, 'nom', p.nom, 'lien_meet', p.lien_meet)
  )
  from isipa.etudiants e join isipa.promotions p on p.id = e.promotion_id
  where e.id = isipa.mon_etudiant_id();
$$;

-- Vérification : les 10 filières
select p.nom as promotion, f.nom as filiere
from isipa.filieres f join isipa.promotions p on p.id = f.promotion_id
order by f.promotion_id, f.ordre;
