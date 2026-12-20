/*
 * Cuentas Claras — servidor
 * Sirve la app (carpeta superior) y el asistente con IA en /api/chat.
 * La clave de Claude se queda en el servidor: el navegador nunca la ve.
 *
 *   npm install
 *   ANTHROPIC_API_KEY=... npm start     → http://localhost:3000
 */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const PUERTO = Number(process.env.PORT) || 3000;
const MODELO = process.env.MODELO_IA || "claude-opus-5-5";
// Si la app está en otro dominio, pon aquí su origen (ej. https://misitio.com).
// Orígenes que pueden llamar a /api/chat desde otro dominio, separados por coma.
// Para la app de las tiendas (Capacitor): https://localhost (Android) y capacitor://localhost (iPhone).
const ORIGENES_PERMITIDOS = (process.env.ORIGEN_PERMITIDO || "").split(",").map((o) => o.trim()).filter(Boolean);

const aqui = path.dirname(fileURLToPath(import.meta.url));
const carpetaApp = path.resolve(aqui, "..");
const ARCHIVOS = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/app.css": ["app.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/config.js": ["config.js", "text/javascript; charset=utf-8"],
  "/guia.json": ["guia.json", "application/json; charset=utf-8"],
  "/calculo.js": ["calculo.js", "text/javascript; charset=utf-8"],
  "/instrucciones-ia.md": ["instrucciones-ia.md", "text/markdown; charset=utf-8"],
  "/privacidad.html": ["privacidad.html", "text/html; charset=utf-8"],
  "/terminos.html": ["terminos.html", "text/html; charset=utf-8"],
  "/manifest.webmanifest": ["manifest.webmanifest", "application/manifest+json"],
  "/sw.js": ["sw.js", "text/javascript; charset=utf-8"],
  "/iconos/icono-192.png": ["iconos/icono-192.png", "image/png"],
  "/iconos/icono-512.png": ["iconos/icono-512.png", "image/png"],
  "/iconos/icono-maskable-512.png": ["iconos/icono-maskable-512.png", "image/png"],
  "/iconos/apple-touch-icon.png": ["iconos/apple-touch-icon.png", "image/png"],
  "/fuentes/fraunces.woff2": ["fuentes/fraunces.woff2", "font/woff2"],
  "/fuentes/inter.woff2": ["fuentes/inter.woff2", "font/woff2"],
};

const client = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno
const IA_CONFIGURADA = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.IA_ACTIVA);

// Instrucciones y guía: los mismos archivos que usa la app en el navegador
const INSTRUCCIONES = readFileSync(path.join(carpetaApp, "instrucciones-ia.md"), "utf8");
const GUIA = JSON.parse(readFileSync(path.join(carpetaApp, "guia.json"), "utf8")).temas
  .map((t) => `### ${t.titulo}\n${t.respuesta}`).join("\n\n");
const INSTRUCCIONES_COMPLETAS = `${INSTRUCCIONES}\n\n## GUÍA DE LA APP\n\n${GUIA}`;

// Calculadora exacta compartida con la app (calculo.js), como herramienta de la IA
const { calcular, formatear } = createRequire(import.meta.url)(path.join(carpetaApp, "calculo.js"));
const HERRAMIENTAS = [{
  name: "calcular",
  description: "Calcula con exactitud una expresión aritmética. Úsala para TODA operación antes de dar una cifra. Escribe los números sin separador de miles y con punto decimal (15000000*0.2). Operadores: + - * / ^ ( ) y % (equivale a ÷100). Funciones: raiz(x), redondear(x, decimales).",
  input_schema: {
    type: "object",
    properties: {
      expresion: { type: "string", description: "Expresión a calcular, por ejemplo (1+0.11)^2*5000000" },
      que_calcula: { type: "string", description: "Qué representa el cálculo, en pocas palabras" },
    },
    required: ["expresion"],
    additionalProperties: false,
  },
  strict: true,
}];
function ejecutarHerramienta(bloque) {
  try {
    if (bloque.name !== "calcular") throw new Error("Herramienta desconocida");
    const resultado = calcular(bloque.input.expresion);
    return { type: "tool_result", tool_use_id: bloque.id, content: JSON.stringify({ expresion: bloque.input.expresion, resultado, resultado_formateado: formatear(resultado) }) };
  } catch (err) {
    return { type: "tool_result", tool_use_id: bloque.id, content: `Error: ${err.message}`, is_error: true };
  }
}

// Límite simple de peticiones por IP para evitar abusos (20 por minuto).
const visitas = new Map();
function permitido(ip) {
  const ahora = Date.now();
  const lista = (visitas.get(ip) || []).filter((t) => ahora - t < 60_000);
  lista.push(ahora);
  visitas.set(ip, lista);
  return lista.length <= 20;
}
setInterval(() => {
  const ahora = Date.now();
  for (const [ip, l] of visitas) if (!l.some((t) => ahora - t < 60_000)) visitas.delete(ip);
}, 60_000).unref();

