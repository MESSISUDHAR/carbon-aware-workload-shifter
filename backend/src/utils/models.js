const continentByRegion = {
  "ap-south-1": "asia",
  "eu-central-1": "europe",
  "us-east-1": "north-america",
};

const latencyScore = {
  low: 30,
  medium: 90,
  high: 180,
};

const costScore = {
  low: 1,
  medium: 2,
  high: 3,
};

function estimateLatency(originRegion, targetRegion) {
  if (originRegion === targetRegion) return latencyScore.low;
  const sameContinent =
    continentByRegion[originRegion] && continentByRegion[originRegion] === continentByRegion[targetRegion];
  return sameContinent ? latencyScore.medium : latencyScore.high;
}

function latencyThreshold(requirement) {
  if (requirement === "strict") return 80;
  if (requirement === "moderate") return 150;
  return 220;
}

module.exports = {
  continentByRegion,
  costScore,
  estimateLatency,
  latencyThreshold,
};
