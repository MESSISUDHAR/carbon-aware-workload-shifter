const dayjs = require("dayjs");
const { pool } = require("../db/pool");
const { recommendExecution } = require("./decisionEngine");
const { getOrFetchIntensity } = require("./carbonService");
const { estimateLatency, costScore } = require("../utils/models");

async function simulateWorkload(workload) {
  const baselineTime = dayjs().startOf("hour").toISOString();
  const { rows: baselineRegionRows } = await pool.query(
    "SELECT zone, cost_tier FROM regions WHERE aws_region = $1 LIMIT 1",
    [workload.origin_region]
  );
  const baselineRegion = baselineRegionRows[0];
  if (!baselineRegion) {
    throw new Error("Origin region not found.");
  }

  const decision = await recommendExecution(workload);
  const baselineCarbon = await getOrFetchIntensity(baselineRegion.zone, baselineTime);
  const baselineLatency = estimateLatency(workload.origin_region, workload.origin_region);
  const baselineCost = costScore[baselineRegion.cost_tier];

  let chosenRegion = workload.origin_region;
  let chosenTime = baselineTime;
  let optimizedCarbon = baselineCarbon;
  let optimizedLatency = baselineLatency;
  let optimizedCost = baselineCost;
  let reasoning = decision.reason;

  if (!decision.rejected) {
    const { rows: chosenRegionRows } = await pool.query(
      "SELECT zone, cost_tier FROM regions WHERE aws_region = $1 LIMIT 1",
      [decision.best.region]
    );
    const meta = chosenRegionRows[0];
    chosenRegion = decision.best.region;
    chosenTime = decision.best.time;
    optimizedCarbon = await getOrFetchIntensity(meta.zone, chosenTime);
    optimizedLatency = decision.best.latency;
    optimizedCost = costScore[meta.cost_tier];
  }

  const carbonBefore = baselineCarbon * workload.duration_minutes;
  const carbonAfter = optimizedCarbon * workload.duration_minutes;
  const savingsPercent = carbonBefore > 0 ? ((carbonBefore - carbonAfter) / carbonBefore) * 100 : 0;

  const { rows: insertedWorkload } = await pool.query(
    `INSERT INTO workloads (type, duration_minutes, deadline, latency_requirement, origin_region)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      workload.type,
      workload.duration_minutes,
      workload.deadline,
      workload.latency_requirement,
      workload.origin_region,
    ]
  );

  const workloadId = insertedWorkload[0].id;

  const { rows: insertedResult } = await pool.query(
    `INSERT INTO simulation_results (
      workload_id, chosen_region, chosen_time, carbon_before, carbon_after, cost_change, latency_change, savings_percent, reasoning
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    RETURNING *`,
    [
      workloadId,
      chosenRegion,
      chosenTime,
      carbonBefore,
      carbonAfter,
      optimizedCost - baselineCost,
      optimizedLatency - baselineLatency,
      savingsPercent,
      reasoning,
    ]
  );

  return {
    workloadId,
    baseline: {
      region: workload.origin_region,
      time: baselineTime,
      carbon: carbonBefore,
      latency: baselineLatency,
      cost: baselineCost,
    },
    optimized: {
      region: chosenRegion,
      time: chosenTime,
      carbon: carbonAfter,
      latency: optimizedLatency,
      cost: optimizedCost,
    },
    savingsPercent,
    reasoning,
    result: insertedResult[0],
  };
}

module.exports = { simulateWorkload };
