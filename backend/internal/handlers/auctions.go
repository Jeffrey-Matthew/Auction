package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jeffenzio/auction/backend/internal/auth"
	"github.com/jeffenzio/auction/backend/internal/database"
	"github.com/jeffenzio/auction/backend/internal/models"
	"github.com/jeffenzio/auction/backend/internal/websocket"
)

type CreateAuctionRequest struct {
	Title       string    `json:"title"` // Player Name
	Description string    `json:"description"`
	StartingBid int64     `json:"starting_bid"` // in cents
	ImageURL    string    `json:"image_url"`
	EndsAt      time.Time `json:"ends_at"`
	Position    string    `json:"position"`
	Club        string    `json:"club"`
	Rating      int       `json:"rating"`
}

type BidRequest struct {
	Amount int64 `json:"amount"` // in cents
}

type AuctionDetailResponse struct {
	models.Auction
	CreatorUsername string       `json:"creator_username"`
	Bids            []models.Bid `json:"bids"`
}

// HandleListAuctions retrieves all active player auctions
func HandleListAuctions(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	query := `
		SELECT id, title, description, starting_bid, current_bid, image_url, ends_at, creator_id, position, club, rating, created_at
		FROM auctions
		ORDER BY ends_at ASC
	`
	rows, err := database.DB.Query(query)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to query players ledger"})
		return
	}
	defer rows.Close()

	auctions := []models.Auction{}
	for rows.Next() {
		var a models.Auction
		err := rows.Scan(
			&a.ID, &a.Title, &a.Description, &a.StartingBid, &a.CurrentBid, &a.ImageURL, &a.EndsAt, &a.CreatorID,
			&a.Position, &a.Club, &a.Rating, &a.CreatedAt,
		)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "Failed to parse players ledger"})
			return
		}
		auctions = append(auctions, a)
	}

	json.NewEncoder(w).Encode(auctions)
}

// HandleGetAuction retrieves a single player details and their bids
func HandleGetAuction(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	id := chi.URLParam(r, "id")

	var response AuctionDetailResponse

	// Fetch player details
	query := `
		SELECT a.id, a.title, a.description, a.starting_bid, a.current_bid, a.image_url, a.ends_at, a.creator_id, a.position, a.club, a.rating, a.created_at, u.username
		FROM auctions a
		JOIN users u ON a.creator_id = u.id
		WHERE a.id = $1
	`
	err := database.DB.QueryRow(query, id).Scan(
		&response.ID, &response.Title, &response.Description, &response.StartingBid,
		&response.CurrentBid, &response.ImageURL, &response.EndsAt, &response.CreatorID,
		&response.Position, &response.Club, &response.Rating,
		&response.CreatedAt, &response.CreatorUsername,
	)

	if err == sql.ErrNoRows {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "Player listing not found"})
		return
	} else if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Database error"})
		return
	}

	// Fetch bids
	bidsQuery := `
		SELECT b.id, b.auction_id, b.user_id, u.username, b.amount, b.created_at
		FROM bids b
		JOIN users u ON b.user_id = u.id
		WHERE b.auction_id = $1
		ORDER BY b.amount DESC, b.created_at DESC
	`
	rows, err := database.DB.Query(bidsQuery, id)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to query bids"})
		return
	}
	defer rows.Close()

	response.Bids = []models.Bid{}
	for rows.Next() {
		var b models.Bid
		err := rows.Scan(&b.ID, &b.AuctionID, &b.UserID, &b.Username, &b.Amount, &b.CreatedAt)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "Failed to parse bids"})
			return
		}
		response.Bids = append(response.Bids, b)
	}

	json.NewEncoder(w).Encode(response)
}

