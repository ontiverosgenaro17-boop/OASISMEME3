/**
 * GET    /api/branches            → Listar negocios / sucursales
 * POST   /api/branches            → Crear branch
 * PUT    /api/branches?id=...     → Editar branch
 * DELETE /api/branches?id=...     → Desactivar branch
 */

const { getDb, cors, corsError, handleOptions } = require('./_db');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return handleOptions();

  const sql = getDb();
  const id  = event.queryStringParameters?.id;

  try {
    // ─── GET ─────────────────────────────────────────────
    if (event.httpMethod === 'GET') {
      const rows = await sql`
        SELECT
          b.*,
          COUNT(DISTINCT u.id)  AS num_usuarios,
          COUNT(DISTINCT o.id)  AS num_operations_activas,
          COALESCE(SUM(m.monto) FILTER (WHERE m.tipo = 'ingreso' AND m.cancelado = FALSE
            AND DATE_TRUNC('month', m.fecha) = DATE_TRUNC('month', CURRENT_DATE)), 0)
          AS ingresos_mes_actual
        FROM branches b
        LEFT JOIN usuarios u ON u.branch_id = b.id AND u.status = 'activo'
        LEFT JOIN operations o ON o.branch_id = b.id AND o.status NOT IN ('completado','cancelado')
        LEFT JOIN movimientos_financieros m ON m.branch_id = b.id
        WHERE b.activo = TRUE
        GROUP BY b.id
        ORDER BY b.negocio
      `;
      return cors(rows);
    }

    // ─── POST ────────────────────────────────────────────
    if (event.httpMethod === 'POST') {
      const { negocio, nombre, slug, descripcion, color_hex,
              direccion, ciudad, estado, telefono, email, meta_mensual } =
        JSON.parse(event.body || '{}');

      if (!negocio || !nombre || !slug) {
        return corsError('negocio, nombre y slug son requeridos');
      }

      const [branch] = await sql`
        INSERT INTO branches
          (negocio, nombre, slug, descripcion, color_hex, direccion,
           ciudad, estado, telefono, email, meta_mensual)
        VALUES
          (${negocio}::negocio_type, ${nombre}, ${slug}, ${descripcion},
           ${color_hex}, ${direccion}, ${ciudad}, ${estado},
           ${telefono}, ${email}, ${meta_mensual})
        RETURNING *
      `;
      return cors(branch, 201);
    }

    // ─── PUT ─────────────────────────────────────────────
    if (event.httpMethod === 'PUT') {
      if (!id) return corsError('Se requiere ?id=');
      const { nombre, descripcion, color_hex, direccion, ciudad,
              telefono, email, meta_mensual, activo } =
        JSON.parse(event.body || '{}');

      const [updated] = await sql`
        UPDATE branches SET
          nombre       = COALESCE(${nombre}, nombre),
          descripcion  = COALESCE(${descripcion}, descripcion),
          color_hex    = COALESCE(${color_hex}, color_hex),
          direccion    = COALESCE(${direccion}, direccion),
          ciudad       = COALESCE(${ciudad}, ciudad),
          telefono     = COALESCE(${telefono}, telefono),
          email        = COALESCE(${email}, email),
          meta_mensual = COALESCE(${meta_mensual}, meta_mensual),
          activo       = COALESCE(${activo}, activo)
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return corsError('Branch no encontrado', 404);
      return cors(updated);
    }

    // ─── DELETE ──────────────────────────────────────────
    if (event.httpMethod === 'DELETE') {
      if (!id) return corsError('Se requiere ?id=');
      await sql`UPDATE branches SET activo = FALSE WHERE id = ${id}`;
      return cors({ ok: true });
    }

    return corsError('Método no permitido', 405);
  } catch (err) {
    console.error('branches error:', err);
    return corsError(err.message, 500);
  }
};
