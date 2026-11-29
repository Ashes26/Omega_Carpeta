# 🃏 Carpeta YGO — Omega Proxy

Aplicación web diseñada para automatizar el inventario, los préstamos y la auditoría de la carpeta compartida del equipo **Omega Proxy**, reemplazando el control manual en hojas de cálculo y chats de WhatsApp.

* **URL de producción:** `https://omega-carpeta.vercel.app`
* **Optimizada para:** Uso móvil en torneos locales (instalable en la pantalla de inicio de Android y iOS).

---

## 🎯 ¿Qué problema resuelve?

1. **Control real de stock:** Evita prestar cartas que ya salieron de la carpeta; el stock disponible baja automáticamente al solicitar una carta y **solo vuelve a subir cuando un administrador confirma físicamente la devolución**.
2. **Propiedad clara:** Distingue entre cartas/bases **donadas al equipo** y cartas **prestadas a la carpeta por un miembro**, registrando siempre quién es el dueño.
3. **Préstamos completos o parciales de bases:** Permite pedir una base (core) entera o desmarcar las cartas que el jugador ya tiene, agrupándolas en un solo lote (`lote_id`).
4. **Trazabilidad total:** Todo movimiento aprobado, rechazado, devuelto o cambio de contraseña queda guardado en un historial auditable exportable a Excel (CSV).

---

## 👥 Roles y Permisos

La seguridad está controlada directamente en la base de datos mediante **Row Level Security (RLS)** en Supabase:

* **Jugador (`jugador`):**
  * Consultar el catálogo de cartas y bases disponibles.
  * Solicitar cartas sueltas o bases (completas o parciales) con foto opcional.
  * Registrar préstamos entre compañeros del equipo o con jugadores externos.
  * Consultar **Mis Préstamos** y avisar cuando devuelve una carta.
* **Administrador (`admin`):**
  * Todos los permisos de un jugador.
  * Cargar bases y cartas al inventario y ajustar stock.
  * Auditar salidas, confirmar devoluciones físicas y forzar cierres.
  * Consultar y filtrar el historial de auditoría y exportar reportes en CSV.
  * Restablecer contraseñas olvidadas de cualquier miembro del equipo.

---

## 🗺️ Guía de la App (Qué hace cada sección)

### 1. Acceso (`/login`)
* Permite a los miembros crear su cuenta (Nombre/Apodo, Correo y Contraseña) o iniciar sesión de inmediato.
* Los nuevos usuarios ingresan automáticamente con rol `jugador`.

### 2. Carpeta / Catálogo (`/`)
Pantalla principal para el día a día en el local. Cuenta con dos pestañas:
* **Cartas:** Buscador por nombre, rareza o base, con filtro de *"Solo disponibles"*. Muestra imagen, set code/rareza, stock (`disponible / total`), si pertenece a una base y quién es su dueño si es prestada a la carpeta. Al pulsar **Pedir**, se elige la cantidad, nota y foto de evidencia opcional.
* **Bases:** Lista los cores armados en la carpeta. Al pulsar **Elegir cartas**, abre un checklist para pedir la base completa o solo las copias faltantes, generando un lote único para facilitar la auditoría.

### 3. Mis Préstamos (`/mis-prestamos`)
* Muestra todas las cartas que el jugador tiene en su poder o que ha prestado a otros, con etiquetas de estado en tiempo real y un switch para ver el historial cerrado.
* **Devolución de la carpeta:** El botón *"Ya la devolví a la carpeta"* cambia el estado a `Devolución por confirmar` (no restaura el stock hasta que un admin verifique la carta física).
* **Devolución entre jugadores / externos:** El prestador (o el receptor cuando un externo le prestó) puede marcarlo directamente como `Devuelto`.

### 4. Préstamos Externos (`/prestamos/nuevo`)
Cubre los movimientos que ocurren fuera de la carpeta compartida:
* *Yo le presto a un compañero del equipo.*
* *Yo le presto a un jugador externo.*
* *Un externo me presta a mí.*
* Permite registrar cartas puntuales usando el buscador de **YGOProDeck + selector de rarezas**, o marcar la casilla de **Base completa** para registrar un core externo rápido con foto de evidencia.

### 5. Gestión de Inventario (`/admin/inventario`) — *Solo Admin*
* **Crear Bases:** Crea agrupaciones (ej. *Base Fiendsmith*) indicando si es donada o prestada por un jugador.
* **Agregar Cartas:** Integración directa con la API de **YGOProDeck** (autocompletado con imagen) y **Selector de Rarezas / Set Code** con las impresiones oficiales de cada carta (con filtro rápido para cartas con muchas reimpresiones y opción manual para sets en español o recién salidos).
* **Ajuste rápido de stock:** Botones `+` y `-` en la lista del inventario. El sistema impide bajar el stock total por debajo de las copias que están actualmente prestadas.

