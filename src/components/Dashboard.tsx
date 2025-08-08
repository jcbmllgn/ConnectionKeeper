import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  { label: "Last 31 Days", hours: 744 },
];

type FilterType = 'preset' | 'custom';

export default function Dashboard() {
  const queryClient = useQueryClient();
  const [countdown, setCountdown] = useState<string>("Loading...");
  const [selectedTimeRange, setSelectedTimeRange] = useState(24); // Default to 24 hours
  const [isRunningSpeedTest, setIsRunningSpeedTest] = useState(false);
  const [filterType, setFilterType] = useState<FilterType>('preset');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  // Initialize custom dates to last 24 hours when first switched to custom mode
  const initializeCustomDates = () => {
    const now = new Date();
    const start = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24 hours ago
    setCustomEndDate(now.toISOString().slice(0, 16)); // datetime-local format
    setCustomStartDate(start.toISOString().slice(0, 16));
  };

  const { data: currentNetwork } = useQuery({
    queryKey: ["currentNetwork"],
    queryFn: async () => {
      return await invoke<string>("get_current_wifi_network_name");
    },
    refetchInterval: 10000, // Check network every 10 seconds
  });

  const { data: currentStatus, isLoading } = useQuery({
    queryKey: ["currentStatus"],
    queryFn: async () => {
      return await invoke<Metric>("get_current_status");
    },
    refetchInterval: 10000, // Refresh every 10 seconds
  });

  const { data: recentMetrics } = useQuery({
    queryKey: ["recentMetrics", filterType, selectedTimeRange, customStartDate, customEndDate],
    queryFn: async () => {
      if (filterType === 'preset') {
        return await invoke<Metric[]>("get_recent_metrics", { hours: selectedTimeRange });
      } else {
        if (!customStartDate || !customEndDate) {
          return [];
        }
        const startIso = new Date(customStartDate).toISOString();
        const endIso = new Date(customEndDate).toISOString();
        return await invoke<Metric[]>("get_metrics_by_date_range", { 
          start_iso: startIso, 
          end_iso: endIso 
        });
      }
    },
    refetchInterval: 30000, // Refresh every 30 seconds
    enabled: filterType === 'preset' || (!!customStartDate && !!customEndDate),
  });

  const { data: nextSpeedTest } = useQuery({
    queryKey: ["nextSpeedTest"],
    queryFn: async () => {
      return await invoke<string>("get_next_speed_test_time");
    },
    refetchInterval: 1000, // Refresh every second for countdown
  });

  const { data: uptimeStats } = useQuery({
    queryKey: ["uptimeStats", filterType, selectedTimeRange, customStartDate, customEndDate],
    queryFn: async () => {
      if (filterType === 'preset') {
        return await invoke<UptimeStats>("get_uptime_stats", { hours: selectedTimeRange });
      } else {
        if (!customStartDate || !customEndDate) {
          return null;
        }
        const startIso = new Date(customStartDate).toISOString();
        const endIso = new Date(customEndDate).toISOString();
        return await invoke<UptimeStats>("get_uptime_stats_by_range", { 
          start_iso: startIso, 
          end_iso: endIso 
        });
      }
    },
    refetchInterval: 30000, // Refresh every 30 seconds
    enabled: filterType === 'preset' || (!!customStartDate && !!customEndDate),
  });

  // Handle network changes - refresh data when network switches
  const [previousNetwork, setPreviousNetwork] = useState<string | null>(null);
  
  useEffect(() => {
    if (currentNetwork && previousNetwork && currentNetwork !== previousNetwork) {
      console.log(`Network changed from ${previousNetwork} to ${currentNetwork}`);
      // Refresh all data queries when network changes
      queryClient.invalidateQueries({ queryKey: ["recentMetrics"] });
      queryClient.invalidateQueries({ queryKey: ["uptimeStats"] });
      queryClient.invalidateQueries({ queryKey: ["currentStatus"] });
    }
    if (currentNetwork) {
      setPreviousNetwork(currentNetwork);
    }
  }, [currentNetwork, previousNetwork, queryClient]);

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
      
      // Force refresh of data after successful speed test
      await queryClient.invalidateQueries({ queryKey: ["recentMetrics"] });
      await queryClient.invalidateQueries({ queryKey: ["currentStatus"] });
    } catch (error) {
      console.error("Speed test failed:", error);
    } finally {
      setIsRunningSpeedTest(false);
    }
  };

  const getLatestDownload = () => {
    const metrics = recentMetrics || [];
    const speedMetric = metrics.find(m => m.download_mbps !== null && m.download_mbps !== undefined);
    return speedMetric ? `${speedMetric.download_mbps!.toFixed(1)} Mbps` : "N/A";
  };

  const getLatestUpload = () => {
    const metrics = recentMetrics || [];
    const speedMetric = metrics.find(m => m.upload_mbps !== null && m.upload_mbps !== undefined);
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
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex flex-col">
            <h2 className="text-lg font-semibold text-black">ConnectionKeeper</h2>
            <p className="text-sm text-gray-600">
              Network: <span className="font-medium text-black">{currentNetwork || "Detecting..."}</span>
            </p>
          </div>
          
          {/* Filter Type Toggle */}
          <div className="flex items-center bg-white border-2 border-black rounded-lg overflow-hidden">
            <button
              onClick={() => setFilterType('preset')}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                filterType === 'preset'
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-gray-100'
              }`}
            >
              Preset
            </button>
            <button
              onClick={() => {
                setFilterType('custom');
                if (!customStartDate || !customEndDate) {
                  initializeCustomDates();
                }
              }}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                filterType === 'custom'
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-gray-100'
              }`}
            >
              Custom
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        {filterType === 'preset' ? (
          <div className="flex justify-end">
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
        ) : (
          <div className="flex flex-col sm:flex-row gap-4 justify-end">
            <div className="flex flex-col">
              <label className="text-sm font-medium text-black mb-1">From</label>
              <input
                type="datetime-local"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-3 py-2 bg-white border-2 border-black rounded-lg text-black"
              />
            </div>
            <div className="flex flex-col">
              <label className="text-sm font-medium text-black mb-1">To</label>
              <input
                type="datetime-local"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-3 py-2 bg-white border-2 border-black rounded-lg text-black"
              />
            </div>
          </div>
        )}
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
            Next speed test: <span className="text-black font-bold">{countdown}</span>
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