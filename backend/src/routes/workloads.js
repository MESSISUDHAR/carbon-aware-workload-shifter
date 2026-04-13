const express = require("express");
const { z } = require("zod");
const { simulateWorkload } = require("../services/simulationService");
const { recommendExecution } = require("../services/decisionEngine");
const { pool } = require("../db/pool");

const router = express.Router();

const workloadSchema = z.object({
  type: z.enum(["batch", "api", "ml"]),
  duration_minutes: z.number().int().min(1).max(24 * 60),
  deadline: z.string().datetime(),
  latency_requirement: z.enum(["strict", "moderate", "flexible"]),
  origin_region: z.enum(["ap-south-1", "eu-central-1", "us-east-1"]),
});

router.post("/recommend", async (req, res, next) => {
  try {
    const payload = workloadSchema.parse(req.body);
    const recommendation = await recommendExecution(payload);
    res.json(recommendation);
  } catch (error) {
    next(error);
  }
});

router.post("/simulate", async (req, res, next) => {
  try {
    const payload = workloadSchema.parse(req.body);
    const simulation = await simulateWorkload(payload);
    res.json(simulation);
  } catch (error) {
    next(error);
  }
});

router.get("/results", async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT sr.*, w.type, w.duration_minutes, w.deadline
       FROM simulation_results sr
       JOIN workloads w ON w.id = sr.workload_id
       ORDER BY sr.created_at DESC
       LIMIT 25`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
