// Versión de la app (MAYOR.MENOR.ARREGLO). Al publicar:
//  - un arreglo suma el último número (1.0.0 → 1.0.1); algo nuevo, el del medio (1.0.1 → 1.1.0);
//  - cambia también VERSION en sw.js (test/version.test.mjs revisa que sean iguales),
//    suma lo nuevo en CHANGELOG.md y en las claves version.news.* (las muestra js/app.js al tocar
//    la versión), y marca la versión en GitHub (release).
export const VERSION = '2.4.0';
