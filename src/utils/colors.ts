// Earth tone color palette for metrics
export const METRIC_COLORS = {
  status: {
    online: '#1B5E20',    // Forest Green
    offline: '#B71C1C',   // Terra Cotta
  },
  uptime: '#8D6E63',      // Clay
  latency: '#689F38',     // Sage
  download: '#E65100',    // Burnt Orange
  upload: '#BF8C00',      // Warm Sand
};

// Color helper functions
export const getStatusColor = (isOnline: boolean) => 
  isOnline ? METRIC_COLORS.status.online : METRIC_COLORS.status.offline;

export const getMetricColor = (metric: 'uptime' | 'latency' | 'download' | 'upload') => 
  METRIC_COLORS[metric];