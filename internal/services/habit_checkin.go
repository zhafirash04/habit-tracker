package services

import (
	"errors"
	"time"

	"habitflow/internal/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// WIB is the application timezone location (defaults to Asia/Jakarta / UTC+7).
var WIB = time.FixedZone("WIB", 7*3600)

// SetTimezone updates the application timezone location.
func SetTimezone(loc *time.Location) {
	if loc != nil {
		WIB = loc
	}
}

// TodayWIB returns today's date string in WIB timezone.
func TodayWIB() string {
	return time.Now().In(WIB).Format("2006-01-02")
}

// YesterdayWIB returns yesterday's date string in WIB timezone.
func YesterdayWIB() string {
	return time.Now().In(WIB).AddDate(0, 0, -1).Format("2006-01-02")
}

// CheckinResult holds the flat response data after a check-in operation.
type CheckinResult struct {
	HabitID       uint       `json:"habit_id"`
	Date          string     `json:"date"`
	IsDone        bool       `json:"is_done"`
	Note          *string    `json:"note"`
	CurrentStreak int        `json:"current_streak"`
	LongestStreak int        `json:"longest_streak"`
	CompletedAt   *time.Time `json:"completed_at"`
	XPEarned      int        `json:"xp_earned"`
}

// TodayStatus holds a habit's check-in status for today.
type TodayStatus struct {
	HabitID       uint    `json:"habit_id"`
	Name          string  `json:"name"`
	Category      string  `json:"category"`
	IsDoneToday   bool    `json:"is_done_today"`
	CurrentStreak int     `json:"current_streak"`
	Note          *string `json:"note"`
}

// TodayOverview holds today's date and all active habits' check-in statuses.
type TodayOverview struct {
	Date   string        `json:"date"`
	Habits []TodayStatus `json:"habits"`
}

// Checkin performs the full check-in logic inside a database transaction:
// creates/updates HabitLog, updates Streak, and returns the flat result.
func (s *HabitService) Checkin(userID, habitID uint, note *string) (*CheckinResult, error) {
	today := TodayWIB()
	yesterday := YesterdayWIB()
	var result CheckinResult

	err := s.DB.Transaction(func(tx *gorm.DB) error {
		// 1. Verify habit belongs to user and is active
		var habit models.Habit
		if err := tx.Where("id = ? AND user_id = ? AND is_active = ?", habitID, userID, true).
			First(&habit).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return notFoundHabit()
			}
			return internalError(err)
		}

		// 2. Check if already checked in today
		var existingLog models.HabitLog
		logExists := tx.Where("habit_id = ? AND date = ?", habitID, today).
			First(&existingLog).Error == nil

		if logExists && existingLog.IsDone {
			return ErrAlreadyCheckedIn
		}

		// 3. Create or update HabitLog
		now := time.Now().In(WIB)
		if logExists {
			existingLog.IsDone = true
			existingLog.CompletedAt = &now
			existingLog.Note = note
			if err := tx.Save(&existingLog).Error; err != nil {
				return internalError(err)
			}
		} else {
			existingLog = models.HabitLog{
				HabitID:     habitID,
				UserID:      userID,
				Date:        today,
				IsDone:      true,
				Note:        note,
				CompletedAt: &now,
			}
			if err := tx.Create(&existingLog).Error; err != nil {
				return internalError(err)
			}
		}

		// 4. Lock and update streak (SELECT FOR UPDATE pattern via clause.Locking)
		var streak models.Streak
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("habit_id = ?", habitID).First(&streak).Error; err != nil {
			streak = models.Streak{
				HabitID:       habitID,
				CurrentStreak: 0,
				LongestStreak: 0,
			}
			if err := tx.Create(&streak).Error; err != nil {
				return internalError(err)
			}
		}

		// 5. Calculate new streak
		if streak.LastDoneDate != nil {
			switch *streak.LastDoneDate {
			case yesterday:
				streak.CurrentStreak++
			case today:
				// Same day — already counted, skip
			default:
				streak.CurrentStreak = 1
			}
		} else {
			streak.CurrentStreak = 1
		}

		// 6. Update longest streak (never decreases)
		if streak.CurrentStreak > streak.LongestStreak {
			streak.LongestStreak = streak.CurrentStreak
		}

		streak.LastDoneDate = &today
		if err := tx.Save(&streak).Error; err != nil {
			return internalError(err)
		}

		// 7. Build result
		result = CheckinResult{
			HabitID:       habitID,
			Date:          today,
			IsDone:        true,
			Note:          note,
			CurrentStreak: streak.CurrentStreak,
			LongestStreak: streak.LongestStreak,
			CompletedAt:   &now,
			XPEarned:      10,
		}

		return nil
	})

	if err != nil {
		return nil, err
	}
	return &result, nil
}

