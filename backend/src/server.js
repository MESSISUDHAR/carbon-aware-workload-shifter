const express = require("express");
const cors = require("cors");
const cron = require("node-cron");
const { port, ingestionCron } = require("./config/env");
const { initSchema, seedRegions } = require("./db/schema");
const workloadsRouter = require("./routes/workloads");
const metaRouter = require("./routes/meta");
const { ingestCarbonData } = require("./services/carbonService");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "carbon-aware-workload-shifter" });
});

app.use("/api/workloads", workloadsRouter);
app.use("/api/meta", metaRouter);

app.use((error, _req, res, _next) => {
  const status = error.name === "ZodError" ? 400 : 500;
  res.status(status).json({
    error: error.message,
    details: error.issues || null,
  });
});

async function boot() {
  await initSchema();
  await seedRegions();
  await ingestCarbonData();

  cron.schedule(ingestionCron, async () => {
    try {
      await ingestCarbonData();
    } catch (error) {
      console.error("Ingestion job failed:", error.message);
    }
  });

  app.listen(port, () => {
    console.log(`Backend running on http://localhost:${port}`);
  });
}

boot().catch((error) => {
  console.error("Server boot failed:", error);
  process.exit(1);
});
