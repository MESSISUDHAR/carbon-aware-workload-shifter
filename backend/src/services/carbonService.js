const axios = require("axios");
const dayjs = require("dayjs");
const { pool } = require("../db/pool");
const { electricityMapsApiKey } = require("../config/env");

function mockIntensity(zone, timestampIso) {
  const profileByZone = {
    IN: { base: 500, phase: 1.2, amp: 90, solarDip: 65 },
    DE: { base: 300, phase: 0.1, amp: 120, solarDip: 95 },
    "US-NEISO": { base: 280, phase: 2.1, amp: 105, solarDip: 80 },
  };
  const profile = profileByZone[zone] || { base: 380, phase: 0, amp: 90, solarDip: 70 };
  const time = dayjs(timestampIso);
  const hour = time.hour() + time.minute() / 60;

  // Daily load curve with zone-specific phase/variance.
  const wave =
    Math.sin((hour / 24) * Math.PI * 2 + profile.phase) * profile.amp +
    Math.cos((hour / 24) * Math.PI * 4 + profile.phase / 2) * 20;

  // Midday renewable generation lowers intensity around local noon.
  const noonDistance = Math.abs(12 - hour);
  const solarEffect = Math.max(0, (1 - noonDistance / 6) * profile.solarDip);

  // Weekends are usually cleaner due lower industrial demand.
  const weekendFactor = [0, 6].includes(time.day()) ? -20 : 0;

  return Math.max(70, Math.round(profile.base + wave - solarEffect + weekendFactor));
}

async function fetchIntensity(zone, timestampIso) {
  if (!electricityMapsApiKey) {
    return mockIntensity(zone, timestampIso);
  }

  try {
    const response = await axios.get("https://api.electricitymap.org/v3/carbon-intensity/history", {
      params: { zone },
      headers: { "auth-token": electricityMapsApiKey },
      timeout: 10000,
    });

    const timestamp = dayjs(timestampIso);
    const nearest = (response.data.history || []).reduce((acc, point) => {
      if (!acc) return point;
      const currentDiff = Math.abs(dayjs(point.datetime).diff(timestamp, "minute"));
      const bestDiff = Math.abs(dayjs(acc.datetime).diff(timestamp, "minute"));
      return currentDiff < bestDiff ? point : acc;
    }, null);

    if (nearest && Number.isFinite(nearest.carbonIntensity)) {
      return Number(nearest.carbonIntensity);
    }
  } catch (error) {
    return mockIntensity(zone, timestampIso);
  }

  return mockIntensity(zone, timestampIso);
}

async function ingestCarbonData() {
  const { rows: regions } = await pool.query("SELECT zone FROM regions");
  const now = dayjs().startOf("minute");
  const inserts = [];

  for (const region of regions) {
    const intensity = await fetchIntensity(region.zone, now.toISOString());
    inserts.push(
      pool.query(
        `INSERT INTO carbon_data (zone, timestamp, carbon_intensity) VALUES ($1, $2, $3)`,
        [region.zone, now.toISOString(), intensity]
      )
    );
  }

  await Promise.all(inserts);
  return { timestamp: now.toISOString(), zonesIngested: regions.length };
}

async function getOrFetchIntensity(zone, timestampIso) {
  const { rows } = await pool.query(
    `SELECT carbon_intensity
     FROM carbon_data
     WHERE zone = $1 AND timestamp = $2
     LIMIT 1`,
    [zone, timestampIso]
  );

  if (rows[0]) return Number(rows[0].carbon_intensity);

  const intensity = await fetchIntensity(zone, timestampIso);
  await pool.query(
    `INSERT INTO carbon_data (zone, timestamp, carbon_intensity) VALUES ($1, $2, $3)`,
    [zone, timestampIso, intensity]
  );
  return intensity;
}

module.exports = { ingestCarbonData, getOrFetchIntensity };
