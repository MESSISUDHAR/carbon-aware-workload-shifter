import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import dayjs from "dayjs";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const api = axios.create({ baseURL: "http://localhost:4000/api" });

const initialForm = {
  type: "batch",
  duration_minutes: 90,
  deadline: dayjs().add(12, "hour").toISOString(),
  latency_requirement: "moderate",
  origin_region: "ap-south-1",
};

function App() {
  const [form, setForm] = useState(initialForm);
  const [timeseries, setTimeseries] = useState([]);
  const [simulation, setSimulation] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const chartData = useMemo(() => {
    const byTimestamp = {};
    for (const point of timeseries) {
      const t = dayjs(point.timestamp).format("DD MMM HH:mm");
      byTimestamp[t] = byTimestamp[t] || { timestamp: t };
      byTimestamp[t][point.aws_region] = Number(point.carbon_intensity);
    }
    return Object.values(byTimestamp);
  }, [timeseries]);

  async function fetchData() {
    const [carbonRes, resultRes] = await Promise.all([
      api.get("/meta/carbon-timeseries"),
      api.get("/workloads/results"),
    ]);
    setTimeseries(carbonRes.data);
    setResults(resultRes.data);
  }

  useEffect(() => {
    fetchData().catch(console.error);
  }, []);

  async function runSimulation(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = { ...form, duration_minutes: Number(form.duration_minutes) };
      const response = await api.post("/workloads/simulate", payload);
      setSimulation(response.data);
      await fetchData();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <div className="hero">
        <p className="badge">AWS Carbon Intelligence</p>
        <h1>Carbon-Aware Workload Shifter</h1>
        <p className="subtitle">Spatio-temporal AWS scheduling for lower emissions</p>
      </div>

      <div className="layout">
        <form className="card" onSubmit={runSimulation}>
          <h2>Workload Input</h2>
          <label>
            Workload Type
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="batch">batch</option>
              <option value="api">api</option>
              <option value="ml">ml</option>
            </select>
          </label>
          <label>
            Duration (minutes)
            <input
              type="number"
              value={form.duration_minutes}
              onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
            />
          </label>
          <label>
            Deadline
            <input
              type="datetime-local"
              value={dayjs(form.deadline).format("YYYY-MM-DDTHH:mm")}
              onChange={(e) => setForm({ ...form, deadline: dayjs(e.target.value).toISOString() })}
            />
          </label>
          <label>
            Latency Sensitivity
            <select
              value={form.latency_requirement}
              onChange={(e) => setForm({ ...form, latency_requirement: e.target.value })}
            >
              <option value="strict">strict</option>
              <option value="moderate">moderate</option>
              <option value="flexible">flexible</option>
            </select>
          </label>
          <label>
            Current Region
            <select
              value={form.origin_region}
              onChange={(e) => setForm({ ...form, origin_region: e.target.value })}
            >
              <option value="ap-south-1">ap-south-1</option>
              <option value="eu-central-1">eu-central-1</option>
              <option value="us-east-1">us-east-1</option>
            </select>
          </label>
          <button type="submit" disabled={loading}>
            {loading ? "Simulating..." : "Run Simulation"}
          </button>
        </form>

        <div className="card">
          <h2>Recommendation</h2>
          {!simulation ? (
            <p>Run a simulation to view best region and best time.</p>
          ) : (
            <div className="recommendation">
              <p>
                <strong>Best region:</strong> {simulation.optimized.region}
              </p>
              <p>
                <strong>Best time:</strong> {dayjs(simulation.optimized.time).format("DD MMM YYYY HH:mm")}
              </p>
              <p className="savings">
                <strong>Carbon savings:</strong> {Number(simulation.savingsPercent).toFixed(2)}%
              </p>
              <p>
                <strong>Reasoning:</strong> {simulation.reasoning}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="card chartCard">
        <h2>Carbon Intensity vs Time</h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
            <XAxis dataKey="timestamp" stroke="#94a3b8" />
            <YAxis stroke="#94a3b8" />
            <Tooltip
              contentStyle={{ background: "#030a03", border: "1px solid #22c55e", borderRadius: "10px" }}
              labelStyle={{ color: "#d9f99d" }}
            />
            <Legend />
            <Line type="monotone" dataKey="ap-south-1" stroke="#39ff14" strokeWidth={3} dot={false} />
            <Line type="monotone" dataKey="eu-central-1" stroke="#00ffcc" strokeWidth={3} dot={false} />
            <Line type="monotone" dataKey="us-east-1" stroke="#b7ff00" strokeWidth={3} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {simulation && (
        <div className="card chartCard">
          <h2>Baseline vs Optimized</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={[
                {
                  name: "Baseline",
                  carbon: Number(simulation.baseline.carbon.toFixed(1)),
                  latency: simulation.baseline.latency,
                },
                {
                  name: "Optimized",
                  carbon: Number(simulation.optimized.carbon.toFixed(1)),
                  latency: simulation.optimized.latency,
                },
              ]}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip
                contentStyle={{ background: "#030a03", border: "1px solid #39ff14", borderRadius: "10px" }}
                labelStyle={{ color: "#d9f99d" }}
              />
              <Legend />
              <Bar dataKey="carbon" fill="#39ff14" />
              <Bar dataKey="latency" fill="#00ffcc" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="card">
        <h2>Simulation Results</h2>
        <table>
          <thead>
            <tr>
              <th>Workload</th>
              <th>Chosen Region</th>
              <th>Chosen Time</th>
              <th>Carbon Before</th>
              <th>Carbon After</th>
              <th>Cost Delta</th>
              <th>Latency Delta</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.id}>
                <td>{r.type}</td>
                <td>{r.chosen_region}</td>
                <td>{dayjs(r.chosen_time).format("DD MMM HH:mm")}</td>
                <td>{Number(r.carbon_before).toFixed(1)}</td>
                <td>{Number(r.carbon_after).toFixed(1)}</td>
                <td>{Number(r.cost_change).toFixed(2)}</td>
                <td>{r.latency_change}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default App;
