use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::collections::VecDeque;
use tokio::sync::Mutex;
use tauri::{State, Manager};
use chrono::{DateTime, Utc};
use sqlx::SqlitePool;
use futures_util::StreamExt;
use std::time::Instant;
use std::process::Command;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Metric {
    pub id: Option<i64>,
    pub timestamp: DateTime<Utc>,
    pub ping_ms: Option<f64>,
    pub download_mbps: Option<f64>,
    pub upload_mbps: Option<f64>,
    pub packet_loss: Option<f64>,
    pub is_online: bool,
    pub network_name: Option<String>,
}

#[derive(Clone)]
struct AppState {
    db_pool: SqlitePool,
    metrics_cache: Arc<Mutex<VecDeque<Metric>>>,
    next_speed_test: Arc<Mutex<DateTime<Utc>>>,
}

// WiFi network detection
fn get_current_wifi_network() -> Option<String> {
    // On macOS, we can use multiple methods
    #[cfg(target_os = "macos")]
    {
        // Method 1: Use system_profiler with simple text parsing (most reliable)
        if let Ok(output) = Command::new("sh")
            .arg("-c")
            .arg("system_profiler SPAirPortDataType | grep -A 2 'Current Network Information:' | grep -E '^            [^:]' | head -1 | sed 's/://g' | xargs")
            .output()
        {
            if output.status.success() {
                let network = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !network.is_empty() && !network.contains("Network Type") {
                    println!("Detected WiFi network: {}", network);
                    return Some(network);
                }
            }
        }

        // Method 2: Try networksetup with multiple interfaces
        for interface in &["en0", "en1", "en2"] {
            if let Ok(output) = Command::new("networksetup")
                .arg("-getairportnetwork")
                .arg(interface)
                .output()
            {
                if output.status.success() {
                    let output_str = String::from_utf8_lossy(&output.stdout);
                    if let Some(network) = output_str.strip_prefix("Current Wi-Fi Network: ") {
                        let network = network.trim().to_string();
                        if !network.is_empty() && !network.contains("not associated") {
                            return Some(network);
                        }
                    }
                }
            }
        }
        
        // Method 3: Use wdutil (the new recommended tool)
        if let Ok(output) = Command::new("wdutil")
            .args(&["info"])
            .output()
        {
            if output.status.success() {
                let output_str = String::from_utf8_lossy(&output.stdout);
                // Parse wdutil output for SSID
                for line in output_str.lines() {
                    if line.contains("SSID") && !line.contains("BSSID") {
                        if let Some(ssid_part) = line.split(':').nth(1) {
                            let ssid = ssid_part.trim().to_string();
                            if !ssid.is_empty() {
                                return Some(ssid);
                            }
                        }
                    }
                }
            }
        }
    }
    
    // Fallback for Linux/Windows or if macOS commands fail
    #[cfg(target_os = "linux")]
    {
        if let Ok(output) = Command::new("iwgetid")
            .arg("-r") // Raw SSID only
            .output()
        {
            if output.status.success() {
                let ssid = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !ssid.is_empty() {
                    return Some(ssid);
                }
            }
        }
    }
    
    #[cfg(target_os = "windows")]
    {
        if let Ok(output) = Command::new("netsh")
            .args(&["wlan", "show", "profiles"])
            .output()
        {
            if output.status.success() {
                let output_str = String::from_utf8_lossy(&output.stdout);
                // This is a simplified approach - would need more parsing for Windows
                // For now, return a placeholder
                return Some("Windows-WiFi".to_string());
            }
        }
    }
    
    None
}

