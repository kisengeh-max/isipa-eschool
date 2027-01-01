// V2 + V3 : actions ouvertes aux chefs ET aux étudiants connectés
//  - replays_synchro : lit le dossier Google Drive et met à jour la liste des replays
//  - replays_tester  : (chef) vérifie le dossier et la clé Google
//  - push_cle        : clé publique des notifications
//  - notifier        : envoie la notification d'un message qui vient d'être écrit
// (regroupées dans « gerer-etudiant » pour ne pas modifier le fichier de déploiement)
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { reponse, erreur, clientAdmin, lireJeton } from "./outils.ts";
import { creerClesVapid, importerClePrivee, envoyerPush, type ClesVapid } from "./push.ts";

export const ACTIONS_ESPACE = new Set(["replays_synchro", "replays_tester", "push_cle", "notifier", "rappels"]);

const JOURS_REPLAY = 6;                   // durée de visibilité d'un replay
const SYNCHRO_MIN_MINUTES = 10;           // pas plus d'une lecture de Drive toutes les 10 minutes (sauf chef)
const CONTACT = "mailto:isipa.eschool@gmail.com";

type Qui = { admin: SupabaseClient; userId: string; chef: boolean; etudiant: { id: string; promotion_id: number; nom: string } | null };

/** Identifie la personne connectée : chef de section, ou étudiant dont c'est la session active */
async function identifier(req: Request): Promise<Qui | Response> {
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton) return erreur("Non connecté.", 401);
  const admin = clientAdmin();
  const { data, error } = await admin.auth.getUser(jeton);
  if (error || !data.user) return erreur("Session invalide.", 401);
  const userId = data.user.id;
  const { data: chef } = await admin.from("chefs").select("auth_user_id").eq("auth_user_id", userId).maybeSingle();
  if (chef) return { admin, userId, chef: true, etudiant: null };
  const { data: e } = await admin.from("etudiants")
    .select("id, promotion_id, nom_tel_que_fourni, actif, bloque_jusqu, session_active")
    .eq("auth_user_id", userId).maybeSingle();
  let sessionId = "";
  try { sessionId = String(lireJeton(jeton).session_id ?? ""); } catch { /* jeton illisible */ }
  const bloque = e?.bloque_jusqu && new Date(e.bloque_jusqu) > new Date();
  if (!e || !e.actif || bloque || !e.session_active || e.session_active !== sessionId) {
    return erreur("Session expirée.", 401);
  }
  return { admin, userId, chef: false, etudiant: { id: e.id, promotion_id: e.promotion_id, nom: e.nom_tel_que_fourni } };
}

export async function actionsEspace(req: Request, corps: Record<string, unknown>): Promise<Response> {
  // Rappels 10 min avant les cours : appelés chaque minute par la base (pg_cron), avec un jeton secret
  if (corps.action === "rappels") return rappels(corps);
  const qui = await identifier(req);
  if (qui instanceof Response) return qui;
  const action = String(corps.action ?? "");

  if (action === "replays_synchro") {
    const force = qui.chef && corps.force === true;
    const r = await synchroniser(qui.admin, force);
    return "erreur" in r ? erreur(r.erreur, 400) : reponse(r);
  }
  if (action === "replays_tester") {
    if (!qui.chef) return erreur("Réservé au chef de section.", 403);
    const r = await synchroniser(qui.admin, true);
    return "erreur" in r ? erreur(r.erreur, 400) : reponse(r);
  }
  if (action === "push_cle") {
    const v = await clesVapid(qui.admin);
    return reponse({ cle: v.publique });
  }
  if (action === "notifier") {
    return notifier(qui, String(corps.message_id ?? ""));
  }
  return erreur("Action inconnue.");
}

// =====================================================================
// REPLAYS : lecture du dossier Google Drive (dossier partagé « tous les utilisateurs disposant du lien »)
// =====================================================================
type FichierDrive = { id: string; name: string; mimeType: string; size?: string; createdTime: string };

function idDossier(texte: string): string {
  const t = (texte ?? "").trim();
  const m = t.match(/folders\/([A-Za-z0-9_-]{10,})/) || t.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(t) ? t : "";
}

