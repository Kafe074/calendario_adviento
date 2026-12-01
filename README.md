# 🎄 Calendario de Adviento

Una página web con 24 puertitas (del 1 al 24 de diciembre). Cada puertita:

- solo se puede abrir a partir de su fecha,
- pide una **respuesta secreta** (la pregunta se envía aparte, por WhatsApp),
- y muestra una sorpresa: carta 💌, foto 📸, canción 🎵, vale 🎟️ o reto 🎯.

El contenido de cada día está **cifrado con su respuesta** (AES-GCM + PBKDF2).
Aunque alguien mire el código de la página, no puede leer nada sin acertar.

## Estructura

```
src/            Página web (HTML, CSS, JS) — pública
build.mjs       Cifra el contenido y genera dist/
deploy.mjs      Publica dist/ en Vercel
contenido/      PRIVADO (no se sube a GitHub)
  dias.mjs        Textos, preguntas y respuestas de cada día
  fotos/          Fotos sin cifrar (dia04.jpg, dia11.jpg, ...)
  PREGUNTAS.md    Chuleta con las preguntas de cada día (se genera sola)
```

## Uso

```bash
node build.mjs --dev    # versión de prueba: abre dist/index.html?hoy=2026-12-24
node build.mjs          # versión final
node deploy.mjs         # publicar en Vercel
```

Las respuestas no distinguen mayúsculas, tildes ni signos, e ignoran palabras
como "el", "de", "en" o "mi". Las letras repetidas cuentan como una sola
("Ititooo" = "Itito").
