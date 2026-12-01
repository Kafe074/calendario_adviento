// Publica dist/ en Vercel (producción).
//   node build.mjs && node deploy.mjs
// Necesita un token de Vercel en VERCEL_TOKEN (o un proxy que lo inyecte).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const PROYECTO = process.env.VERCEL_PROYECTO || 'calendario-adviento-lulito';
const TOKEN = process.env.VERCEL_TOKEN || 'inyectado-por-proxy';
const DIST = path.join(path.dirname(new URL(import.meta.url).pathname), 'dist');

async function listar(dir, base = '') {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const rel = path.posix.join(base, e.name);
    if (e.isDirectory()) out.push(...await listar(path.join(dir, e.name), rel));
    else out.push({ file: rel, data: (await readFile(path.join(dir, e.name))).toString('base64'), encoding: 'base64' });
  }
  return out;
}

const files = await listar(DIST);
const js = await readFile(path.join(DIST, 'datos.js'), 'utf8');
if (js.includes('"dev":true')) {
  console.error('✖ dist/ está en modo prueba. Ejecuta "node build.mjs" (sin --dev) antes de publicar.');
  process.exit(1);
}

const res = await fetch('https://api.vercel.com/v13/deployments?skipAutoDetectionConfirmation=1', {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: PROYECTO,
    target: 'production',
    files,
    projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null },
  }),
});
const d = await res.json();
if (!res.ok) { console.error('✖ Error de Vercel:', JSON.stringify(d, null, 2)); process.exit(1); }
console.log(`✔ Publicado (${files.length} archivos)`);
console.log(`  Despliegue: https://${d.url}`);
console.log(`  Dirección fija: https://${PROYECTO}.vercel.app (puede tardar unos segundos)`);