async function listerDossier(dossier: string, cle: string): Promise<FichierDrive[] | { erreur: string }> {
  const fichiers: FichierDrive[] = [];
  const aVisiter: { id: string; profondeur: number }[] = [{ id: dossier, profondeur: 0 }];
  let requetes = 0;
  while (aVisiter.length && requetes < 40) {
    const { id, profondeur } = aVisiter.shift()!;
    let page = "";
    do {
      requetes++;
      const url = new URL("https://www.googleapis.com/drive/v3/files");
      url.searchParams.set("q", `'${id}' in parents and trashed = false`);
      url.searchParams.set("fields", "nextPageToken, files(id, name, mimeType, size, createdTime)");
      url.searchParams.set("pageSize", "1000");
      url.searchParams.set("key", cle);
      if (page) url.searchParams.set("pageToken", page);
      const rep = await fetch(url);
      if (!rep.ok) {
        let detail = "";
        try { detail = JSON.stringify(await rep.json()); } catch { /* ignoré */ }
        if (/API_KEY_INVALID|keyInvalid|API key not valid/i.test(detail)) return { erreur: "La clé Google est invalide. Vérifiez-la (étape « clé Google » du guide)." };
        if (/accessNotConfigured|SERVICE_DISABLED|has not been used|disabled/i.test(detail)) return { erreur: "L'API Google Drive n'est pas activée pour cette clé (étape « Activer Google Drive API » du guide)." };
        if (/referer|referrer/i.test(detail)) return { erreur: "La clé Google refuse le serveur : dans Google Cloud, « Restrictions relatives aux applications » doit être sur « Aucune » (gardez seulement la restriction « Google Drive API »)." };
        if (rep.status === 404) return { erreur: "Dossier Drive introuvable. Vérifiez le lien et son partage « Tous les utilisateurs disposant du lien »." };
        return { erreur: `Google Drive a refusé la lecture (code ${rep.status}). Vérifiez le partage du dossier et la clé.` };
      }
      const d = await rep.json();
      for (const f of (d.files ?? []) as FichierDrive[]) {
        if (f.mimeType === "application/vnd.google-apps.folder") {
          if (profondeur < 3) aVisiter.push({ id: f.id, profondeur: profondeur + 1 });
        } else if (estAudio(f)) {
          fichiers.push(f);
        }
      }
      page = d.nextPageToken ?? "";
    } while (page && requetes < 40);
  }
  return fichiers;
}

function estAudio(f: FichierDrive): boolean {
  return f.mimeType.startsWith("audio/") || f.mimeType === "video/webm" || /\.(webm|ogg|opus|m4a|mp3|wav|aac)$/i.test(f.name);
}

const ROMAINS: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function deRomain(s: string): number {
  let total = 0;
  const t = s.toUpperCase();
  for (let i = 0; i < t.length; i++) {
    const v = ROMAINS[t[i]] ?? 0, suiv = ROMAINS[t[i + 1]] ?? 0;
    total += v < suiv ? -v : v;
  }
  return total;
}

/** Nom propre à partir du nom de fichier (si l'enregistrement n'est pas connu) */
function titreDepuisNom(nom: string): string {
  return nom.replace(/\.[a-z0-9]+$/i, "")
    .replace(/_p\d+_[0-9a-f]{8}$/i, "")
    .replace(/^Promo[-_ ]?[IVXLC0-9]+[-_ ]?/i, "")
    .replace(/\d{4}-\d{2}-\d{2}[-_ ]?(\d{2}h\d{2}[-_ ]?)?/i, "")
    .replace(/[_-]+/g, " ").trim() || nom;
}

type Analyse = { partie: number; prefixe: string | null; promo: number | null; date: string | null };
function analyserNom(nom: string): Analyse {
  const p = nom.match(/_p(\d+)_([0-9a-f]{8})\.[a-z0-9]+$/i);
  const promo = nom.match(/Promo[-_ ]?([IVXLC]+|\d+)(?=[-_ ])/i);
  const date = nom.match(/(\d{4}-\d{2}-\d{2})/);
  return {
    partie: p ? Number(p[1]) : (Number(nom.match(/partie[-_ ]?(\d+)/i)?.[1]) || 1),
    prefixe: p ? p[2].toLowerCase() : null,
    promo: promo ? (/^\d+$/.test(promo[1]) ? Number(promo[1]) : deRomain(promo[1])) : null,
    date: date ? date[1] : null,
  };
}

