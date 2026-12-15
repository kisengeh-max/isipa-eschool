-- =====================================================================
-- ISIPA E-SCHOOL — V1.5 : chef de section PRINCIPAL
-- Seul le chef principal voit la page « Chefs de section » et peut
-- ajouter, réinitialiser ou retirer les autres chefs.
-- Les autres chefs gardent tous les autres droits.
-- =====================================================================

alter table isipa.chefs add column if not exists principal boolean not null default false;

-- Chef principal : percepteur.orea@gmail.com
update isipa.chefs set principal = true
where auth_user_id = (select id from auth.users where email = 'percepteur.orea@gmail.com');

-- Le compte connecté est-il le chef principal ?
create or replace function isipa.est_chef_principal()
returns boolean language sql stable security definer set search_path = isipa as $$
  select coalesce((select principal from isipa.chefs where auth_user_id = auth.uid()), false);
$$;
grant execute on function isipa.est_chef_principal to authenticated;

-- Vérification
select u.email as chef_de_section, c.principal, c.doit_changer_mdp as mot_de_passe_provisoire
from isipa.chefs c join auth.users u on u.id = c.auth_user_id order by c.principal desc;