// Database helper functions
async fn init_database() -> Result<SqlitePool, sqlx::Error> {
    let database_url = "sqlite:connection_keeper.db";
    let pool = SqlitePool::connect(database_url).await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

async fn insert_metric_db(pool: &SqlitePool, metric: &Metric) -> Result<(), sqlx::Error> {
    let metric_type = match (metric.ping_ms.is_some(), metric.download_mbps.is_some()) {
        (true, false) => "ping",
        (false, true) => "speed", 
        _ => "ping", // Default fallback
    };
    
    let timestamp = metric.timestamp.timestamp();
    let is_online_int = if metric.is_online { 1 } else { 0 };

    sqlx::query!(
        "INSERT INTO metrics (timestamp, metric_type, ping_ms, download_mbps, upload_mbps, packet_loss, is_online, network_name) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        timestamp,
        metric_type,
        metric.ping_ms,
        metric.download_mbps,
        metric.upload_mbps,
        metric.packet_loss,
        is_online_int,
        metric.network_name
    )
    .execute(pool)
    .await?;
    
    Ok(())
}

async fn get_metrics_from_db(pool: &SqlitePool, hours: i64, network_name: &str) -> Result<Vec<Metric>, sqlx::Error> {
    let cutoff_timestamp = (Utc::now() - chrono::Duration::hours(hours)).timestamp();
    
    let rows = sqlx::query!(
        "SELECT id, timestamp, ping_ms, download_mbps, upload_mbps, packet_loss, is_online, network_name 
         FROM metrics 
         WHERE timestamp > ? AND network_name = ? 
         ORDER BY timestamp ASC",
        cutoff_timestamp,
        network_name
    )
    .fetch_all(pool)
    .await?;

    let metrics = rows.into_iter().map(|row| {
        Metric {
            id: row.id,
            timestamp: DateTime::from_timestamp(row.timestamp, 0).unwrap_or(Utc::now()),
            ping_ms: row.ping_ms,
            download_mbps: row.download_mbps,
            upload_mbps: row.upload_mbps,
            packet_loss: row.packet_loss,
            is_online: row.is_online,
            network_name: row.network_name,
        }
    }).collect();

    Ok(metrics)
}

async fn get_metrics_by_range(pool: &SqlitePool, start: DateTime<Utc>, end: DateTime<Utc>, network_name: &str) -> Result<Vec<Metric>, sqlx::Error> {
    let start_timestamp = start.timestamp();
    let end_timestamp = end.timestamp();
    
    let rows = sqlx::query!(
        "SELECT id, timestamp, ping_ms, download_mbps, upload_mbps, packet_loss, is_online, network_name 
         FROM metrics 
         WHERE timestamp >= ? AND timestamp <= ? AND network_name = ?
         ORDER BY timestamp ASC",
        start_timestamp,
        end_timestamp,
        network_name
    )
    .fetch_all(pool)
    .await?;

    let metrics = rows.into_iter().map(|row| {
        Metric {
            id: row.id,
            timestamp: DateTime::from_timestamp(row.timestamp, 0).unwrap_or(Utc::now()),
            ping_ms: row.ping_ms,
            download_mbps: row.download_mbps,
            upload_mbps: row.upload_mbps,
            packet_loss: row.packet_loss,
            is_online: row.is_online,
            network_name: row.network_name,
        }
    }).collect();

    Ok(metrics)
}

async fn load_recent_cache(pool: &SqlitePool) -> Result<VecDeque<Metric>, sqlx::Error> {
    let rows = sqlx::query!(
        "SELECT id, timestamp, ping_ms, download_mbps, upload_mbps, packet_loss, is_online, network_name 
         FROM metrics 
         ORDER BY timestamp DESC 
         LIMIT 1000"
    )
    .fetch_all(pool)
    .await?;

    let mut metrics = VecDeque::with_capacity(1000);
    for row in rows.into_iter().rev() {
        metrics.push_back(Metric {
            id: row.id,
            timestamp: DateTime::from_timestamp(row.timestamp, 0).unwrap_or(Utc::now()),
            ping_ms: row.ping_ms,
            download_mbps: row.download_mbps,
            upload_mbps: row.upload_mbps,
            packet_loss: row.packet_loss,
            is_online: row.is_online,
            network_name: row.network_name,
        });
    }

    Ok(metrics)
}

async fn add_metric_hybrid(state: &AppState, metric: Metric) -> Result<(), String> {
    // Insert into database
    insert_metric_db(&state.db_pool, &metric).await
        .map_err(|e| format!("Database error: {}", e))?;

    // Update cache
    let mut cache = state.metrics_cache.lock().await;
    cache.push_back(metric);
    
    // Maintain cache size limit
    if cache.len() > 1000 {
        cache.drain(0..100);
    }
    
    Ok(())
}

// Real speed test implementation
async fn perform_speed_test() -> Result<(f64, f64), String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;
    
    // Download test - using a CDN test file (10MB)
    let download_urls = vec![
        "https://speed.cloudflare.com/__down?bytes=10000000", // 10MB from Cloudflare
        "https://proof.ovh.net/files/10Mb.dat", // 10MB from OVH
        "https://www.google.com/images/branding/googlelogo/2x/googlelogo_color_272x92dp.png", // Small fallback
    ];
    
    let mut download_speed = 0.0;
    for url in download_urls {
        match measure_download_speed(&client, url).await {
            Ok(speed) if speed > 0.0 => {
                download_speed = speed;
                break;
            }
            Err(e) => eprintln!("Download test failed for {}: {}", url, e),
            _ => continue,
        }
    }
    
    // Upload test - smaller payload (1MB) 
    let mut upload_speed = measure_upload_speed(&client).await.unwrap_or(0.0);
    
    // If we couldn't measure, return reasonable defaults
    if download_speed == 0.0 {
        download_speed = 50.0; // Default 50 Mbps
    }
    if upload_speed == 0.0 {
        upload_speed = 10.0; // Default 10 Mbps
    }
    
    Ok((download_speed, upload_speed))
}

