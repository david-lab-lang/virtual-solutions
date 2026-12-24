/* Cuentas sin contraseña (código por correo), copia en la nube y límites de la IA. */
import { randomInt, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { db, hayClave, huella, iguales, cifrar, descifrar, permitido, transaccion, Aviso, CONFIG, DIA } from "./base.mjs";

const env = process.env;
// CORREO_PRUEBA=1 escribe los correos en la consola en vez de enviarlos. Solo para desarrollo.
const correoPrueba = env.CORREO_PRUEBA === "1" && env.NODE_ENV !== "production";
const transporte = env.SMTP_HOST && env.CORREO_DE ? nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT) || 465,
  secure: (Number(env.SMTP_PORT) || 465) === 465,
  requireTLS: true,
  auth: env.SMTP_USUARIO ? { user: env.SMTP_USUARIO, pass: env.SMTP_CLAVE } : undefined,
}) : null;

export const cuentasActivas = Boolean(db && hayClave && (transporte || correoPrueba));
export const faltaCuentas = cuentasActivas ? [] : [
  !db && "DATOS_DIR", !hayClave && "CLAVE_DATOS (32 caracteres o más)", !transporte && "SMTP_HOST y CORREO_DE",
].filter(Boolean);

export async function enviarCorreo(para, asunto, texto) {
  if (correoPrueba) return console.log(`[correo de prueba] ${para} · ${asunto}\n${texto}`);
  await transporte.sendMail({ from: env.CORREO_DE, to: para, subject: asunto, text: texto });
}

/* ---------------- Entrar ---------------- */
const VIDA_SESION = 180 * DIA;
function leerCorreo(v) {
  const c = String(v || "").trim().toLowerCase();
  if (c.length > 120 || !/^[^\s@<>",;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(c)) throw new Aviso(400, "Ese correo no parece válido. Revísalo.");
  return c;
}

export async function pedirCodigo({ correo: c, autorizo }, ip) {
  const correo = leerCorreo(c);
  if (autorizo !== true) throw new Aviso(400, "Para crear tu cuenta necesitamos que aceptes la política de privacidad.");
  if (!permitido(`cod-ip:${ip}`, 10, 36e5) || !permitido(`cod:${correo}`, 5, 36e5) || !permitido("cod-total", 500, 36e5))
    throw new Aviso(429, "Ya te enviamos varios códigos. Espera una hora y vuelve a intentarlo.");
  const codigo = String(randomInt(0, 1e6)).padStart(6, "0");
  const h = huella("correo:" + correo);
  db.prepare("DELETE FROM codigos WHERE vence < ?").run(Date.now());
  db.prepare("INSERT OR REPLACE INTO codigos (huella, codigo, vence, intentos) VALUES (?, ?, ?, 0)")
    .run(h, huella(`codigo:${correo}:${codigo}`), Date.now() + 10 * 60_000);
  try {
    await enviarCorreo(correo, `${codigo} es tu código de Finalegre`,
      `Tu código para entrar a Finalegre es: ${codigo}\n\nVence en 10 minutos. No lo compartas con nadie: nunca te lo vamos a pedir por WhatsApp ni por teléfono.\n\nSi no lo pediste, ignora este mensaje.`);
  } catch (e) {
    console.error("Correo:", e.message);
    throw new Aviso(502, "No pudimos enviar el correo. Intenta de nuevo en un momento.");
  }
  return { ok: true };
}

export function entrar({ correo: c, codigo, pruebaDesde }, ip) {
  const correo = leerCorreo(c);
  if (!permitido(`entrar:${ip}`, 30, 36e5)) throw new Aviso(429, "Demasiados intentos. Espera una hora.");
  const h = huella("correo:" + correo), ahora = Date.now();
  const f = db.prepare("SELECT * FROM codigos WHERE huella = ?").get(h);
  if (!f || f.vence < ahora || f.intentos >= 5) throw new Aviso(400, "El código venció. Pide uno nuevo.");
  db.prepare("UPDATE codigos SET intentos = intentos + 1 WHERE huella = ?").run(h);
  if (!iguales(f.codigo, huella(`codigo:${correo}:${String(codigo || "").replace(/\D/g, "")}`))) throw new Aviso(400, "Ese código no es correcto. Revísalo.");

  const token = randomBytes(32).toString("base64url");
  return transaccion(() => {
    db.prepare("DELETE FROM codigos WHERE huella = ?").run(h);
    let u = db.prepare("SELECT * FROM usuarios WHERE correo = ?").get(correo);
    if (!u) {
      // La prueba cuenta desde el primer uso de la app, y no se reinicia al borrar y volver a crear la cuenta
      const previa = db.prepare("SELECT desde FROM pruebas WHERE huella = ?").get(h);
      const dicho = Number(pruebaDesde);
      const desde = Math.min(previa ? previa.desde : ahora, Number.isFinite(dicho) && dicho > 0 ? dicho : ahora);
      const { lastInsertRowid } = db.prepare("INSERT INTO usuarios (correo, creado, autorizo, prueba_desde) VALUES (?, ?, ?, ?)").run(correo, ahora, ahora, desde);
      db.prepare("INSERT OR REPLACE INTO pruebas (huella, desde) VALUES (?, ?)").run(h, desde);
      u = { id: Number(lastInsertRowid) };
    }
    db.prepare("INSERT INTO sesiones (token, usuario, creada, usada) VALUES (?, ?, ?, ?)").run(huella("sesion:" + token), u.id, ahora, ahora);
    return { token, cuenta: verCuenta(u.id) };
  });
}

/** Devuelve el usuario de la petición, o null si no hay sesión válida. */
export function usuarioDe(req) {
  if (!cuentasActivas) return null;
  const t = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || "")?.[1];
  if (!t) return null;
  const s = db.prepare("SELECT s.token, s.usada, u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario WHERE s.token = ?").get(huella("sesion:" + t));
  if (!s) return null;
  const ahora = Date.now();
  if (ahora - s.usada > VIDA_SESION) { db.prepare("DELETE FROM sesiones WHERE token = ?").run(s.token); return null; }
  if (ahora - s.usada > DIA) db.prepare("UPDATE sesiones SET usada = ? WHERE token = ?").run(ahora, s.token);
  return s;
}
export function exigirUsuario(req) {
  const u = usuarioDe(req);
  if (!u) throw new Aviso(401, "Tu sesión terminó. Entra de nuevo con tu correo.", "cuenta");
  return u;
}
export const salir = (u) => { db.prepare("DELETE FROM sesiones WHERE token = ?").run(u.token); return { ok: true }; };

export function borrarCuenta(u) {
  // Se van la cuenta, las sesiones y la copia. Los pagos quedan sin nombre ni correo, por contabilidad.
  transaccion(() => {
    db.prepare("DELETE FROM uso_ia WHERE quien = ?").run(`u${u.id}`);
    db.prepare("DELETE FROM usuarios WHERE id = ?").run(u.id);
  });
  return { ok: true };
}

/* ---------------- Estado de la cuenta ---------------- */
let pagosActivos = false;
export const activarPagos = () => { pagosActivos = true; };
const mesActual = () => new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 7); // hora de Colombia

