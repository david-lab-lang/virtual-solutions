// Copia la app web (carpeta finanzas/) a movil/www para empaquetarla.
// No copia el servidor, la ficha de la tienda ni el anuncio.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(aqui, "..");
const destino = path.join(aqui, "www");
const ARCHIVOS = ["index.html", "app.css", "app.js", "cuenta.js", "calculo.js", "config.js", "guia.json",
  "privacidad.html", "terminos.html", "manifest.webmanifest", "fuentes", "iconos"];

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino);
for (const a of ARCHIVOS) cpSync(path.join(web, a), path.join(destino, a), { recursive: true });

// En la app nativa la IA vive en el servidor propio: pon aquí su dirección completa (https).
const URL_IA = process.env.URL_IA || "https://TU-DOMINIO/api/chat";
const config = path.join(destino, "config.js");
writeFileSync(config, readFileSync(config, "utf8").replace(/iaUrl:\s*"[^"]*"/, `iaUrl: "${URL_IA}"`));
console.log(`Listo: www/ actualizado. IA en ${URL_IA}`);
