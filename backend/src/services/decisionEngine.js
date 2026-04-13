const dayjs = require("dayjs");
const { pool } = require("../db/pool");
const { getOrFetchIntensity } = require("./carbonService");
const { estimateLatency, latencyThreshold, costScore } = require("../utils/models");

function normalize(val, min, max) {
  if (max === min) return 0;
  return (val - min) / (max - min);
}

function buildSlots(workloadType, deadlineIso) {
  const now = dayjs().startOf("hour");
  if (workloadType === "api") return [now.toISOString()];

  const slots = [];
  for (let i = 0; i <= 24; i += 2) {
    const slot = now.add(i, "hour");
    if (slot.isBefore(dayjs(deadlineIso))) {
      slots.push(slot.toISOString());
    }
  }
  return slots;
}

async function recommendExecution(workload, weights = { carbon: 0.6, latency: 0.25, cost: 0.15 }) {
  const { rows: regions } = await pool.query("SELECT aws_region, zone, cost_tier FROM regions ORDER BY aws_region");
  const slots = buildSlots(workload.type, workload.deadline);
  const threshold = latencyThreshold(workload.latency_requirement);
  const candidates = [];

  for (const region of regions) {
    for (const slot of slots) {
      const endTime = dayjs(slot).add(workload.duration_minutes, "minute");
      if (endTime.isAfter(dayjs(workload.deadline))) continue;

      const latency = estimateLatency(workload.origin_region, region.aws_region);
      if (latency > threshold) continue;

      const carbon = await getOrFetchIntensity(region.zone, slot);
      const cost = costScore[region.cost_tier];

      candidates.push({
        region: region.aws_region,
        time: slot,
        carbon,
        latency,
        cost,
      });
    }
  }

  if (!candidates.length) {
    return {
      rejected: true,
      reason: "No candidate satisfies deadline/latency constraints. Use baseline execution.",
    };
  }

  const carbonMin = Math.min(...candidates.map((c) => c.carbon));
  const carbonMax = Math.max(...candidates.map((c) => c.carbon));
  const latencyMin = Math.min(...candidates.map((c) => c.latency));
  const latencyMax = Math.max(...candidates.map((c) => c.latency));
  const costMin = Math.min(...candidates.map((c) => c.cost));
  const costMax = Math.max(...candidates.map((c) => c.cost));

  const scored = candidates.map((candidate) => {
    const score =
      weights.carbon * normalize(candidate.carbon, carbonMin, carbonMax) +
      weights.latency * normalize(candidate.latency, latencyMin, latencyMax) +
      weights.cost * normalize(candidate.cost, costMin, costMax);

    return { ...candidate, score };
  });

  scored.sort((a, b) => a.score - b.score);
  const best = scored[0];

  return {
    rejected: false,
    best,
    alternatives: scored.slice(1, 4),
    reason:
      "Selected minimum weighted score after applying deadline and latency constraints.",
  };
}

module.exports = { recommendExecution };
