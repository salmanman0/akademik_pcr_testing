const { Pool } = require('pg');
require('dotenv').config();

const databaseUrl = process.env.DATABASE_URL || process.env.DB_URL;
const dbSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';

const baseConfig = {
  max: 30,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
};

const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: { rejectUnauthorized: false },
      ...baseConfig,
    })
  : new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME || 'akademik_db',
      ssl: dbSsl ? { rejectUnauthorized: false } : undefined,
      ...baseConfig,
    });

module.exports = { pool };
