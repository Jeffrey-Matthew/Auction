package main

import (
	"log"
	"net/http"
	"os"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jeffenzio/auction/backend/internal/auth"
	"github.com/jeffenzio/auction/backend/internal/database"
	"github.com/jeffenzio/auction/backend/internal/handlers"
	"github.com/jeffenzio/auction/backend/internal/websocket"
)

func main() {
	log.Println("Starting real-time auction server...")

	// 1. Initialize Postgres Database
	db, err := database.InitDB()
	if err != nil {
		log.Fatalf("Critical error: Database initialization failed: %v", err)
	}
	defer db.Close()

	// 2. Setup router
	r := chi.NewRouter()

	// Standard middlewares
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)

	// Custom CORS middleware to support cookies + credentials
	r.Use(corsMiddleware)

	// 3. Define routes
	r.Route("/api", func(r chi.Router) {
		// Public Auth
		r.Post("/auth/register", handlers.HandleRegister)
		r.Post("/auth/login", handlers.HandleLogin)
		r.Post("/auth/logout", handlers.HandleLogout)
		r.Post("/auth/token", handlers.HandleGetToken) // JSON Bearer token for Battle Mode panels

		// Protected Auth
		r.Group(func(r chi.Router) {
			r.Use(auth.AuthMiddleware)
			r.Get("/auth/me", handlers.HandleMe)
		})

		// Public Auctions
		r.Get("/auctions", handlers.HandleListAuctions)
		r.Get("/auctions/{id}", handlers.HandleGetAuction)

		// Protected Auctions
		r.Group(func(r chi.Router) {
			r.Use(auth.AuthMiddleware)
			r.Post("/auctions", handlers.HandleCreateAuction)
			r.Post("/auctions/{id}/bid", handlers.HandlePlaceBid)
			r.Put("/auctions/{id}", handlers.HandleUpdateAuction)
			r.Delete("/auctions/{id}", handlers.HandleDeleteAuction)
		})
	})

	// WebSocket handler
	hub := websocket.GetHub()
	r.Get("/ws", func(w http.ResponseWriter, r *http.Request) {
		websocket.ServeWs(hub, w, r)
	})

	// 4. Start HTTP Server
	port := getEnv("PORT", "8080")
	log.Printf("Auction backend server running on http://localhost:%s", port)
	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatalf("Server failed to run: %v", err)
	}
}

// corsMiddleware handles CORS configuration, specifically allowing credentials for cookie session tokens
func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		// Allow local development origin and other pre-defined origins
		if origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		} else {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		}

		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Accept, Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization")

		// Handle OPTIONS preflight requests
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func getEnv(key, fallback string) string {
	if value, exists := os.LookupEnv(key); exists {
		return value
	}
	return fallback
}