export async function synchroniser(admin: SupabaseClient, force: boolean):
  Promise<{ ok: true; deja?: boolean; total: number; ajoutes: number; retires: number; non_reconnus: number } | { erreur: string }> {
  const { data: regl } = await admin.from("reglages").select("cle, valeur").in("cle", ["drive_dossier", "google_cle", "derniere_synchro"]);
  const r = Object.fromEntries((regl ?? []).map((x) => [x.cle, x.valeur ?? ""]));
  const dossier = idDossier(r.drive_dossier ?? "");
  const cle = (r.google_cle ?? "").trim();
  if (!dossier || !cle) return { erreur: "Le dossier Google Drive et la clé Google ne sont pas encore réglés (page Replays > Réglages)." };

  if (!force && r.derniere_synchro && Date.now() - Date.parse(r.derniere_synchro) < SYNCHRO_MIN_MINUTES * 60_000) {
    return { ok: true, deja: true, total: 0, ajoutes: 0, retires: 0, non_reconnus: 0 };
  }
  // on note l'heure tout de suite (évite que 300 téléphones lisent Drive en même temps)
  await admin.from("reglages").upsert({ cle: "derniere_synchro", valeur: new Date().toISOString(), modifie_le: new Date().toISOString() });

  const liste = await listerDossier(dossier, cle);
  if ("erreur" in liste) {
    await admin.from("reglages").upsert({ cle: "derniere_synchro", valeur: "", modifie_le: new Date().toISOString() });
    return liste;
  }

  const [{ data: existants }, { data: enrs }, { data: promos }] = await Promise.all([
    admin.from("replays").select("id, drive_id, promotion_id, enregistrement_id, duree"),
    admin.from("enregistrements").select("id, promotion_id, titre, enseignant, debut, parties")
      .gte("debut", new Date(Date.now() - 120 * 86_400_000).toISOString()),
    admin.from("promotions").select("id"),
  ]);
  const promosConnues = new Set((promos ?? []).map((p) => p.id));
  const parPrefixe = new Map((enrs ?? []).map((e) => [String(e.id).slice(0, 8).toLowerCase(), e]));
  const parDrive = new Map((existants ?? []).map((x) => [x.drive_id, x]));
  const vus = new Set<string>();
  let ajoutes = 0, nonReconnus = 0;

  for (const f of liste) {
    vus.add(f.id);
    const a = analyserNom(f.name);
    const enr = a.prefixe ? parPrefixe.get(a.prefixe) : undefined;
    const promotion = enr?.promotion_id ?? (a.promo && promosConnues.has(a.promo) ? a.promo : null);
    const partieInfo = Array.isArray(enr?.parties) ? enr.parties.find((p: { partie: number }) => p.partie === a.partie) : null;
    const duree = partieInfo?.duree ? Math.round(Number(partieInfo.duree)) : null;
    const dateCours = enr?.debut ? String(enr.debut).slice(0, 10) : a.date;
    if (!promotion) nonReconnus++;
    const deja = parDrive.get(f.id);
    if (!deja) {
      const ajoute = f.createdTime || new Date().toISOString();
      const { error } = await admin.from("replays").insert({
        drive_id: f.id, nom_fichier: f.name, promotion_id: promotion, enregistrement_id: enr?.id ?? null,
        partie: a.partie, titre: enr?.titre ?? titreDepuisNom(f.name), enseignant: enr?.enseignant ?? null,
        date_cours: dateCours, taille: f.size ? Number(f.size) : null, duree,
        ajoute_le: ajoute, expire_le: new Date(Date.parse(ajoute) + JOURS_REPLAY * 86_400_000).toISOString(),
      });
      if (!error) ajoutes++;
    } else if ((!deja.promotion_id && promotion) || (!deja.enregistrement_id && enr) || (!deja.duree && duree)) {
      // complète un replay arrivé avant les informations du PC de la salle
      const maj: Record<string, unknown> = {};
      if (!deja.promotion_id && promotion) maj.promotion_id = promotion;
      if (!deja.enregistrement_id && enr) {
        maj.enregistrement_id = enr.id; maj.titre = enr.titre; maj.enseignant = enr.enseignant; maj.date_cours = dateCours;
      }
      if (!deja.duree && duree) maj.duree = duree;
      await admin.from("replays").update(maj).eq("id", deja.id);
    }
  }

  // fichiers supprimés du Drive : retirés de la liste
  const aRetirer = (existants ?? []).filter((x) => !vus.has(x.drive_id)).map((x) => x.id);
  if (aRetirer.length) await admin.from("replays").delete().in("id", aRetirer);

  return { ok: true, total: liste.length, ajoutes, retires: aRetirer.length, non_reconnus: nonReconnus };
}