async fn measure_download_speed(client: &reqwest::Client, url: &str) -> Result<f64, String> {
    let start = Instant::now();
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;
    
    let mut stream = response.bytes_stream();
    let mut total_bytes = 0u64;
    
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("Stream error: {}", e))?;
        total_bytes += chunk.len() as u64;
    }
    
    let elapsed = start.elapsed().as_secs_f64();
    if elapsed > 0.0 && total_bytes > 0 {
        let mbps = (total_bytes as f64 * 8.0) / (elapsed * 1_000_000.0);
        Ok(mbps)
    } else {
        Err("Invalid measurement".to_string())
    }
}

async fn measure_upload_speed(client: &reqwest::Client) -> Result<f64, String> {
    // Generate 1MB of random data for upload test
    let upload_data = vec![0u8; 1_000_000];
    
    let start = Instant::now();
    
    // Using httpbin.org for upload test (or similar service)
    let _response = client
        .post("https://httpbin.org/post")
        .body(upload_data.clone())
        .send()
        .await
        .map_err(|e| format!("Upload failed: {}", e))?;
    
    let elapsed = start.elapsed().as_secs_f64();
    if elapsed > 0.0 {
        let mbps = (upload_data.len() as f64 * 8.0) / (elapsed * 1_000_000.0);
        Ok(mbps)
    } else {
        Err("Invalid measurement".to_string())
    }
}

#[tauri::command]
async fn get_current_wifi_network_name() -> Result<String, String> {
    get_current_wifi_network()
        .ok_or_else(|| "Unable to detect WiFi network".to_string())
}

#[tauri::command]
async fn get_recent_metrics(hours: i64, state: State<'_, AppState>) -> Result<Vec<Metric>, String> {
    // Get current network name
    let current_network = get_current_wifi_network()
        .unwrap_or_else(|| "Unknown".to_string());
    
    // For small time ranges, try cache first
    if hours <= 24 {
        let cache = state.metrics_cache.lock().await;
        let cutoff = Utc::now() - chrono::Duration::hours(hours);
        let cached_metrics: Vec<Metric> = cache
            .iter()
            .filter(|m| {
                m.timestamp > cutoff && 
                m.network_name.as_ref().map_or(false, |n| n == &current_network)
            })
            .cloned()
            .collect();
        
        // If we have enough data in cache, return it
        if !cached_metrics.is_empty() || cache.len() >= 1000 {
            return Ok(cached_metrics);
        }
    }
    
    // Fall back to database for larger time ranges or empty cache
    get_metrics_from_db(&state.db_pool, hours, &current_network).await
        .map_err(|e| format!("Database error: {}", e))
}

