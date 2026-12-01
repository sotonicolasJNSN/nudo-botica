'use strict';
const { spawnSync } = require('node:child_process');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');

async function applyInventoryScript(client, script) {
  await client.query(await readFile(path.resolve(__dirname, '../../database', script), 'utf8'));
}

async function preparePreview() {
  const url = new URL(process.env.DATABASE_URL);
  if (process.env.NUDO_PREVIEW !== '1' || url.pathname !== '/nudo_preview' || !url.hostname.startsWith('dpg-')) {
    throw new Error('Se requiere la base PostgreSQL aislada de la vista de prueba');
  }
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock(80412434)');
    const migration = spawnSync('npm', ['exec', '--', 'prisma', 'migrate', 'deploy'], {
      cwd: path.resolve(__dirname, '..'), stdio: 'inherit',
    });
    if (migration.status !== 0) throw new Error('Fallaron las migraciones de la base de prueba');
    const current = await client.query("SELECT to_regclass('public.nudo_preview_ready') AS ready");
    if (current.rows[0].ready) {
      const upgrade = await client.query("SELECT to_regprocedure('public.nudo_require_zero_stock_to_delete()') AS ready");
      if (!upgrade.rows[0].ready) await applyInventoryScript(client, '006_kardex_responsable.sql');
      return;
    }
    const response = await fetch('https://nudo-botica.onrender.com/api/products', {
      signal: AbortSignal.timeout(90000),
    });
    if (!response.ok) throw new Error('No se pudo leer el catálogo público');
    const products = await response.json();
    if (!Array.isArray(products) || !products.length) throw new Error('El catálogo de origen no está disponible');
    await client.query('BEGIN');
    try {
      for (const [position, product] of products.entries()) {
        await client.query('INSERT INTO public.products (id, position, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING', [product.id, position, product]);
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
    for (const script of ['004_inventory.sql', '005_kardex.sql', '006_kardex_responsable.sql']) {
      await applyInventoryScript(client, script);
    }
    await client.query('CREATE TABLE public.nudo_preview_ready (created_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    console.log('Base de prueba preparada con ' + products.length + ' productos públicos');
  } finally {
    await client.end();
  }
}

preparePreview().catch(error => {
  console.error('No se pudo preparar la vista de prueba: ' + error.message);
  process.exitCode = 1;
});
