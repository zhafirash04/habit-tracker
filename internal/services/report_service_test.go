package services

import (
	"testing"
	"time"

	"habitflow/internal/models"
)

func TestWeeklyBreakdown_IgnoresRetroactiveHabits(t *testing.T) {
	db := setupTestDB(t)
	svc := NewReportService(db)

	user := models.User{Name: "WeeklyUser", Email: "weekly@test.com", PasswordHash: "hash"}
	db.Create(&user)

	// HabitA created on March 10
	habitA := models.Habit{UserID: user.ID, Name: "Habit A", Category: "general", IsActive: true, CreatedAt: time.Date(2026, 3, 10, 8, 0, 0, 0, time.UTC)}
	db.Create(&habitA)
	db.Create(&models.Streak{HabitID: habitA.ID})

	// HabitB created on March 12
	habitB := models.Habit{UserID: user.ID, Name: "Habit B", Category: "general", IsActive: true, CreatedAt: time.Date(2026, 3, 12, 9, 0, 0, 0, time.UTC)}
	db.Create(&habitB)
	db.Create(&models.Streak{HabitID: habitB.ID})

	// Log: HabitA done on March 10 and March 12
	db.Create(&models.HabitLog{HabitID: habitA.ID, UserID: user.ID, Date: "2026-03-10", IsDone: true})
	db.Create(&models.HabitLog{HabitID: habitA.ID, UserID: user.ID, Date: "2026-03-12", IsDone: true})
	// Log: HabitB done on March 12
	db.Create(&models.HabitLog{HabitID: habitB.ID, UserID: user.ID, Date: "2026-03-12", IsDone: true})

	report, err := svc.GenerateWeeklyForPeriod(user.ID, "2026-03-10", "2026-03-12")
	if err != nil {
		t.Fatalf("GenerateWeeklyForPeriod failed: %v", err)
	}

	if len(report.DailyBreakdown) != 3 {
		t.Fatalf("expected 3 days in breakdown, got %d", len(report.DailyBreakdown))
	}

	// March 10: only HabitA existed -> total=1, completed=1 (HabitA done)
	day0 := report.DailyBreakdown[0]
	if day0.Total != 1 {
		t.Errorf("March 10: expected total=1, got %d", day0.Total)
	}
	if day0.Completed != 1 {
		t.Errorf("March 10: expected completed=1, got %d", day0.Completed)
	}

	// March 11: only HabitA existed -> total=1, completed=0
	day1 := report.DailyBreakdown[1]
	if day1.Total != 1 {
		t.Errorf("March 11: expected total=1, got %d", day1.Total)
	}
	if day1.Completed != 0 {
		t.Errorf("March 11: expected completed=0, got %d", day1.Completed)
	}

	// March 12: both HabitA and HabitB exist -> total=2, completed=2
	day2 := report.DailyBreakdown[2]
	if day2.Total != 2 {
		t.Errorf("March 12: expected total=2, got %d", day2.Total)
	}
	if day2.Completed != 2 {
		t.Errorf("March 12: expected completed=2, got %d", day2.Completed)
	}
}

