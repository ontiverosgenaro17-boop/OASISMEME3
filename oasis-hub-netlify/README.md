# OASIS HUB — Setup Guide

Stack: **HTML estático** + **Netlify Functions** + **Neon (PostgreSQL)**

---

## 🗂 Estructura del proyecto

```
oasis-hub/
├── public/
│   └── index.html          ← Tu dashboard
├── netlify/
│   └── functions/
│       ├── _db.js          ← Cliente Neon compartido
│       ├── auth.js         ← POST /api/auth (login)
│       ├── usuarios.js     ← CRUD usuarios
│       ├── roles.js        ← CRUD roles + permisos
│       ├── branches.js     ← CRUD branches (negocios)
│       ├── operations.js   ← CRUD operaciones
│       └── finanzas.js     ← CRUD movimientos financieros
├── db/
│   ├── schema.sql          ← Schema completo PostgreSQL
│   └── migrate.js          ← Script de migración
├── netlify.toml            ← Config Netlify
├── package.json
├── .env.example
└── .gitignore
```

---

## 🚀 Pasos de configuración

### 1. Crear la base de datos en Neon

1. Ve a [console.neon.tech](https://console.neon.tech) y crea una cuenta
2. Crea un proyecto nuevo → llámalo `oasis-hub`
3. Copia la **Connection String** (formato `postgresql://...`)

### 2. Crear cuenta en Netlify y conectar repositorio

1. Sube este proyecto a **GitHub** (o GitLab)
2. Ve a [app.netlify.com](https://app.netlify.com) → "Import from Git"
3. Selecciona tu repositorio
4. En **Build settings**:
   - Build command: *(dejar vacío)*
   - Publish directory: `public`
5. Haz click en **Deploy site**

### 3. Configurar variables de entorno en Netlify

En tu sitio de Netlify → **Site settings → Environment variables**:

| Variable       | Valor                                      |
|----------------|--------------------------------------------|
| `DATABASE_URL` | La connection string de Neon               |
| `JWT_SECRET`   | Un string aleatorio largo y seguro        |

### 4. Correr la migración (crear tablas)

```bash
# En tu máquina local:
npm install
cp .env.example .env
# Edita .env con tu DATABASE_URL real

npm run db:migrate
```

Esto creará automáticamente:
- `roles` — con 6 roles preconfigurados
- `permisos` — con 22 permisos granulares
- `roles_permisos` — pivot tabla
- `branches` — con los 5 negocios de OASIS
- `usuarios` — con soporte multi-branch
- `usuarios_branches` — acceso por negocio
- `usuarios_permisos_extra` — overrides por usuario
- `operations` — tareas / campañas / proyectos
- `operations_log` — historial de cambios
- `movimientos_financieros` — ingresos y egresos
- + 2 vistas SQL y 5 triggers de `updated_at`

### 5. Probar las APIs

```bash
# Instalar Netlify CLI
npm install -g netlify-cli

# Desarrollo local
netlify dev

# Endpoints disponibles en http://localhost:8888:
POST   /api/auth               → Login
GET    /api/usuarios           → Listar usuarios
POST   /api/usuarios           → Crear usuario
GET    /api/roles              → Listar roles
GET    /api/branches           → Listar negocios
GET    /api/operations         → Listar operaciones
POST   /api/operations         → Crear operación
GET    /api/finanzas           → Listar movimientos
GET    /api/finanzas?resumen=1 → Resumen por branch/mes
POST   /api/finanzas           → Registrar movimiento
```

---

## 🗃 Tablas y relaciones

```
roles ─────────────── roles_permisos ──── permisos
  │
  └── usuarios ─────── usuarios_branches ── branches
        │                                       │
        └── operations ────────────────────────┘
              │
        operations_log

branches ── movimientos_financieros
```

---

## 🔗 Integrar con el dashboard HTML

Para conectar tu `index.html` con las APIs, agrega esto al JS existente:

```javascript
// Ejemplo: Cargar branches desde la API
const API = '/.netlify/functions'; // o '/api' si usas el redirect

async function loadBranches() {
  const res = await fetch(`${API}/branches`);
  const branches = await res.json();
  // Usa los datos para actualizar el UI...
}

// Ejemplo: Registrar movimiento financiero
async function registrarMovimiento(data) {
  const res = await fetch(`${API}/finanzas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  return res.json();
}
```

---

## 🔒 Seguridad (producción)

- Agrega verificación JWT en cada función serverless
- Usa `bcryptjs` ya incluido para hashear contraseñas
- Activa **Neon IP Allow List** para tu IP de Netlify
- Rota el `JWT_SECRET` regularmente
