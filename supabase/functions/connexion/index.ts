// Connexion étudiant : nom + code, depuis n'importe quel appareil.
// Une seule session active : la nouvelle connexion invalide l'appareil précédent.
import {
  CORS, reponse, erreur, clientAdmin, clientPublic, normaliserCode, FORMAT_CODE,
  empreinteCode, motDePasseInterne, emailInterne, cleNom, lireJeton,
} from "../_shared/outils.ts";
import { envoyerBienvenue } from "../_shared/espace.ts";

const ESSAIS_MAX_NOM = 5;      // par nom + appareil
const ESSAIS_MAX_IP = 30;      // par adresse IP
const FENETRE_MINUTES = 15;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return erreur("Méthode non autorisée.", 405);

  let corps: { nom?: string; code?: string; appareil?: string };
  try { corps = await req.json(); } catch { return erreur("Requête invalide."); }

  const nomCle = cleNom(corps.nom ?? "");
  const code = normaliserCode(corps.code ?? "");
  const appareil = (corps.appareil ?? "inconnu").slice(0, 64);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "inconnue";

  if (!nomCle) return erreur("Saisissez votre nom complet.");
  if (!FORMAT_CODE.test(code)) return erreur("Le code doit contenir 2 lettres et 4 chiffres (ex. AB-1234).");

  const admin = clientAdmin();
  const depuis = new Date(Date.now() - FENETRE_MINUTES * 60_000).toISOString();

  // 1. Limitation des essais
  const [{ count: echecsNom }, { count: echecsIp }] = await Promise.all([
    admin.from("tentatives").select("id", { count: "exact", head: true })
      .eq("nom_cle", nomCle).eq("appareil", appareil).eq("reussie", false).gte("horodatage", depuis),
    admin.from("tentatives").select("id", { count: "exact", head: true })
      .eq("ip", ip).eq("reussie", false).gte("horodatage", depuis),
  ]);
  if ((echecsNom ?? 0) >= ESSAIS_MAX_NOM || (echecsIp ?? 0) >= ESSAIS_MAX_IP) {
    return erreur(`Trop d'essais. Réessayez dans ${FENETRE_MINUTES} minutes.`, 429);
  }

  const noterEssai = (reussie: boolean) =>
    admin.from("tentatives").insert({ nom_cle: nomCle, appareil, ip, reussie });

  // 2. Recherche de l'étudiant par l'empreinte du code, puis vérification du nom
  const { data: etu } = await admin.from("etudiants")
    .select("id, nom_tel_que_fourni, actif, promotion_id, bloque_jusqu, motif_blocage, derniere_connexion")
    .eq("code_empreinte", await empreinteCode(code))
    .maybeSingle();

  if (!etu || cleNom(etu.nom_tel_que_fourni) !== nomCle) {
    await noterEssai(false);
    return erreur("Nom ou code incorrect. Saisissez votre nom tel qu'il figure sur la liste.", 401);
  }
  const motif = etu.motif_blocage ? ` Motif : ${etu.motif_blocage}.` : "";
  if (!etu.actif) {
    await noterEssai(false);
    return erreur(`Votre compte est suspendu jusqu'à nouvel ordre.${motif} Contactez le chef de section.`, 403);
  }
  if (etu.bloque_jusqu && new Date(etu.bloque_jusqu) > new Date()) {
    await noterEssai(false);
    const fin = new Date(etu.bloque_jusqu).toLocaleString("fr-FR", { timeZone: "Africa/Kinshasa", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    return erreur(`Votre compte est suspendu jusqu'au ${fin}.${motif}`, 403);
  }

  // 3. Ouverture de la session
  const { data: sess, error } = await clientPublic().auth.signInWithPassword({
    email: emailInterne(etu.id),
    password: await motDePasseInterne(code, etu.id),
  });
  if (error || !sess.session) {
    console.error("signIn", error);
    return erreur("Connexion impossible pour le moment. Réessayez.", 500);
  }

  // 4. Cette session devient la seule valable
  const sessionId = String(lireJeton(sess.session.access_token).session_id ?? "");
  await admin.from("etudiants")
    // 1re connexion réussie : le code en attente d'envoi est effacé (seule l'empreinte reste)
    .update({ session_active: sessionId || null, derniere_connexion: new Date().toISOString(), code_en_attente: null })
    .eq("id", etu.id);
  await noterEssai(true);

  // Toute première connexion : message de bienvenue du chef de section (une seule fois)
  if (!etu.derniere_connexion) {
    try { await envoyerBienvenue(admin, etu.id, etu.nom_tel_que_fourni); } catch (e) { console.error("bienvenue", e); }
  }

  // Nettoyage occasionnel du journal des essais
  if (Math.random() < 0.05) {
    await admin.from("tentatives").delete().lt("horodatage", new Date(Date.now() - 86_400_000).toISOString());
  }

  return reponse({
    access_token: sess.session.access_token,
    refresh_token: sess.session.refresh_token,
  });
});
