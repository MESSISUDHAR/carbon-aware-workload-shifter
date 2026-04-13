const dotenv = require("dotenv");

dotenv.config();

module.exports = {
  port: Number(process.env.PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/carbon_shifter",
  electricityMapsApiKey: process.env.ELECTRICITY_MAPS_API_KEY || "",
  ingestionCron: process.env.INGESTION_CRON || "*/20 * * * *",
};
