package services

import (
	"fmt"
	"time"

	"habitflow/internal/models"

	"gorm.io/gorm"
)

// ReportService is the deep module for habit reporting, consistency scoring,
// pattern insights, daily snapshots, and gamification stats.
type ReportService struct {
	DB *gorm.DB
}

// NewReportService creates a new ReportService.
func NewReportService(db *gorm.DB) *ReportService {
	return &ReportService{DB: db}
}

// WeeklyReport holds the data for a weekly report.
type WeeklyReport struct {
	Period         string               `json:"period"`
	StartDate      string               `json:"start_date"`
	EndDate        string               `json:"end_date"`
	TotalHabits    int                  `json:"total_habits"`
	TotalCheckin   int                  `json:"total_checkins"`
	Score          *OverallScore        `json:"score"`
	Insights       []Insight            `json:"insights"`
	Streaks        []HabitStreakSummary `json:"streaks"`
	DailyBreakdown []DayBreakdown       `json:"daily_breakdown"`
}

// DayBreakdown holds completion data for a single day.
type DayBreakdown struct {
	Date      string  `json:"date"`
	DayName   string  `json:"day_name"`
	Completed int     `json:"completed"`
	Total     int     `json:"total"`
	Rate      float64 `json:"rate"`
}

// HabitStreakSummary holds streak info for a habit in the report.
type HabitStreakSummary struct {
	HabitID       uint   `json:"habit_id"`
	HabitName     string `json:"habit_name"`
	CurrentStreak int    `json:"current_streak"`
	LongestStreak int    `json:"longest_streak"`
}

// currentWeekRangeWIB returns Monday..today (YYYY-MM-DD) in WIB.
func currentWeekRangeWIB() (string, string) {
	now := time.Now().In(WIB)
	weekday := int(now.Weekday())
	if weekday == 0 {
		weekday = 7 // Sunday = 7
	}
	monday := now.AddDate(0, 0, -(weekday - 1))
	return monday.Format("2006-01-02"), now.Format("2006-01-02")
}

// GenerateWeekly generates a weekly report for a user.
func (s *ReportService) GenerateWeekly(userID uint) (*WeeklyReport, error) {
	startStr, endStr := currentWeekRangeWIB()
	return s.GenerateWeeklyForPeriod(userID, startStr, endStr)
}

// GenerateWeeklyForPeriod generates a weekly report for a specific date range.
func (s *ReportService) GenerateWeeklyForPeriod(userID uint, startStr, endStr string) (*WeeklyReport, error) {
	startDate, err := time.ParseInLocation("2006-01-02", startStr, WIB)
	if err != nil {
		return nil, err
	}
	endDate, err := time.ParseInLocation("2006-01-02", endStr, WIB)
	if err != nil {
		return nil, err
	}
	if endDate.Before(startDate) {
		return nil, fmt.Errorf("end date %s cannot be before start date %s", endStr, startStr)
	}

	// Count active habits
	var habitCount int64
	var habits []models.Habit
	s.DB.Where("user_id = ? AND is_active = ?", userID, true).Find(&habits)
	habitCount = int64(len(habits))

	// Count total check-ins this week (only for active habits)
	activeIDs := make([]uint, len(habits))
	for i, h := range habits {
		activeIDs[i] = h.ID
	}
	var checkinCount int64
	if len(activeIDs) > 0 {
		s.DB.Model(&models.HabitLog{}).
			Where("user_id = ? AND is_done = ? AND date >= ? AND date <= ? AND habit_id IN ?", userID, true, startStr, endStr, activeIDs).
			Count(&checkinCount)
	}

	// Get consistency score
	score, err := s.calculateScoreForRange(userID, startDate, endDate, 0, "")
	if err != nil {
		return nil, err
	}

	// Get insights
	insights, err := s.GenerateInsightsForPeriod(userID, startStr, endStr)
	if err != nil {
		return nil, err
	}

	// Get streaks for all active habits in one batch query (N+1 fix)
	// Before: N queries (1 per habit). After: 1 query.
	var streaks []HabitStreakSummary
	if len(activeIDs) > 0 {
		var allStreaks []models.Streak
		s.DB.Where("habit_id IN ?", activeIDs).Find(&allStreaks)

		habitNameMap := make(map[uint]string, len(habits))
		for _, h := range habits {
			habitNameMap[h.ID] = h.Name
		}

		for _, st := range allStreaks {
			streaks = append(streaks, HabitStreakSummary{
				HabitID:       st.HabitID,
				HabitName:     habitNameMap[st.HabitID],
				CurrentStreak: st.CurrentStreak,
				LongestStreak: st.LongestStreak,
			})
		}
	}

	// Build daily breakdown for the period using pre-fetched data (N+1 fix).
	// Before: 2 queries per day (habits + logs) = 2*D queries.
	// After: 1 query for all logs in the period, then computed in memory.
	var breakdown []DayBreakdown
	var allLogs []models.HabitLog
	if len(activeIDs) > 0 {
		s.DB.Where("user_id = ? AND is_done = ? AND date >= ? AND date <= ? AND habit_id IN ?",
			userID, true, startStr, endStr, activeIDs).
			Find(&allLogs)
	}

	// Group logs by date for O(1) lookup
	logsByDate := make(map[string]int)
	for _, log := range allLogs {
		logsByDate[log.Date]++
	}

	for d := startDate; !d.After(endDate); d = d.AddDate(0, 0, 1) {
		ds := d.Format("2006-01-02")
		dayEnd := time.Date(d.Year(), d.Month(), d.Day(), 23, 59, 59, 0, d.Location())

		// Count habits that existed on this day (filter by CreatedAt in memory)
		dayTotal := 0
		for _, h := range habits {
			if !h.CreatedAt.After(dayEnd) {
				dayTotal++
			}
		}

		completed := logsByDate[ds]
		rate := 0.0
		if dayTotal > 0 {
			rate = float64(completed) / float64(dayTotal) * 100
		}
		breakdown = append(breakdown, DayBreakdown{
			Date:      ds,
			DayName:   dayNamesID[d.Weekday()],
			Completed: completed,
			Total:     dayTotal,
			Rate:      rate,
		})
	}

	return &WeeklyReport{
		Period:         "weekly",
		StartDate:      startStr,
		EndDate:        endStr,
		TotalHabits:    int(habitCount),
		TotalCheckin:   int(checkinCount),
		Score:          score,
		Insights:       insights,
		Streaks:        streaks,
		DailyBreakdown: breakdown,
	}, nil
}

