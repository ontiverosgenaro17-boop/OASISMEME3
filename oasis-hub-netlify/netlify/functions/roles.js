/**
 * GET    /api/roles            → Listar roles con sus permisos
 * POST   /api/roles            → Crear rol
 * PUT    /api/roles?id=...     → Editar rol
 * DELETE /api/roles?id=...     → Eliminar rol
 *
 * GET    /api/roles?permisos=1 → Listar permisos disponibles
 * POST   /api/roles/permisos   → Asignar/quitar permiso a rol
 */

const { getDb, cors, corsError, handleOptions } = require('./_db');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return handleOptions();

  const sql = getDb();
  const id  = event.queryStringParameters?.id;
  const qs  = event.queryStringParameters || {};

  try {
    // ─── Listar solo permisos disponibles ────────────────
    if (event.httpMethod === 'GET' && qs.permisos === '1') {
      const rows = await sql`SELECT * FROM permisos ORDER BY modulo, accion`;
      return cors(rows);
    }

    // ─── GET roles ───────────────────────────────────────
    if (event.httpMethod === 'GET') {
      const roles = await sql`
        SELECT
          r.*,
          json_agg(
            json_build_object('id', p.id, 'codigo', p.codigo, 'modulo', p.modulo)
          ) FILTER (WHERE p.id IS NOT NULL) AS permisos
        FROM roles r
        LEFT JOIN roles_permisos rp ON rp.rol_id = r.id
        LEFT JOIN permisos p ON p.id = rp.permiso_id
        WHERE r.activo = TRUE
        GROUP BY r.id
        ORDER BY r.nivel DESC
      `;
      return cors(roles);
    }

    // ─── POST rol nuevo ──────────────────────────────────
    if (event.httpMethod === 'POST') {
      const body = JSON.parse(event.body || '{}');

      // Asignar permiso a rol: { rol_id, permiso_id, accion: 'grant'|'revoke' }
      if (body.accion === 'grant' || body.accion === 'revoke') {
        const { rol_id, permiso_id, accion } = body;
        if (accion === 'grant') {
          await sql`
            INSERT INTO roles_permisos (rol_id, permiso_id)
            VALUES (${rol_id}, ${permiso_id})
            ON CONFLICT DO NOTHING
          `;
        } else {
          await sql`
            DELETE FROM roles_permisos
            WHERE rol_id = ${rol_id} AND permiso_id = ${permiso_id}
          `;
        }
        return cors({ ok: true });
      }

      // Crear rol
      const { nombre, descripcion, nivel = 1 } = body;
      if (!nombre) return corsError('nombre es requerido');
      const [rol] = await sql`
        INSERT INTO roles (nombre, descripcion, nivel)
        VALUES (${nombre}, ${descripcion}, ${nivel})
        RETURNING *
      `;
      return cors(rol, 201);
    }

    // ─── PUT ─────────────────────────────────────────────
    if (event.httpMethod === 'PUT') {
      if (!id) return corsError('Se requiere ?id=');
      const { nombre, descripcion, nivel, activo } = JSON.parse(event.body || '{}');
      const [updated] = await sql`
        UPDATE roles SET
          nombre      = COALESCE(${nombre}, nombre),
          descripcion = COALESCE(${descripcion}, descripcion),
          nivel       = COALESCE(${nivel}, nivel),
          activo      = COALESCE(${activo}, activo)
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return corsError('Rol no encontrado', 404);
      return cors(updated);
    }

    // ─── DELETE ──────────────────────────────────────────
    if (event.httpMethod === 'DELETE') {
      if (!id) return corsError('Se requiere ?id=');
      await sql`UPDATE roles SET activo = FALSE WHERE id = ${id}`;
      return cors({ ok: true });
    }

    return corsError('Método no permitido', 405);
  } catch (err) {
    console.error('roles error:', err);
    return corsError(err.message, 500);
  }
};