function responder(res, estado, cuerpo, tipo = "application/json; charset=utf-8") {
  res.writeHead(estado, {
    "Content-Type": tipo,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...(res.origenCors ? { "Access-Control-Allow-Origin": res.origenCors, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin" } : {}),
  });
  res.end(typeof cuerpo === "string" || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
}

async function leerCuerpo(req, limite = 64 * 1024) {
  let tam = 0;
  const partes = [];
  for await (const p of req) {
    tam += p.length;
    if (tam > limite) throw new Error("demasiado grande");
    partes.push(p);
  }
  return JSON.parse(Buffer.concat(partes).toString("utf8"));
}

function limpiarMensajes(mensajes) {
  if (!Array.isArray(mensajes)) return [];
  const limpios = [];
  for (const m of mensajes.slice(-12)) {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") continue;
    const content = m.content.slice(0, 6000).trim();
    if (!content) continue;
    // La API exige turnos alternados que empiecen por el usuario
    if (limpios.length && limpios[limpios.length - 1].role === m.role) limpios[limpios.length - 1].content += "\n\n" + content;
    else if (limpios.length || m.role === "user") limpios.push({ role: m.role, content });
  }
  return limpios;
}

async function chat(req, res) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress;
  if (!permitido(ip)) return responder(res, 429, { error: "Demasiadas preguntas seguidas. Espera un minuto." });

  let datos;
  try { datos = await leerCuerpo(req); } catch { return responder(res, 400, { error: "Solicitud no válida." }); }
  const messages = limpiarMensajes(datos.mensajes);
  if (!messages.length || messages[messages.length - 1].role !== "user") return responder(res, 400, { error: "Falta la pregunta." });

  const system = [{ type: "text", text: INSTRUCCIONES_COMPLETAS, cache_control: { type: "ephemeral" } }];
  const resumen = datos.resumen && typeof datos.resumen === "object" ? JSON.stringify(datos.resumen).slice(0, 12000) : null;
  system.push({ type: "text", text: resumen ? `Resumen financiero actual del usuario (JSON):\n${resumen}` : "El usuario eligió no compartir su resumen financiero. Si pregunta por sus cifras, explícale dónde verlas en la app." });

  try {
    // Bucle de herramientas: la IA pide cálculos, el servidor los hace y se los devuelve.
    let respuesta;
    for (let vuelta = 0; vuelta < 8; vuelta++) {
      respuesta = await client.beta.messages.create({
        model: MODELO,
        max_tokens: 16000,
        system,
        messages,
        tools: HERRAMIENTAS,
        output_config: { effort: "medium" },   // suficiente para explicar cálculos con calma
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",                   // si el modelo declina, otro modelo continúa
      });
      if (respuesta.stop_reason !== "tool_use") break;
      messages.push({ role: "assistant", content: respuesta.content });
      messages.push({ role: "user", content: respuesta.content.filter((b) => b.type === "tool_use").map(ejecutarHerramienta) });
    }
    if (respuesta.stop_reason === "refusal") {
      return responder(res, 200, { respuesta: "Prefiero no responder eso. ¿Te ayudo con algo sobre tus finanzas o sobre cómo usar la app?" });
    }
    const texto = respuesta.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    return responder(res, 200, { respuesta: texto || "No tengo una respuesta para eso. ¿Puedes reformular la pregunta?" });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return responder(res, 429, { error: "El asistente está muy ocupado. Intenta en un momento." });
    if (err instanceof Anthropic.AuthenticationError) { console.error("Revisa ANTHROPIC_API_KEY."); return responder(res, 503, { error: "Asistente no configurado." }); }
    if (err instanceof Anthropic.APIError) { console.error("Error de la API:", err.status, err.message); return responder(res, 502, { error: "El asistente no está disponible ahora." }); }
    console.error(err);
    return responder(res, 500, { error: "Error inesperado." });
  }
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const origen = req.headers.origin;
  if (origen && (ORIGENES_PERMITIDOS.includes(origen) || ORIGENES_PERMITIDOS.includes("*"))) res.origenCors = origen;
  if (url.pathname === "/api/chat") {
    if (req.method === "OPTIONS") return responder(res, 204, "");
    // La app usa esto para saber si mostrar "IA conectada" o "Modo básico".
    if (req.method === "GET") return responder(res, 200, { ok: IA_CONFIGURADA });
    if (req.method === "POST") return chat(req, res);
    return responder(res, 405, { error: "Método no permitido." });
  }
  const archivo = ARCHIVOS[url.pathname];
  if (req.method !== "GET" || !archivo) return responder(res, 404, "No encontrado", "text/plain; charset=utf-8");
  try {
    responder(res, 200, await readFile(path.join(carpetaApp, archivo[0])), archivo[1]);
  } catch {
    responder(res, 500, "Error", "text/plain; charset=utf-8");
  }
});

servidor.listen(PUERTO, () => console.log(`Cuentas Claras en http://localhost:${PUERTO}  (modelo: ${MODELO})`));
