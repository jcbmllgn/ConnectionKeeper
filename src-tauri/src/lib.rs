use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tauri::State;
use chrono::{DateTime, Utc};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Metric {
    pub id: Option<i64>,
    pub timestamp: DateTime<Utc>,
    pub ping_ms: Option<f64>,
    pub download_mbps: Option<f64>,
    pub upload_mbps: Option<f64>,
    pub packet_loss: Option<f64>,
    pub is_online: bool,
}

struct AppState {
    metrics: Arc<Mutex<Vec<Metric>>>,
    next_speed_test: Arc<Mutex<DateTime<Utc>>>,
}

#[tauri::command]
async fn get_recent_metrics(hours: i64, state: State<'_, AppState>) -> Result<Vec<Metric>, String> {
    let metrics = state.metrics.lock().await;
    let cutoff = Utc::now() - chrono::Duration::hours(hours);
    
    Ok(metrics
        .iter()
        .filter(|m| m.timestamp > cutoff)
        .cloned()
        .collect())
}

#[tauri::command]
async fn get_current_status(state: State<'_, AppState>) -> Result<Metric, String> {
    let metrics = state.metrics.lock().await;
    
    metrics
        .last()
        .cloned()
        .ok_or_else(|| "No metrics available".to_string())
}

#[tauri::command]
async fn trigger_speed_test(state: State<'_, AppState>) -> Result<(f64, f64), String> {
    // Mock speed test for now
    let (download, upload) = (75.5, 12.3);
    
    // Store the result in metrics
    let speed_metric = Metric {
        id: None,
        timestamp: Utc::now(),
        ping_ms: None,
        download_mbps: Some(download),
        upload_mbps: Some(upload),
        packet_loss: None,
        is_online: true,
    };
    
    let mut metrics_lock = state.metrics.lock().await;
    metrics_lock.push(speed_metric);
    
    // Keep only last 1000 metrics in memory
    if metrics_lock.len() > 1000 {
        metrics_lock.drain(0..100);
    }
    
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
    let metrics = state.metrics.lock().await;
    let cutoff = Utc::now() - chrono::Duration::hours(hours);
    
    let ping_metrics: Vec<&Metric> = metrics
        .iter()
        .filter(|m| m.timestamp > cutoff && m.ping_ms.is_some())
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
    metrics: Arc<Mutex<Vec<Metric>>>, 
    next_speed_test: Arc<Mutex<DateTime<Utc>>>
) {
    // Run initial speed test on startup
    println!("Running initial speed test...");
    let (download, upload) = (75.5, 12.3); // Mock for now
    
    let speed_metric = Metric {
        id: None,
        timestamp: Utc::now(),
        ping_ms: None,
        download_mbps: Some(download),
        upload_mbps: Some(upload),
        packet_loss: None,
        is_online: true,
    };
    
    let mut metrics_lock = metrics.lock().await;
    metrics_lock.push(speed_metric);
    drop(metrics_lock);
    
    // Set next test time (30 minutes from now)
    let mut next_test = next_speed_test.lock().await;
    *next_test = Utc::now() + chrono::Duration::minutes(30);
    drop(next_test);
    
    loop {
        tokio::time::sleep(tokio::time::Duration::from_secs(1800)).await; // 30 minutes
        
        println!("Running scheduled speed test...");
        let (download, upload) = (75.5, 12.3); // Mock for now
        
        let speed_metric = Metric {
            id: None,
            timestamp: Utc::now(),
            ping_ms: None,
            download_mbps: Some(download),
            upload_mbps: Some(upload),
            packet_loss: None,
            is_online: true,
        };
        
        let mut metrics_lock = metrics.lock().await;
        metrics_lock.push(speed_metric);
        drop(metrics_lock);
        
        // Update next test time
        let mut next_test = next_speed_test.lock().await;
        *next_test = Utc::now() + chrono::Duration::minutes(30);
        drop(next_test);
    }
}

async fn run_ping_monitor(metrics: Arc<Mutex<Vec<Metric>>>) {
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
        };
        
        let mut metrics_lock = metrics.lock().await;
        metrics_lock.push(metric);
        
        // Keep only last 1000 metrics in memory
        if metrics_lock.len() > 1000 {
            metrics_lock.drain(0..100);
        }
        
        drop(metrics_lock);
        tokio::time::sleep(tokio::time::Duration::from_secs(10)).await;
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let metrics = Arc::new(Mutex::new(Vec::new()));
    let next_speed_test = Arc::new(Mutex::new(Utc::now()));
    
    let metrics_clone = metrics.clone();
    let next_speed_test_clone = next_speed_test.clone();
    let metrics_clone2 = metrics.clone();
    
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState { 
            metrics, 
            next_speed_test 
        })
        .invoke_handler(tauri::generate_handler![
            get_recent_metrics,
            get_current_status,
            trigger_speed_test,
            get_next_speed_test_time,
            get_uptime_stats
        ])
        .setup(move |_app| {
            // Start ping monitoring task
            tauri::async_runtime::spawn(async move {
                run_ping_monitor(metrics_clone).await;
            });
            
            // Start speed test monitoring task
            tauri::async_runtime::spawn(async move {
                run_speed_test_monitor(metrics_clone2, next_speed_test_clone).await;
            });
            
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}