// Badge represents a gamification milestone or achievement.
type Badge struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	Category    string `json:"category"`
	Unlocked    bool   `json:"unlocked"`
	Progress    string `json:"progress"`
}

// UserStats represents comprehensive gamified profile statistics.
type UserStats struct {
	TotalCheckins    int     `json:"total_checkins"`
	ActiveHabits     int     `json:"active_habits"`
	CurrentStreak    int     `json:"current_streak"`
	LongestStreak    int     `json:"longest_streak"`
	ConsistencyScore float64 `json:"consistency_score"`
	TotalXP          int     `json:"total_xp"`
	Level            int     `json:"level"`
	LevelTitle       string  `json:"level_title"`
	CurrentLevelXP   int     `json:"current_level_xp"`
	NextLevelXP      int     `json:"next_level_xp"`
	LevelProgressPct int     `json:"level_progress_pct"`
	Badges           []Badge `json:"badges"`
}

// GetUserStats calculates cumulative XP, level, badges, and all-time user statistics.
func (s *ReportService) GetUserStats(userID uint) (*UserStats, error) {
	var totalCheckins int64
	if err := s.DB.Model(&models.HabitLog{}).Where("user_id = ? AND is_done = ?", userID, true).Count(&totalCheckins).Error; err != nil {
		return nil, err
	}

	var habits []models.Habit
	if err := s.DB.Where("user_id = ? AND is_active = ?", userID, true).Find(&habits).Error; err != nil {
		return nil, err
	}
	activeHabits := len(habits)

	currentStreak := 0
	longestStreak := 0
	if activeHabits > 0 {
		activeIDs := make([]uint, activeHabits)
		for i, h := range habits {
			activeIDs[i] = h.ID
		}
		var streaks []models.Streak
		s.DB.Where("habit_id IN ?", activeIDs).Find(&streaks)
		for _, st := range streaks {
			if st.CurrentStreak > currentStreak {
				currentStreak = st.CurrentStreak
			}
			if st.LongestStreak > longestStreak {
				longestStreak = st.LongestStreak
			}
		}
	}

	consistencyScore := 0.0
	scoreObj, err := s.CalculateScore(userID, 30)
	if err == nil && scoreObj != nil {
		consistencyScore = scoreObj.Overall
	}

	totalXP := int(totalCheckins)*10 + currentStreak*15 + longestStreak*25 + int(consistencyScore*5)

	type levelTier struct {
		level  int
		title  string
		minXP  int
		nextXP int
	}
	tiers := []levelTier{
		{1, "Pemula Bersemangat", 0, 150},
		{2, "Pencari Ritme", 150, 400},
		{3, "Pembangun Kebiasaan", 400, 800},
		{4, "Penjaga Momentum", 800, 1400},
		{5, "Ksatria Disiplin", 1400, 2200},
		{6, "Master Kebiasaan", 2200, 3200},
		{7, "Titan Konsistensi", 3200, 4400},
		{8, "Legenda Disiplin", 4400, 5800},
		{9, "Grandmaster Flow", 5800, 7500},
		{10, "Dewa Kebiasaan", 7500, 7500},
	}

	level := 1
	levelTitle := tiers[0].title
	minXP := 0
	nextXP := tiers[0].nextXP
	progressPct := 0

	for _, t := range tiers {
		if totalXP >= t.minXP {
			level = t.level
			levelTitle = t.title
			minXP = t.minXP
			nextXP = t.nextXP
		}
	}

	if nextXP > minXP {
		progressPct = (totalXP - minXP) * 100 / (nextXP - minXP)
		if progressPct > 100 {
			progressPct = 100
		}
	} else {
		progressPct = 100
	}

	badges := []Badge{
		{
			ID:          "first_spark",
			Title:       "Langkah Pertama",
			Description: "Lakukan check-in kebiasaan pertamamu",
			Icon:        "bolt",
			Category:    "milestone",
			Unlocked:    totalCheckins >= 1,
			Progress:    fmt.Sprintf("%d/1", minInt(int(totalCheckins), 1)),
		},
		{
			ID:          "trio_streak",
			Title:       "Ritme 3 Hari",
			Description: "Capai streak minimal 3 hari berturut-turut",
			Icon:        "local_fire_department",
			Category:    "streak",
			Unlocked:    longestStreak >= 3,
			Progress:    fmt.Sprintf("%d/3", minInt(longestStreak, 3)),
		},
		{
			ID:          "week_warrior",
			Title:       "Ksatria Seminggu",
			Description: "Pertahankan streak selama 7 hari berturut-turut",
			Icon:        "military_tech",
			Category:    "streak",
			Unlocked:    longestStreak >= 7,
			Progress:    fmt.Sprintf("%d/7", minInt(longestStreak, 7)),
		},
		{
			ID:          "habit_lock_21",
			Title:       "Kunci Identitas 21 Hari",
			Description: "Pertahankan streak 21 hari untuk mengunci kebiasaan baru",
			Icon:        "lock_open",
			Category:    "streak",
			Unlocked:    longestStreak >= 21,
			Progress:    fmt.Sprintf("%d/21", minInt(longestStreak, 21)),
		},
		{
			ID:          "century_club",
			Title:       "Klub 100",
			Description: "Selesaikan total 100 kali check-in kebiasaan",
			Icon:        "workspace_premium",
			Category:    "milestone",
			Unlocked:    totalCheckins >= 100,
			Progress:    fmt.Sprintf("%d/100", minInt(int(totalCheckins), 100)),
		},
		{
			ID:          "multi_tasker",
			Title:       "Multi-Disiplin",
			Description: "Miliki minimal 3 kebiasaan aktif sekaligus",
			Icon:        "interests",
			Category:    "routine",
			Unlocked:    activeHabits >= 3,
			Progress:    fmt.Sprintf("%d/3", minInt(activeHabits, 3)),
		},
		{
			ID:          "perfectionist",
			Title:       "Perfeksionis",
			Description: "Capai skor konsistensi 90% atau lebih",
			Icon:        "verified",
			Category:    "score",
			Unlocked:    consistencyScore >= 90,
			Progress:    fmt.Sprintf("%.0f%%/90%%", consistencyScore),
		},
		{
			ID:          "marathoner_30",
			Title:       "Maraton 30 Hari",
			Description: "Capai rekor streak legendaris 30 hari tanpa putus",
			Icon:        "emoji_events",
			Category:    "streak",
			Unlocked:    longestStreak >= 30,
			Progress:    fmt.Sprintf("%d/30", minInt(longestStreak, 30)),
		},
	}

	return &UserStats{
		TotalCheckins:    int(totalCheckins),
		ActiveHabits:     activeHabits,
		CurrentStreak:    currentStreak,
		LongestStreak:    longestStreak,
		ConsistencyScore: consistencyScore,
		TotalXP:          totalXP,
		Level:            level,
		LevelTitle:       levelTitle,
		CurrentLevelXP:   totalXP - minXP,
		NextLevelXP:      nextXP - minXP,
		LevelProgressPct: progressPct,
		Badges:           badges,
	}, nil
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
