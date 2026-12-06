package handlers

import (
	"net/http"
	"strconv"

	"habitflow/internal/services"

	"github.com/gin-gonic/gin"
)

// CheckinHandler handles daily habit check-in requests.
type CheckinHandler struct {
	Service *services.HabitService
}

// NewCheckinHandler creates a new CheckinHandler.
func NewCheckinHandler(service *services.HabitService) *CheckinHandler {
	return &CheckinHandler{Service: service}
}

// checkInput holds the optional request body for a check-in.
type checkInput struct {
	Note *string `json:"note"` // optional one-line note
}

// Check handles POST /api/v1/habits/:id/check
func (h *CheckinHandler) Check(c *gin.Context) {
	userID := c.GetUint("user_id")
	habitID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		respondBadRequest(c, "ID habit tidak valid")
		return
	}

	var input checkInput
	c.ShouldBindJSON(&input) // optional body

	result, err := h.Service.Checkin(userID, uint(habitID), input.Note)
	if err != nil {
		respondError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Habit berhasil dicheckin!",
		"data":    result,
	})
}

// Undo handles DELETE /api/v1/habits/:id/check
func (h *CheckinHandler) Undo(c *gin.Context) {
	userID := c.GetUint("user_id")
	habitID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		respondBadRequest(c, "ID habit tidak valid")
		return
	}

	if err := h.Service.UndoCheckin(userID, uint(habitID)); err != nil {
		respondError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Checkin hari ini berhasil dibatalkan",
		"data":    nil,
	})
}

// Today handles GET /api/v1/habits/today
func (h *CheckinHandler) Today(c *gin.Context) {
	userID := c.GetUint("user_id")

	overview, err := h.Service.GetTodayStatus(userID)
	if err != nil {
		respondError(c, err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "Status habit hari ini",
		"data":    overview,
	})
}
