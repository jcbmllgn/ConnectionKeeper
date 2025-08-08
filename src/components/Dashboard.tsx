import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import SpeedChart from "./SpeedChart";
import LatencyChart from "./LatencyChart";
import StatusCard from "./StatusCard";
import { Wifi, WifiOff, Download, Upload, Activity, Clock } from "lucide-react";
import { METRIC_COLORS, getStatusColor } from "../utils/colors";

interface Metric {
  id?: number;
  timestamp: string;
  ping_ms?: number;
  download_mbps?: number;
  upload_mbps?: number;
  packet_loss?: number;
  is_online: boolean;
}

interface UptimeStats {
  uptime_percentage: number;
  total_checks: number;
  successful_checks: number;
  failed_checks: number;
}

const TIME_RANGES = [
  { label: "Last Hour", hours: 1 },
  { label: "Last 24 Hours", hours: 24 },
  { label: "Last 7 Days", hours: 168 },
  { label: "Last 30 Days", hours: 720 },
];

export default function Dashboard() {
  const [countdown, setCountdown] = useState<string>("Loading...");
  const [selectedTimeRange, setSelectedTimeRange] = useState(24); // Default to 24 hours
  const [isRunningSpeedTest, setIsRunningSpeedTest] = useState(false);

  const { data: currentStatus, isLoading } = useQuery({
    queryKey: ["currentStatus"],
    queryFn: async () => {
      return await invoke<Metric>("get_current_status");
    },
    refetchInterval: 10000, // Refresh every 10 seconds
  });

  const { data: recentMetrics } = useQuery({
    queryKey: ["recentMetrics", selectedTimeRange],
    queryFn: async () => {
      return await invoke<Metric[]>("get_recent_metrics", { hours: selectedTimeRange });
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const { data: nextSpeedTest } = useQuery({
    queryKey: ["nextSpeedTest"],
    queryFn: async () => {
      return await invoke<string>("get_next_speed_test_time");
    },
    refetchInterval: 1000, // Refresh every second for countdown
  });

  const { data: uptimeStats } = useQuery({
    queryKey: ["uptimeStats", selectedTimeRange],
    queryFn: async () => {
      return await invoke<UptimeStats>("get_uptime_stats", { hours: selectedTimeRange });
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Update countdown every second
  useEffect(() => {
    const interval = setInterval(() => {
      if (nextSpeedTest) {
        const now = new Date();
        const nextTest = new Date(nextSpeedTest);
        const diff = nextTest.getTime() - now.getTime();
        
        if (diff <= 0) {
          setCountdown("Running soon...");
        } else {
          const minutes = Math.floor(diff / (1000 * 60));
          const seconds = Math.floor((diff % (1000 * 60)) / 1000);
          
          if (minutes === 0) {
            setCountdown(`${seconds}s`);
          } else {
            setCountdown(`${minutes}m ${seconds}s`);
          }
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [nextSpeedTest]);

  const handleSpeedTest = async () => {
    setIsRunningSpeedTest(true);
    try {
      const result = await invoke<[number, number]>("trigger_speed_test");
      console.log("Speed test result:", result);
      // Simulate test duration (since our backend returns immediately)
      await new Promise(resolve => setTimeout(resolve, 3000)); // 3 second delay
    } catch (error) {
      console.error("Speed test failed:", error);
    } finally {
      setIsRunningSpeedTest(false);
    }
  };

  const getLatestDownload = () => {
    const speedMetric = recentMetrics?.find(m => m.download_mbps !== null && m.download_mbps !== undefined);
    return speedMetric ? `${speedMetric.download_mbps!.toFixed(1)} Mbps` : "N/A";
  };

  const getLatestUpload = () => {
    const speedMetric = recentMetrics?.find(m => m.upload_mbps !== null && m.upload_mbps !== undefined);
    return speedMetric ? `${speedMetric.upload_mbps!.toFixed(1)} Mbps` : "N/A";
  };


  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-xl text-black">Loading connection data...</div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2 text-black">ConnectionKeeper</h1>
        <p className="text-gray-600">Monitor your internet connection performance</p>
      </div>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-black">Time Range</h2>
        <select
          value={selectedTimeRange}
          onChange={(e) => setSelectedTimeRange(Number(e.target.value))}
          className="px-3 py-2 bg-white border-2 border-black rounded-lg text-black"
        >
          {TIME_RANGES.map((range) => (
            <option key={range.hours} value={range.hours}>
              {range.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <StatusCard
          title="Status"
          value={currentStatus?.is_online ? "Online" : "Offline"}
          icon={currentStatus?.is_online ? <Wifi style={{color: METRIC_COLORS.status.online}} /> : <WifiOff style={{color: METRIC_COLORS.status.offline}} />}
          color={currentStatus?.is_online ? "green" : "red"}
        />
        
        <StatusCard
          title="Uptime"
          value={uptimeStats ? `${uptimeStats.uptime_percentage.toFixed(1)}%` : "N/A"}
          icon={<Clock style={{color: METRIC_COLORS.uptime}} />}
          color="emerald"
        />
        
        <StatusCard
          title="Latency"
          value={currentStatus?.ping_ms ? `${currentStatus.ping_ms.toFixed(1)} ms` : "N/A"}
          icon={<Activity style={{color: METRIC_COLORS.latency}} />}
          color="blue"
        />
        
        <StatusCard
          title="Download"
          value={getLatestDownload()}
          icon={<Download style={{color: METRIC_COLORS.download}} />}
          color="purple"
        />
        
        <StatusCard
          title="Upload"
          value={getLatestUpload()}
          icon={<Upload style={{color: METRIC_COLORS.upload}} />}
          color="orange"
        />
      </div>

      <div className="mb-6 flex items-center gap-4">
        <button
          onClick={handleSpeedTest}
          disabled={isRunningSpeedTest}
          className={`px-4 py-2 rounded-lg border-2 border-black transition-colors ${
            isRunningSpeedTest
              ? "bg-gray-300 cursor-not-allowed text-black"
              : "bg-black text-white hover:bg-gray-800"
          }`}
        >
          {isRunningSpeedTest ? "Running Speed Test..." : "Run Speed Test"}
        </button>
        {!isRunningSpeedTest && (
          <div className="text-gray-600">
            Next automatic test: <span className="text-black font-bold">{countdown}</span>
          </div>
        )}
        {isRunningSpeedTest && (
          <div className="flex items-center gap-2 text-gray-700">
            <div className="w-4 h-4 border-2 border-gray-700 border-t-transparent rounded-full animate-spin"></div>
            <span>Testing connection speed...</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border-2 border-black rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4 text-black">Speed History</h2>
          <SpeedChart data={recentMetrics || []} />
        </div>
        
        <div className="bg-white border-2 border-black rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4 text-black">Latency History</h2>
          <LatencyChart data={recentMetrics || []} />
        </div>
      </div>
    </div>
  );
}