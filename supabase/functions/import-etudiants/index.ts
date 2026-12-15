// Création d'étudiants (liste telle que fournie) + génération des codes.
// Chaque étudiant est rattaché à une filière (V1.4) ; sa promotion en découle.
// Réservé au chef de section. Le code reste disponible (chiffré) jusqu'à la 1re connexion de l'étudiant.
// (La mise à jour des étudiants existants se fait directement depuis l'application.)
import {
  CORS, reponse, erreur, verifierChef, nouveauCodeUnique,
  motDePasseInterne, emailInterne, afficherCode, chiffrerCode,
} from "../_shared/outils.ts";

const MAX_PAR_ENVOI = 50;

type Ligne = { nom?: string; email?: string; whatsapp?: string; filiere_id?: number };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erreur("Méthode non autorisée.", 405);

  const chef = await verifierChef(req);
  if (!chef.ok) return chef.rep;
  const admin = chef.admin;

  let corps: { etudiants?: Ligne[] };
  try { corps = await req.json(); } catch { return erreur("Requête invalide."); }

  const lignes = Array.isArray(corps.etudiants) ? corps.etudiants : [];
  if (lignes.length === 0) return erreur("Aucun étudiant à importer.");

  // Filières existantes -> promotion
  const { data: filieres } = await admin.from("filieres").select("id, promotion_id");
  const promoDeFiliere = new Map((filieres ?? []).map((f) => [f.id, f.promotion_id]));
  if (lignes.length > MAX_PAR_ENVOI) return erreur(`${MAX_PAR_ENVOI} étudiants maximum par envoi.`);

  const resultats: Array<{ id?: string; nom: string; email: string | null; whatsapp: string | null; code?: string; erreur?: string }> = [];

  for (const l of lignes) {
    const nom = (l.nom ?? "").replace(/\s+/g, " ").trim();
    const email = (l.email ?? "").trim() || null;
    const whatsapp = (l.whatsapp ?? "").trim() || null;
    if (!nom) { resultats.push({ nom: "(vide)", email, whatsapp, erreur: "Nom manquant" }); continue; }
    const filiereId = Number(l.filiere_id);
    const promotionId = promoDeFiliere.get(filiereId);
    if (!promotionId) { resultats.push({ nom, email, whatsapp, erreur: "Filière inconnue" }); continue; }

    try {
      const id = crypto.randomUUID();
      const { code, empreinte } = await nouveauCodeUnique(admin);

      const { data: cree, error: errAuth } = await admin.auth.admin.createUser({
        email: emailInterne(id),
        password: await motDePasseInterne(code, id),
        email_confirm: true,
        app_metadata: { role: "etudiant" },
      });
      if (errAuth || !cree.user) throw errAuth ?? new Error("Création du compte impossible");

      const { error: errIns } = await admin.from("etudiants").insert({
        id, promotion_id: promotionId, filiere_id: filiereId, nom_tel_que_fourni: nom, email, whatsapp,
        auth_user_id: cree.user.id, code_empreinte: empreinte,
        code_en_attente: await chiffrerCode(afficherCode(code)),
      });
      if (errIns) {
        await admin.auth.admin.deleteUser(cree.user.id);
        throw errIns;
      }
      resultats.push({ id, nom, email, whatsapp, code: afficherCode(code) });
    } catch (e) {
      console.error("import", nom, e);
      resultats.push({ nom, email, whatsapp, erreur: "Échec de l'enregistrement" });
    }
  }

  return reponse({ resultats });
});
