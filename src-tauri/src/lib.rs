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
async fn trigger_speed_test() -> Result<(f64, f64), String> {
    // Mock speed test for now
    Ok((75.5, 12.3))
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
    let metrics_clone = metrics.clone();
    
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState { metrics })
        .invoke_handler(tauri::generate_handler![
            get_recent_metrics,
            get_current_status,
            trigger_speed_test
        ])
        .setup(move |_app| {
            // Start background monitoring task
            tauri::async_runtime::spawn(async move {
                run_ping_monitor(metrics_clone).await;
            });
            
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}