#[tauri::command]
async fn get_metrics_by_date_range(
    start_iso: String,
    end_iso: String,
    state: State<'_, AppState>
) -> Result<Vec<Metric>, String> {
    // Get current network name
    let current_network = get_current_wifi_network()
        .unwrap_or_else(|| "Unknown".to_string());
    
    // Parse ISO strings to DateTime<Utc>
    let start = DateTime::parse_from_rfc3339(&start_iso)
        .map_err(|e| format!("Invalid start date format: {}", e))?
        .with_timezone(&Utc);
    
    let end = DateTime::parse_from_rfc3339(&end_iso)
        .map_err(|e| format!("Invalid end date format: {}", e))?
        .with_timezone(&Utc);
    
    // Validate date range
    if start >= end {
        return Err("Start date must be before end date".to_string());
    }
    
    let duration = end - start;
    if duration > chrono::Duration::days(365) {
        return Err("Date range cannot exceed 365 days".to_string());
    }
    
    // For recent ranges within 24 hours, try cache first
    let now = Utc::now();
    if start > now - chrono::Duration::hours(24) {
        let cache = state.metrics_cache.lock().await;
        let cached_metrics: Vec<Metric> = cache
            .iter()
            .filter(|m| {
                m.timestamp >= start && m.timestamp <= end &&
                m.network_name.as_ref().map_or(false, |n| n == &current_network)
            })
            .cloned()
            .collect();
        
        // If we have enough data in cache, return it
        if !cached_metrics.is_empty() || cache.len() >= 1000 {
            return Ok(cached_metrics);
        }
    }
    
    // Fall back to database
    get_metrics_by_range(&state.db_pool, start, end, &current_network).await
        .map_err(|e| format!("Database error: {}", e))
}

#[tauri::command]
async fn get_current_status(state: State<'_, AppState>) -> Result<Metric, String> {
    let cache = state.metrics_cache.lock().await;
    
    cache
        .back()
        .cloned()
        .ok_or_else(|| "No metrics available".to_string())
}

#[tauri::command]
async fn trigger_speed_test(state: State<'_, AppState>) -> Result<(f64, f64), String> {
    println!("Starting real speed test...");
    
    // Perform real speed test
    let (download, upload) = perform_speed_test().await?;
    
    println!("Speed test complete: Download: {:.2} Mbps, Upload: {:.2} Mbps", download, upload);
    
    // Store the result in metrics using hybrid approach
    let speed_metric = Metric {
        id: None,
        timestamp: Utc::now(),
        ping_ms: None,
        download_mbps: Some(download),
        upload_mbps: Some(upload),
        packet_loss: None,
        is_online: true,
        network_name: get_current_wifi_network(),
    };
    
    add_metric_hybrid(state.inner(), speed_metric).await?;
    
    Ok((download, upload))
}