// HandleCreateAuction creates a new player transfer listing
func HandleCreateAuction(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Unauthorized"})
		return
	}

	var isAdmin bool
	err := database.DB.QueryRow("SELECT COALESCE(is_admin, FALSE) FROM users WHERE id = $1", claims.UserID).Scan(&isAdmin)
	if err != nil || !isAdmin {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "Forbidden: Only administrators can create player listings"})
		return
	}

	var req CreateAuctionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
		return
	}

	if req.Title == "" || req.Description == "" || req.StartingBid <= 0 || req.EndsAt.Before(time.Now()) {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "All fields are required and must be valid"})
		return
	}

	if req.ImageURL == "" {
		req.ImageURL = "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&q=80&w=600" // Default generic soccer action
	}

	if req.Position == "" {
		req.Position = "ST"
	}
	if req.Club == "" {
		req.Club = "Free Agent"
	}
	if req.Rating <= 0 {
		req.Rating = 85
	}

	var a models.Auction
	query := `
		INSERT INTO auctions (title, description, starting_bid, current_bid, image_url, ends_at, creator_id, position, club, rating)
		VALUES ($1, $2, $3, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, title, description, starting_bid, current_bid, image_url, ends_at, creator_id, position, club, rating, created_at
	`
	err = database.DB.QueryRow(query, req.Title, req.Description, req.StartingBid, req.ImageURL, req.EndsAt, claims.UserID, req.Position, req.Club, req.Rating).Scan(
		&a.ID, &a.Title, &a.Description, &a.StartingBid, &a.CurrentBid, &a.ImageURL, &a.EndsAt, &a.CreatorID, &a.Position, &a.Club, &a.Rating, &a.CreatedAt,
	)

	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to create player listing"})
		return
	}

	// Broadcast WS event to lobby so everyone's grid updates instantly
	wsPayload, err := json.Marshal(map[string]interface{}{
		"type":    "AUCTION_CREATED",
		"auction": a,
	})
	if err == nil {
		websocket.GetHub().Broadcast("lobby", wsPayload)
	}

	json.NewEncoder(w).Encode(a)
}

