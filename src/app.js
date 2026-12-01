import { normalizar, deBase64, derivarClave, importarClaveDia } from './cripto.js';

const C = window.CALENDARIO;
const $ = (s) => document.querySelector(s);
const GUARDADO = `adviento-${C.anio}`;
const ORDEN = [7, 18, 3, 12, 22, 1, 15, 9, 20, 5, 24, 13, 2, 17, 10, 23, 6, 14, 19, 4, 11, 21, 8, 16];
const ICONOS = { carta: '💌', foto: '📸', cancion: '🎵', vale: '🎟️', reto: '🎯' };
const ETIQUETAS = { carta: 'Cartita', foto: 'Recuerdo', cancion: 'Canción', vale: 'Vale canjeable', reto: 'Reto' };

// ---------- Estado guardado (solo en este navegador) ----------
function leerEstado() {
  try { return JSON.parse(localStorage.getItem(GUARDADO)) || {}; } catch { return {}; }
}
function guardarEstado(e) {
  try { localStorage.setItem(GUARDADO, JSON.stringify(e)); } catch { /* sin almacenamiento */ }
}
let estado = leerEstado(); // { "5": { r: "respuesta", t: "carta" } }

// ---------- Fechas ----------
let diaSimulado = C.vistaPrevia ? 24 : null;
function hoy() {
  if (diaSimulado) return new Date(C.anio, 11, diaSimulado, 12);
  const p = new URLSearchParams(location.search).get('hoy');
  if (C.dev && p) { const [a, m, d] = p.split('-').map(Number); return new Date(a, m - 1, d, 12); }
  return new Date();
}
const fechaDia = (n) => new Date(C.anio, 11, n);
const disponible = (n) => hoy() >= fechaDia(n);
function diaDeHoy() {
  const h = hoy();
  return h.getFullYear() === C.anio && h.getMonth() === 11 && h.getDate() <= 24 ? h.getDate() : null;
}

// ---------- Cifrado ----------
async function descifrar(clave, { iv, ct }) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deBase64(iv) }, clave, deBase64(ct)));
}
async function abrirDia(n, respuesta) {
  const d = C.dias[n];
  const norm = normalizar(respuesta);
  if (!norm) return null;
  const kek = await derivarClave(norm, deBase64(d.sal));
  for (const llave of d.llaves) {
    try {
      const claveDia = await importarClaveDia(await descifrar(kek, llave));
      const datos = JSON.parse(new TextDecoder().decode(await descifrar(claveDia, d.datos)));
      return { datos, claveDia };
    } catch { /* probar la siguiente */ }
  }
  return null;
}

// ---------- Cuadrícula ----------
function pintarCuadricula() {
  const cont = $('#cuadricula');
  cont.innerHTML = '';
  const nHoy = diaDeHoy();
  for (const n of ORDEN) {
    const b = document.createElement('button');
    b.className = 'puerta';
    b.dataset.dia = n;
    const abierta = !!estado[n];
    const libre = disponible(n);
    b.classList.add(abierta ? 'abierta' : libre ? 'disponible' : 'bloqueada');
    if (n === nHoy) b.classList.add('hoy');
    b.setAttribute('aria-label', `Día ${n}${abierta ? ', abierta' : libre ? ', disponible' : ', bloqueada'}`);
    b.innerHTML = `
      <span class="hueco">${abierta ? ICONOS[estado[n].t] || '🎁' : '🎁'}</span>
      <span class="hoja"><span class="num">${n}</span>${!libre ? '<span class="candado">🔒</span>' : ''}</span>`;
    b.addEventListener('click', () => alPulsar(n, b));
    cont.appendChild(b);
  }
  const abiertas = Object.keys(estado).length;
  const restantes = Math.max(0, Math.ceil((fechaDia(24) - hoy()) / 86400000));
  $('#cuenta').textContent = abiertas
    ? `${abiertas} de 24 puertitas abiertas${restantes > 0 ? ` · faltan ${restantes} días para Nochebuena` : ' 🎄'}`
    : restantes > 0 ? `Faltan ${restantes} días para Nochebuena ✨` : '';
}

