package database

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"time"

	_ "github.com/lib/pq"
)

var DB *sql.DB

// InitDB initializes the database connection and runs the schema
func InitDB() (*sql.DB, error) {
	host := getEnv("DB_HOST", "localhost")
	port := getEnv("DB_PORT", "5432")
	user := getEnv("DB_USER", "postgres")
	password := getEnv("DB_PASSWORD", "postgres")
	dbname := getEnv("DB_NAME", "auction")
	sslmode := getEnv("DB_SSLMODE", "disable")

	connStr := fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		host, port, user, password, dbname, sslmode)

	// If a full DATABASE_URL is provided (typical on Heroku/Railway/Render), use it instead
	if databaseURL := os.Getenv("DATABASE_URL"); databaseURL != "" {
		connStr = databaseURL
	}

	log.Printf("Connecting to database: host=%s, port=%s, dbname=%s...", host, port, dbname)

	var db *sql.DB
	var err error

	// Retry database connection a few times (helps in docker environments when DB is starting)
	for i := 1; i <= 5; i++ {
		db, err = sql.Open("postgres", connStr)
		if err == nil {
			err = db.Ping()
		}
		if err == nil {
			break
		}
		log.Printf("Database connection attempt %d failed, retrying in 2 seconds...", i)
		time.Sleep(2 * time.Second)
	}

	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	// Configure connection pool limits
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(25)
	db.SetConnMaxLifetime(5 * time.Minute)

	DB = db
	log.Println("Database connection successfully established.")

	// Auto-run schema migrations
	if err := runSchemaInit(db); err != nil {
		log.Printf("Warning: Failed to run schema initialization: %v", err)
	} else {
		log.Println("Database schema checked/initialized successfully.")
	}

	return db, nil
}

// runSchemaInit reads internal/database/schema.sql and runs it
func runSchemaInit(db *sql.DB) error {
	// Try standard relative paths first
	schemaPaths := []string{
		"internal/database/schema.sql",
		"backend/internal/database/schema.sql",
		"../backend/internal/database/schema.sql",
	}

	var schemaBytes []byte
	var err error
	for _, path := range schemaPaths {
		schemaBytes, err = os.ReadFile(path)
		if err == nil {
			break
		}
	}

	if err != nil {
		return fmt.Errorf("could not read schema.sql: %w", err)
	}

	_, err = db.Exec(string(schemaBytes))
	return err
}

func getEnv(key, fallback string) string {
	if value, exists := os.LookupEnv(key); exists {
		return value
	}
	return fallback
}
