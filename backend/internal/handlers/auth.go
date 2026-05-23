package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"github.com/jeffenzio/auction/backend/internal/auth"
	"github.com/jeffenzio/auction/backend/internal/database"
	"github.com/jeffenzio/auction/backend/internal/models"
)

type RegisterRequest struct {
	Username string `json:"username"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginRequest struct {
	EmailOrUsername string `json:"email_or_username"`
	Password        string `json:"password"`
}

// HandleRegister handles new user registration
func HandleRegister(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	var req RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
		return
	}

	if req.Username == "" || req.Email == "" || req.Password == "" {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Username, email, and password are required"})
		return
	}

	// Hash password
	passwordHash, err := auth.HashPassword(req.Password)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to process password"})
		return
	}

	// Insert into DB
	var user models.User
	query := `
		INSERT INTO users (username, email, password_hash)
		VALUES ($1, $2, $3)
		RETURNING id, username, email, balance, is_admin, created_at
	`
	err = database.DB.QueryRow(query, req.Username, req.Email, passwordHash).Scan(
		&user.ID, &user.Username, &user.Email, &user.Balance, &user.IsAdmin, &user.CreatedAt,
	)

	if err != nil {
		// Simple unique constraint check
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": "Username or email already exists"})
		return
	}

	// Generate JWT and set cookie
	token, err := auth.GenerateJWT(user.ID, user.Username)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to create authentication session"})
		return
	}

	auth.SetAuthCookie(w, token)
	json.NewEncoder(w).Encode(user)
}

// HandleLogin handles user login
func HandleLogin(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
		return
	}

	var user models.User
	var passwordHash string

	query := `
		SELECT id, username, email, password_hash, balance, is_admin, created_at
		FROM users
		WHERE email = $1 OR username = $1
	`
	err := database.DB.QueryRow(query, req.EmailOrUsername).Scan(
		&user.ID, &user.Username, &user.Email, &passwordHash, &user.Balance, &user.IsAdmin, &user.CreatedAt,
	)

	if err == sql.ErrNoRows {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid credentials"})
		return
	} else if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Database error"})
		return
	}

	// Validate password
	if !auth.CheckPasswordHash(req.Password, passwordHash) {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid credentials"})
		return
	}

	// Generate JWT and set cookie
	token, err := auth.GenerateJWT(user.ID, user.Username)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to create authentication session"})
		return
	}

	auth.SetAuthCookie(w, token)
	json.NewEncoder(w).Encode(user)
}

// HandleLogout handles user logout
func HandleLogout(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	auth.ClearAuthCookie(w)
	json.NewEncoder(w).Encode(map[string]string{"message": "Logged out successfully"})
}

// HandleMe retrieves the currently logged in user's profile
func HandleMe(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Unauthorized"})
		return
	}

	var user models.User
	query := `
		SELECT id, username, email, balance, is_admin, created_at
		FROM users
		WHERE id = $1
	`
	err := database.DB.QueryRow(query, claims.UserID).Scan(
		&user.ID, &user.Username, &user.Email, &user.Balance, &user.IsAdmin, &user.CreatedAt,
	)

	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to fetch profile"})
		return
	}

	json.NewEncoder(w).Encode(user)
}

// HandleGetToken authenticates the user and returns the JWT as a JSON body (not a cookie).
// Used exclusively by the Battle Mode split-screen panels, which maintain independent
// in-memory sessions in React state rather than shared browser cookies.
func HandleGetToken(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
		return
	}

	var user models.User
	var passwordHash string

	query := `
		SELECT id, username, email, password_hash, balance, is_admin, created_at
		FROM users
		WHERE email = $1 OR username = $1
	`
	err := database.DB.QueryRow(query, req.EmailOrUsername).Scan(
		&user.ID, &user.Username, &user.Email, &passwordHash, &user.Balance, &user.IsAdmin, &user.CreatedAt,
	)

	if err == sql.ErrNoRows {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid credentials"})
		return
	} else if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Database error"})
		return
	}

	if !auth.CheckPasswordHash(req.Password, passwordHash) {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid credentials"})
		return
	}

	token, err := auth.GenerateJWT(user.ID, user.Username)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to generate token"})
		return
	}

	// Return token as JSON — no cookie is set here
	json.NewEncoder(w).Encode(map[string]interface{}{
		"token": token,
		"user":  user,
	})
}

