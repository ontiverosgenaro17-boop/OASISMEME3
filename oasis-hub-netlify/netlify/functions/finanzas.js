/**
 * GET    /api/finanzas               → Listar movimientos (filtros varios)
 * GET    /api/finanzas?resumen=1     → Resumen por branch y mes (vista)
 * POST   /api/finanzas               → Registrar movimiento
 * PUT    /api/finanzas?id=...        → Editar movimiento
 * DELETE /api/finanzas?id=...        → Cancelar movimiento
 * PUT    /api/finanzas?id=...&aprobar=1 → Aprobar movimiento
 */

const { getDb, cors, corsError, handleOptions } = require('./_db');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return handleOptions();

  const sql = getDb();
  const qs  = event.queryStringParameters || {};
  const id  = qs.id;

  try {
    // ─── GET resumen (vista) ──────────────────────────────
    if (event.httpMethod === 'GET' && qs.resumen === '1') {
      const rows = await sql`
        SELECT * FROM v_resumen_financiero
        ${qs.branch_id ? sql`WHERE branch_id = ${qs.branch_id}` : sql``}
        LIMIT 100
      `;
      return cors(rows);
    }

    // ─── GET movimientos ──────────────────────────────────
    if (event.httpMethod === 'GET') {
      const {
        branch_id, tipo, categoria, aprobado,
        desde, hasta, limit = '100', offset = '0',
      } = qs;

      const rows = await sql`
        SELECT
          m.*,
          b.nombre AS branch, b.negocio,
          u.nombre AS registrado_por_nombre,
          ap.nombre AS aprobado_por_nombre
        FROM movimientos_financieros m
        JOIN branches b ON b.id = m.branch_id
        LEFT JOIN usuarios u  ON u.id  = m.registrado_por
        LEFT JOIN usuarios ap ON ap.id = m.aprobado_por
        WHERE m.cancelado = FALSE
          AND (${branch_id}::uuid IS NULL OR m.branch_id = ${branch_id}::uuid)
          AND (${tipo}      IS NULL OR m.tipo      = ${tipo}::movimiento_tipo)
          AND (${categoria} IS NULL OR m.categoria = ${categoria}::movimiento_categoria)
          AND (${aprobado}  IS NULL OR m.aprobado  = ${aprobado === 'true'}::boolean)
          AND (${desde} IS NULL OR m.fecha >= ${desde}::date)
          AND (${hasta} IS NULL OR m.fecha <= ${hasta}::date)
        ORDER BY m.fecha DESC, m.created_at DESC
        LIMIT ${parseInt(limit)}
        OFFSET ${parseInt(offset)}
      `;

      // Totales
      const [totales] = await sql`
        SELECT
          COUNT(*)  AS total_registros,
          SUM(monto) FILTER (WHERE tipo = 'ingreso')  AS total_ingresos,
          SUM(monto) FILTER (WHERE tipo = 'egreso')   AS total_egresos
        FROM movimientos_financieros
        WHERE cancelado = FALSE
          AND (${branch_id}::uuid IS NULL OR branch_id = ${branch_id}::uuid)
          AND (${desde} IS NULL OR fecha >= ${desde}::date)
          AND (${hasta} IS NULL OR fecha <= ${hasta}::date)
      `;

      return cors({ movimientos: rows, totales });
    }

    // ─── POST (crear) ─────────────────────────────────────
    if (event.httpMethod === 'POST') {
      const {
        branch_id, tipo, categoria = 'otros', concepto,
        descripcion, monto, moneda = 'MXN', fecha,
        fecha_aplicacion, registrado_por, operation_id,
        comprobante_url, folio_fiscal, cuenta, banco, tags, meta,
      } = JSON.parse(event.body || '{}');

      if (!branch_id || !tipo || !concepto || !monto) {
        return corsError('branch_id, tipo, concepto y monto son requeridos');
      }
      if (monto <= 0) return corsError('El monto debe ser mayor a 0');

      const [mov] = await sql`
        INSERT INTO movimientos_financieros
          (branch_id, tipo, categoria, concepto, descripcion, monto,
           moneda, fecha, fecha_aplicacion, registrado_por, operation_id,
           comprobante_url, folio_fiscal, cuenta, banco, tags, meta)
        VALUES
          (${branch_id}, ${tipo}::movimiento_tipo,
           ${categoria}::movimiento_categoria,
           ${concepto}, ${descripcion}, ${monto},
           ${moneda}, ${fecha || 'now()'}, ${fecha_aplicacion},
           ${registrado_por}, ${operation_id},
           ${comprobante_url}, ${folio_fiscal},
           ${cuenta}, ${banco}, ${tags},
           ${JSON.stringify(meta || {})})
        RETURNING *
      `;
      return cors(mov, 201);
    }

    // ─── PUT aprobar ──────────────────────────────────────
    if (event.httpMethod === 'PUT' && qs.aprobar === '1') {
      if (!id) return corsError('Se requiere ?id=');
      const { aprobado_por } = JSON.parse(event.body || '{}');
      const [updated] = await sql`
        UPDATE movimientos_financieros
        SET aprobado = TRUE, aprobado_por = ${aprobado_por}
        WHERE id = ${id}
        RETURNING *
      `;
      if (!updated) return corsError('Movimiento no encontrado', 404);
      return cors(updated);
    }

    // ─── PUT editar ───────────────────────────────────────
    if (event.httpMethod === 'PUT') {
      if (!id) return corsError('Se requiere ?id=');
      const {
        concepto, descripcion, monto, categoria,
        fecha, comprobante_url, folio_fiscal, cuenta, banco, tags,
      } = JSON.parse(event.body || '{}');

      const [updated] = await sql`
        UPDATE movimientos_financieros SET
          concepto        = COALESCE(${concepto}, concepto),
          descripcion     = COALESCE(${descripcion}, descripcion),
          monto           = COALESCE(${monto}, monto),
          categoria       = COALESCE(${categoria}::movimiento_categoria, categoria),
          fecha           = COALESCE(${fecha}::date, fecha),
          comprobante_url = COALESCE(${comprobante_url}, comprobante_url),
          folio_fiscal    = COALESCE(${folio_fiscal}, folio_fiscal),
          cuenta          = COALESCE(${cuenta}, cuenta),
          banco           = COALESCE(${banco}, banco),
          tags            = COALESCE(${tags}, tags)
        WHERE id = ${id} AND aprobado = FALSE
        RETURNING *
      `;
      if (!updated) return corsError('Movimiento no encontrado o ya aprobado', 404);
      return cors(updated);
    }

    // ─── DELETE (cancelar) ────────────────────────────────
    if (event.httpMethod === 'DELETE') {
      if (!id) return corsError('Se requiere ?id=');
      const { motivo_cancelacion } = JSON.parse(event.body || '{}');
      await sql`
        UPDATE movimientos_financieros SET
          cancelado = TRUE,
          cancelado_at = NOW(),
          motivo_cancelacion = ${motivo_cancelacion}
        WHERE id = ${id}
      `;
      return cors({ ok: true });
    }

    return corsError('Método no permitido', 405);
  } catch (err) {
    console.error('finanzas error:', err);
    return corsError(err.message, 500);
  }
};
