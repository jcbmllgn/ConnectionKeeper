# ConnectionKeeper

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Release](https://img.shields.io/github/v/release/jcbmllgn/ConnectionKeeper)](https://github.com/jcbmllgn/ConnectionKeeper/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/jcbmllgn/ConnectionKeeper/total)](https://github.com/jcbmllgn/ConnectionKeeper/releases)

A desktop application for monitoring internet connection performance built with Tauri and React.

## 📥 Download

### Latest Release
**[⬇️ Download ConnectionKeeper](https://github.com/jcbmllgn/ConnectionKeeper/releases/latest)**

Choose your platform:
- **🍎 macOS**: Download `.dmg` file and drag to Applications
- **🪟 Windows**: Download `.exe` installer and run
- **🐧 Linux**: Download `.AppImage`, make executable (`chmod +x`), and run

### System Requirements
- **macOS**: 10.15+ (Catalina or later)
- **Windows**: 10 or later
- **Linux**: GTK 3.24+

## Features

- **Real-time monitoring**: Continuous ping monitoring every 10 seconds
- **Speed tests**: Automated speed tests every 30 minutes with manual trigger option
- **Historical data**: View connection metrics over 1 hour, 24 hours, 7 days, or 30 days
- **Uptime tracking**: Calculate and display connection uptime percentage
- **Persistent storage**: SQLite database for metric history
- **Performance optimized**: ~10MB bundle size using Tauri

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher)
- [Rust](https://rustup.rs/) (latest stable)

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

### Running the Application

**Development mode:**
```bash
npm run tauri:dev
```

**Build for production:**
```bash  
npm run tauri:build
```

### Database Setup

The application automatically creates and manages a SQLite database (`connection_keeper.db`) on first run.

## Architecture

- **Backend**: Rust with Tauri for system integration and SQLite for data persistence
- **Frontend**: React 19 + TypeScript with Tailwind CSS v4 for styling
- **Charts**: Recharts for data visualization
- **Data fetching**: TanStack Query for efficient data management

## Color Scheme

The application uses a clean black and white interface with earth tone accents:
- **Status**: Forest Green (#1B5E20) / Terra Cotta (#B71C1C)
- **Uptime**: Clay (#8D6E63)
- **Latency**: Sage (#689F38)
- **Download**: Burnt Orange (#E65100)
- **Upload**: Warm Sand (#BF8C00)
