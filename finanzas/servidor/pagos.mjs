/*
 * Suscripción con Wompi (Nequi, PSE, tarjetas, Bancolombia) por periodos prepagados.
 * No se guardan tarjetas ni se hacen cobros automáticos: cada periodo lo paga la persona.
 */
import { createHash, randomBytes } from "node:crypto";
import { db, iguales, permitido, transaccion, Aviso, CONFIG, DIA } from "./base.mjs";
import { cuentasActivas, activarPagos, verCuenta, enviarCorreo } from "./cuentas.mjs";

const env = process.env;
const PUBLICA = env.WOMPI_LLAVE_PUBLICA || "";
const INTEGRIDAD = env.WOMPI_INTEGRIDAD || "";
const EVENTOS = env.WOMPI_EVENTOS || "";
const esPrueba = PUBLICA.startsWith("pub_test_");
// WOMPI_API_PRUEBA solo se usa en las pruebas automáticas, para simular a Wompi
const API = env.WOMPI_API_PRUEBA || (esPrueba ? "https://sandbox.wompi.co/v1" : "https://production.wompi.co/v1");
const sha256 = (t) => createHash("sha256").update(t).digest("hex");

export const pagosActivos = Boolean(cuentasActivas && PUBLICA && INTEGRIDAD && EVENTOS && CONFIG.appUrl);
if (pagosActivos) activarPagos();
export const faltaPagos = pagosActivos ? [] : [
  !cuentasActivas && "cuentas activas", !PUBLICA && "WOMPI_LLAVE_PUBLICA", !INTEGRIDAD && "WOMPI_INTEGRIDAD", !EVENTOS && "WOMPI_EVENTOS", !CONFIG.appUrl && "APP_URL",
].filter(Boolean);

export function crearPago(u, { plan }) {
  const p = Object.hasOwn(CONFIG.planes, plan) ? CONFIG.planes[plan] : null;
  if (!p) throw new Aviso(400, "Elige un plan.");
  if (!permitido(`pago:${u.id}`, 10, 36e5)) throw new Aviso(429, "Demasiados intentos de pago. Espera un momento.");
  const referencia = `fin-${randomBytes(12).toString("hex")}`, centavos = p.precio * 100, ahora = Date.now();
  db.prepare("INSERT INTO pagos (referencia, usuario, plan, centavos, dias, estado, creado, actualizado) VALUES (?, ?, ?, ?, ?, 'PENDIENTE', ?, ?)")
    .run(referencia, u.id, plan, centavos, p.dias, ahora, ahora);
  const q = new URLSearchParams({
    "public-key": PUBLICA, currency: "COP", "amount-in-cents": String(centavos), reference: referencia,
    "signature:integrity": sha256(`${referencia}${centavos}COP${INTEGRIDAD}`),
    "redirect-url": `${CONFIG.appUrl}/`, // Wompi le agrega ?id=...
    "customer-data:email": u.correo,
  });
  return { url: `https://checkout.wompi.co/p/?${q}` };
}

/** Aplica el resultado de una transacción. Repetir el mismo aviso no suma días dos veces. */
function aplicar(t) {
  return transaccion(() => {
    const p = db.prepare("SELECT * FROM pagos WHERE referencia = ?").get(String(t.reference || ""));
    if (!p) return null;
    if (t.amount_in_cents !== p.centavos || (t.currency && t.currency !== "COP")) { console.error("Pago con valor distinto:", p.referencia); return null; }
    const ahora = Date.now();
    const poner = (estado) => db.prepare("UPDATE pagos SET estado = ?, transaccion = ?, actualizado = ? WHERE referencia = ?").run(estado, String(t.id), ahora, p.referencia);
    const u = p.usuario ? db.prepare("SELECT * FROM usuarios WHERE id = ?").get(p.usuario) : null;
    if (t.status === "APPROVED" && p.estado !== "APROBADO" && p.estado !== "ANULADO") {
      poner("APROBADO");
      if (u) {
        // Los días que queden de prueba o de un periodo ya pagado no se pierden
        const base = Math.max(ahora, u.pagado_hasta, u.prueba_desde + CONFIG.diasPrueba * DIA);
        db.prepare("UPDATE usuarios SET pagado_hasta = ?, avisado = 0 WHERE id = ?").run(base + p.dias * DIA, u.id);
      } else console.error("Pago aprobado de una cuenta eliminada:", p.referencia);
      return "APROBADO";
    }
    if (t.status === "VOIDED" && p.estado === "APROBADO" && p.transaccion === String(t.id)) {
      poner("ANULADO");
      if (u) db.prepare("UPDATE usuarios SET pagado_hasta = MAX(0, pagado_hasta - ?) WHERE id = ?").run(p.dias * DIA, u.id);
      return "ANULADO";
    }
    if (p.estado === "PENDIENTE" && ["DECLINED", "ERROR", "VOIDED"].includes(t.status)) { poner("RECHAZADO"); return "RECHAZADO"; }
    return p.estado;
  });
}