// =====================================================================
// NOTIFICATIONS
// =====================================================================
async function clesVapid(admin: SupabaseClient): Promise<ClesVapid> {
  const { data } = await admin.from("reglages_prives").select("cle, valeur").in("cle", ["vapid_publique", "vapid_privee"]);
  const r = Object.fromEntries((data ?? []).map((x) => [x.cle, x.valeur]));
  if (r.vapid_publique && r.vapid_privee) {
    return { publique: r.vapid_publique, privee: await importerClePrivee(JSON.parse(r.vapid_privee)) };
  }
  const nouv = await creerClesVapid();
  // « ignoreDuplicates » : si deux appels créent les clés en même temps, la première gagne
  await admin.from("reglages_prives").upsert([
    { cle: "vapid_publique", valeur: nouv.publique },
    { cle: "vapid_privee", valeur: JSON.stringify(nouv.priveeJwk) },
  ], { onConflict: "cle", ignoreDuplicates: true });
  const { data: relu } = await admin.from("reglages_prives").select("cle, valeur").in("cle", ["vapid_publique", "vapid_privee"]);
  const rr = Object.fromEntries((relu ?? []).map((x) => [x.cle, x.valeur]));
  return { publique: rr.vapid_publique, privee: await importerClePrivee(JSON.parse(rr.vapid_privee)) };
}

