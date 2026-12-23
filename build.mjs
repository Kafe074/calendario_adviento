// Genera la web final en dist/ cifrando el contenido de contenido/dias.mjs
//   node build.mjs          -> versión para publicar
//   node build.mjs --dev    -> permite probar otra fecha con ?hoy=2026-12-24
import { mkdir, readFile, writeFile, rm, cp, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { normalizar, aBase64, derivarClave, importarClaveDia } from './src/cripto.js';

const DEV = process.argv.includes('--dev');
const PREVIA = process.argv.includes('--preview');
const RAIZ = path.dirname(new URL(import.meta.url).pathname);
const DIST = path.join(RAIZ, 'dist');
const { config, dias } = await import(path.join(RAIZ, 'contenido', 'dias.mjs'));

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
const existe = (p) => access(p).then(() => true, () => false);

async function cifrar(clave, bytes) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, bytes);
  return { iv: aBase64(iv), ct: aBase64(ct) };
}

await rm(DIST, { recursive: true, force: true });
await mkdir(path.join(DIST, 'f'), { recursive: true });

const salida = {};
const fotos = {};
const avisos = [];
const chuleta = [`# Preguntas del calendario (PRIVADO, no se lo enseñes 🤫)\n`];

for (const d of dias) {
  const variantes = [...new Set(d.respuestas.map(normalizar))];
  if (variantes.some((v) => !v)) throw new Error(`Día ${d.dia}: hay una respuesta vacía tras normalizar`);

  const bytesClave = randomBytes(32);
  const claveDia = await importarClaveDia(bytesClave);
  const sal = randomBytes(16);

  const llaves = [];
  for (const v of variantes) {
    const kek = await derivarClave(v, sal);
    llaves.push(await cifrar(kek, bytesClave));
  }
  // Mezclar para que el orden no dé pistas
  llaves.sort(() => Math.random() - 0.5);

  const { pregunta, respuestas, foto, ...visible } = d;
  if (foto) {
    const ruta = path.join(RAIZ, 'contenido', 'fotos', foto);
    if (await existe(ruta)) {
      const bytes = await readFile(ruta);
      // La foto va cifrada dentro de datos.js: así nunca se desincroniza con la página
      const enc = await cifrar(claveDia, bytes);
      fotos[d.dia] = enc;
      visible.foto = { mime: MIME[path.extname(foto).toLowerCase()] || 'image/jpeg' };
    } else {
      avisos.push(`Día ${d.dia}: falta la foto contenido/fotos/${foto} (se mostrará un marco vacío)`);
    }
  }
  if (d.tipo === 'cancion' && !d.cancion?.youtube) avisos.push(`Día ${d.dia}: falta el enlace de la canción`);

  const datos = await cifrar(claveDia, new TextEncoder().encode(JSON.stringify(visible)));
  salida[d.dia] = { sal: aBase64(sal), llaves, datos, ...(fotos[d.dia] ? { foto: fotos[d.dia] } : {}) };

  chuleta.push(`**Día ${d.dia}** — ${pregunta}\n   Respuestas válidas: ${respuestas.join(' · ')}\n`);
}

const publico = { anio: config.anio, paraQuien: config.paraQuien, deQuien: config.deQuien, dev: DEV, dias: salida };
await writeFile(path.join(DIST, 'datos.js'), `window.CALENDARIO = ${JSON.stringify(publico)};\n`);
for (const f of ['index.html', 'estilos.css', 'app.js', 'cripto.js', 'icono.svg']) {
  await cp(path.join(RAIZ, 'src', f), path.join(DIST, f));
}
await writeFile(path.join(RAIZ, 'contenido', 'PREGUNTAS.md'), chuleta.join('\n'));
await writeFile(path.join(DIST, 'vercel.json'), JSON.stringify({
  headers: [{ source: '/(.*)', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }],
}));

if (PREVIA) {
  // Un único HTML autocontenido, con pistas visibles, para revisar el contenido (privado)
  const pistas = Object.fromEntries(dias.map((d) => [d.dia, { pregunta: d.pregunta, respuestas: d.respuestas }]));
  const datosPrevia = { ...publico, vistaPrevia: true, pistas };
  const css = await readFile(path.join(RAIZ, 'src', 'estilos.css'), 'utf8');
  const cripto = (await readFile(path.join(RAIZ, 'src', 'cripto.js'), 'utf8')).replace(/^export /gm, '');
  const app = (await readFile(path.join(RAIZ, 'src', 'app.js'), 'utf8')).replace(/^import .*$/m, '');
  const html = await readFile(path.join(RAIZ, 'src', 'index.html'), 'utf8');
  const cuerpo = html.match(/<body>([\s\S]*)<\/body>/)[1]
    .replace(/<script[\s\S]*?<\/script>/g, '');
  const pagina = `<title>Calendario de Lulito</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Nunito:wght@400;600;800&display=swap" rel="stylesheet">
<style>${css}</style>
${cuerpo}
<script>window.CALENDARIO = ${JSON.stringify(datosPrevia)};</script>
<script type="module">${cripto}\n${app}</script>
`;
  await writeFile(path.join(RAIZ, 'contenido', 'vista-previa.html'), pagina);
  console.log('✔ Vista previa en contenido/vista-previa.html');
}

console.log(`✔ Calendario generado en dist/ (${dias.length} días)${DEV ? ' [modo prueba]' : ''}`);
console.log('✔ Chuleta de preguntas en contenido/PREGUNTAS.md');
for (const a of avisos) console.log('⚠ ' + a);
