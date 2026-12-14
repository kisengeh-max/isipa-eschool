# Ajouter un chef de section (sans connaître son mot de passe)

Principe : l'assistant crée le compte avec un **mot de passe provisoire**.
À sa première connexion, le chef de section active la validation en 2 étapes **sur son propre téléphone**,
puis l'application l'**oblige** à choisir son mot de passe personnel. Personne d'autre ne le connaît.

## 1. Créer le compte (assistant)

<https://supabase.com/dashboard/project/ihxfbfnqjfxkcieujnbx/auth/users>
→ **Add user → Create new user**
- Email : l'email du chef de section
- Password : un mot de passe provisoire (ex. `Provisoire2026x`)
- Cocher **Auto Confirm User** → **Create user**

## 2. L'enregistrer comme chef de section (assistant)

<https://supabase.com/dashboard/project/ihxfbfnqjfxkcieujnbx/sql/new>
```sql
insert into isipa.chefs (auth_user_id, doit_changer_mdp)
select id, true from auth.users where email = 'EMAIL_DU_CHEF';

select u.email, c.doit_changer_mdp
from isipa.chefs c join auth.users u on u.id = c.auth_user_id;
```

## 3. Transmettre au chef de section

- l'adresse : <https://kisengeh-max.github.io/isipa-eschool/#/chef/connexion>
- son email et le mot de passe **provisoire**

## 4. Première connexion (le chef de section, seul, sur son téléphone)

1. Email + mot de passe provisoire.
2. Activer la validation en 2 étapes avec **Google Authenticator sur son téléphone**.
3. Choisir son **mot de passe personnel** (écran obligatoire).

Le mot de passe provisoire ne fonctionne plus ensuite.

## Retirer un chef de section

```sql
delete from isipa.chefs
where auth_user_id = (select id from auth.users where email = 'EMAIL_DU_CHEF');
```
Il perd immédiatement l'accès à l'espace chef de section.

## Mot de passe oublié par un chef

Recommencer l'étape 1 autrement : remettre un mot de passe provisoire puis réactiver le changement obligatoire :
```sql
update auth.users
set encrypted_password = extensions.crypt('MOT_DE_PASSE_PROVISOIRE', extensions.gen_salt('bf')), updated_at = now()
where email = 'EMAIL_DU_CHEF';

update isipa.chefs set doit_changer_mdp = true
where auth_user_id = (select id from auth.users where email = 'EMAIL_DU_CHEF');
```
