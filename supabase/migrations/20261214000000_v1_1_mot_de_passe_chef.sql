-- =====================================================================
-- ISIPA IDIOFA — V1.1 : mot de passe provisoire des chefs de section
-- Un nouveau chef reçoit un mot de passe provisoire ; l'application
-- l'oblige à choisir son propre mot de passe (que personne d'autre ne connaît).
-- À exécuter une seule fois dans l'éditeur SQL de Supabase.
-- =====================================================================

alter table isipa.chefs
  add column if not exists doit_changer_mdp boolean not null default true;

-- Les chefs déjà enregistrés ont choisi eux-mêmes leur mot de passe
update isipa.chefs set doit_changer_mdp = false;

-- Le chef connecté doit-il remplacer son mot de passe provisoire ?
create or replace function isipa.chef_doit_changer_mdp()
returns boolean language sql stable security definer set search_path = isipa as $$
  select coalesce((select doit_changer_mdp from isipa.chefs where auth_user_id = auth.uid()), false);
$$;

-- Appelé après le changement de mot de passe
create or replace function isipa.chef_mdp_change()
returns void language sql security definer set search_path = isipa as $$
  update isipa.chefs set doit_changer_mdp = false
  where auth_user_id = auth.uid() and isipa.est_chef();
$$;

grant execute on function isipa.chef_doit_changer_mdp, isipa.chef_mdp_change to authenticated;