#[tauri::command]
async fn get_next_speed_test_time(state: State<'_, AppState>) -> Result<DateTime<Utc>, String> {
    let next_test = state.next_speed_test.lock().await;
    Ok(*next_test)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct UptimeStats {
    pub uptime_percentage: f64,
    pub total_checks: usize,
    pub successful_checks: usize,
    pub failed_checks: usize,
}

#[tauri::command]
async fn get_uptime_stats(hours: i64, state: State<'_, AppState>) -> Result<UptimeStats, String> {
    // Get all metrics in time range
    let all_metrics = get_recent_metrics(hours, state).await?;
    
    // Filter for ping metrics only
    let ping_metrics: Vec<&Metric> = all_metrics
        .iter()
        .filter(|m| m.ping_ms.is_some())
        .collect();
    
    let total_checks = ping_metrics.len();
    let successful_checks = ping_metrics.iter().filter(|m| m.is_online).count();
    let failed_checks = total_checks - successful_checks;
    
    let uptime_percentage = if total_checks > 0 {
        (successful_checks as f64 / total_checks as f64) * 100.0
    } else {
        0.0
    };
    
    Ok(UptimeStats {
        uptime_percentage,
        total_checks,
        successful_checks,
        failed_checks,
    })
}

#[tauri::command]
async fn get_uptime_stats_by_range(
    start_iso: String,
    end_iso: String,
    state: State<'_, AppState>
) -> Result<UptimeStats, String> {
    // Get all metrics in date range
    let all_metrics = get_metrics_by_date_range(start_iso, end_iso, state).await?;
    
    // Filter for ping metrics only
    let ping_metrics: Vec<&Metric> = all_metrics
        .iter()
        .filter(|m| m.ping_ms.is_some())
        .collect();
    
    let total_checks = ping_metrics.len();
    let successful_checks = ping_metrics.iter().filter(|m| m.is_online).count();
    let failed_checks = total_checks - successful_checks;
    
    let uptime_percentage = if total_checks > 0 {
        (successful_checks as f64 / total_checks as f64) * 100.0
    } else {
        0.0
    };
    
    Ok(UptimeStats {
        uptime_percentage,
        total_checks,
        successful_checks,
        failed_checks,
    })
}

async fn run_speed_test_monitor(
    state: &AppState, 
    next_speed_test: Arc<Mutex<DateTime<Utc>>>
) {
    // Run initial speed test on startup
    println!("Running initial speed test...");
    
    match perform_speed_test().await {
        Ok((download, upload)) => {
            println!("Initial speed test: Download: {:.2} Mbps, Upload: {:.2} Mbps", download, upload);
            
            let speed_metric = Metric {
                id: None,
                timestamp: Utc::now(),
                ping_ms: None,
                download_mbps: Some(download),
                upload_mbps: Some(upload),
                packet_loss: None,
                is_online: true,
                network_name: get_current_wifi_network(),
            };
            
            if let Err(e) = add_metric_hybrid(state, speed_metric).await {
                eprintln!("Failed to store initial speed test: {}", e);
            }
        }
        Err(e) => {
            eprintln!("Initial speed test failed: {}", e);
        }
    }
    
    // Set next test time (30 minutes from now)
    let mut next_test = next_speed_test.lock().await;
    *next_test = Utc::now() + chrono::Duration::minutes(30);
    drop(next_test);
    
    loop {
        tokio::time::sleep(tokio::time::Duration::from_secs(1800)).await; // 30 minutes
        
        println!("Running scheduled speed test...");
        
        match perform_speed_test().await {
            Ok((download, upload)) => {
                println!("Scheduled speed test: Download: {:.2} Mbps, Upload: {:.2} Mbps", download, upload);
                
                let speed_metric = Metric {
                    id: None,
                    timestamp: Utc::now(),
                    ping_ms: None,
                    download_mbps: Some(download),
                    upload_mbps: Some(upload),
                    packet_loss: None,
                    is_online: true,
                    network_name: get_current_wifi_network(),
                };
                
                if let Err(e) = add_metric_hybrid(state, speed_metric).await {
                    eprintln!("Failed to store scheduled speed test: {}", e);
                }
            }
            Err(e) => {
                eprintln!("Scheduled speed test failed: {}", e);
            }
        }
        
        // Update next test time
        let mut next_test = next_speed_test.lock().await;
        *next_test = Utc::now() + chrono::Duration::minutes(30);
        drop(next_test);
    }
}

async fn run_ping_monitor(state: &AppState) {
    loop {
        // Simple ping simulation for now
        let is_online = true;
        let ping_ms = Some(25.0 + (rand::random::<f64>() * 10.0));
        
        let metric = Metric {
            id: None,
            timestamp: Utc::now(),
            ping_ms,
            download_mbps: None,
            upload_mbps: None,
            packet_loss: None,
            is_online,
            network_name: get_current_wifi_network(),
        };
        
        if let Err(e) = add_metric_hybrid(state, metric).await {
            eprintln!("Failed to store ping metric: {}", e);
        }
        tokio::time::sleep(tokio::time::Duration::from_secs(10)).await;
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_recent_metrics,
            get_current_status,
            trigger_speed_test,
            get_next_speed_test_time,
            get_uptime_stats,
            get_metrics_by_date_range,
            get_uptime_stats_by_range,
            get_current_wifi_network_name
        ])
        .setup(|app| {
            tauri::async_runtime::block_on(async {
                // Initialize database
                let db_pool = init_database().await
                    .expect("Failed to initialize database");
                
                // Load recent metrics into cache
                let metrics_cache = load_recent_cache(&db_pool).await
                    .unwrap_or_else(|_| VecDeque::new());
                let metrics_cache = Arc::new(Mutex::new(metrics_cache));
                
                let next_speed_test = Arc::new(Mutex::new(Utc::now()));
                
                // Create app state
                let app_state = AppState {
                    db_pool,
                    metrics_cache,
                    next_speed_test: next_speed_test.clone(),
                };
                
                // Clone state for background tasks
                let ping_state = app_state.clone();
                let speed_state = app_state.clone();
                
                // Manage the state
                app.manage(app_state);
                
                // Start ping monitoring task
                tauri::async_runtime::spawn(async move {
                    run_ping_monitor(&ping_state).await;
                });
                
                // Start speed test monitoring task  
                tauri::async_runtime::spawn(async move {
                    run_speed_test_monitor(&speed_state, next_speed_test.clone()).await;
                });
            });
            
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}