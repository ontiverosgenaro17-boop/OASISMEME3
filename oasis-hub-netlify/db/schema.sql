-- ================================================================
-- OASIS HUB — Schema PostgreSQL (Neon)
-- Tablas: roles, permisos, usuarios, branches, operations,
--         movimientos financieros
-- ================================================================

-- ─── EXTENSIONES ─────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── ENUM TYPES ──────────────────────────────────────────────────
CREATE TYPE negocio_type AS ENUM (
  'oasis_fit',
  'fisioterapia',
  'club_natacion',
  'oasis_estudio',
  'corporativo'
);

CREATE TYPE operation_status AS ENUM (
  'pendiente',
  'en_proceso',
  'completado',
  'cancelado',
  'pausado'
);

CREATE TYPE operation_type AS ENUM (
  'marketing',
  'contenido',
  'ads',
  'evento',
  'administrativo',
  'financiero'
);

CREATE TYPE movimiento_tipo AS ENUM (
  'ingreso',
  'egreso',
  'transferencia'
);

CREATE TYPE movimiento_categoria AS ENUM (
  'membresia',
  'consulta',
  'clase',
  'publicidad',
  'equipo',
  'nomina',
  'servicios',
  'eventos',
  'otros'
);

CREATE TYPE user_status AS ENUM (
  'activo',
  'inactivo',
  'suspendido',
  'pendiente'
);

