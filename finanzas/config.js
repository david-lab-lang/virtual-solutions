/*
 * Configuración de Cuentas Claras.
 *
 * iaUrl: dirección del servidor del asistente con IA (ver servidor/README.md).
 *   - "/api/chat" si la app se sirve desde el mismo servidor Node incluido.
 *   - Una URL completa (https://tu-servidor.com/api/chat) si el servidor está en otro lugar.
 *   - "" para usar solo el asistente básico que funciona sin conexión.
 *
 * contactoReportes: número de WhatsApp (con indicativo, sin +) que recibe los
 *   reportes de respuestas de la IA ("Reportar respuesta" en el asistente).
 */
window.CUENTAS_CLARAS = {
  iaUrl: "/api/chat",
  contactoReportes: "573016631593"
};
