package websocket

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

// Client represents a single WebSocket connection.
type Client struct {
	Hub       *Hub
	Conn      *websocket.Conn
	Send      chan []byte
	AuctionID string
	UserID    string
}

// BroadcastMessage wraps a payload and the target room.
type BroadcastMessage struct {
	AuctionID string
	Payload   []byte
}

// Hub manages active WebSocket connections grouped by auction rooms.
type Hub struct {
	rooms      map[string]map[*Client]bool
	register   chan *Client
	unregister chan *Client
	broadcast  chan BroadcastMessage
	mu         sync.RWMutex
}

var globalHub *Hub
var once sync.Once

// GetHub retrieves or initializes the global Hub singleton.
func GetHub() *Hub {
	once.Do(func() {
		globalHub = &Hub{
			rooms:      make(map[string]map[*Client]bool),
			register:   make(chan *Client),
			unregister: make(chan *Client),
			broadcast:  make(chan BroadcastMessage),
		}
		go globalHub.run()
	})
	return globalHub
}

func (h *Hub) run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			if h.rooms[client.AuctionID] == nil {
				h.rooms[client.AuctionID] = make(map[*Client]bool)
			}
			h.rooms[client.AuctionID][client] = true
			count := len(h.rooms[client.AuctionID])
			h.mu.Unlock()

			log.Printf("Client joined room: %s (online: %d)", client.AuctionID, count)
			// Broadcast updated presence count to everyone in the room
			h.broadcastPresence(client.AuctionID, count)

		case client := <-h.unregister:
			h.mu.Lock()
			if clients, ok := h.rooms[client.AuctionID]; ok {
				if _, exists := clients[client]; exists {
					delete(clients, client)
					close(client.Send)
					if len(clients) == 0 {
						delete(h.rooms, client.AuctionID)
					}
				}
			}
			count := len(h.rooms[client.AuctionID])
			h.mu.Unlock()

			log.Printf("Client left room: %s (online: %d)", client.AuctionID, count)
			h.broadcastPresence(client.AuctionID, count)

		case msg := <-h.broadcast:
			h.mu.RLock()
			clients := h.rooms[msg.AuctionID]
			h.mu.RUnlock()

			for client := range clients {
				select {
				case client.Send <- msg.Payload:
				default:
					h.mu.Lock()
					delete(h.rooms[msg.AuctionID], client)
					close(client.Send)
					h.mu.Unlock()
				}
			}
		}
	}
}

// broadcastPresence sends a PRESENCE event with the current manager count to all room clients.
func (h *Hub) broadcastPresence(auctionID string, count int) {
	payload, err := json.Marshal(map[string]interface{}{
		"type":       "PRESENCE",
		"auction_id": auctionID,
		"count":      count,
	})
	if err != nil {
		return
	}
	h.Broadcast(auctionID, payload)
}

// Broadcast sends a message to all clients in a specific auction room.
// Spawns a goroutine to send the message to prevent deadlocking Hub.run()
// when called internally (e.g., from broadcastPresence) or blocking HTTP handlers.
func (h *Hub) Broadcast(auctionID string, payload []byte) {
	go func() {
		h.broadcast <- BroadcastMessage{
			AuctionID: auctionID,
			Payload:   payload,
		}
	}()
}

// GetRoomCount returns the number of active clients in an auction room.
func (h *Hub) GetRoomCount(auctionID string) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.rooms[auctionID])
}

func (c *Client) readPump() {
	defer func() {
		c.Hub.unregister <- c
		c.Conn.Close()
	}()
	for {
		_, _, err := c.Conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WebSocket error: %v", err)
			}
			break
		}
	}
}

func (c *Client) writePump() {
	defer c.Conn.Close()
	for {
		message, ok := <-c.Send
		if !ok {
			c.Conn.WriteMessage(websocket.CloseMessage, []byte{})
			return
		}
		w, err := c.Conn.NextWriter(websocket.TextMessage)
		if err != nil {
			return
		}
		w.Write(message)
		n := len(c.Send)
		for i := 0; i < n; i++ {
			w.Write([]byte{'\n'})
			w.Write(<-c.Send)
		}
		if err := w.Close(); err != nil {
			return
		}
	}
}

// ServeWs handles websocket requests from the peer.
func ServeWs(hub *Hub, w http.ResponseWriter, r *http.Request) {
	auctionID := r.URL.Query().Get("room")
	if auctionID == "" {
		http.Error(w, "Missing room query parameter", http.StatusBadRequest)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Failed to upgrade websocket connection: %v", err)
		return
	}

	client := &Client{
		Hub:       hub,
		Conn:      conn,
		Send:      make(chan []byte, 256),
		AuctionID: auctionID,
	}

	client.Hub.register <- client

	go client.writePump()
	go client.readPump()
}