/** La persona volvió de Wompi: se consulta la transacción directamente, sin creerle al navegador. */
export async function confirmarPago(u, { id }) {
  if (!/^[\w-]{5,80}$/.test(String(id || ""))) throw new Aviso(400, "Pago no válido.");
  if (!permitido(`confirmar:${u.id}`, 30)) throw new Aviso(429, "Espera un momento.");
  let t;
  try {
    const r = await fetch(`${API}/transactions/${id}`, { signal: AbortSignal.timeout(10_000) });
    t = (await r.json()).data;
    if (!r.ok || !t) throw new Error(String(r.status));
  } catch { throw new Aviso(502, "Aún no pudimos confirmar el pago. Si te lo cobraron, se activará solo en unos minutos."); }
  const p = db.prepare("SELECT usuario FROM pagos WHERE referencia = ?").get(String(t.reference || ""));
  if (!p || p.usuario !== u.id) throw new Aviso(404, "Ese pago no es de esta cuenta.");
  const estado = aplicar(t) || "RECHAZADO";
  return { estado, cuenta: verCuenta(u.id) };
}

/** Aviso de Wompi (servidor a servidor), firmado con el secreto de eventos. */
export function eventoWompi(e) {
  const props = e?.signature?.properties;
  if (!Array.isArray(props) || !props.length || props.length > 20) throw new Aviso(400, "Evento no válido.");
  const valor = (ruta) => String(ruta).split(".").reduce((o, k) => (o && Object.hasOwn(Object(o), k) ? o[k] : undefined), e.data);
  const firma = sha256(props.map(valor).join("") + e.timestamp + EVENTOS);
  if (!iguales(firma, String(e.signature.checksum || "").toLowerCase())) throw new Aviso(403, "Firma no válida.");
  // Solo se aceptan eventos que firmen lo que se va a usar
  const firmado = ["transaction.id", "transaction.status", "transaction.amount_in_cents"].every((x) => props.includes(x));
  return { transaccion: e.event === "transaction.updated" && firmado ? e.data.transaction : null };
}
export async function recibirEvento(e) {
  const { transaccion: t } = eventoWompi(e);
  if (!t) return { ok: true };
  // La referencia no viene firmada: se toma de Wompi, no del mensaje
  const r = await fetch(`${API}/transactions/${encodeURIComponent(t.id)}`, { signal: AbortSignal.timeout(10_000) });
  const real = r.ok ? (await r.json()).data : null;
  if (!real) throw new Aviso(502, "No se pudo verificar."); // Wompi reintenta
  aplicar(real);
  return { ok: true };
}

/* Tres días antes de terminar el periodo se avisa por correo: no hay cobro automático. */
async function avisarVencimientos() {
  const ahora = Date.now();
  const lista = db.prepare("SELECT id, correo, pagado_hasta FROM usuarios WHERE avisado = 0 AND pagado_hasta > ? AND pagado_hasta < ? LIMIT 200").all(ahora, ahora + 3 * DIA);
  for (const u of lista) {
    const dia = new Date(u.pagado_hasta).toLocaleDateString("es-CO", { day: "numeric", month: "long", timeZone: "America/Bogota" });
    try {
      await enviarCorreo(u.correo, "Tu suscripción de Finalegre termina pronto",
        `Tu periodo termina el ${dia}. No te cobramos automáticamente: si quieres continuar, renueva en ${CONFIG.appUrl} (Ajustes → Tu plan).\n\nSi no renuevas, tus datos siguen siendo tuyos: podrás verlos y descargarlos.`);
      db.prepare("UPDATE usuarios SET avisado = 1 WHERE id = ?").run(u.id);
    } catch (e) { console.error("Aviso de vencimiento:", e.message); }
  }
}
if (pagosActivos) {
  // También al arrancar: algunos hostings duermen o reinician la app y la hora completa no llegaría
  const revisar = () => avisarVencimientos().catch((e) => console.error(e));
  setTimeout(revisar, 20_000).unref();
  setInterval(revisar, 36e5).unref();
}
