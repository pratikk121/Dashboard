import { createClient } from '@supabase/supabase-js';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env.local');

let SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
let SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if ((!SUPABASE_URL || !SERVICE_ROLE_KEY) && fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const val = match[2].trim().replace(/^["']|["']$/g, '');
      if (key === 'SUPABASE_URL' && !SUPABASE_URL) SUPABASE_URL = val;
      if (key === 'SUPABASE_SERVICE_ROLE_KEY' && !SERVICE_ROLE_KEY) SERVICE_ROLE_KEY = val;
    }
  }
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function check() {
  console.log('--- Probing Supabase Tables ---');
  for (const table of ['gateways', 'sensor_nodes', 'telemetry', 'incidents']) {
    const { data, error, status } = await supabase.from(table).select('*').limit(3);
    if (error) {
      console.log(`❌ Table [${table}]: Status ${status} - ${error.message}`);
    } else {
      console.log(`✅ Table [${table}]: Ready (${data.length} records found)`);
      if (data.length > 0) {
        console.log(`   Sample:`, JSON.stringify(data[0]));
      }
    }
  }
}

check().catch(console.error);
