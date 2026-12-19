# Ukulele Coach: reglas para trabajar en este proyecto

## El README siempre al día (regla del dueño, 19-dic-2026)

Después de cada modificación, antes de publicar:

- Revisa `README.md` (inglés, el principal en GitHub) y `README.es.md`, y también `SELF-HOSTING*.md`,
  `CONTRIBUTING*.md` y `CHANGELOG*.md`. Todo tiene que contar lo que la app hace hoy, con el mismo
  contenido en los dos idiomas.
- Si cambió algo que se ve en las fotos, tómalas de nuevo: sirve la copia pública
  (`python serve.py 8792` en `ukulele-coach/`) y corre `node docs/capture.mjs`. Revisa las imágenes
  antes de publicarlas. Usa siempre `demo.html` (datos de ejemplo), nunca los datos reales del dueño.
- GitHub va en inglés por defecto, con el español al lado.

## Versiones

Cada publicación sube la versión (MAYOR.MENOR.ARREGLO) en `js/version.js` y `sw.js`
(`node test/version.test.mjs`), con su entrada en `CHANGELOG.md` / `CHANGELOG.es.md`, las claves
`version.news.*` y un release en GitHub (`gh release create vX.Y.Z`, notas en inglés).
