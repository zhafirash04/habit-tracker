package services

import (
	"math"
	"time"

	"habitflow/internal/models"
)

// HabitScore holds the consistency score for a single habit.
type HabitScore struct {
	HabitID   uint    `json:"habit_id"`
	HabitName string  `json:"habit_name"`
	Category  string  `json:"category"`
	Score     float64 `json:"score"`      // 0-100
	Done      int     `json:"done"`       // days completed
	Total     int     `json:"total_days"` // total days in range
}

// OverallScore holds the overall consistency score across all habits.
type OverallScore struct {
	Overall     float64      `json:"overall_score"` // average across all habits
	HabitScores []HabitScore `json:"habit_scores"`
	Period      string       `json:"period"` // e.g. "last_7_days"
}

// CalculateScore computes the consistency score for all active user habits over the last N days.
func (s *ReportService) CalculateScore(userID uint, days int) (*OverallScore, error) {
	endDate := time.Now().In(WIB)
	startDate := endDate.AddDate(0, 0, -days)

	period := startDate.Format("2006-01-02") + "_to_" + endDate.Format("2006-01-02")
	switch days {
	case 7:
		period = "last_7_days"
	case 30:
		period = "last_30_days"
	}

	return s.calculateScoreForRange(userID, startDate, endDate, days, period)
}

// calculateScoreForRange computes consistency scores for all active habits between startDate and endDate.
// When maxDays > 0 it caps the denominator at maxDays; otherwise it uses the inclusive calendar span.
func (s *ReportService) calculateScoreForRange(userID uint, startDate, endDate time.Time, maxDays int, periodLabel string) (*OverallScore, error) {
	var habits []models.Habit
	if err := s.DB.Where("user_id = ? AND is_active = ?", userID, true).Find(&habits).Error; err != nil {
		return nil, err
	}

	startWIB := startDate.In(WIB)
	endWIB := endDate.In(WIB)
	startStr := startWIB.Format("2006-01-02")
	endStr := endWIB.Format("2006-01-02")

	startDay := time.Date(startWIB.Year(), startWIB.Month(), startWIB.Day(), 0, 0, 0, 0, WIB)
	endDay := time.Date(endWIB.Year(), endWIB.Month(), endWIB.Day(), 0, 0, 0, 0, WIB)
	capDays := maxDays
	if capDays <= 0 {
		capDays = int(endDay.Sub(startDay).Hours()/24) + 1
		if capDays < 1 {
			capDays = 1
		}
	}

	var scores []HabitScore
	var totalScore float64

	for _, habit := range habits {
		var doneCount int64
		s.DB.Model(&models.HabitLog{}).
			Where("habit_id = ? AND user_id = ? AND is_done = ? AND date >= ? AND date <= ?",
				habit.ID, userID, true, startStr, endStr).
			Count(&doneCount)

		// Count only days since habit creation (or range start, whichever is later).
		habitStart := habit.CreatedAt.In(WIB)
		if habitStart.Before(startWIB) {
			habitStart = startWIB
		}
		habitStartDay := time.Date(habitStart.Year(), habitStart.Month(), habitStart.Day(), 0, 0, 0, 0, WIB)
		totalDays := int(endDay.Sub(habitStartDay).Hours()/24) + 1
		if totalDays <= 0 {
			totalDays = 1
		}
		if totalDays > capDays {
			totalDays = capDays
		}

		score := float64(doneCount) / float64(totalDays) * 100
		if score > 100 {
			score = 100
		}

		scores = append(scores, HabitScore{
			HabitID:   habit.ID,
			HabitName: habit.Name,
			Category:  habit.Category,
			Score:     math.Round(score*100) / 100,
			Done:      int(doneCount),
			Total:     totalDays,
		})

		totalScore += score
	}

	overall := 0.0
	if len(scores) > 0 {
		overall = math.Round(totalScore/float64(len(scores))*100) / 100
	}

	if periodLabel == "" {
		periodLabel = startStr + "_to_" + endStr
	}

	return &OverallScore{
		Overall:     overall,
		HabitScores: scores,
		Period:      periodLabel,
	}, nil
}
