const { pool } = require("./pool");

async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS regions (
      id SERIAL PRIMARY KEY,
      aws_region TEXT UNIQUE NOT NULL,
      country TEXT NOT NULL,
      zone TEXT NOT NULL,
      continent TEXT NOT NULL,
      cost_tier TEXT NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS carbon_data (
      id SERIAL PRIMARY KEY,
      zone TEXT NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL,
      carbon_intensity NUMERIC NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS workloads (
      id SERIAL PRIMARY KEY,
      type TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      deadline TIMESTAMPTZ NOT NULL,
      latency_requirement TEXT NOT NULL,
      origin_region TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS simulation_results (
      id SERIAL PRIMARY KEY,
      workload_id INTEGER REFERENCES workloads(id) ON DELETE CASCADE,
      chosen_region TEXT NOT NULL,
      chosen_time TIMESTAMPTZ NOT NULL,
      carbon_before NUMERIC NOT NULL,
      carbon_after NUMERIC NOT NULL,
      cost_change NUMERIC NOT NULL,
      latency_change INTEGER NOT NULL,
      savings_percent NUMERIC NOT NULL,
      reasoning TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function seedRegions() {
  const rows = [
    ["ap-south-1", "India", "IN", "asia", "medium"],
    ["eu-central-1", "Germany", "DE", "europe", "high"],
    ["us-east-1", "USA", "US-NEISO", "north-america", "low"],
  ];

  for (const row of rows) {
    await pool.query(
      `INSERT INTO regions (aws_region, country, zone, continent, cost_tier)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (aws_region) DO NOTHING`,
      row
    );
  }
}

module.exports = { initSchema, seedRegions };
