// Actions sensibles sur un étudiant : nouveau code, suppression. Réservé au chef de section.
import {
  CORS, reponse, erreur, verifierChef, nouveauCodeUnique, motDePasseInterne, afficherCode,
} from "../_shared/outils.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erreur("Méthode non autorisée.", 405);

  const chef = await verifierChef(req);
  if (!chef.ok) return chef.rep;
  const admin = chef.admin;

  let corps: { action?: string; etudiant_id?: string };
  try { corps = await req.json(); } catch { return erreur("Requête invalide."); }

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
      .update({ code_empreinte: empreinte, session_active: null }).eq("id", etu.id);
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