func TestGetUserStats_GamificationLevelsAndBadges(t *testing.T) {
	db := setupTestDB(t)
	svc := NewReportService(db)

	user := models.User{Name: "GamerUser", Email: "gamer@test.com", PasswordHash: "hash"}
	db.Create(&user)

	habit := models.Habit{UserID: user.ID, Name: "Membaca Buku", Category: "learning", IsActive: true}
	db.Create(&habit)
	db.Create(&models.Streak{HabitID: habit.ID, CurrentStreak: 5, LongestStreak: 8})

	// Insert 10 logs
	for i := 0; i < 10; i++ {
		date := time.Now().AddDate(0, 0, -i).Format("2006-01-02")
		db.Create(&models.HabitLog{HabitID: habit.ID, UserID: user.ID, Date: date, IsDone: true})
	}

	stats, err := svc.GetUserStats(user.ID)
	if err != nil {
		t.Fatalf("GetUserStats failed: %v", err)
	}

	if stats.TotalCheckins != 10 {
		t.Errorf("expected 10 total checkins, got %d", stats.TotalCheckins)
	}
	if stats.CurrentStreak != 5 {
		t.Errorf("expected current streak 5, got %d", stats.CurrentStreak)
	}
	if stats.LongestStreak != 8 {
		t.Errorf("expected longest streak 8, got %d", stats.LongestStreak)
	}
	if stats.TotalXP <= 0 {
		t.Errorf("expected positive TotalXP, got %d", stats.TotalXP)
	}
	if stats.Level < 1 {
		t.Errorf("expected level >= 1, got %d", stats.Level)
	}
	if stats.LevelTitle == "" {
		t.Error("expected non-empty level title")
	}

	// Verify badges logic: "first_spark", "trio_streak", "week_warrior" should be unlocked
	unlockedMap := make(map[string]bool)
	for _, b := range stats.Badges {
		unlockedMap[b.ID] = b.Unlocked
	}
	if !unlockedMap["first_spark"] {
		t.Error("expected first_spark badge to be unlocked with 10 checkins")
	}
	if !unlockedMap["trio_streak"] {
		t.Error("expected trio_streak badge to be unlocked with 8 longest streak")
	}
	if !unlockedMap["week_warrior"] {
		t.Error("expected week_warrior badge to be unlocked with 8 longest streak")
	}
	if unlockedMap["century_club"] {
		t.Error("expected century_club badge to be locked with only 10 checkins")
	}
}

func TestGetUserStats_LevelThresholds(t *testing.T) {
	db := setupTestDB(t)
	svc := NewReportService(db)

	user := models.User{Name: "Maya Pratama", Email: "maya_test@test.com", PasswordHash: "hash"}
	db.Create(&user)
	h := models.Habit{UserID: user.ID, Name: "Air", Category: "health", IsActive: true}
	db.Create(&h)
	db.Create(&models.Streak{HabitID: h.ID, CurrentStreak: 1, LongestStreak: 6})

	for i := 0; i < 34; i++ {
		date := time.Now().AddDate(0, 0, -i).Format("2006-01-02")
		db.Create(&models.HabitLog{HabitID: h.ID, UserID: user.ID, Date: date, IsDone: true})
	}

	stats, err := svc.GetUserStats(user.ID)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if stats.Level != 4 {
		t.Errorf("expected level 4, got %d", stats.Level)
	}
	if stats.LevelTitle != "Penjaga Momentum" {
		t.Errorf("expected title 'Penjaga Momentum', got %q", stats.LevelTitle)
	}
	if stats.NextLevelXP != 600 {
		t.Errorf("expected NextLevelXP 600, got %d", stats.NextLevelXP)
	}
}

func TestScore_CalculateForRange(t *testing.T) {
	db := setupTestDB(t)
	svc := NewReportService(db)

	user := models.User{Name: "RangeUser", Email: "range@test.com", PasswordHash: "hash"}
	db.Create(&user)

	habit := models.Habit{UserID: user.ID, Name: "Meditasi", Category: "mindfulness", IsActive: true}
	db.Create(&habit)

	start := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)

	// Create 4 check-ins in the 7-day range
	for i := 0; i < 4; i++ {
		date := start.AddDate(0, 0, i).Format("2006-01-02")
		db.Create(&models.HabitLog{HabitID: habit.ID, UserID: user.ID, Date: date, IsDone: true})
	}

	report, err := svc.GenerateWeeklyForPeriod(user.ID, "2026-03-01", "2026-03-07")
	if err != nil {
		t.Fatalf("GenerateWeeklyForPeriod failed: %v", err)
	}

	if report.Score == nil || len(report.Score.HabitScores) != 1 {
		t.Fatalf("expected 1 habit score, got %+v", report.Score)
	}
	if report.Score.HabitScores[0].Done != 4 {
		t.Errorf("expected 4 done, got %d", report.Score.HabitScores[0].Done)
	}
}

func TestGenerateInsights_CurrentWeekWIB(t *testing.T) {
	db := setupTestDB(t)
	svc := NewReportService(db)

	user := models.User{Name: "InsightWeekUser", Email: "insightweek@test.com", PasswordHash: "hash"}
	db.Create(&user)

	insights, err := svc.GenerateInsights(user.ID)
	if err != nil {
		t.Fatalf("GenerateInsights failed: %v", err)
	}
	if len(insights) == 0 {
		t.Fatal("expected at least encouragement insight when user has no activity")
	}
}
