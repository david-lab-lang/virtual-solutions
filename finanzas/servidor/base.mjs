/*
 * Base de datos, llaves y utilidades del servidor de Finalegre.
 *
 * Las cuentas, la copia en la nube, los pagos y los recordatorios son opcionales:
 * cada función se enciende sola cuando están sus variables (ver README.md).
 */
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { createHmac, hkdfSync, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";

const env = process.env;
export const DIA = 864e5;
export const entero = (v, def) => (Number.isFinite(+v) && v !== "" && v != null && +v >= 0 ? Math.floor(+v) : def);

export const CONFIG = {
  appUrl: (env.APP_URL || "").replace(/\/+$/, ""),
  diasPrueba: entero(env.DIAS_PRUEBA, 14),
  // Precios finales en pesos (con impuestos incluidos)
  planes: {
    mes: { nombre: "Mensual", precio: entero(env.PRECIO_MES, 9900), dias: 30 },
    anual: { nombre: "Anual", precio: entero(env.PRECIO_ANUAL, 79900), dias: 365 },
  },
  iaMesPago: entero(env.IA_MES_PAGO, 40),
  iaMesPrueba: entero(env.IA_MES_PRUEBA, 10),
  iaMesTotal: entero(env.IA_MES_TOTAL, 2000), // tope general: la factura de la IA nunca crece sin control
};

/* ---------------- Base de datos ---------------- */
const listaDatos = Boolean(env.DATOS_DIR);
export let db = null;
if (listaDatos) {
  mkdirSync(env.DATOS_DIR, { recursive: true, mode: 0o700 });
  const archivo = path.join(env.DATOS_DIR, "finalegre.db");
  db = new DatabaseSync(archivo);
  try { chmodSync(archivo, 0o600); } catch { /* algunos hostings no lo permiten */ }
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 4000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY, correo TEXT NOT NULL UNIQUE, creado INTEGER NOT NULL,
      autorizo INTEGER NOT NULL, prueba_desde INTEGER NOT NULL, pagado_hasta INTEGER NOT NULL DEFAULT 0,
      avisado INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS codigos (huella TEXT PRIMARY KEY, codigo TEXT NOT NULL, vence INTEGER NOT NULL, intentos INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sesiones (
      token TEXT PRIMARY KEY, usuario INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      creada INTEGER NOT NULL, usada INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS copias (
      usuario INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
      version INTEGER NOT NULL, datos BLOB NOT NULL, fecha INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS uso_ia (
      quien TEXT NOT NULL, mes TEXT NOT NULL, preguntas INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (quien, mes));
    CREATE TABLE IF NOT EXISTS pagos (
      referencia TEXT PRIMARY KEY, usuario INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      plan TEXT NOT NULL, centavos INTEGER NOT NULL, dias INTEGER NOT NULL, estado TEXT NOT NULL,
      transaccion TEXT, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pruebas (huella TEXT PRIMARY KEY, desde INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS avisos (
      endpoint TEXT PRIMARY KEY, suscripcion TEXT NOT NULL, hora INTEGER NOT NULL, zona TEXT NOT NULL,
      ultimo TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  `);
}

/** Agrupa varias escrituras: o se hacen todas o ninguna. */
export function transaccion(fn) {
  db.exec("BEGIN IMMEDIATE");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
}

/* ---------------- Llaves ---------------- */
const maestra = env.CLAVE_DATOS || "";
export const hayClave = maestra.length >= 32;
const derivar = (uso) => Buffer.from(hkdfSync("sha256", maestra, "finalegre", uso, 32));
const LLAVE_COPIAS = hayClave ? derivar("copias") : null;
const LLAVE_HUELLAS = hayClave ? derivar("huellas") : null;

/** Huella irreversible sin la llave del servidor (correos, códigos y sesiones). */
export const huella = (texto) => createHmac("sha256", LLAVE_HUELLAS).update(texto).digest("hex");
export function iguales(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
export function cifrar(texto, dueno) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", LLAVE_COPIAS, iv);
  c.setAAD(Buffer.from(String(dueno)));
  const ct = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
export function descifrar(datos, dueno) {
  const b = Buffer.from(datos);
  const d = createDecipheriv("aes-256-gcm", LLAVE_COPIAS, b.subarray(0, 12));
  d.setAAD(Buffer.from(String(dueno)));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

/* ---------------- Límites en memoria ---------------- */
const cubos = new Map();
/** true si "clave" aún puede hacer otra acción (máximo n por ventana). */
export function permitido(clave, n, ventana = 60_000) {
  const ahora = Date.now();
  let c = cubos.get(clave);
  if (!c || c.hasta < ahora) cubos.set(clave, (c = { n: 0, hasta: ahora + ventana }));
  return ++c.n <= n;
}
setInterval(() => { const t = Date.now(); for (const [k, c] of cubos) if (c.hasta < t) cubos.delete(k); }, 60_000).unref();

/** Error con mensaje para la persona. "codigo" le dice a la app qué hacer. */
export class Aviso extends Error {
  constructor(estado, mensaje, codigo) { super(mensaje); this.estado = estado; this.codigo = codigo; }
}
