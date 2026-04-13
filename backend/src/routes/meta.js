const express = require("express");
const dayjs = require("dayjs");
const { pool } = require("../db/pool");
const { getOrFetchIntensity } = require("../services/carbonService");

const router = express.Router();

router.get("/regions", async (_req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT * FROM regions ORDER BY aws_region");
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get("/carbon-timeseries", async (_req, res, next) => {
  try {
    const { rows: regions } = await pool.query("SELECT aws_region, zone FROM regions ORDER BY aws_region");
    const slots = [];
    const start = dayjs().startOf("hour");
    for (let i = 0; i <= 24; i += 2) {
      slots.push(start.add(i, "hour").toISOString());
    }

    const output = [];
    for (const slot of slots) {
      for (const region of regions) {
        const intensity = await getOrFetchIntensity(region.zone, slot);
        output.push({
          timestamp: slot,
          aws_region: region.aws_region,
          carbon_intensity: intensity,
        });
      }
    }
    res.json(output);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
