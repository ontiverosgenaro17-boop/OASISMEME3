/**
 * GET    /api/usuarios          → Listar usuarios
 * POST   /api/usuarios          → Crear usuario
 * PUT    /api/usuarios?id=...   → Editar usuario
 * DELETE /api/usuarios?id=...   → Eliminar usuario
 */

const bcrypt = require('bcryptjs');
const { getDb, cors, corsError, handleOptions } = require('./_db');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return handleOptions();

  const sql = getDb();
  const id = event.queryStringParameters?.id;

  try {
    // ─── GET ─────────────────────────────────────────────
    if (event.httpMethod === 'GET') {
      const { branch_id, status, rol_id } = event.queryStringParameters || {};
      const rows = await sql`
        SELECT
          u.id, u.nombre, u.apellidos, u.email, u.telefono,
          u.avatar_url, u.status, u.ultimo_login, u.branch_id,
          u.created_at,
          r.nombre AS rol, r.nivel AS rol_nivel,
          b.nombre AS branch_nombre
        FROM usuarios u
        JOIN roles r ON r.id = u.rol_id
        LEFT JOIN branches b ON b.id = u.branch_id
        WHERE TRUE
          AND (${branch_id}::uuid IS NULL OR u.branch_id = ${branch_id}::uuid)
          AND (${status} IS NULL OR u.status = ${status}::user_status)
          AND (${rol_id}::uuid IS NULL OR u.rol_id = ${rol_id}::uuid)
        ORDER BY u.created_at DESC
      `;
      return cors(rows);
    }

    // ─── POST ────────────────────────────────────────────
    if (event.httpMethod === 'POST') {
      const { nombre, apellidos, email, password, telefono,
              rol_id, branch_id, status = 'activo' } = JSON.parse(event.body || '{}');

      if (!nombre || !email || !password || !rol_id) {
        return corsError('nombre, email, password y rol_id son requeridos');
      }

      const hash = await bcrypt.hash(password, 12);

      const [nuevo] = await sql`
        INSERT INTO usuarios
          (nombre, apellidos, email, password_hash, telefono, rol_id, branch_id, status)
        VALUES
          (${nombre}, ${apellidos}, ${email.toLowerCase().trim()}, ${hash},
           ${telefono}, ${rol_id}, ${branch_id}, ${status}::user_status)
        RETURNING id, nombre, apellidos, email, status, created_at
      `;
      return cors(nuevo, 201);
    }

    // ─── PUT ─────────────────────────────────────────────
    if (event.httpMethod === 'PUT') {
      if (!id) return corsError('Se requiere ?id=');
      const { nombre, apellidos, telefono, rol_id, branch_id, status, password } =
        JSON.parse(event.body || '{}');

      let hash;
      if (password) hash = await bcrypt.hash(password, 12);

      const [updated] = await sql`
        UPDATE usuarios SET
          nombre    = COALESCE(${nombre}, nombre),
          apellidos = COALESCE(${apellidos}, apellidos),
          telefono  = COALESCE(${telefono}, telefono),
          rol_id    = COALESCE(${rol_id}::uuid, rol_id),
          branch_id = COALESCE(${branch_id}::uuid, branch_id),
          status    = COALESCE(${status}::user_status, status),
          password_hash = COALESCE(${hash}, password_hash)
        WHERE id = ${id}
        RETURNING id, nombre, apellidos, email, status, updated_at
      `;
      if (!updated) return corsError('Usuario no encontrado', 404);
      return cors(updated);
    }

    // ─── DELETE ──────────────────────────────────────────
    if (event.httpMethod === 'DELETE') {
      if (!id) return corsError('Se requiere ?id=');
      await sql`UPDATE usuarios SET status = 'inactivo' WHERE id = ${id}`;
      return cors({ ok: true });
    }

    return corsError('Método no permitido', 405);
  } catch (err) {
    console.error('usuarios error:', err);
    return corsError(err.message, 500);
  }
};
