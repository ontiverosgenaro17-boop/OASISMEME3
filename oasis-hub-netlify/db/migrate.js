/**
 * OASIS HUB — Migración de base de datos
 * Corre con: node db/migrate.js
 * Requiere: DATABASE_URL en .env
 */

require('dotenv').config();
const { neon } = require('@neondatabase/serverless');
const fs = require('fs');
const path = require('path');

async function migrate() {
  if (!process.env.DATABASE_URL) {
    console.error('❌  Falta DATABASE_URL en .env');
    process.exit(1);
  }

  const sql = neon(process.env.DATABASE_URL);

  try {
    console.log('🔄  Conectando a Neon PostgreSQL...');
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

    console.log('🏗️   Ejecutando schema...');
    await sql.transaction([sql`${schema}`]);

    console.log('✅  Migración completada exitosamente.');
    console.log('📋  Tablas creadas:');
    console.log('    • roles');
    console.log('    • permisos');
    console.log('    • roles_permisos');
    console.log('    • branches');
    console.log('    • usuarios');
    console.log('    • usuarios_branches');
    console.log('    • usuarios_permisos_extra');
    console.log('    • operations');
    console.log('    • operations_log');
    console.log('    • movimientos_financieros');
    console.log('    + 2 vistas + 5 triggers');
  } catch (err) {
    console.error('❌  Error en migración:', err.message);
    process.exit(1);
  }
}

migrate();
