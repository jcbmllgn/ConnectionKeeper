import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { useMemo } from "react";
import { METRIC_COLORS } from "../utils/colors";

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
      <LineChart data={chartData} isAnimationActive={false}>
        <CartesianGrid strokeDasharray="3 3" stroke="#000000" />
        <XAxis 
          dataKey="time" 
          stroke="#000000" 
          tick={{ fontSize: 12, fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' }}
          animationDuration={0}
        />
        <YAxis 
          stroke="#000000" 
          tick={{ fontSize: 12, fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' }}
          animationDuration={0}
        />
        <Tooltip 
          contentStyle={{ 
            backgroundColor: "#ffffff", 
            border: "2px solid #000000", 
            borderRadius: "8px",
            fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace'
          }}
          labelStyle={{ color: "#000000", fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' }}
          formatter={(value: number) => value?.toFixed(1)}
        />
        <Legend />
        <Line 
          type="monotone" 
          dataKey="download" 
          stroke={METRIC_COLORS.download} 
          name="Download (Mbps)"
          strokeWidth={3}
          isAnimationActive={false}
        />
        <Line 
          type="monotone" 
          dataKey="upload" 
          stroke={METRIC_COLORS.upload} 
          name="Upload (Mbps)"
          strokeWidth={3}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}