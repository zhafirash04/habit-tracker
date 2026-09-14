package database

import (
	"log"
	"strings"
	"time"

	"habitflow/internal/config"
	"habitflow/internal/models"

	"github.com/glebarez/sqlite"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// DB is the global database instance.
var DB *gorm.DB

// Init initializes the database connection and runs AutoMigrate.
func Init(cfg *config.Config) {
	var err error
	logMode := logger.Info
	if cfg.Environment == "production" {
		logMode = logger.Warn
	}

	if strings.HasPrefix(cfg.DatabaseURL, "sqlite:") || strings.HasSuffix(cfg.DatabaseURL, ".db") {
		dbPath := strings.TrimPrefix(cfg.DatabaseURL, "sqlite:")
		DB, err = gorm.Open(sqlite.Open(dbPath), &gorm.Config{
			Logger: logger.Default.LogMode(logMode),
		})
	} else {
		DB, err = gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{
			Logger: logger.Default.LogMode(logMode),
		})
		if err != nil && cfg.Environment != "production" {
			log.Printf("PostgreSQL connection failed (%v), falling back to local SQLite (habitflow.db)", err)
			DB, err = gorm.Open(sqlite.Open("habitflow.db"), &gorm.Config{
				Logger: logger.Default.LogMode(logMode),
			})
		}
	}
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	// AutoMigrate all models
	err = DB.AutoMigrate(
		&models.User{},
		&models.RefreshToken{},
		&models.Habit{},
		&models.HabitLog{},
		&models.Streak{},
		&models.PushSubscription{},
	)
	if err != nil {
		log.Fatalf("Failed to auto-migrate models: %v", err)
	}

	seedDemoDataIfEmpty()

	log.Println("Database connected and migrated successfully")

	// Seed the demo account
	SeedDemoAccount()
}

func seedDemoDataIfEmpty() {
	var demoUser models.User
	DB.Where("email = ?", "demo@habitflow.app").First(&demoUser)
	if demoUser.ID == 0 {
		hash, err := bcrypt.GenerateFromPassword([]byte("demo1234"), bcrypt.DefaultCost)
		if err != nil {
			return
		}

		demoUser = models.User{
			Name:         "Demo User",
			Email:        "demo@habitflow.app",
			PasswordHash: string(hash),
		}
		if err := DB.Create(&demoUser).Error; err != nil {
			return
		}
	}

	now := time.Now()
	today := now.Format("2006-01-02")
	yesterday := now.AddDate(0, 0, -1).Format("2006-01-02")

	habits := []struct {
		name      string
		category  string
		streak    int
		longest   int
		doneToday bool
		lastDone  string
	}{
		{"Minum 2 Liter Air", "health", 7, 14, true, today},
		{"Olahraga Pagi 20 Menit", "fitness", 5, 10, false, yesterday},
		{"Membaca Buku 15 Menit", "learning", 12, 21, true, today},
		{"Meditasi & Jurnal", "mindfulness", 3, 5, false, yesterday},
		{"Tidur Sebelum 23:00", "health", 4, 8, false, yesterday},
	}

	for _, h := range habits {
		var habit models.Habit
		DB.Where("user_id = ? AND name = ?", demoUser.ID, h.name).First(&habit)
		if habit.ID == 0 {
			habit = models.Habit{
				UserID:   demoUser.ID,
				Name:     h.name,
				Category: h.category,
				IsActive: true,
			}
			if err := DB.Create(&habit).Error; err != nil {
				continue
			}
		}

		var streak models.Streak
		DB.Where("habit_id = ?", habit.ID).First(&streak)
		if streak.ID == 0 {
			lastDoneDate := h.lastDone
			streak = models.Streak{
				HabitID:       habit.ID,
				CurrentStreak: h.streak,
				LongestStreak: h.longest,
				LastDoneDate:  &lastDoneDate,
			}
			DB.Create(&streak)
		}

		// Seed missing historical habit_logs matching the streak
		startOffset := 0
		if !h.doneToday {
			startOffset = 1
		}
		for i := 0; i < h.streak; i++ {
			offset := startOffset + i
			targetDate := now.AddDate(0, 0, -offset).Format("2006-01-02")

			var existingLog models.HabitLog
			if err := DB.Where("habit_id = ? AND date = ?", habit.ID, targetDate).First(&existingLog).Error; err != nil {
				completedAt := now.AddDate(0, 0, -offset)
				note := "Konsisten!"
				logEntry := models.HabitLog{
					HabitID:     habit.ID,
					UserID:      demoUser.ID,
					Date:        targetDate,
					IsDone:      true,
					Note:        &note,
					CompletedAt: &completedAt,
				}
				DB.Create(&logEntry)
			}
		}
	}
	log.Println("Seeded demo account (demo@habitflow.app / demo1234) with sample habits and missing logs")
}
