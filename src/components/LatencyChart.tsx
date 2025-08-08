import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { useMemo } from "react";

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
        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
        <XAxis dataKey="time" stroke="#9CA3AF" />
        <YAxis stroke="#9CA3AF" />
        <Tooltip 
          contentStyle={{ backgroundColor: "#1F2937", border: "none" }}
          labelStyle={{ color: "#9CA3AF" }}
          formatter={(value: number) => value?.toFixed(1)}
        />
        <Line 
          type="monotone" 
          dataKey="latency" 
          stroke="#3B82F6" 
          name="Latency (ms)"
          strokeWidth={2}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}