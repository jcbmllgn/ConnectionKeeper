import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import SpeedChart from "./SpeedChart";
import LatencyChart from "./LatencyChart";
import StatusCard from "./StatusCard";
import { Wifi, WifiOff, Download, Upload, Activity } from "lucide-react";

interface Metric {
  id?: number;
  timestamp: string;
  ping_ms?: number;
  download_mbps?: number;
  upload_mbps?: number;
  packet_loss?: number;
  is_online: boolean;
}

export default function Dashboard() {
  const [countdown, setCountdown] = useState<string>("Loading...");

  const { data: currentStatus, isLoading } = useQuery({
    queryKey: ["currentStatus"],
    queryFn: async () => {
      return await invoke<Metric>("get_current_status");
    },
    refetchInterval: 10000, // Refresh every 10 seconds
  });

  const { data: recentMetrics } = useQuery({
    queryKey: ["recentMetrics"],
    queryFn: async () => {
      return await invoke<Metric[]>("get_recent_metrics", { hours: 24 });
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
    try {
      const result = await invoke<[number, number]>("trigger_speed_test");
      console.log("Speed test result:", result);
    } catch (error) {
      console.error("Speed test failed:", error);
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
        <div className="text-xl">Loading connection data...</div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">ConnectionKeeper</h1>
        <p className="text-gray-400">Monitor your internet connection performance</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatusCard
          title="Status"
          value={currentStatus?.is_online ? "Online" : "Offline"}
          icon={currentStatus?.is_online ? <Wifi className="text-green-500" /> : <WifiOff className="text-red-500" />}
          color={currentStatus?.is_online ? "green" : "red"}
        />
        
        <StatusCard
          title="Latency"
          value={currentStatus?.ping_ms ? `${currentStatus.ping_ms.toFixed(1)} ms` : "N/A"}
          icon={<Activity className="text-blue-500" />}
          color="blue"
        />
        
        <StatusCard
          title="Download"
          value={getLatestDownload()}
          icon={<Download className="text-purple-500" />}
          color="purple"
        />
        
        <StatusCard
          title="Upload"
          value={getLatestUpload()}
          icon={<Upload className="text-orange-500" />}
          color="orange"
        />
      </div>

      <div className="mb-6 flex items-center gap-4">
        <button
          onClick={handleSpeedTest}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
        >
          Run Speed Test
        </button>
        <div className="text-gray-400">
          Next automatic test: <span className="text-white font-mono">{countdown}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4">Speed History</h2>
          <SpeedChart data={recentMetrics || []} />
        </div>
        
        <div className="bg-gray-800 rounded-lg p-6">
          <h2 className="text-xl font-semibold mb-4">Latency History</h2>
          <LatencyChart data={recentMetrics || []} />
        </div>
      </div>
    </div>
  );
}