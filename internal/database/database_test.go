package database

import (
	"testing"

	"habitflow/internal/models"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestSeedDemoDataIfEmpty(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("failed to open in-memory db: %v", err)
	}

	err = db.AutoMigrate(
		&models.User{},
		&models.RefreshToken{},
		&models.Habit{},
		&models.HabitLog{},
		&models.Streak{},
		&models.PushSubscription{},
	)
	if err != nil {
		t.Fatalf("failed to auto-migrate: %v", err)
	}

	// Set global DB
	DB = db

	// Run first time
	seedDemoDataIfEmpty()

	var demoUser models.User
	if err := DB.Where("email = ?", "demo@habitflow.app").First(&demoUser).Error; err != nil {
		t.Fatalf("demo user was not created: %v", err)
	}

	var habits []models.Habit
	DB.Where("user_id = ?", demoUser.ID).Find(&habits)
	if len(habits) != 5 {
		t.Fatalf("expected 5 habits, got %d", len(habits))
	}

	var logCount int64
	DB.Model(&models.HabitLog{}).Where("user_id = ?", demoUser.ID).Count(&logCount)
	// 7 + 5 + 12 + 3 + 4 = 31 logs
	if logCount != 31 {
		t.Fatalf("expected 31 logs, got %d", logCount)
	}

	// Run second time (idempotency check — should not duplicate)
	seedDemoDataIfEmpty()

	var logCount2 int64
	DB.Model(&models.HabitLog{}).Where("user_id = ?", demoUser.ID).Count(&logCount2)
	if logCount2 != 31 {
		t.Fatalf("expected 31 logs after second run, got %d", logCount2)
	}
}
