-- =====================================================================
-- ISIPA IDIOFA — V1.2 : connexion des chefs de section par email + mot de passe
-- (suppression de la validation en 2 étapes / Google Authenticator)
-- Les comptes existants sont CONSERVÉS : même email, même mot de passe.
-- À exécuter une seule fois dans l'éditeur SQL de Supabase.
-- =====================================================================

-- Le chef de section n'a plus besoin de la validation en 2 étapes
create or replace function isipa.est_chef()
returns boolean language sql stable security definer set search_path = isipa as $$
  select exists (select 1 from isipa.chefs where auth_user_id = auth.uid());
$$;

-- Retire Google Authenticator des comptes chefs de section UNIQUEMENT
-- (les comptes d'ORÉA orbit ne sont pas touchés)
delete from auth.mfa_factors
where user_id in (select auth_user_id from isipa.chefs);

-- Vérification : liste des chefs, tous doivent afficher 0 facteur
select u.email as chef_de_section,
       (select count(*) from auth.mfa_factors f where f.user_id = u.id) as facteurs_2_etapes
from isipa.chefs c join auth.users u on u.id = c.auth_user_id;
