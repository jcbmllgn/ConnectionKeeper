import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format, differenceInHours } from "date-fns";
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
  const { chartData } = useMemo(() => {
    const filteredData = data.filter(d => d.ping_ms);
    
    if (filteredData.length === 0) return { chartData: [] };
    
    // Calculate time range to determine sampling rate
    const firstTimestamp = new Date(filteredData[0].timestamp);
    const lastTimestamp = new Date(filteredData[filteredData.length - 1].timestamp);
    const hoursRange = differenceInHours(lastTimestamp, firstTimestamp);
    
    // Intelligent sampling based on time range
    let samplingRate = 1;
    let timeFormat = "HH:mm";
    
    if (hoursRange <= 1) {
      samplingRate = 1; // Show all data for 1 hour
      timeFormat = "HH:mm";
    } else if (hoursRange <= 6) {
      samplingRate = 2; // Every 2nd point for 6 hours
      timeFormat = "HH:mm";
    } else if (hoursRange <= 24) {
      samplingRate = 5; // Every 5th point for 24 hours
      timeFormat = "HH:mm";
    } else if (hoursRange <= 168) {
      samplingRate = 30; // Every 30th point for 7 days
      timeFormat = "MMM dd";
    } else {
      samplingRate = 120; // Every 120th point for 30+ days
      timeFormat = "MMM dd";
    }
    
    const processedData = filteredData
      .filter((_, index) => index % samplingRate === 0)
      .map(d => ({
        time: format(new Date(d.timestamp), timeFormat),
        latency: d.ping_ms || 0, // Ensure we have a valid number
        fullTimestamp: d.timestamp,
      }))
      .filter(d => d.latency > 0 && d.latency < 10000); // Filter out invalid values
    
    return { chartData: processedData };
  }, [data]);

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" stroke="#000000" />
        <XAxis 
          dataKey="time" 
          stroke="#000000" 
          tick={{ fontSize: 12, fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' }}
          interval="preserveStartEnd"
          minTickGap={30}
        />
        <YAxis 
          stroke="#000000" 
          tick={{ fontSize: 12, fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' }}
          domain={[0, 'auto']}
          tickFormatter={(value) => `${value.toFixed(0)} ms`}
          label={{ value: 'Latency (ms)', angle: -90, position: 'insideLeft', style: { fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' } }}
        />
        <Tooltip 
          contentStyle={{ 
            backgroundColor: "#ffffff", 
            border: "2px solid #000000", 
            borderRadius: "8px",
            fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace'
          }}
          labelStyle={{ color: "#000000", fontFamily: 'SF Mono, Monaco, Menlo, Consolas, monospace' }}
          formatter={(value: number) => [`${value?.toFixed(1)} ms`, "Latency"]}
          labelFormatter={(label, payload) => {
            if (payload && payload[0]) {
              const fullTime = payload[0].payload?.fullTimestamp;
              if (fullTime) {
                return format(new Date(fullTime), "MMM dd, yyyy HH:mm:ss");
              }
            }
            return label;
          }}
        />
        <Line 
          type="monotone" 
          dataKey="latency" 
          stroke={METRIC_COLORS.latency} 
          name="Latency (ms)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}