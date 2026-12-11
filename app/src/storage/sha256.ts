/**
 * Calcola l'hash SHA-256 di un Blob/File usando WebCrypto.
 * Restituisce una stringa esadecimale.
 */
export async function hashBlob(blob: Blob): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'WebCrypto non disponibile: serve un contesto sicuro (HTTPS o localhost).',
    );
  }
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await subtle.digest('SHA-256', buffer);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
  return hex;
}