let diaActual = null;
function alPulsar(n, boton) {
  if (estado[n]) return mostrarGuardado(n);
  if (!disponible(n)) {
    boton.classList.remove('agitar'); void boton.offsetWidth; boton.classList.add('agitar');
    const faltan = Math.ceil((fechaDia(n) - hoy()) / 86400000);
    const frases = ['¡Paciencia, mi amor! 😘', 'Todavía no, curiosita 🙈', '¡Ey! Sin hacer trampa 🤭', 'Aún no es su día ✨'];
    $('#aviso-emoji').textContent = '⏳';
    $('#aviso-titulo').textContent = frases[n % frases.length];
    $('#aviso-texto').textContent = `Esta puertita se abre el ${n} de diciembre. ${faltan === 1 ? 'Solo falta 1 día' : `Faltan ${faltan} días`}.`;
    $('#ventana-aviso').showModal();
    return;
  }
  diaActual = n;
  $('#pregunta-dia').textContent = n;
  $('#respuesta').value = '';
  $('#mensaje-pregunta').textContent = '';
  $('#mensaje-pregunta').className = 'mensaje';
  const pista = C.pistas?.[n];
  const cajaPista = $('#pista');
  if (cajaPista) {
    cajaPista.hidden = !pista;
    if (pista) {
      cajaPista.innerHTML = `<strong>Vista previa (solo tú):</strong> ${esc(pista.pregunta)}<br>Respuestas: ${pista.respuestas.map(esc).join(' · ')}<br><button type="button" class="mini" id="rellenar">Rellenar respuesta</button>`;
      $('#rellenar').onclick = () => { $('#respuesta').value = pista.respuestas[0]; };
    }
  }
  $('#ventana-pregunta').showModal();
  setTimeout(() => $('#respuesta').focus(), 50);
}

const FALLOS = ['Uy, esa no es 🙈 Inténtalo otra vez', 'Casi… pero no 😅', 'Mmm no, piensa un poquito más 🤔', '¡Respuesta incorrecta! Pero te amo igual 🤍'];
let intentos = 0;

$('#form-pregunta').addEventListener('submit', async (ev) => {
  if (ev.submitter?.value === 'cerrar') return;
  ev.preventDefault();
  const n = diaActual;
  const r = $('#respuesta').value;
  const btn = $('#boton-abrir');
  const msg = $('#mensaje-pregunta');
  btn.disabled = true; btn.textContent = 'Comprobando…';
  msg.textContent = ''; msg.className = 'mensaje';
  const res = await abrirDia(n, r);
  btn.disabled = false; btn.textContent = 'Abrir puertita 🎁';
  if (!res) {
    msg.textContent = FALLOS[intentos++ % FALLOS.length];
    msg.className = 'mensaje error';
    $('#respuesta').select();
    return;
  }
  estado[n] = { r, t: res.datos.tipo };
  guardarEstado(estado);
  $('#ventana-pregunta').close();
  const puerta = document.querySelector(`.puerta[data-dia="${n}"]`);
  puerta.querySelector('.hueco').textContent = ICONOS[res.datos.tipo] || '🎁';
  puerta.classList.remove('disponible');
  puerta.classList.add('abriendo');
  confeti(res.datos.especial ? 260 : 120);
  setTimeout(() => { mostrarContenido(n, res); pintarCuadricula(); }, 850);
});

async function mostrarGuardado(n) {
  const res = await abrirDia(n, estado[n].r);
  if (res) return mostrarContenido(n, res);
  delete estado[n]; guardarEstado(estado); pintarCuadricula(); alPulsar(n, document.querySelector(`.puerta[data-dia="${n}"]`));
}

// ---------- Contenido ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let urlFoto = null;