### 6. Panel de Auditoría (`/admin/auditoria`) — *Solo Admin*
Organizado en 4 pestañas operativas:
* **Por verificar:** Salidas recién registradas por los jugadores. Si pertenecen a una base (`lote_id`), permite aprobar todo el lote en un clic o rechazarlo (devolviendo el stock automáticamente).
* **Devoluciones:** Cartas que los jugadores marcaron como entregadas.
  * *Confirmar en carpeta:* Cierra el préstamo y el trigger SQL suma automáticamente las copias al stock disponible.
  * *No recibida:* Devuelve el préstamo a estado `Activo` si la carta no estaba o la rareza no coincidía.
* **Activos:** Vista de quién tiene qué en este momento, con botón para forzar devolución si un jugador olvidó marcarla en su teléfono.
* **Historial Logs:** Registro histórico de cada acción administrativa con filtros combinables por **carta/base**, **jugador**, **admin que auditó** y **rango de fechas**.
* **Exportar CSV:** Botón inteligente que descarga en formato compatible con Excel (UTF-8 con tildes y `ñ`) los préstamos activos o exactamente los logs filtrados en pantalla.

### 7. Usuarios del Equipo (`/admin/usuarios`) — *Solo Admin*
* Lista con buscador de todos los miembros registrados.
* Permite cambiar la contraseña de cualquier jugador que la haya olvidado usando un generador rápido y botón de copiado para enviarla por WhatsApp, sin necesidad de entrar a Supabase. Cada cambio queda registrado en los logs de auditoría.

---

## 🔄 Ciclo de vida de un préstamo (Carpeta)

1. **`activo_sin_auditar`:** El jugador pide la carta → El stock disponible **baja inmediatamente**.
2. **`activo_auditado`:** Un admin verifica que la salida coincide con la foto/carpeta. *(Si la rechaza, pasa a `rechazado` y el stock se restaura).*
3. **`devolucion_pendiente`:** El jugador avisa desde su celular que ya regresó la carta → El stock **aún no sube**.
4. **`devuelto`:** Un admin confirma físicamente la carta y su rareza en la carpeta → El stock disponible **sube automáticamente**.

---

## 🛠️ Stack Tecnológico e Infraestructura

* **Frontend & Backend (API Routes):** Next.js (App Router), React, TypeScript y Tailwind CSS.
* **Base de Datos, Auth y Storage:** Supabase (PostgreSQL con triggers automáticos de stock, RLS y bucket `evidencias` para fotos).
* **Datos de Cartas:** YGOProDeck API v7.
* **Hosting y CI/CD:** Vercel (región `iad1`, despliegue automático al hacer push a `main`).
* **Anti-pausa de base de datos:** Ruta dinámica `GET /api/health` monitoreada desde `cron-job.org` (Lunes y Jueves a las `0:00`, crontab `0 0 * * 1,4`) para evitar la pausa automática de 7 días del plan gratuito de Supabase.

---

## 📂 Estructura del Proyecto

```text
omega-carpeta/
├── app/
│   ├── admin/
│   │   ├── auditoria/page.tsx   # Panel de auditoría, logs y CSV
│   │   ├── inventario/page.tsx  # Gestión de bases, cartas y stock
│   │   └── usuarios/page.tsx    # Restablecimiento de contraseñas
│   ├── api/
│   │   ├── admin/reset-password/route.ts  # Endpoint seguro (usa Secret Key)
│   │   └── health/route.ts                # Ping anti-pausa de Supabase
│   ├── login/page.tsx           # Inicio de sesión y registro
│   ├── mis-prestamos/page.tsx   # Vista personal de préstamos
│   ├── prestamos/nuevo/page.tsx # Préstamos entre jugadores y externos
│   ├── icon.png / apple-icon.png
│   ├── layout.tsx
│   ├── manifest.ts              # Configuración PWA para móvil
│   └── page.tsx                 # Catálogo de la carpeta (Cartas y Bases)
├── components/
│   ├── Navbar.tsx               # Navegación adaptada según rol
│   ├── RarezaSelector.tsx       # Selector de set codes y rarezas oficiales
│   └── YgoCardSearch.tsx        # Buscador con debounce hacia YGOProDeck
├── context/
│   └── AuthContext.tsx          # Estado global de sesión y rol admin
├── lib/
│   ├── supabase.ts              # Cliente público de Supabase
│   └── uploadEvidencia.ts       # Subida de fotos al bucket evidencias
└── types/
    └── database.ts              # Tipos TypeScript del esquema y API
```

---

## ⚙️ Variables de Entorno y Desarrollo Local

Crea un archivo `.env.local` en la raíz del proyecto (este archivo **nunca** se sube a GitHub):

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_tu_llave_publica
SUPABASE_SECRET_KEY=sb_secret_tu_llave_privada_solo_servidor
```

Comandos principales:

```bash
# Instalar dependencias
npm install

# Ejecutar en local (http://localhost:3000)
npm run dev

# Verificar compilación antes de subir a producción
npm run build
```

---

## 📱 Cómo instalarla en el celular (Para el equipo)

* **Android (Chrome):** Abrir `https://omega-carpeta.vercel.app` → menú de 3 puntos (`⋮`) → **Agregar a la pantalla principal**.
* **iPhone (Safari):** Abrir `https://omega-carpeta.vercel.app` → botón **Compartir** → **Agregar a inicio**.