// UndoCheckin removes today's check-in and recalculates the streak in a transaction.
func (s *HabitService) UndoCheckin(userID, habitID uint) error {
	today := TodayWIB()

	return s.DB.Transaction(func(tx *gorm.DB) error {
		// 1. Find and delete today's log
		result := tx.Where("habit_id = ? AND user_id = ? AND date = ? AND is_done = ?",
			habitID, userID, today, true).Delete(&models.HabitLog{})
		if result.Error != nil {
			return internalError(result.Error)
		}
		if result.RowsAffected == 0 {
			return ErrNoCheckinToday
		}

		// 2. Lock streak for update
		var streak models.Streak
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("habit_id = ?", habitID).First(&streak).Error; err != nil {
			return internalError(err)
		}

		// 3. Recalculate streak from remaining logs
		var logs []models.HabitLog
		if err := tx.Where("habit_id = ? AND is_done = ?", habitID, true).
			Order("date DESC").
			Find(&logs).Error; err != nil {
			return internalError(err)
		}

		if len(logs) == 0 {
			streak.CurrentStreak = 0
			streak.LastDoneDate = nil
		} else {
			streak.LastDoneDate = &logs[0].Date

			currentStreak := 1
			for i := 1; i < len(logs); i++ {
				curr, _ := time.Parse("2006-01-02", logs[i-1].Date)
				prev, _ := time.Parse("2006-01-02", logs[i].Date)
				if curr.Sub(prev).Hours()/24 == 1 {
					currentStreak++
				} else {
					break
				}
			}
			streak.CurrentStreak = currentStreak
		}
		// longest_streak never decreases

		if err := tx.Save(&streak).Error; err != nil {
			return internalError(err)
		}
		return nil
	})
}

// GetTodayStatus returns today's WIB date and all active habits for a user with check-in status.
func (s *HabitService) GetTodayStatus(userID uint) (*TodayOverview, error) {
	today := TodayWIB()

	var habits []models.Habit
	if err := s.DB.Where("user_id = ? AND is_active = ?", userID, true).
		Order("created_at ASC").
		Find(&habits).Error; err != nil {
		return nil, internalError(err)
	}

	if len(habits) == 0 {
		return &TodayOverview{Date: today, Habits: []TodayStatus{}}, nil
	}

	habitIDs := make([]uint, len(habits))
	for i, h := range habits {
		habitIDs[i] = h.ID
	}

	var logs []models.HabitLog
	s.DB.Where("habit_id IN ? AND date = ? AND is_done = ?", habitIDs, today, true).Find(&logs)
	logMap := make(map[uint]models.HabitLog, len(logs))
	for _, log := range logs {
		logMap[log.HabitID] = log
	}

	var streaks []models.Streak
	s.DB.Where("habit_id IN ?", habitIDs).Find(&streaks)
	streakMap := make(map[uint]models.Streak, len(streaks))
	for _, st := range streaks {
		streakMap[st.HabitID] = st
	}

	statuses := make([]TodayStatus, 0, len(habits))
	for _, habit := range habits {
		status := TodayStatus{
			HabitID:  habit.ID,
			Name:     habit.Name,
			Category: habit.Category,
		}
		if log, ok := logMap[habit.ID]; ok {
			status.IsDoneToday = true
			status.Note = log.Note
		}
		if st, ok := streakMap[habit.ID]; ok {
			status.CurrentStreak = st.CurrentStreak
		}
		statuses = append(statuses, status)
	}

	return &TodayOverview{Date: today, Habits: statuses}, nil
}

// getStreakSummary returns only the current and longest streak for a habit.
func (s *HabitService) getStreakSummary(habitID uint) (currentStreak, longestStreak int) {
	var streak models.Streak
	if err := s.DB.Where("habit_id = ?", habitID).First(&streak).Error; err != nil {
		return 0, 0
	}
	return streak.CurrentStreak, streak.LongestStreak
}
