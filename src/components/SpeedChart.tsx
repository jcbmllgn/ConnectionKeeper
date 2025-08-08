import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { useMemo } from "react";

interface Metric {
  timestamp: string;
  download_mbps?: number;
  upload_mbps?: number;
}

interface SpeedChartProps {
  data: Metric[];
}

export default function SpeedChart({ data }: SpeedChartProps) {
  const chartData = useMemo(() => {
    return data
      .filter(d => d.download_mbps || d.upload_mbps)
      .map(d => ({
        time: format(new Date(d.timestamp), "HH:mm"),
        download: d.download_mbps,
        upload: d.upload_mbps,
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
        <Legend />
        <Line 
          type="monotone" 
          dataKey="download" 
          stroke="#8B5CF6" 
          name="Download (Mbps)"
          strokeWidth={2}
          isAnimationActive={false}
        />
        <Line 
          type="monotone" 
          dataKey="upload" 
          stroke="#F97316" 
          name="Upload (Mbps)"
          strokeWidth={2}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}