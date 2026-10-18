package handlers

import (
	"errors"
	"log"
	"net/http"

	"habitflow/internal/services"

	"github.com/gin-gonic/gin"
)

// genericInternalMessage is what a client sees when something failed that they
// cannot act on. It never carries the underlying cause.
const genericInternalMessage = "Terjadi kesalahan pada server"

// mapError turns a service-layer error into the HTTP status and the message the
// client is allowed to see. It is the single place where that decision is made.
//
// Classification is by error identity, never by message text, so rewording a
// user-facing message can never change a status code.
func mapError(err error) (int, string) {
	switch {
	case err == nil:
		return http.StatusOK, ""

	// Specific check-in outcomes keep their existing semantics.
	case errors.Is(err, services.ErrAlreadyCheckedIn):
		return http.StatusConflict, err.Error()
	case errors.Is(err, services.ErrNoCheckinToday):
		return http.StatusNotFound, err.Error()

	// Push subscription limits.
	case errors.Is(err, services.ErrInvalidSubscription):
		return http.StatusBadRequest, err.Error()
	case errors.Is(err, services.ErrSubscriptionLimit):
		return http.StatusTooManyRequests, err.Error()

	// General classification.
	case errors.Is(err, services.ErrValidation):
		return http.StatusBadRequest, err.Error()
	case errors.Is(err, services.ErrNotFound):
		return http.StatusNotFound, err.Error()
	case errors.Is(err, services.ErrConflict):
		return http.StatusConflict, err.Error()
	case errors.Is(err, services.ErrUnauthorized):
		return http.StatusUnauthorized, err.Error()

	case errors.Is(err, services.ErrInternal):
		// Recognisably internal: log the cause, tell the client nothing.
		log.Printf("internal service error: %v", err)
		return http.StatusInternalServerError, genericInternalMessage

	default:
		// Unrecognised means we cannot describe it safely. The cause goes to
		// the server log; the client gets nothing specific.
		log.Printf("unhandled service error: %v", err)
		return http.StatusInternalServerError, genericInternalMessage
	}
}

// respondError classifies err and writes the error envelope. It is the only
// path an error should take out of a handler.
func respondError(c *gin.Context, err error) {
	status, message := mapError(err)
	respond(c, status, message)
}

// respondValidationFailure writes the 400 returned when request binding fails.
// The binding library's text is not forwarded: it describes our struct tags,
// not the client's problem.
func respondValidationFailure(c *gin.Context) {
	respond(c, http.StatusBadRequest, "Validasi gagal")
}

// respondBadRequest writes a 400 for a malformed path parameter or similar
// request-level problem that never reaches the service layer.
func respondBadRequest(c *gin.Context, message string) {
	respond(c, http.StatusBadRequest, message)
}

// respond writes the error envelope. Every error response goes through here,
// so the shape is defined once.
func respond(c *gin.Context, status int, message string) {
	c.JSON(status, gin.H{
		"success": false,
		"message": message,
		"data":    nil,
	})
}
