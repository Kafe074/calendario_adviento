// Funciones compartidas entre el navegador y el script de build (Node).
// Las respuestas se normalizan y se usan como contraseña para descifrar
// el contenido de cada día, así nada se puede leer mirando el código.

const PALABRAS_VACIAS = new Set([
  'el', 'la', 'los', 'las', 'lo', 'de', 'del', 'en', 'un', 'una', 'unos', 'unas',
  'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'a', 'al', 'y', 'e', 'que', 'es', 'por', 'para',
]);

export const ITERACIONES = 150000;

export function normalizar(texto) {
  return String(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((p) => p && !PALABRAS_VACIAS.has(p))
    .join('')
    .replace(/([a-z])\1+/g, '$1'); // "ititooo" -> "itito", "okidokii" -> "okidoki"
}

export function aBase64(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export function deBase64(b64) {
  const s = atob(b64);
  const arr = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) arr[i] = s.charCodeAt(i);
  return arr;
}

export async function derivarClave(respuestaNormalizada, sal) {
  const base = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(respuestaNormalizada), 'PBKDF2', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: sal, iterations: ITERACIONES, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function importarClaveDia(bytes) {
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
