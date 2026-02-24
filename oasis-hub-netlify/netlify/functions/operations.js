/**
 * GET    /api/operations              → Listar operaciones (filtros por branch, status, tipo)
 * POST   /api/operations              → Crear operación
 * PUT    /api/operations?id=...       → Editar operación
 * DELETE /api/operations?id=...       → Cancelar operación
 *
 * GET    /api/operations?log=<op_id>  → Ver log de operación
 * POST   /api/operations?log=1        → Agregar entrada de log
 */

const { getDb, cors, corsError, handleOptions } = require('./_db');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return handleOptions();

  const sql = getDb();
  const qs  = event.queryStringParameters || {};
  const id  = qs.id;

  try {
    // ─── GET log de operación ─────────────────────────────
    if (event.httpMethod === 'GET' && qs.log) {
      const rows = await sql`
        SELECT l.*, u.nombre AS autor
        FROM operations_log l
        LEFT JOIN usuarios u ON u.id = l.usuario_id
        WHERE l.operation_id = ${qs.log}
        ORDER BY l.created_at ASC
      `;
      return cors(rows);
    }

    // ─── GET operaciones ──────────────────────────────────
    if (event.httpMethod === 'GET') {
      const { branch_id, status, tipo, responsable_id, semana_iso } = qs;
      const rows = await sql`
        SELECT
          o.*,
          b.nombre   AS branch,
          b.negocio,
          b.color_hex,
          u.nombre   AS responsable,
          u.avatar_url AS responsable_avatar
        FROM operations o
        JOIN branches b ON b.id = o.branch_id
        LEFT JOIN usuarios u ON u.id = o.responsable_id
        WHERE TRUE
          AND (${branch_id}::uuid IS NULL OR o.branch_id = ${branch_id}::uuid)
          AND (${status}   IS NULL OR o.status       = ${status}::operation_status)
          AND (${tipo}     IS NULL OR o.tipo         = ${tipo}::operation_type)
          AND (${responsable_id}::uuid IS NULL OR o.responsable_id = ${responsable_id}::uuid)
          AND (${semana_iso} IS NULL OR o.semana_iso = ${semana_iso})
        ORDER BY o.prioridad DESC, o.fecha_limite ASC NULLS LAST
        LIMIT 200
      `;
      return cors(rows);
    }

    // ─── POST log entry ───────────────────────────────────
    if (event.httpMethod === 'POST' && qs.log === '1') {
      const { operation_id, usuario_id, accion, detalle, data_antes, data_despues } =
        JSON.parse(event.body || '{}');
      const [entry] = await sql`
        INSERT INTO operations_log
          (operation_id, usuario_id, accion, detalle, data_antes, data_despues)
        VALUES
          (${operation_id}, ${usuario_id}, ${accion}, ${detalle},
           ${JSON.stringify(data_antes)}, ${JSON.stringify(data_despues)})
        RETURNING *
      `;
      return cors(entry, 201);
    }

    // ─── POST operación ───────────────────────────────────
    if (event.httpMethod === 'POST') {
      const {
        branch_id, titulo, descripcion, tipo = 'marketing',
        status = 'pendiente', prioridad = 3,
        responsable_id, fecha_inicio, fecha_limite,
        presupuesto, tags, pilar, semana_iso, meta,
      } = JSON.parse(event.body || '{}');

      if (!branch_id || !titulo) return corsError('branch_id y titulo son requeridos');

      const [op] = await sql`
        INSERT INTO operations
          (branch_id, titulo, descripcion, tipo, status, prioridad,
           responsable_id, fecha_inicio, fecha_limite, presupuesto,
           tags, pilar, semana_iso, meta)
        VALUES
          (${branch_id}, ${titulo}, ${descripcion}, ${tipo}::operation_type,
           ${status}::operation_status, ${prioridad},
           ${responsable_id}, ${fecha_inicio}, ${fecha_limite},
           ${presupuesto}, ${tags}, ${pilar}, ${semana_iso},
           ${JSON.stringify(meta || {})})
        RETURNING *
      `;
      return cors(op, 201);
    }

    // ─── PUT ─────────────────────────────────────────────
    if (event.httpMethod === 'PUT') {
      if (!id) return corsError('Se requiere ?id=');
      const {
        titulo, descripcion, tipo, status, prioridad,
        responsable_id, fecha_inicio, fecha_limite, progreso,
        presupuesto, gasto_real, tags, pilar, semana_iso, meta,
      } = JSON.parse(event.body || '{}');

      const [updated] = await sql`
        UPDATE operations SET
          titulo         = COALESCE(${titulo}, titulo),
          descripcion    = COALESCE(${descripcion}, descripcion),
          tipo           = COALESCE(${tipo}::operation_type, tipo),
          status         = COALESCE(${status}::operation_status, status),
          prioridad      = COALESCE(${prioridad}, prioridad),
          responsable_id = COALESCE(${responsable_id}::uuid, responsable_id),
          fecha_inicio   = COALESCE(${fecha_inicio}, fecha_inicio),
          fecha_limite   = COALESCE(${fecha_limite}, fecha_limite),
          progreso       = COALESCE(${progreso}, progreso),
          presupuesto    = COALESCE(${presupuesto}, presupuesto),
          gasto_real     = COALESCE(${gasto_real}, gasto_real),
          tags           = COALESCE(${tags}, tags),
          pilar          = COALESCE(${pilar}, pilar),
          semana_iso     = COALESCE(${semana_iso}, semana_iso),
          fecha_completado = CASE
            WHEN ${status} = 'completado' THEN NOW()
            ELSE fecha_completado
          END
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return corsError('Operación no encontrada', 404);
      return cors(updated);
    }

    // ─── DELETE ──────────────────────────────────────────
    if (event.httpMethod === 'DELETE') {
      if (!id) return corsError('Se requiere ?id=');
      await sql`
        UPDATE operations SET status = 'cancelado' WHERE id = ${id}
      `;
      return cors({ ok: true });
    }

    return corsError('Método no permitido', 405);
  } catch (err) {
    console.error('operations error:', err);
    return corsError(err.message, 500);
  }
};
