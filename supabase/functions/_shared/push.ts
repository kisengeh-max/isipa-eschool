// Notifications sur les téléphones (Web Push), sans service payant ni bibliothèque externe.
// Normes : RFC 8292 (VAPID, identification du serveur) et RFC 8291 (chiffrement du message).
// Les clés VAPID sont créées automatiquement au premier usage et gardées dans isipa.reglages_prives.

const enc = new TextEncoder();

export function b64url(octets: Uint8Array): string {
  let s = "";
  for (const o of octets) s += String.fromCharCode(o);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function deB64url(texte: string): Uint8Array {
  const b = texte.replace(/-/g, "+").replace(/_/g, "/");
  const brut = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const r = new Uint8Array(total);
  let i = 0;
  for (const p of parts) { r.set(p, i); i += p.length; }
  return r;
}

async function hkdf(sel: Uint8Array, ikm: Uint8Array, info: Uint8Array, longueur: number): Promise<Uint8Array> {
  const cle = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info }, cle, longueur * 8);
  return new Uint8Array(bits);
}

// ---------------------------------------------------------------- Clés VAPID
export type ClesVapid = { publique: string; privee: CryptoKey };

export async function creerClesVapid(): Promise<{ publique: string; priveeJwk: JsonWebKey }> {
  const paire = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publique = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const priveeJwk = await crypto.subtle.exportKey("jwk", paire.privateKey);
  return { publique: b64url(publique), priveeJwk };
}

export async function importerClePrivee(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** Jeton VAPID (JWT signé ES256) pour le service de notification de l'appareil */
export async function jetonVapid(endpoint: string, privee: CryptoKey, contact: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const entete = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const contenu = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privee, enc.encode(`${entete}.${contenu}`)));
  return `${entete}.${contenu}.${b64url(signature)}`;
}

// ---------------------------------------------------------------- Chiffrement (aes128gcm)
/**
 * Chiffre le message pour un appareil.
 * Les paramètres « essai » servent uniquement aux tests (valeurs fixes de la RFC 8291).
 */
export async function chiffrer(
  message: Uint8Array, p256dh: string, authSecret: string,
  essai?: { paire: CryptoKeyPair; sel: Uint8Array },
): Promise<Uint8Array> {
  const cleAppareil = deB64url(p256dh);          // 65 octets
  const secretAuth = deB64url(authSecret);        // 16 octets
  const paire = essai?.paire ?? await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const clePubliqueServeur = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  const cleAppareilImportee = await crypto.subtle.importKey("raw", cleAppareil, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secretEcdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: cleAppareilImportee }, paire.privateKey, 256));

  const infoCle = concat(enc.encode("WebPush: info\0"), cleAppareil, clePubliqueServeur);
  const ikm = await hkdf(secretAuth, secretEcdh, infoCle, 32);
  const sel = essai?.sel ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sel, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const clair = concat(message, new Uint8Array([2]));   // 0x02 = dernier bloc, sans remplissage
  const cleAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cleAes, clair));

  const taille = new Uint8Array(4);
  new DataView(taille.buffer).setUint32(0, 4096);
  return concat(sel, taille, new Uint8Array([clePubliqueServeur.length]), clePubliqueServeur, chiffre);
}

// ---------------------------------------------------------------- Envoi
export type Abonnement = { endpoint: string; p256dh: string; auth: string };

/** Envoie une notification. Renvoie le code HTTP (404 / 410 = abonnement expiré, à supprimer). */
export async function envoyerPush(abo: Abonnement, charge: unknown, vapid: ClesVapid, contact: string): Promise<number> {
  try {
    const corps = await chiffrer(enc.encode(JSON.stringify(charge)), abo.p256dh, abo.auth);
    const jeton = await jetonVapid(abo.endpoint, vapid.privee, contact);
    const controle = new AbortController();
    const minuteur = setTimeout(() => controle.abort(), 10_000);
    const rep = await fetch(abo.endpoint, {
      method: "POST",
      headers: {
        "Authorization": `vapid t=${jeton}, k=${vapid.publique}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "TTL": "86400",
        "Urgency": "high",
      },
      body: corps,
      signal: controle.signal,
    });
    clearTimeout(minuteur);
    await rep.body?.cancel();
    return rep.status;
  } catch {
    return 0;
  }
}
