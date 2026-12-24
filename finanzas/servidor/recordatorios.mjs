/* Recordatorio diario por notificación web ("anota tus gastos de hoy"). No necesita cuenta. */
import * as webpush from "web-push";
import { db, permitido, Aviso, CONFIG } from "./base.mjs";

const contacto = CONFIG.appUrl.startsWith("https://") ? CONFIG.appUrl : null;
export const avisosActivos = Boolean(db && contacto);
export let llavePublica = null;
if (avisosActivos) {
  // Las llaves se crean solas la primera vez y se conservan
  let g = db.prepare("SELECT valor FROM ajustes WHERE clave = 'vapid'").get();
  if (!g) {
    g = { valor: JSON.stringify(webpush.generateVAPIDKeys()) };
    db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('vapid', ?)").run(g.valor);
  }
  const k = JSON.parse(g.valor);
  webpush.setVapidDetails(contacto, k.publicKey, k.privateKey);
  llavePublica = k.publicKey;
}

// Solo servicios de notificaciones conocidos: el servidor nunca llama a direcciones arbitrarias
const SERVICIOS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
function leer(s) {
  let u;
  try { u = new URL(s.endpoint); } catch { throw new Aviso(400, "Suscripción no válida."); }
  if (u.protocol !== "https:" || u.port || u.href.length > 1000 || !SERVICIOS.some((x) => x.test(u.hostname))) throw new Aviso(400, "Este navegador no es compatible con el recordatorio.");
  const { p256dh, auth } = s.keys || {};
  if (![p256dh, auth].every((k) => /^[\w-]{10,200}={0,2}$/.test(String(k)))) throw new Aviso(400, "Suscripción no válida.");
  return { endpoint: u.href, keys: { p256dh, auth } };
}

export function guardarAviso({ suscripcion, hora, zona }, ip) {
  if (!permitido(`aviso:${ip}`, 20, 36e5)) throw new Aviso(429, "Demasiados cambios seguidos.");
  const s = leer(suscripcion || {});
  if (!Number.isInteger(hora) || hora < 0 || hora > 23) throw new Aviso(400, "Hora no válida.");
  try { new Intl.DateTimeFormat("es", { timeZone: zona }); } catch { zona = "America/Bogota"; }
  const { dia, h } = ahoraEn(zona || "America/Bogota");
  // Si la hora de hoy ya pasó, empieza mañana
  db.prepare("INSERT OR REPLACE INTO avisos (endpoint, suscripcion, hora, zona, ultimo, creado) VALUES (?, ?, ?, ?, ?, ?)")
    .run(s.endpoint, JSON.stringify(s), hora, zona || "America/Bogota", h >= hora ? dia : "", Date.now());
  return { ok: true };
}
export function quitarAviso({ endpoint }) {
  db.prepare("DELETE FROM avisos WHERE endpoint = ?").run(String(endpoint || ""));
  return { ok: true };
}

function ahoraEn(zona, fecha = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(fecha).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, h: +p.hour };
}
/** Avisos que toca enviar en este momento: a su hora local, una vez al día. */
export function pendientes(fecha = new Date()) {
  return db.prepare("SELECT * FROM avisos").all().map((a) => ({ ...a, ...ahoraEn(a.zona, fecha) })).filter((a) => a.h === a.hora && a.ultimo !== a.dia);
}
let enviando = false;
export async function enviarPendientes(fecha) {
  if (enviando) return;
  enviando = true;
  try {
    const lista = pendientes(fecha);
    for (let i = 0; i < lista.length; i += 20) {
      await Promise.all(lista.slice(i, i + 20).map(async (a) => {
        db.prepare("UPDATE avisos SET ultimo = ? WHERE endpoint = ?").run(a.dia, a.endpoint);
        try {
          await webpush.sendNotification(JSON.parse(a.suscripcion), JSON.stringify({ titulo: "¿En qué se fue tu plata hoy?", texto: "Anota tus gastos de hoy. Te toma un minuto." }), { TTL: 3 * 3600, timeout: 10_000 });
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) db.prepare("DELETE FROM avisos WHERE endpoint = ?").run(a.endpoint);
          else console.error("Recordatorio:", e.statusCode || e.message);
        }
      }));
    }
  } finally { enviando = false; }
}
if (avisosActivos) setInterval(() => enviarPendientes().catch((e) => console.error(e)), 60_000).unref();
