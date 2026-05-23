# Nebula Auctions - Real-Time Premium Bidding Platform

Nebula Auctions is a high-performance, beautiful, and secure real-time auction platform. It is structured as a monorepo featuring a Vite + React frontend (optimized for Vercel deployment) and a Go backend (designed for Fly.io/Railway deployment) with native, thread-safe WebSockets for instant outbid updates.

## 🚀 Key Features

- **Real-Time Bids Feed**: Native Go WebSockets stream new bids instantly to active room clients without manual page refreshing.
- **ACID Transactional Bidding**: Bids are committed via transactional REST requests ensuring perfect thread safety, balance checks, and timestamp validation.
- **Auto-Outbid Balance Refunds**: When a bidder is outbid by another user, the outbid user's balance is automatically refunded and synchronized on their screen in real-time.
- **Custom JWT-in-Cookie Sessions**: Session tokens are generated securely on the backend and set as `HttpOnly`, `SameSite=Lax` cookies to prevent XSS and CSRF.
- **Premium Glassmorphic Design System**: Curated dark-mode theme utilizing modern HSL color tokens, multi-layered shadows, smooth micro-animations, and responsive glass panels.

---

## 📁 Repository Structure

```text
Auction/
├── backend/                  # Go Backend Service
│   ├── cmd/
│   │   └── server/main.go    # Main application entry point
│   ├── internal/
│   │   ├── auth/             # Custom JWT handlers, secure cookies, and auth middleware
│   │   ├── database/         # Postgres pool connector and schema auto-migration manager
│   │   ├── handlers/         # REST API endpoints (users, listings, bids)
│   │   ├── models/           # Go structs matching the DB schema
│   │   └── websocket/        # Thread-safe multi-room WebSocket hub
│   ├── go.mod
│   └── go.sum
├── frontend/                 # Vite + React Frontend
│   ├── src/
│   │   ├── components/       # High-fidelity UI elements (Glassmorphism card, modals, navbar)
│   │   ├── context/          # Global Auth context and API configuration
│   │   ├── hooks/            # Lifecycle management hook for WebSockets
│   │   ├── styles/           # CSS modules stylesheet variables
│   │   ├── utils/            # Currency formatting helper
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── docker-compose.yml        # Multi-container local database setup
└── README.md                 # Setup and GitHub linkage guide
```

---

## 🛠️ Local Development Setup

To run this project locally, you will need **Docker Desktop**, **Go 1.22+**, and **Node.js 18+** installed.

### 1. Launch the Database
Start a local PostgreSQL container in the background:
```bash
docker-compose up -d
```
*This spins up a Postgres instance on `localhost:5432` with username `postgres`, password `postgres`, and database name `auction`.*

### 2. Start the Go Backend
Navigate to the `backend/` directory, fetch dependencies, and run the server:
```bash
cd backend
go run cmd/server/main.go
```
*The backend server will start on [http://localhost:8080](http://localhost:8080). It automatically loads `internal/database/schema.sql` to initialize your database tables and seed high-fidelity mock auction listings.*

### 3. Start the Vite React Frontend
In a separate terminal window, navigate to the `frontend/` directory, install packages, and boot the development server:
```bash
cd frontend
npm install
npm run dev
```
*Your React app will start on [http://localhost:5173](http://localhost:5173). Open this link in your browser to enter the bidding hub!*

---

## 🐙 Linking this Monorepo to GitHub

To link this completed local project directory to your personal GitHub account, follow these quick steps:

1. **Log in to GitHub**: Go to [github.com](https://github.com) and click **New Repository**.
2. **Configure Repository**:
   - Name: `Auction`
   - Keep it Public or Private as preferred.
   - **Crucial**: Do *not* check any options to initialize with a README, `.gitignore`, or License (as we already have a complete codebase).
   - Click **Create Repository**.
   - Copy the HTTPS remote URL (e.g., `https://github.com/your-username/Auction.git`).
3. **Execute Commands in Terminal**: Open your terminal in the root `Auction/` directory and run:
   ```bash
   # Add your files to tracking
   git add .

   # Commit the files
   git commit -m "Initial commit: High-fidelity real-time auction app"

   # Rename default branch to main
   git branch -M main

   # Link your local repo to GitHub
   git remote add origin https://github.com/your-username/Auction.git

   # Push to main branch
   git push -u origin main
   ```