-- ================================================================
-- 1. ROLES
-- ================================================================
CREATE TABLE roles (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre      VARCHAR(80) NOT NULL UNIQUE,
  descripcion TEXT,
  nivel       SMALLINT NOT NULL DEFAULT 1 CHECK (nivel BETWEEN 1 AND 10),
  -- nivel 10 = super admin, 1 = solo lectura
  activo      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Roles base del ecosistema OASIS
INSERT INTO roles (nombre, descripcion, nivel) VALUES
  ('super_admin',       'Control total del ecosistema',                10),
  ('director',          'Director de área (marketing, ops, finanzas)',   8),
  ('coordinador',       'Coordinador de negocio o área',                6),
  ('ejecutivo',         'Ejecutivo operativo',                          4),
  ('analista',          'Solo lectura y reportes',                      2),
  ('cliente',           'Portal de clientes (acceso externo)',           1);

-- ================================================================
-- 2. PERMISOS
-- ================================================================
CREATE TABLE permisos (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  codigo      VARCHAR(120) NOT NULL UNIQUE,
  -- ej: "finanzas:movimientos:create"
  modulo      VARCHAR(60) NOT NULL,
  accion      VARCHAR(60) NOT NULL,
  descripcion TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tabla pivot roles ↔ permisos
CREATE TABLE roles_permisos (
  rol_id     UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permiso_id UUID NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (rol_id, permiso_id)
);

-- Permisos base por módulo
INSERT INTO permisos (codigo, modulo, accion, descripcion) VALUES
  -- Dashboard
  ('dashboard:view',               'dashboard',    'view',    'Ver el dashboard central'),
  -- Usuarios
  ('usuarios:view',                'usuarios',     'view',    'Ver listado de usuarios'),
  ('usuarios:create',              'usuarios',     'create',  'Crear usuarios'),
  ('usuarios:edit',                'usuarios',     'edit',    'Editar usuarios'),
  ('usuarios:delete',              'usuarios',     'delete',  'Eliminar usuarios'),
  -- Branches
  ('branches:view',                'branches',     'view',    'Ver sucursales / negocios'),
  ('branches:manage',              'branches',     'manage',  'Administrar sucursales'),
  -- Operaciones
  ('operations:view',              'operations',   'view',    'Ver operaciones'),
  ('operations:create',            'operations',   'create',  'Crear operaciones'),
  ('operations:edit',              'operations',   'edit',    'Editar operaciones'),
  ('operations:delete',            'operations',   'delete',  'Eliminar operaciones'),
  -- Finanzas
  ('finanzas:view',                'finanzas',     'view',    'Ver movimientos financieros'),
  ('finanzas:create',              'finanzas',     'create',  'Registrar movimientos'),
  ('finanzas:edit',                'finanzas',     'edit',    'Editar movimientos'),
  ('finanzas:delete',              'finanzas',     'delete',  'Eliminar movimientos'),
  ('finanzas:reportes',            'finanzas',     'report',  'Ver reportes financieros'),
  -- Marketing
  ('marketing:contenido:view',     'marketing',    'view',    'Ver plan de contenido'),
  ('marketing:contenido:manage',   'marketing',    'manage',  'Gestionar contenido y pilares'),
  ('marketing:ads:view',           'marketing',    'view',    'Ver campañas de ads'),
  ('marketing:ads:manage',         'marketing',    'manage',  'Gestionar campañas de ads'),
  -- Roles
  ('roles:view',                   'roles',        'view',    'Ver roles'),
  ('roles:manage',                 'roles',        'manage',  'Administrar roles y permisos');

-- Asignar TODOS los permisos al super_admin
INSERT INTO roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM roles r, permisos p
WHERE r.nombre = 'super_admin';

-- ================================================================
-- 3. BRANCHES (Negocios / Sucursales)
-- ================================================================
CREATE TABLE branches (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  negocio        negocio_type NOT NULL,
  nombre         VARCHAR(120) NOT NULL,
  slug           VARCHAR(80) NOT NULL UNIQUE,
  descripcion    TEXT,
  color_hex      VARCHAR(7),           -- ej: "#e8a020"
  logo_url       TEXT,
  direccion      TEXT,
  ciudad         VARCHAR(80),
  estado         VARCHAR(80),
  pais           VARCHAR(60) DEFAULT 'México',
  telefono       VARCHAR(30),
  email          VARCHAR(120),
  activo         BOOLEAN NOT NULL DEFAULT TRUE,
  meta_mensual   NUMERIC(12,2),        -- meta de ingresos mensuales
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO branches (negocio, nombre, slug, descripcion, color_hex, ciudad, estado) VALUES
  ('oasis_fit',      'Oasis Fit',          'oasis-fit',      'Planes de alimentación y fitness', '#e8a020', 'Villahermosa', 'Tabasco'),
  ('fisioterapia',   'Fisioterapia Kineva','fisioterapia',   'Centro de fisioterapia y rehabilitación', '#3b82f6', 'Villahermosa', 'Tabasco'),
  ('club_natacion',  'Club Natación',      'club-natacion',  'Club deportivo de natación', '#10b981', 'Villahermosa', 'Tabasco'),
  ('oasis_estudio',  'Oasis Estudio',      'oasis-estudio',  'Yoga, salsa, zumba y más', '#a855f7', 'Villahermosa', 'Tabasco'),
  ('corporativo',    'Corporativo OASIS',  'corporativo',    'Dirección general del ecosistema', '#2563eb', 'Villahermosa', 'Tabasco');

-- ================================================================
-- 4. USUARIOS
-- ================================================================
CREATE TABLE usuarios (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nombre         VARCHAR(120) NOT NULL,
  apellidos      VARCHAR(120),
  email          VARCHAR(200) NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  telefono       VARCHAR(30),
  avatar_url     TEXT,
  rol_id         UUID NOT NULL REFERENCES roles(id),
  branch_id      UUID REFERENCES branches(id),  -- NULL = acceso a todo
  status         user_status NOT NULL DEFAULT 'pendiente',
  ultimo_login   TIMESTAMPTZ,
  token_reset    TEXT,
  token_exp      TIMESTAMPTZ,
  meta           JSONB DEFAULT '{}',            -- datos extras
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para usuarios
CREATE INDEX idx_usuarios_email ON usuarios(email);
CREATE INDEX idx_usuarios_rol ON usuarios(rol_id);
CREATE INDEX idx_usuarios_branch ON usuarios(branch_id);
CREATE INDEX idx_usuarios_status ON usuarios(status);

-- Tabla pivot: usuario puede tener acceso a múltiples branches
CREATE TABLE usuarios_branches (
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  branch_id  UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  acceso_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (usuario_id, branch_id)
);

-- Permisos adicionales por usuario (override al rol)
CREATE TABLE usuarios_permisos_extra (
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  permiso_id UUID NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
  tipo       VARCHAR(10) NOT NULL DEFAULT 'grant' CHECK (tipo IN ('grant','deny')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (usuario_id, permiso_id)
);

-- ================================================================
-- 5. OPERATIONS (Tareas / Proyectos / Campañas)
-- ================================================================
CREATE TABLE operations (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id     UUID NOT NULL REFERENCES branches(id),
  titulo        VARCHAR(200) NOT NULL,
  descripcion   TEXT,
  tipo          operation_type NOT NULL DEFAULT 'marketing',
  status        operation_status NOT NULL DEFAULT 'pendiente',
  prioridad     SMALLINT NOT NULL DEFAULT 3 CHECK (prioridad BETWEEN 1 AND 5),
  -- 1=baja, 3=media, 5=urgente
  responsable_id UUID REFERENCES usuarios(id),
  asignados     UUID[] DEFAULT '{}',          -- IDs adicionales
  fecha_inicio  DATE,
  fecha_limite  DATE,
  fecha_completado TIMESTAMPTZ,
  progreso      SMALLINT NOT NULL DEFAULT 0 CHECK (progreso BETWEEN 0 AND 100),
  presupuesto   NUMERIC(12,2),
  gasto_real    NUMERIC(12,2) DEFAULT 0,
  tags          TEXT[] DEFAULT '{}',
  meta          JSONB DEFAULT '{}',           -- datos extra flexibles
  -- Para operaciones de contenido:
  pilar         VARCHAR(60),                  -- contenido, ads, eventos...
  semana_iso    CHAR(8),                      -- ej: "2025-W03"
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para operations
CREATE INDEX idx_operations_branch ON operations(branch_id);
CREATE INDEX idx_operations_status ON operations(status);
CREATE INDEX idx_operations_tipo ON operations(tipo);
CREATE INDEX idx_operations_responsable ON operations(responsable_id);
CREATE INDEX idx_operations_fecha_limite ON operations(fecha_limite);
CREATE INDEX idx_operations_semana ON operations(semana_iso);

-- Comentarios / log de operaciones
CREATE TABLE operations_log (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  operation_id UUID NOT NULL REFERENCES operations(id) ON DELETE CASCADE,
  usuario_id   UUID REFERENCES usuarios(id),
  accion       VARCHAR(80) NOT NULL,   -- 'status_change', 'comment', 'edit'
  detalle      TEXT,
  data_antes   JSONB,
  data_despues JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_oplog_operation ON operations_log(operation_id);

-- ================================================================
-- 6. MOVIMIENTOS FINANCIEROS
-- ================================================================
CREATE TABLE movimientos_financieros (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id       UUID NOT NULL REFERENCES branches(id),
  tipo            movimiento_tipo NOT NULL,
  categoria       movimiento_categoria NOT NULL DEFAULT 'otros',
  concepto        VARCHAR(200) NOT NULL,
  descripcion     TEXT,
  monto           NUMERIC(12,2) NOT NULL CHECK (monto > 0),
  moneda          CHAR(3) NOT NULL DEFAULT 'MXN',
  fecha           DATE NOT NULL DEFAULT CURRENT_DATE,
  fecha_aplicacion DATE,               -- cuándo se aplica (puede diferir)
  -- Referencias
  registrado_por  UUID REFERENCES usuarios(id),
  aprobado_por    UUID REFERENCES usuarios(id),
  operation_id    UUID REFERENCES operations(id),
  -- Comprobante
  comprobante_url TEXT,
  folio_fiscal    VARCHAR(80),         -- UUID SAT / RFC
  -- Estado
  aprobado        BOOLEAN NOT NULL DEFAULT FALSE,
  cancelado       BOOLEAN NOT NULL DEFAULT FALSE,
  cancelado_at    TIMESTAMPTZ,
  motivo_cancelacion TEXT,
  -- Cuenta bancaria destino/origen
  cuenta          VARCHAR(120),
  banco           VARCHAR(80),
  -- Metadata
  tags            TEXT[] DEFAULT '{}',
  meta            JSONB DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para movimientos
CREATE INDEX idx_mov_branch ON movimientos_financieros(branch_id);
CREATE INDEX idx_mov_tipo ON movimientos_financieros(tipo);
CREATE INDEX idx_mov_categoria ON movimientos_financieros(categoria);
CREATE INDEX idx_mov_fecha ON movimientos_financieros(fecha);
CREATE INDEX idx_mov_aprobado ON movimientos_financieros(aprobado);
CREATE INDEX idx_mov_registrado ON movimientos_financieros(registrado_por);

-- ================================================================
-- 7. VISTAS ÚTILES
-- ================================================================

-- Vista: Resumen financiero por branch y mes
CREATE VIEW v_resumen_financiero AS
SELECT
  b.nombre                           AS branch,
  b.negocio,
  DATE_TRUNC('month', m.fecha)::DATE AS mes,
  SUM(CASE WHEN m.tipo = 'ingreso'  THEN m.monto ELSE 0 END) AS total_ingresos,
  SUM(CASE WHEN m.tipo = 'egreso'   THEN m.monto ELSE 0 END) AS total_egresos,
  SUM(CASE WHEN m.tipo = 'ingreso'  THEN m.monto ELSE 0 END) -
  SUM(CASE WHEN m.tipo = 'egreso'   THEN m.monto ELSE 0 END) AS utilidad_bruta,
  COUNT(*)                                                    AS num_movimientos
FROM movimientos_financieros m
JOIN branches b ON b.id = m.branch_id
WHERE m.cancelado = FALSE
GROUP BY b.id, b.nombre, b.negocio, DATE_TRUNC('month', m.fecha)::DATE
ORDER BY mes DESC, b.nombre;

-- Vista: Operaciones activas con responsable
CREATE VIEW v_operations_activas AS
SELECT
  o.id,
  o.titulo,
  o.tipo,
  o.status,
  o.prioridad,
  o.progreso,
  o.fecha_limite,
  b.nombre   AS branch,
  b.negocio,
  u.nombre   AS responsable,
  u.email    AS responsable_email
FROM operations o
JOIN branches b ON b.id = o.branch_id
LEFT JOIN usuarios u ON u.id = o.responsable_id
WHERE o.status NOT IN ('completado','cancelado')
ORDER BY o.prioridad DESC, o.fecha_limite ASC NULLS LAST;

-- ================================================================
-- 8. TRIGGERS — updated_at automático
-- ================================================================
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER tg_roles_updated_at
  BEFORE UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER tg_branches_updated_at
  BEFORE UPDATE ON branches
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER tg_usuarios_updated_at
  BEFORE UPDATE ON usuarios
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER tg_operations_updated_at
  BEFORE UPDATE ON operations
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER tg_movimientos_updated_at
  BEFORE UPDATE ON movimientos_financieros
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
