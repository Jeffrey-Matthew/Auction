package models

import "time"

type User struct {
	ID           string    `json:"id"`
	Username     string    `json:"username"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"` // Never send the hash back to clients!
	Balance      int64     `json:"balance"`
	IsAdmin      bool      `json:"is_admin"`
	CreatedAt    time.Time `json:"created_at"`
}

type Auction struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"` // Player Name
	Description string    `json:"description"`
	StartingBid int64     `json:"starting_bid"` // stored in cents
	CurrentBid  int64     `json:"current_bid"`  // stored in cents
	ImageURL    string    `json:"image_url"`
	EndsAt      time.Time `json:"ends_at"`
	CreatorID   string    `json:"creator_id"`
	Position    string    `json:"position"`
	Club        string    `json:"club"`
	Rating      int       `json:"rating"`
	CreatedAt   time.Time `json:"created_at"`
}

type Bid struct {
	ID        string    `json:"id"`
	AuctionID string    `json:"auction_id"`
	UserID    string    `json:"user_id"`
	Username  string    `json:"username,omitempty"` // populated on retrieval for UI display
	Amount    int64     `json:"amount"`             // stored in cents
	CreatedAt time.Time `json:"created_at"`
}
