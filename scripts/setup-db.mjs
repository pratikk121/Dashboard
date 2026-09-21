import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const password = process.argv[2] || process.env.DB_PASSWORD;
const projectRef = 'xlqmjdvyyhnuzxryfpfp';

if (!password) {
  console.error('Usage: node scripts/setup-db.mjs <your-database-password>');
  process.exit(1);
}

async function runSchema() {
  const schemaPath = path.resolve(__dirname, '../lib/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  console.log(`[1/3] Connecting to PostgreSQL database for project ${projectRef}...`);
  
  const client = new pg.Client({
    host: 'aws-0-ap-south-1.pooler.supabase.com',
    port: 6543,
    user: `postgres.${projectRef}`,
    password: password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();
  console.log('Connected to Supabase PostgreSQL Pooler (6543).');

  console.log('[2/3] Executing lib/schema.sql (tables, indexes, triggers, seed data, realtime)...');
  await client.query(sql);
  console.log('✅ Schema executed successfully!');

  await client.end();
  console.log('[3/3] Setup complete!');
}

runSchema().catch((err) => {
  console.error('❌ Error executing schema:', err.message);
  process.exit(1);
});
