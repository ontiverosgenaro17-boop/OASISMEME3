/**
 * POST /api/auth
 * Body: { email, password }
 * Returns: { token, usuario }
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb, cors, corsError, handleOptions } = require('./_db');

const JWT_SECRET = process.env.JWT_SECRET || 'oasis-secret-change-in-prod';
const JWT_EXPIRES = '8h';

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return handleOptions();
  if (event.httpMethod !== 'POST') return corsError('Método no permitido', 405);

  try {
    const { email, password } = JSON.parse(event.body || '{}');

    if (!email || !password) {
      return corsError('Email y password son requeridos', 400);
    }

    const sql = getDb();

    const rows = await sql`
      SELECT u.*, r.nombre AS rol_nombre, r.nivel AS rol_nivel
      FROM usuarios u
      JOIN roles r ON r.id = u.rol_id
      WHERE u.email = ${email.toLowerCase().trim()}
        AND u.status = 'activo'
      LIMIT 1
    `;

    if (!rows.length) {
      return corsError('Credenciales inválidas', 401);
    }

    const usuario = rows[0];
    const valid = await bcrypt.compare(password, usuario.password_hash);
    if (!valid) return corsError('Credenciales inválidas', 401);

    // Actualizar último login
    await sql`
      UPDATE usuarios SET ultimo_login = NOW() WHERE id = ${usuario.id}
    `;

    const payload = {
      sub: usuario.id,
      email: usuario.email,
      rol: usuario.rol_nombre,
      nivel: usuario.rol_nivel,
      branch_id: usuario.branch_id,
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES });

    const { password_hash, token_reset, ...safeUser } = usuario;

    return cors({ token, usuario: safeUser });
  } catch (err) {
    console.error('Auth error:', err);
    return corsError('Error interno del servidor', 500);
  }
};