// HandlePlaceBid submits a new bid transactionally (with refund of previous outbid user)
func HandlePlaceBid(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	auctionID := chi.URLParam(r, "id")

	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Unauthorized"})
		return
	}

	var req BidRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
		return
	}

	// Begin ACID Database Transaction
	tx, err := database.DB.BeginTx(r.Context(), nil)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Transaction initiation failed"})
		return
	}
	defer tx.Rollback()

	// 1. Fetch the player with lock (FOR UPDATE)
	var currentBid, startingBid int64
	var endsAt time.Time
	var creatorID string
	var title string

	auctionQuery := `
		SELECT title, current_bid, starting_bid, ends_at, creator_id
		FROM auctions
		WHERE id = $1
		FOR UPDATE
	`
	err = tx.QueryRow(auctionQuery, auctionID).Scan(&title, &currentBid, &startingBid, &endsAt, &creatorID)
	if err == sql.ErrNoRows {
		w.WriteHeader(http.StatusNotFound)
		json.NewEncoder(w).Encode(map[string]string{"error": "Player listing not found"})
		return
	} else if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to lock player listing"})
		return
	}

	// 2. Check if the bidding window has expired
	if time.Now().After(endsAt) {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Bidding is closed for this transfer window"})
		return
	}

	// 3. Block self-bidding (creators cannot bid on their own listings)
	if creatorID == claims.UserID {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "You cannot bid on your own listed player"})
		return
	}

	// 4. Verify bid amount is valid (strictly higher than current highest bid)
	// Bidding increment of at least $100,000 (10,000,000 cents) for soccer players since start is in tens of millions!
	// This makes bidding super realistic for huge fantasy soccer budgets!
	minBidRequired := currentBid + 10000000 
	if currentBid == startingBid {
		// If no bids placed yet, must be at least starting bid
		minBidRequired = startingBid
	}

	if req.Amount < minBidRequired {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{
			"error": "Bid offer must be at least " + formatCents(minBidRequired),
		})
		return
	}

	// 5. Fetch and lock user's balance
	var userBalance int64
	balanceQuery := `SELECT balance FROM users WHERE id = $1 FOR UPDATE`
	err = tx.QueryRow(balanceQuery, claims.UserID).Scan(&userBalance)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to fetch manager budget balance"})
		return
	}

	// If the user was already the highest bidder, we only need to deduct the difference!
	var prevHighestUserID string
	var prevHighestAmount int64
	prevBidQuery := `
		SELECT user_id, amount
		FROM bids
		WHERE auction_id = $1
		ORDER BY amount DESC
		LIMIT 1
	`
	err = tx.QueryRow(prevBidQuery, auctionID).Scan(&prevHighestUserID, &prevHighestAmount)
	
	var balanceNeeded int64
	if err == nil && prevHighestUserID == claims.UserID {
		// User is raising their own bid
		balanceNeeded = req.Amount - prevHighestAmount
	} else {
		// Outbidding someone else
		balanceNeeded = req.Amount
	}

	if userBalance < balanceNeeded {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{
			"error": "Insufficient budget. Your remaining transfer budget is " + formatCents(userBalance) + ", but this offer requires " + formatCents(balanceNeeded),
		})
		return
	}

	// 6. Refund the previous outbid manager (if different)
	if err == nil && prevHighestUserID != claims.UserID {
		refundQuery := `UPDATE users SET balance = balance + $1 WHERE id = $2`
		_, err = tx.Exec(refundQuery, prevHighestAmount, prevHighestUserID)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": "Failed to refund previous manager's offer"})
			return
		}
	}

	// 7. Deduct the bidding amount from the current manager
	deductQuery := `UPDATE users SET balance = balance - $1 WHERE id = $2`
	_, err = tx.Exec(deductQuery, balanceNeeded, claims.UserID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to process transfer budget deduction"})
		return
	}

	// 8. Insert new Bid record
	insertBidQuery := `
		INSERT INTO bids (auction_id, user_id, amount)
		VALUES ($1, $2, $3)
		RETURNING id, created_at
	`
	var bidID string
	var bidCreatedAt time.Time
	err = tx.QueryRow(insertBidQuery, auctionID, claims.UserID, req.Amount).Scan(&bidID, &bidCreatedAt)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to record transfer offer"})
		return
	}

	// 9. Update the player's current bid
	updateAuctionQuery := `UPDATE auctions SET current_bid = $1 WHERE id = $2`
	_, err = tx.Exec(updateAuctionQuery, req.Amount, auctionID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to update transfer market state"})
		return
	}

	// Commit ACID transaction
	if err = tx.Commit(); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to finalize offer transaction"})
		return
	}

	// 10. Fetch complete updated list of bids for this room
	bidsList := []models.Bid{}
	bidsQuery := `
		SELECT b.id, b.auction_id, b.user_id, u.username, b.amount, b.created_at
		FROM bids b
		JOIN users u ON b.user_id = u.id
		WHERE b.auction_id = $1
		ORDER BY b.amount DESC, b.created_at DESC
	`
	rows, err := database.DB.Query(bidsQuery, auctionID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var b models.Bid
			if err := rows.Scan(&b.ID, &b.AuctionID, &b.UserID, &b.Username, &b.Amount, &b.CreatedAt); err == nil {
				bidsList = append(bidsList, b)
			}
		}
	}

	// 11. Broadcast WebSocket event to both the room and the general lobby
	wsPayload, err := json.Marshal(map[string]interface{}{
		"type":        "NEW_BID",
		"auction_id":  auctionID,
		"current_bid": req.Amount,
		"bids":        bidsList,
	})
	if err == nil {
		websocket.GetHub().Broadcast(auctionID, wsPayload)
		websocket.GetHub().Broadcast("lobby", wsPayload)
	}

	// Return successful response
	json.NewEncoder(w).Encode(map[string]interface{}{
		"message":      "Transfer offer submitted successfully!",
		"current_bid":  req.Amount,
		"user_balance": userBalance - balanceNeeded,
	})
}

type UpdateAuctionRequest struct {
	Title       string    `json:"title"`
	Description string    `json:"description"`
	StartingBid int64     `json:"starting_bid"` // in cents
	CurrentBid  int64     `json:"current_bid"`  // in cents
	ImageURL    string    `json:"image_url"`
	EndsAt      time.Time `json:"ends_at"`
	Position    string    `json:"position"`
	Club        string    `json:"club"`
	Rating      int       `json:"rating"`
}

