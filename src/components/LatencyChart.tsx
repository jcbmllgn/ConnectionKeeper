import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { useMemo } from "react";
import { METRIC_COLORS } from "../utils/colors";

interface Metric {
  timestamp: string;
  ping_ms?: number;
}

interface LatencyChartProps {
  data: Metric[];
}

export default function LatencyChart({ data }: LatencyChartProps) {
  const chartData = useMemo(() => {
    return data
      .filter(d => d.ping_ms)
      .map(d => ({
        time: format(new Date(d.timestamp), "HH:mm"),
        latency: d.ping_ms,
      }));
  }, [data]);

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" stroke="#000000" />
        <XAxis dataKey="time" stroke="#000000" />
        <YAxis stroke="#000000" />
        <Tooltip 
          contentStyle={{ backgroundColor: "#ffffff", border: "2px solid #000000", borderRadius: "8px" }}
          labelStyle={{ color: "#000000" }}
          formatter={(value: number) => value?.toFixed(1)}
        />
        <Line 
          type="monotone" 
          dataKey="latency" 
          stroke={METRIC_COLORS.latency} 
          name="Latency (ms)"
          strokeWidth={3}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}