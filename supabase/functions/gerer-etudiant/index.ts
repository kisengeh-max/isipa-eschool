// Actions sensibles réservées aux chefs de section :
//  - étudiants : nouveau code, déconnexion, suppression
//  - chefs de section (V1.3) : lister, ajouter, nouveau mot de passe provisoire, retirer
//  - V1.6 : lire les codes en attente d'envoi, supprimer une promotion ou une filière (avec les comptes)
//  - V2 / V3 : replays (Google Drive) et notifications, ouvertes aussi aux étudiants (voir _shared/espace.ts)
// (les actions « chef_* » sont regroupées ici pour ne pas modifier le fichier de déploiement)
import { ACTIONS_ESPACE, actionsEspace } from "../_shared/espace.ts";
import {
  CORS, reponse, erreur, verifierChef, nouveauCodeUnique, motDePasseInterne, afficherCode,
  motDePasseProvisoire, chiffrerCode, dechiffrerCode, supprimerComptes,
} from "../_shared/outils.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function actionsChefs(admin: SupabaseClient, moi: string, corps: Record<string, string>): Promise<Response> {
  // V1.5 : la gestion des chefs est réservée au chef PRINCIPAL
  const { data: moiChef } = await admin.from("chefs").select("principal").eq("auth_user_id", moi).maybeSingle();
  if (!moiChef?.principal) return erreur("Réservé au chef de section principal.", 403);

  if (corps.action === "chef_lister") {
    const { data: chefs, error } = await admin.from("chefs").select("auth_user_id, doit_changer_mdp, principal, cree_le").order("cree_le");
    if (error) return erreur("Lecture impossible.", 500);
    const liste = [];
    for (const c of chefs ?? []) {
      const { data } = await admin.auth.admin.getUserById(c.auth_user_id);
      liste.push({
        id: c.auth_user_id,
        email: data.user?.email ?? "(inconnu)",
        mot_de_passe_provisoire: c.doit_changer_mdp,
        derniere_connexion: data.user?.last_sign_in_at ?? null,
        cree_le: c.cree_le,
        moi: c.auth_user_id === moi,
        principal: c.principal,
      });
    }
    return reponse({ chefs: liste });
  }

  if (corps.action === "chef_ajouter") {
    const email = (corps.email ?? "").trim().toLowerCase();
    if (!FORMAT_EMAIL.test(email)) return erreur("Adresse email invalide.");
    const mdp = motDePasseProvisoire();
    const { data, error } = await admin.auth.admin.createUser({
      email, password: mdp, email_confirm: true, app_metadata: { role: "chef_isipa" },
    });
    if (error || !data.user) {
      if (/already|registered|exists/i.test(error?.message ?? "")) {
        return erreur("Cet email est déjà utilisé dans le projet (peut-être par ORÉA). Utilisez une autre adresse.", 409);
      }
      return erreur("Création du compte impossible.", 500);
    }
    const { error: errIns } = await admin.from("chefs").insert({ auth_user_id: data.user.id, doit_changer_mdp: true });
    if (errIns) {
      await admin.auth.admin.deleteUser(data.user.id);
      return erreur("Enregistrement impossible.", 500);
    }
    return reponse({ email, mot_de_passe_provisoire: mdp });
  }

  // Les actions suivantes portent sur un chef existant
  const cible = corps.chef_id ?? "";
  const { data: chef } = await admin.from("chefs").select("auth_user_id, principal").eq("auth_user_id", cible).maybeSingle();
  if (!chef) return erreur("Chef de section introuvable.", 404);
  if (chef.principal) return erreur("Le compte du chef principal ne peut pas être modifié ici.", 403);

  if (corps.action === "chef_reinitialiser") {
    const mdp = motDePasseProvisoire();
    const { data, error } = await admin.auth.admin.updateUserById(cible, { password: mdp });
    if (error) return erreur("Réinitialisation impossible.", 500);
    await admin.from("chefs").update({ doit_changer_mdp: true }).eq("auth_user_id", cible);
    return reponse({ email: data.user?.email, mot_de_passe_provisoire: mdp });
  }

  if (corps.action === "chef_retirer") {
    if (cible === moi) return erreur("Vous ne pouvez pas retirer votre propre compte.");
    const { count } = await admin.from("chefs").select("auth_user_id", { count: "exact", head: true });
    if ((count ?? 0) <= 1) return erreur("Il doit rester au moins un chef de section.");
    // Le compte a été créé pour ISIPA : on le supprime entièrement
    const { error } = await admin.auth.admin.deleteUser(cible);
    if (error) return erreur("Retrait impossible.", 500);
    return reponse({ ok: true });
  }

  return erreur("Action inconnue.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erreur("Méthode non autorisée.", 405);

  let corps: Record<string, string>;
  try { corps = await req.json(); } catch { return erreur("Requête invalide."); }

  // V2 / V3 : actions accessibles aux chefs et aux étudiants connectés (contrôle dans espace.ts)
  if (ACTIONS_ESPACE.has(corps.action ?? "")) return actionsEspace(req, corps);

  const chef = await verifierChef(req);
  if (!chef.ok) return chef.rep;
  const admin = chef.admin;

  if ((corps.action ?? "").startsWith("chef_")) return actionsChefs(admin, chef.userId, corps);

  // ---- V1.6 : codes en attente d'envoi (pour l'envoi WhatsApp / SMS / fiches)
  if (corps.action === "codes_lire") {
    const ids = Array.isArray((corps as Record<string, unknown>).etudiant_ids) ? (corps as Record<string, unknown>).etudiant_ids as string[] : [];
    if (ids.length === 0 || ids.length > 1000) return erreur("Liste d'étudiants invalide.");
    const { data, error } = await admin.from("etudiants").select("id, code_en_attente").in("id", ids);
    if (error) return erreur("Lecture impossible.", 500);
    const codes: Record<string, string> = {};
    for (const e of data ?? []) {
      if (e.code_en_attente) {
        const c = await dechiffrerCode(e.code_en_attente);
        if (c) codes[e.id] = c;
      }
    }
    return reponse({ codes });
  }

  // ---- V1.6 : suppression d'une promotion ou d'une filière, avec les comptes de ses étudiants
  if (corps.action === "promotion_supprimer" || corps.action === "filiere_supprimer") {
    const parPromo = corps.action === "promotion_supprimer";
    const id = Number(parPromo ? corps.promotion_id : corps.filiere_id);
    if (!id) return erreur("Identifiant invalide.");
    const { data: etus } = await admin.from("etudiants").select("auth_user_id").eq(parPromo ? "promotion_id" : "filiere_id", id);
    const supprimes = await supprimerComptes(admin, (etus ?? []).map((e) => e.auth_user_id).filter(Boolean));
    if (parPromo) {
      await admin.from("horaires").delete().eq("promotion_id", id);
      await admin.from("filieres").delete().eq("promotion_id", id);
      const { error } = await admin.from("promotions").delete().eq("id", id);
      if (error) return erreur("Suppression de la promotion impossible : " + error.message, 500);
    } else {
      const { error } = await admin.from("filieres").delete().eq("id", id);
      if (error) return erreur("Suppression de la filière impossible : " + error.message, 500);
    }
    return reponse({ ok: true, etudiants_supprimes: supprimes });
  }

  const { data: etu } = await admin.from("etudiants")
    .select("id, auth_user_id, nom_tel_que_fourni, whatsapp")
    .eq("id", corps.etudiant_id ?? "").maybeSingle();
  if (!etu) return erreur("Étudiant introuvable.", 404);

  if (corps.action === "regenerer") {
    // L'ancien code devient invalide et l'étudiant est déconnecté partout
    const { code, empreinte } = await nouveauCodeUnique(admin);
    const { error: errAuth } = await admin.auth.admin.updateUserById(etu.auth_user_id, {
      password: await motDePasseInterne(code, etu.id),
    });
    if (errAuth) return erreur("Échec de la mise à jour du compte.", 500);
    const { error } = await admin.from("etudiants")
      .update({ code_empreinte: empreinte, session_active: null, code_en_attente: await chiffrerCode(afficherCode(code)),
        code_envoye_le: null, code_envoye_par: null }).eq("id", etu.id);
    if (error) return erreur("Échec de l'enregistrement du code.", 500);
    return reponse({ nom: etu.nom_tel_que_fourni, whatsapp: etu.whatsapp, code: afficherCode(code) });
  }

  if (corps.action === "deconnecter") {
    await admin.from("etudiants").update({ session_active: null }).eq("id", etu.id);
    return reponse({ ok: true });
  }

  if (corps.action === "supprimer") {
    // Supprime le compte ; la fiche et son historique suivent (cascade)
    const { error } = await admin.auth.admin.deleteUser(etu.auth_user_id);
    if (error) return erreur("Suppression impossible.", 500);
    return reponse({ ok: true });
  }

  return erreur("Action inconnue.");
});
