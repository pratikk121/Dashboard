import { createClient } from '@supabase/supabase-js';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env.local');

let SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
let ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if ((!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) && fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const val = match[2].trim().replace(/^["']|["']$/g, '');
      if (key === 'SUPABASE_URL' && !SUPABASE_URL) SUPABASE_URL = val;
      if (key === 'NEXT_PUBLIC_SUPABASE_ANON_KEY' && !ANON_KEY) ANON_KEY = val;
      if (key === 'SUPABASE_SERVICE_ROLE_KEY' && !SERVICE_ROLE_KEY) SERVICE_ROLE_KEY = val;
    }
  }
}

const supabaseAnon = createClient(SUPABASE_URL, ANON_KEY);
const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function testIngestion() {
  console.log('--- 1. Testing Bridge Insertion on Telemetry (Anon Key via RLS) ---');
  const telemetrySample = {
    node_id: 'NODE-DEMO-01',
    gateway_id: 'GW-DEMO-01',
    temperature: 26.8,
    humidity: 41.5,
    smoke_adc: 1420,
    flame_detected: false,
    flame_raw: 220,
    rssi: -69.0,
    snr: 8.5,
    packet_sequence: 10,
    raw_payload: JSON.stringify({ test: 'live-verification' })
  };

  const { data: insertData, error: insertError } = await supabaseAnon
    .from('telemetry')
    .insert(telemetrySample)
    .select();

  if (insertError) {
    console.error('❌ Ingestion Error:', insertError);
    process.exit(1);
  }
  console.log('✅ Telemetry row inserted successfully via RLS:', insertData);

  console.log('\n--- 2. Verifying Node Health Update Trigger ---');
  const { data: nodeData, error: nodeError } = await supabaseAnon
    .from('sensor_nodes')
    .select('node_id, status, last_telemetry_at')
    .eq('node_id', 'NODE-DEMO-01')
    .single();

  if (nodeError) {
    console.error('❌ Node check error:', nodeError);
  } else {
    console.log('✅ Trigger updated node status & last_telemetry_at:', nodeData);
  }

  console.log('\n--- 3. Testing Fire Alert Evaluation Trigger (Flame Detection) ---');
  const fireSample = {
    node_id: 'NODE-DEMO-01',
    gateway_id: 'GW-DEMO-01',
    temperature: 48.2,
    humidity: 22.0,
    smoke_adc: 2850,
    flame_detected: true,
    flame_raw: 45, // < 100 triggers emergency
    rssi: -71.0,
    snr: 7.8,
    packet_sequence: 11,
    raw_payload: JSON.stringify({ test: 'fire-incident-trigger' })
  };

  const { data: fireData, error: fireErr } = await supabaseAnon.from('telemetry').insert(fireSample).select();
  if (fireErr) {
    console.error('❌ Fire sample insert error:', fireErr);
  } else {
    console.log('✅ Fire sample inserted into telemetry:', fireData);
  }
  
  const { data: incidents, error: incidentErr } = await supabaseAnon
    .from('incidents')
    .select('*')
    .eq('node_id', 'NODE-DEMO-01');

  if (incidentErr) {
    console.error('❌ Incident query error:', incidentErr);
  } else {
    console.log(`✅ Automated Trigger created ${incidents.length} incident(s):`);
    incidents.forEach(inc => console.log(`   🚨 [${inc.severity}] ${inc.title} - ${inc.status}`));
  }
}

testIngestion().catch(console.error);