export function acceso(u) {
  const ahora = Date.now(), pruebaHasta = u.prueba_desde + CONFIG.diasPrueba * DIA;
  const pago = u.pagado_hasta > ahora;
  return { pruebaHasta, pagadoHasta: u.pagado_hasta, pago, activo: !pagosActivos || pago || pruebaHasta > ahora, limite: !pagosActivos || pago ? CONFIG.iaMesPago : CONFIG.iaMesPrueba };
}
export function verCuenta(id) {
  const u = db.prepare("SELECT * FROM usuarios WHERE id = ?").get(id);
  const a = acceso(u);
  const usadas = db.prepare("SELECT preguntas FROM uso_ia WHERE quien = ? AND mes = ?").get(`u${u.id}`, mesActual())?.preguntas || 0;
  const c = db.prepare("SELECT version, fecha FROM copias WHERE usuario = ?").get(u.id);
  return { correo: u.correo, pruebaHasta: a.pruebaHasta, pagadoHasta: a.pagadoHasta, activo: a.activo, ia: { usadas, limite: a.limite }, copia: c ? { version: c.version, fecha: c.fecha } : null };
}

/* ---------------- Límite de la IA ---------------- */
/** Aparta una pregunta antes de llamar a la IA. Devuelve una función para devolverla si falla. */
export function apartarPregunta(req) {
  if (!cuentasActivas) return () => {};
  const u = usuarioDe(req);
  if (!u) throw new Aviso(401, "Para conversar con la IA, entra con tu correo en Ajustes → Tu cuenta.", "cuenta");
  const a = acceso(u);
  if (!a.activo) throw new Aviso(402, "Tu prueba terminó. Activa tu suscripción en Ajustes → Tu cuenta para seguir conversando con la IA.", "pago");
  const mes = mesActual(), quien = `u${u.id}`;
  const usadas = (q) => db.prepare("SELECT preguntas FROM uso_ia WHERE quien = ? AND mes = ?").get(q, mes)?.preguntas || 0;
  if (usadas(quien) >= a.limite) throw new Aviso(429, `Ya usaste tus ${a.limite} preguntas a la IA de este mes. Se renuevan el día 1.`, "limite");
  if (usadas("total") >= CONFIG.iaMesTotal) { console.error("Se alcanzó IA_MES_TOTAL."); throw new Aviso(429, "La IA llegó a su capacidad de este mes.", "limite"); }
  const sumar = db.prepare("INSERT INTO uso_ia (quien, mes, preguntas) VALUES (?, ?, 1) ON CONFLICT (quien, mes) DO UPDATE SET preguntas = preguntas + 1");
  sumar.run(quien, mes); sumar.run("total", mes);
  return () => { for (const q of [quien, "total"]) db.prepare("UPDATE uso_ia SET preguntas = MAX(0, preguntas - 1) WHERE quien = ? AND mes = ?").run(q, mes); };
}

/* ---------------- Copia en la nube ---------------- */
export function leerCopia(u) {
  const c = db.prepare("SELECT * FROM copias WHERE usuario = ?").get(u.id);
  return c ? { version: c.version, fecha: c.fecha, paquete: descifrar(c.datos, u.id) } : { version: 0, paquete: null };
}
export function guardarCopia(u, { paquete, version }) {
  if (typeof paquete !== "string" || !paquete.startsWith("{")) throw new Aviso(400, "Copia no válida.");
  if (!permitido(`copia:${u.id}`, 30)) throw new Aviso(429, "Demasiadas copias seguidas.");
  return transaccion(() => {
    const actual = db.prepare("SELECT version, fecha FROM copias WHERE usuario = ?").get(u.id);
    // Otro dispositivo guardó algo más nuevo: la persona decide cuál conservar
    if ((actual?.version || 0) !== Number(version)) throw new Aviso(409, "Hay una copia más nueva hecha desde otro dispositivo.", "conflicto");
    const nueva = (actual?.version || 0) + 1, fecha = Date.now();
    db.prepare("INSERT OR REPLACE INTO copias (usuario, version, datos, fecha) VALUES (?, ?, ?, ?)").run(u.id, nueva, cifrar(paquete, u.id), fecha);
    return { version: nueva, fecha };
  });
}
export const borrarCopia = (u) => { db.prepare("DELETE FROM copias WHERE usuario = ?").run(u.id); return { ok: true }; };
