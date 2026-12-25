# Servidor de Finalegre

Sirve la app y, según lo que configures, enciende cada función:

| Función | Variables que necesita |
|---|---|
| App y asistente guiado | ninguna |
| Asistente con IA | `ANTHROPIC_API_KEY` |
| Cuentas y copia en la nube | `DATOS_DIR`, `CLAVE_DATOS`, `SMTP_HOST`, `SMTP_USUARIO`, `SMTP_CLAVE`, `CORREO_DE` |
| Suscripción (Wompi) | las de cuentas, más `APP_URL`, `WOMPI_LLAVE_PUBLICA`, `WOMPI_INTEGRIDAD`, `WOMPI_EVENTOS` |
| Recordatorio diario | `DATOS_DIR`, `APP_URL` |

Necesita Node.js 22.13 o superior. Al arrancar, la consola dice qué está activo y qué falta.

**Las claves se pegan directamente en las variables de entorno del hosting.** Nunca en el código, en el repositorio (es público) ni en un chat.

## Variables

| Variable | Qué es |
|---|---|
| `DATOS_DIR` | Carpeta de la base de datos (`finalegre.db`). Debe estar **fuera de la carpeta pública y de la carpeta que se reemplaza al publicar**; si no, cada publicación borraría las cuentas. |
| `CLAVE_DATOS` | Texto secreto de 32 caracteres o más. Cifra las copias. Créalo con `openssl rand -base64 48` y guárdalo en un gestor de contraseñas: **si se pierde o cambia, las copias sin PIN y las sesiones no se pueden recuperar.** |
| `SMTP_HOST`, `SMTP_PORT` (465), `SMTP_USUARIO`, `SMTP_CLAVE` | El correo desde el que salen los códigos. |
| `CORREO_DE` | Remitente, por ejemplo `Finalegre <hola@tu-dominio.com>`. |
| `APP_URL` | Dirección pública de la app, con https. |
| `WOMPI_LLAVE_PUBLICA` | Empieza por `pub_test_` (pruebas) o `pub_prod_` (cobros reales). |
| `WOMPI_INTEGRIDAD`, `WOMPI_EVENTOS` | Secretos de integridad y de eventos (Wompi → Desarrolladores). Del mismo ambiente que la llave. |
| `PRECIO_MES` (9900), `PRECIO_ANUAL` (79900) | Precio final en pesos, con impuestos. |
| `DIAS_PRUEBA` (7) | Días de prueba. |
| `IA_MES_PAGO` (40), `IA_MES_PRUEBA` (10) | Preguntas a la IA por persona al mes. |
| `IA_MES_TOTAL` (2000) | Tope de preguntas al mes entre todos. Protege la factura: súbelo a medida que crezcan los suscriptores. |
| `MODELO_IA` | Modelo de Claude. Define casi todo el costo por persona (ver abajo). |
| `PORT`, `ORIGEN_PERMITIDO` | Puerto y orígenes de otros dominios o de la app nativa. |

## Wompi

1. En Wompi → Desarrolladores, copia la llave pública y los secretos de **pruebas** a las variables.
2. En "URL de eventos" pon `https://tu-dominio.com/api/pagos/eventos`.
3. Haz un pago de prueba completo. Comprueba que en Ajustes → Tu plan aparezca la nueva fecha.
4. Cambia a las llaves de producción, y también la URL de eventos de producción.

Funciona por periodos prepagados (30 o 365 días): **no hay renovación automática**. Tres días antes del final se envía un correo. Un pago se activa solo después de consultarlo en Wompi, y el mismo pago nunca suma días dos veces.

## Costo de la IA

Estimado por pregunta, con unas 8.000 fichas de instrucciones, 2.500 de conversación y resumen, y 800 de respuesta. Falta medirlo con preguntas reales.

| `MODELO_IA` | USD por pregunta | 40 preguntas al mes |
|---|---|---|
| `claude-opus-5-5` | 0,03 a 0,07 | 1,2 a 2,8 |
| `claude-sonnet-5-6` | 0,015 a 0,035 | 0,6 a 1,4 |
| `claude-haiku-5-5` (por defecto) | alrededor de 0,002 | alrededor de 0,08 |

## Si el hosting duerme la app

Los recordatorios y avisos de vencimiento salen del propio servidor. Si el hosting no lo mantiene encendido, programa una tarea (cron) que abra `https://tu-dominio.com/api/config` cada 10 minutos.

## Respaldo

Copia `DATOS_DIR` con frecuencia. Con el servidor encendido, usa `sqlite3 finalegre.db ".backup respaldo.db"` en vez de copiar el archivo.

## Desarrollo

```bash
npm install
DATOS_DIR=/tmp/finalegre CLAVE_DATOS=$(openssl rand -base64 48) CORREO_PRUEBA=1 npm start
```

`CORREO_PRUEBA=1` escribe los códigos en la consola en vez de enviarlos. No funciona con `NODE_ENV=production`; no lo uses en el sitio público.