async function mostrarContenido(n, { datos: d, claveDia }) {
  const caja = $('#contenido');
  caja.classList.toggle('especial', !!d.especial);
  let cuerpo = '';
  if (d.tipo === 'carta') {
    cuerpo = `<div class="carta"><div class="texto">${esc(d.texto)}</div><p class="firma">Tu ${esc(C.deQuien)} 🤍</p></div>`;
  } else if (d.tipo === 'foto') {
    cuerpo = `<figure class="polaroid">${d.foto ? '<div class="vacia">Cargando foto…</div>' : '<div class="vacia">📷<br>Aquí va una foto nuestra</div>'}
      ${d.pie ? `<figcaption>${esc(d.pie)}</figcaption>` : ''}</figure>
      ${d.texto ? `<div class="texto">${esc(d.texto)}</div>` : ''}`;
  } else if (d.tipo === 'cancion') {
    const id = d.cancion?.youtube;
    cuerpo = `${d.cancion?.nombre ? `<p class="cancion-nombre">🎵 ${esc(d.cancion.nombre)}</p>` : ''}
      ${id && C.vistaPrevia ? `<a class="video vacia" href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}" target="_blank" rel="noopener">▶ Escuchar en YouTube<br><small>(en la web real se reproduce aquí mismo)</small></a>`
      : id ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}" title="Canción" allow="autoplay; encrypted-media" allowfullscreen loading="lazy"></iframe></div>`
           : '<div class="video vacia">🎶 Pronto aquí nuestra canción</div>'}
      ${d.texto ? `<div class="texto">${esc(d.texto)}</div>` : ''}`;
  } else if (d.tipo === 'vale') {
    cuerpo = `<div class="vale"><div class="tit">VALE POR</div><div class="nom">${esc(d.vale?.nombre)}</div>
      <p class="det">${esc(d.vale?.detalle)}</p>
      <div class="meta"><span>Canjeable con: ${esc(C.deQuien)}</span><span>Caduca: nunca</span></div></div>
      ${d.texto ? `<div class="texto">${esc(d.texto)}</div>` : ''}
      <div class="acciones"><a class="boton secundario" id="canjear" href="#" target="_blank" rel="noopener">Canjear por WhatsApp 💬</a></div>`;
  } else if (d.tipo === 'reto') {
    cuerpo = `<div class="reto"><span class="icono">🎯</span>${esc(d.reto)}</div>
      ${d.texto ? `<div class="texto">${esc(d.texto)}</div>` : ''}
      <div class="acciones"><button class="boton secundario" id="aceptar">¡Reto aceptado! 💪</button></div>`;
  }
  caja.innerHTML = `
    <button class="cerrar" id="cerrar-contenido" aria-label="Cerrar">✕</button>
    <span class="etiqueta">Día ${n} · ${ETIQUETAS[d.tipo] || 'Sorpresa'}</span>
    <h2>${esc(d.titulo)}</h2>
    ${cuerpo}
    <div class="acciones"><button class="boton" id="volver">Volver al calendario</button></div>`;

  const ventana = $('#ventana-contenido');
  const cerrar = () => ventana.close();
  $('#cerrar-contenido').onclick = cerrar;
  $('#volver').onclick = cerrar;
  $('#aceptar')?.addEventListener('click', (e) => { e.target.textContent = '¡Eso es! 🥳'; confeti(90); });
  const canjear = $('#canjear');
  if (canjear) canjear.href = `https://wa.me/?text=${encodeURIComponent(`Amor, quiero canjear mi vale del día ${n}: "${d.vale?.nombre}" 🎟️🤍`)}`;
  if (!ventana.open) ventana.showModal();
  caja.scrollTop = 0;

  if (d.tipo === 'foto' && d.foto) {
    try {
      const enc = await (await fetch(d.foto.url)).json();
      const bytes = await descifrar(claveDia, enc);
      if (urlFoto) URL.revokeObjectURL(urlFoto);
      urlFoto = URL.createObjectURL(new Blob([bytes], { type: d.foto.mime }));
      const img = new Image();
      img.alt = d.pie || 'Foto nuestra';
      img.src = urlFoto;
      caja.querySelector('.polaroid .vacia')?.replaceWith(img);
    } catch {
      const v = caja.querySelector('.polaroid .vacia'); if (v) v.textContent = 'No se pudo cargar la foto 😢';
    }
  }
}

