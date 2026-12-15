// Outils partagés par les fonctions serveur (Supabase Edge Functions, Deno)
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function reponse(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

export function erreur(message: string, statut = 400): Response {
  return reponse({ erreur: message }, statut);
}

const URL_SUPABASE = Deno.env.get("SUPABASE_URL")!;
const CLE_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CLE_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/** Client avec tous les droits, sur le schéma « isipa » (ne jamais exposer côté application) */
export function clientAdmin(): SupabaseClient {
  return createClient(URL_SUPABASE, CLE_SERVICE, {
    db: { schema: "isipa" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Client « public » utilisé pour ouvrir la session d'un étudiant */
export function clientPublic(): SupabaseClient {
  return createClient(URL_SUPABASE, CLE_ANON, { auth: { persistSession: false, autoRefreshToken: false } });
}

// ---------------------------------------------------------------- Codes
// Format : 2 lettres + 4 chiffres. I et O exclus (confusion avec 1 et 0).
const LETTRES = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const FORMAT_CODE = /^[A-HJ-NP-Z]{2}[0-9]{4}$/;

/** "ab 12-34" -> "AB1234" */
export function normaliserCode(saisie: string): string {
  return (saisie || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "AB1234" -> "AB-1234" */
export function afficherCode(code: string): string {
  return `${code.slice(0, 2)}-${code.slice(2)}`;
}

function entierAleatoire(max: number): number {
  // tirage cryptographique sans biais
  const limite = Math.floor(0xffffffff / max) * max;
  const tampon = new Uint32Array(1);
  do { crypto.getRandomValues(tampon); } while (tampon[0] >= limite);
  return tampon[0] % max;
}

export function genererCode(): string {
  let code = LETTRES[entierAleatoire(LETTRES.length)] + LETTRES[entierAleatoire(LETTRES.length)];
  for (let i = 0; i < 4; i++) code += String(entierAleatoire(10));
  return code;
}

// ---------------------------------------------------------------- Empreintes (HMAC)
const POIVRE = Deno.env.get("CODE_PEPPER") ?? "";

async function hmac(message: string): Promise<string> {
  if (POIVRE.length < 32) throw new Error("Secret CODE_PEPPER absent ou trop court (32 caractères minimum).");
  const cle = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(POIVRE), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

/** Empreinte stockée en base pour retrouver l'étudiant à partir de son code */
export const empreinteCode = (code: string) => hmac(`code:${code}`);

/** Mot de passe interne du compte étudiant (jamais connu de personne) */
export const motDePasseInterne = (code: string, etudiantId: string) => hmac(`mdp:${code}:${etudiantId}`);

export const emailInterne = (etudiantId: string) => `etudiant-${etudiantId}@etudiants.isipa-idiofa.local`;

// ---------------------------------------------------------------- Noms
/**
 * Comparaison tolérante : majuscules, accents, ponctuation et ordre des mots ignorés.
 * "MUKENDI Kabongo Jean-Pierre" == "jean pierre kabongo mukendi"
 */
export function cleNom(nom: string): string {
  return (nom || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

// ---------------------------------------------------------------- Divers
/** Lit le contenu (payload) d'un jeton JWT sans le vérifier */
export function lireJeton(jeton: string): Record<string, unknown> {
  const partie = jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(partie + "=".repeat((4 - (partie.length % 4)) % 4)));
}

/** Vérifie que l'appel vient d'un chef de section */
export async function verifierChef(req: Request): Promise<{ ok: true; admin: SupabaseClient; userId: string } | { ok: false; rep: Response }> {
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton) return { ok: false, rep: erreur("Non connecté.", 401) };
  const admin = clientAdmin();
  const { data, error } = await admin.auth.getUser(jeton);
  if (error || !data.user) return { ok: false, rep: erreur("Session invalide.", 401) };
  const { data: chef } = await admin.from("chefs").select("auth_user_id").eq("auth_user_id", data.user.id).maybeSingle();
  if (!chef) return { ok: false, rep: erreur("Réservé au chef de section.", 403) };
  return { ok: true, admin, userId: data.user.id };
}

/** Crée un code unique (vérifie qu'il n'existe pas déjà) */
export async function nouveauCodeUnique(admin: SupabaseClient): Promise<{ code: string; empreinte: string }> {
  for (let essai = 0; essai < 20; essai++) {
    const code = genererCode();
    const empreinte = await empreinteCode(code);
    const { data } = await admin.from("etudiants").select("id").eq("code_empreinte", empreinte).maybeSingle();
    if (!data) return { code, empreinte };
  }
  throw new Error("Impossible de générer un code unique.");
}

/** Mot de passe provisoire lisible (sans caractères ambigus), ex. « Provi-K7m4Qx9P » */
export function motDePasseProvisoire(): string {
  const car = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += car[entierAleatoire(car.length)];
  return `Provi-${s}`;
}

// ---------------------------------------------------------------- Codes « en attente d'envoi » (V1.6)
// Le code est chiffré (AES-GCM) avec une clé dérivée de CODE_PEPPER, puis effacé à la 1re connexion.
async function cleChiffrement(): Promise<CryptoKey> {
  if (POIVRE.length < 32) throw new Error("Secret CODE_PEPPER absent ou trop court (32 caractères minimum).");
  const brut = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`chiffrement:${POIVRE}`));
  return crypto.subtle.importKey("raw", brut, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function chiffrerCode(code: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cleChiffrement(), new TextEncoder().encode(code)));
  const tout = new Uint8Array(iv.length + chiffre.length);
  tout.set(iv); tout.set(chiffre, iv.length);
  return btoa(String.fromCharCode(...tout));
}

export async function dechiffrerCode(texte: string): Promise<string | null> {
  try {
    const tout = Uint8Array.from(atob(texte), (c) => c.charCodeAt(0));
    const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: tout.slice(0, 12) }, await cleChiffrement(), tout.slice(12));
    return new TextDecoder().decode(clair);
  } catch {
    return null;
  }
}

/** Supprime les comptes (et donc les fiches, par cascade) d'une liste d'étudiants */
export async function supprimerComptes(admin: SupabaseClient, authIds: string[]): Promise<number> {
  let n = 0;
  for (const id of authIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (!error) n++;
  }
  return n;
}