// HandleUpdateAuction updates an existing player listing
func HandleUpdateAuction(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	auctionID := chi.URLParam(r, "id")

	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Unauthorized"})
		return
	}

	// Admin authorization check
	var isAdmin bool
	err := database.DB.QueryRow("SELECT COALESCE(is_admin, FALSE) FROM users WHERE id = $1", claims.UserID).Scan(&isAdmin)
	if err != nil || !isAdmin {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "Forbidden: Only administrators can modify player listings"})
		return
	}

	var req UpdateAuctionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "Invalid request body"})
		return
	}

	// NOTE: We do NOT validate if EndsAt is in the past, allowing editing of ended players.
	if req.Title == "" || req.Description == "" || req.StartingBid <= 0 {
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]string{"error": "All fields are required and must be valid"})
		return
	}

	query := `
		UPDATE auctions
		SET title = $1, description = $2, starting_bid = $3, current_bid = $4, image_url = $5, ends_at = $6, position = $7, club = $8, rating = $9
		WHERE id = $10
	`
	_, err = database.DB.Exec(query, req.Title, req.Description, req.StartingBid, req.CurrentBid, req.ImageURL, req.EndsAt, req.Position, req.Club, req.Rating, auctionID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to update player listing"})
		return
	}

	// Fetch updated bids list to broadcast
	bidsList := []models.Bid{}
	bidsQuery := `
		SELECT b.id, b.auction_id, b.user_id, u.username, b.amount, b.created_at
		FROM bids b
		JOIN users u ON b.user_id = u.id
		WHERE b.auction_id = $1
		ORDER BY b.amount DESC, b.created_at DESC
	`
	rows, err := database.DB.Query(bidsQuery, auctionID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var b models.Bid
			if err := rows.Scan(&b.ID, &b.AuctionID, &b.UserID, &b.Username, &b.Amount, &b.CreatedAt); err == nil {
				bidsList = append(bidsList, b)
			}
		}
	}

	// Broadcast WS update so all clients instantly refresh
	wsPayload, err := json.Marshal(map[string]interface{}{
		"type":        "AUCTION_UPDATED",
		"auction_id":  auctionID,
		"current_bid": req.CurrentBid,
		"bids":        bidsList,
	})
	if err == nil {
		websocket.GetHub().Broadcast(auctionID, wsPayload)
		websocket.GetHub().Broadcast("lobby", wsPayload)
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{"message": "Player updated successfully"})
}

// HandleDeleteAuction deletes an existing player listing
func HandleDeleteAuction(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	auctionID := chi.URLParam(r, "id")

	claims, ok := auth.GetUserFromContext(r.Context())
	if !ok {
		w.WriteHeader(http.StatusUnauthorized)
		json.NewEncoder(w).Encode(map[string]string{"error": "Unauthorized"})
		return
	}

	// Admin authorization check
	var isAdmin bool
	err := database.DB.QueryRow("SELECT COALESCE(is_admin, FALSE) FROM users WHERE id = $1", claims.UserID).Scan(&isAdmin)
	if err != nil || !isAdmin {
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]string{"error": "Forbidden: Only administrators can delete player listings"})
		return
	}

	// Delete from database (foreign key constraints with CASCADE will automatically handle the bids table!)
	query := `DELETE FROM auctions WHERE id = $1`
	_, err = database.DB.Exec(query, auctionID)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to delete player listing"})
		return
	}

	// Broadcast WebSocket update so connected browsers know the player was deleted!
	wsPayload, err := json.Marshal(map[string]interface{}{
		"type":       "AUCTION_DELETED",
		"auction_id": auctionID,
	})
	if err == nil {
		websocket.GetHub().Broadcast(auctionID, wsPayload)
		websocket.GetHub().Broadcast("lobby", wsPayload)
	}

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{"message": "Player deleted successfully"})
}

// Helpers
func formatCents(cents int64) string {
	return fmt.Sprintf("$%.2f", float64(cents)/100.0)
}
