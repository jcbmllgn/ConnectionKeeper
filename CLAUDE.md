# ConnectionKeeper - Project Context

## Architecture Overview
- **Desktop App**: Tauri (Rust backend) + React frontend
- **Data Storage**: In-memory Vec<Metric> (no SQLite implemented yet)  
- **Monitoring**: Separate async tasks for ping (10s) vs speed tests (30min)
- **Performance**: ~10MB bundle vs 85MB+ Electron equivalent

## Key Design Decisions

### Data Model
```rust
struct Metric {
    timestamp: DateTime<Utc>,
    ping_ms: Option<f64>,        // From ping monitoring  
    download_mbps: Option<f64>,  // From speed tests only
    upload_mbps: Option<f64>,    // From speed tests only
    is_online: bool,             // Connectivity status
}
```

### Monitoring Strategy  
- **Ping tests**: Every 10 seconds (continuous connectivity/latency)
- **Speed tests**: On startup + every 30 minutes (bandwidth measurement)
- **Uptime calculation**: `(successful_pings / total_pings) * 100`

### Critical Implementation Details
1. **Two separate async tasks**: `run_ping_monitor()` vs `run_speed_test_monitor()`
2. **Mock data**: Speed tests return hardcoded (75.5, 12.3) - needs real implementation
3. **Memory management**: Keeps last 1000 metrics, drains oldest 100 when exceeded
4. **Time ranges**: 1hr/24hr/7d/30d filters for all historical views

### Frontend Architecture
- **React Query**: All backend communication with smart caching
- **Live updates**: Countdown timer via useEffect + setInterval (1s)
- **Responsive design**: 5-card status grid, responsive charts
- **Time filtering**: Single `selectedTimeRange` state drives all historical queries

## Technical Stack
- **Backend**: Rust + Tauri 2 + tokio + chrono + rand
- **Frontend**: React 19 + TypeScript + Tailwind v4 + Recharts + React Query
- **Styling**: Tailwind v4 with `@tailwindcss/vite` plugin (no PostCSS)

## Known Limitations
- No persistent storage (data lost on restart)
- Mock speed test data (not real network measurements)  
- No real ping implementation (uses simulated 25-35ms range)
- No system tray or notifications yet

## Development Notes
- Run: `npm run tauri:dev` 
- First build takes 2-3min (Rust compilation), subsequent builds <30s
- Hot reload works for React, Rust changes require restart

## Git
- don't use emojis in commit messages

## Releases
- GitHub Actions automatically builds cross-platform releases when you push a tag (`git tag v1.0.0 && git push origin v1.0.0`)
- Creates `.dmg` (macOS), `.exe` (Windows), and `.AppImage` (Linux) installers
- Releases are drafted automatically and need manual publishing from GitHub UI