function court(texte: string, n = 160): string {
  const t = texte.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

async function notifier(qui: Qui, messageId: string): Promise<Response> {
  const { admin } = qui;
  const { data: m } = await admin.from("messages").select("*").eq("id", messageId).maybeSingle();
  if (!m) return erreur("Message introuvable.", 404);
  // Seul l'auteur du message peut déclencher sa notification, une seule fois, dans l'heure
  if (m.auteur !== qui.userId) return erreur("Non autorisé.", 403);
  if (m.notifie_le) return reponse({ ok: true, envoyes: 0, deja: true });
  if (Date.now() - Date.parse(m.recu_le) > 3600_000) return reponse({ ok: true, envoyes: 0, ancien: true });
  await admin.from("messages").update({ notifie_le: new Date().toISOString() }).eq("id", m.id);

  let requete = admin.from("abonnements_push").select("endpoint, p256dh, auth, etudiant_id");
  let charge: Record<string, unknown>;
  if (m.de_etudiant) {
    const { data: e } = await admin.from("etudiants").select("nom_tel_que_fourni").eq("id", m.etudiant_id).maybeSingle();
    requete = requete.eq("est_chef", true);
    charge = { titre: e?.nom_tel_que_fourni ?? "Étudiant", corps: court(m.contenu), url: `#/chef/messages?etudiant=${m.etudiant_id}`, tag: `etu-${m.etudiant_id}` };
  } else if (m.cible === "etudiant") {
    requete = requete.eq("etudiant_id", m.etudiant_id);
    charge = { titre: "Chef de section", corps: court(m.contenu), url: "#/etudiant?onglet=messages", tag: "chef" };
  } else if (m.cible === "promotion") {
    const { data: p } = await admin.from("promotions").select("nom").eq("id", m.promotion_id).maybeSingle();
    const { data: etus } = await admin.from("etudiants").select("id").eq("promotion_id", m.promotion_id).eq("actif", true);
    const ids = (etus ?? []).map((e) => e.id);
    if (!ids.length) return reponse({ ok: true, envoyes: 0 });
    requete = requete.in("etudiant_id", ids);
    charge = { titre: `Annonce · ${p?.nom ?? "Promotion"}`, corps: court(m.contenu), url: "#/etudiant?onglet=messages&fil=annonces", tag: "annonce" };
  } else {
    requete = requete.not("etudiant_id", "is", null);
    charge = { titre: "Annonce · Tous les étudiants", corps: court(m.contenu), url: "#/etudiant?onglet=messages&fil=annonces", tag: "annonce" };
  }
  const { data: abos } = await requete;
  if (!abos?.length) return reponse({ ok: true, envoyes: 0 });

  const vapid = await clesVapid(admin);
  let envoyes = 0;
  const expires: string[] = [];
  // par paquets de 25 envois simultanés
  for (let i = 0; i < abos.length; i += 25) {
    const lot = abos.slice(i, i + 25);
    const codes = await Promise.all(lot.map((a) => envoyerPush(a, charge, vapid, CONTACT)));
    codes.forEach((c, j) => {
      if (c >= 200 && c < 300) envoyes++;
      else if (c === 404 || c === 410) expires.push(lot[j].endpoint);
    });
  }
  if (expires.length) await admin.from("abonnements_push").delete().in("endpoint", expires);
  return reponse({ ok: true, envoyes, appareils: abos.length });
}

// =====================================================================
// MESSAGE DE BIENVENUE (première connexion d'un étudiant)
// =====================================================================
export const AUTEUR_SYSTEME = "00000000-0000-0000-0000-000000000000";
export const BIENVENUE_DEFAUT = `Bienvenue sur ISIPA E-SCHOOL, {prenom} !

Ici tu trouveras :
• Cours : tes horaires et le bouton pour rejoindre le cours en direct
• Replays : les cours enregistrés, pendant 6 jours, à écouter ou télécharger
• Messages : pour poser tes questions au chef de section

Conseil : installe l'application et active les notifications.
Une vidéo d'aide t'attend en bas de l'accueil.

Merci !`;

/** Prénom : dernier mot du nom (NOM POSTNOM Prénom), avec une majuscule */
export function prenom(nom: string): string {
  const mots = (nom || "").trim().split(/\s+/).filter(Boolean);
  const m = mots.length ? mots[mots.length - 1] : "";
  return m ? m.charAt(0).toUpperCase() + m.slice(1).toLowerCase() : "";
}

export async function envoyerBienvenue(admin: SupabaseClient, etudiantId: string, nom: string): Promise<void> {
  const { count } = await admin.from("messages").select("id", { count: "exact", head: true })
    .eq("etudiant_id", etudiantId).eq("auteur", AUTEUR_SYSTEME);
  if (count) return;                                    // déjà reçu
  const { data: r } = await admin.from("reglages").select("valeur").eq("cle", "message_bienvenue").maybeSingle();
  const modele = (r?.valeur ?? "").trim() || BIENVENUE_DEFAUT;
  const p = prenom(nom);
  const texte = (p ? modele.replace(/\{prenom\}/gi, p) : modele.replace(/,?\s*\{prenom\}/gi, "")).slice(0, 4000);
  await admin.from("messages").insert({
    id: crypto.randomUUID(), cible: "etudiant", etudiant_id: etudiantId, de_etudiant: false,
    auteur: AUTEUR_SYSTEME, contenu: texte, notifie_le: new Date().toISOString(),
  });
}

// =====================================================================
// RAPPELS 10 MINUTES AVANT LE COURS
// =====================================================================
async function rappels(corps: Record<string, unknown>): Promise<Response> {
  const admin = clientAdmin();
  const { data: j } = await admin.from("reglages_prives").select("valeur").eq("cle", "rappel_jeton").maybeSingle();
  if (!j?.valeur || corps.jeton !== j.valeur) return erreur("Non autorisé.", 403);
  const ids = Array.isArray(corps.horaires) ? (corps.horaires as string[]).slice(0, 50) : [];
  if (!ids.length) return reponse({ ok: true, envoyes: 0 });

  const { data: cours } = await admin.from("horaires").select("id, promotion_id, heure_debut, intitule_cours, enseignant").in("id", ids);
  if (!cours?.length) return reponse({ ok: true, envoyes: 0 });
  const { data: promos } = await admin.from("promotions").select("id, nom");
  const nomPromo = (id: number) => promos?.find((p) => p.id === id)?.nom ?? "Promotion";
  const { data: abosChefs } = await admin.from("abonnements_push").select("endpoint, p256dh, auth").eq("est_chef", true);
  const vapid = await clesVapid(admin);
  let envoyes = 0;
  const expires: string[] = [];

  const envoyer = async (abos: { endpoint: string; p256dh: string; auth: string }[], charge: unknown) => {
    for (let i = 0; i < abos.length; i += 25) {
      const lot = abos.slice(i, i + 25);
      const codes = await Promise.all(lot.map((a) => envoyerPush(a, charge, vapid, CONTACT)));
      codes.forEach((c, k) => {
        if (c >= 200 && c < 300) envoyes++;
        else if (c === 404 || c === 410) expires.push(lot[k].endpoint);
      });
    }
  };

  for (const h of cours) {
    const heure = String(h.heure_debut).slice(0, 5).replace(":", " h ");
    const { data: etus } = await admin.from("etudiants").select("id").eq("promotion_id", h.promotion_id).eq("actif", true);
    const idsEtu = (etus ?? []).map((e) => e.id);
    if (idsEtu.length) {
      const { data: abos } = await admin.from("abonnements_push").select("endpoint, p256dh, auth").in("etudiant_id", idsEtu);
      await envoyer(abos ?? [], {
        titre: "Votre cours commence dans 10 minutes",
        corps: `${h.intitule_cours} à ${heure}${h.enseignant ? ` avec ${h.enseignant}` : ""}. Touchez pour rejoindre.`,
        url: "#/etudiant", tag: `rappel-${h.id}`,
      });
    }
    await envoyer(abosChefs ?? [], {
      titre: `${nomPromo(h.promotion_id)} : cours dans 10 minutes`,
      corps: `${h.intitule_cours} à ${heure}. Pensez à lancer l'enregistrement en salle.`,
      url: "#/chef/replays?onglet=enregistrer", tag: `rappel-chef-${h.id}`,
    });
  }
  if (expires.length) await admin.from("abonnements_push").delete().in("endpoint", expires);
  return reponse({ ok: true, cours: cours.length, envoyes });
}