// Cerrar ventanas tocando fuera
for (const v of document.querySelectorAll('dialog')) {
  v.addEventListener('click', (e) => { if (e.target === v) v.close(); });
}

// ---------- Luces ----------
(function luces() {
  const cont = document.querySelector('.luces');
  const colores = ['#ff5a5a', '#ffd34d', '#5ee08a', '#5ab4ff', '#ff8ad8'];
  const n = Math.max(8, Math.floor(window.innerWidth / 38));
  for (let i = 0; i < n; i++) {
    const l = document.createElement('span');
    l.className = 'luz';
    const c = colores[i % colores.length];
    l.style.background = c; l.style.color = c;
    l.style.animationDelay = `${(i % 3) * .5}s`;
    cont.appendChild(l);
  }
})();

// ---------- Nieve ----------
(function nieve() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#nieve'); const cx = cv.getContext('2d');
  let copos = [];
  function tam() {
    cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
    const n = Math.min(120, Math.floor(innerWidth / 6));
    copos = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: (Math.random() * 2.2 + .8) * devicePixelRatio, v: Math.random() * .6 + .3, d: Math.random() * Math.PI * 2 }));
  }
  tam(); addEventListener('resize', tam);
  (function paso() {
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.fillStyle = 'rgba(255,255,255,.85)';
    for (const c of copos) {
      c.y += c.v * devicePixelRatio; c.d += .01; c.x += Math.sin(c.d) * .4 * devicePixelRatio;
      if (c.y > cv.height) { c.y = -5; c.x = Math.random() * cv.width; }
      cx.beginPath(); cx.arc(c.x, c.y, c.r, 0, Math.PI * 2); cx.fill();
    }
    requestAnimationFrame(paso);
  })();
})();

// ---------- Confeti ----------
function confeti(cantidad = 120) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confeti'); const cx = cv.getContext('2d');
  const dpr = devicePixelRatio;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const colores = ['#f2c14e', '#d64545', '#2f8f5b', '#fff8ec', '#ff8ad8'];
  const ps = Array.from({ length: cantidad }, () => ({
    x: cv.width / 2, y: cv.height * .45,
    vx: (Math.random() - .5) * 16 * dpr, vy: (Math.random() * -14 - 4) * dpr,
    s: (Math.random() * 6 + 4) * dpr, rot: Math.random() * 6, vr: (Math.random() - .5) * .3,
    c: colores[Math.floor(Math.random() * colores.length)], corazon: Math.random() < .25,
  }));
  let t = 0;
  (function paso() {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) {
      p.vy += .35 * dpr; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillStyle = p.c;
      if (p.corazon) { cx.font = `${p.s * 2.2}px serif`; cx.fillText('❤', -p.s, p.s); }
      else cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      cx.restore();
    }
    if (++t < 160) requestAnimationFrame(paso); else cx.clearRect(0, 0, cv.width, cv.height);
  })();
}

// ---------- Inicio ----------
$('#anio').textContent = C.anio;
$('#para').textContent = C.paraQuien;
$('#de').textContent = C.deQuien;
document.title = `Para mi ${C.paraQuien} 🎄`;
if (C.vistaPrevia) {
  const barra = document.createElement('div');
  barra.className = 'barra-previa';
  barra.innerHTML = `<span>👀 Vista previa para ti</span>
    <label>Simular día <select id="simular">${Array.from({ length: 24 }, (_, i) => `<option${i + 1 === 24 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>
    <button type="button" class="mini" id="reiniciar">Cerrar todas</button>`;
  document.body.prepend(barra);
  $('#simular').onchange = (e) => { diaSimulado = Number(e.target.value); pintarCuadricula(); };
  $('#reiniciar').onclick = () => { estado = {}; guardarEstado(estado); pintarCuadricula(); };
}
pintarCuadricula();
// Actualizar si cambia el día con la página abierta
setInterval(pintarCuadricula, 60 * 1000);
