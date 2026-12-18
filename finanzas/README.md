# Cuentas Claras

App sencilla para administrar el dinero personal en tiempo real, con el mismo estilo visual de Virtual Solutions.

## Qué hace

- **Saldo en vivo** dividido en tres bolsillos: Disponible, Ahorrado e Invertido.
- **Siete tipos de movimiento**, cada uno con su explicación:
  | Tipo | Qué pasa con el dinero |
  |---|---|
  | Recibir | Entra a Disponible (salario, pagos, regalos) |
  | Vender | Entra a Disponible |
  | Comprar | Sale de Disponible (gastos del día) |
  | Pagar | Sale de Disponible (arriendo, servicios, deudas) |
  | Guardar | Disponible → Ahorrado |
  | Invertir | Disponible → Invertido |
  | Liquidar | Ahorrado o Invertido → Disponible (la ganancia suma al total) |
- **Movimientos**: historial agrupado por día, filtros por tipo y mes, búsqueda, edición y borrado con opción de deshacer.
- **Análisis**: entradas y salidas por mes, en qué categorías se va el dinero, cuánto se ahorra e invierte.
- **Asistente con IA** (Claude) que responde con base en los datos del usuario. Si no hay servidor de IA, funciona un asistente básico sin conexión.
- **Seguridad y control**:
  - Los datos se guardan solo en el dispositivo (no hay base de datos en un servidor).
  - PIN de 6 dígitos: cifra todo con AES-256 (clave derivada con PBKDF2) y bloquea la app por inactividad. Tras 5 intentos fallidos hay esperas crecientes.
  - Botón para ocultar saldos, no permite mover más dinero del que hay, confirma antes de borrar.
  - Copia de seguridad (JSON), exportación a Excel (CSV) y restauración.
  - Se sincroniza al instante entre pestañas abiertas.

## Cómo usarla

### Solo la app (sin IA)
Sube la carpeta `finanzas/` a cualquier hosting (por ejemplo, Hostinger) y abre `https://tu-dominio.com/finanzas/`. El asistente funcionará en **modo básico**.

> El PIN necesita que la página se abra con **https** (o en `localhost`).

### Con el asistente de IA
El asistente usa la API de Claude a través de un pequeño servidor Node incluido en `servidor/`, para que la clave nunca llegue al navegador.

```bash
cd finanzas/servidor
npm install
ANTHROPIC_API_KEY=tu_clave npm start
# Abre http://localhost:3000
```

Variables opcionales:

| Variable | Para qué |
|---|---|
| `PORT` | Puerto (por defecto 3000) |
| `MODELO_IA` | Modelo de Claude (por defecto `claude-opus-5-5`) |
| `ORIGEN_PERMITIDO` | Si la app vive en otro dominio, su origen (ej. `https://misitio.com`); además cambia `iaUrl` en `config.js` a la URL completa del servidor |

Privacidad: si el usuario lo permite (Ajustes → "Compartir resumen con el asistente"), la IA recibe sus saldos, totales del mes y los últimos 20 movimientos **sin las notas**. Si lo desactiva, solo recibe la pregunta.

## Archivos

```
finanzas/
├── index.html      Pantallas de la app
├── app.css         Estilos (mismos colores y tipografías de la web)
├── app.js          Lógica: saldos, cifrado, gráficos, asistente
├── config.js       Dirección del servidor de IA
└── servidor/       Servidor Node para la IA (opcional)
```
