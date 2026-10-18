package handlers

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"habitflow/internal/services"
)

func TestMapError_ClassifiesByIdentity(t *testing.T) {
	cases := []struct {
		name       string
		err        error
		wantStatus int
		wantMsg    string
	}{
		{"validation", services.ErrValidation, http.StatusBadRequest, "validasi gagal"},
		{"not found", services.ErrNotFound, http.StatusNotFound, "data tidak ditemukan"},
		{"conflict", services.ErrConflict, http.StatusConflict, "konflik data"},
		{"unauthorized", services.ErrUnauthorized, http.StatusUnauthorized, "tidak terautentikasi"},
		{"already checked in", services.ErrAlreadyCheckedIn, http.StatusConflict, "habit sudah dicheckin hari ini"},
		{"no checkin today", services.ErrNoCheckinToday, http.StatusNotFound, "tidak ada checkin hari ini untuk di-undo"},
		{"invalid subscription", services.ErrInvalidSubscription, http.StatusBadRequest, "subscription push tidak valid"},
		{"subscription limit", services.ErrSubscriptionLimit, http.StatusTooManyRequests, "batas subscription perangkat tercapai"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			status, msg := mapError(tc.err)
			if status != tc.wantStatus {
				t.Errorf("expected status %d, got %d", tc.wantStatus, status)
			}
			if msg != tc.wantMsg {
				t.Errorf("expected message %q, got %q", tc.wantMsg, msg)
			}
		})
	}
}

// A wrapped classification error must still be recognised, and must report the
// specific reason the service attached rather than the sentinel's generic text.
func TestMapError_UnwrapsWrappedClassification(t *testing.T) {
	wrapped := fmt.Errorf("%w: format notify_time harus HH:MM (contoh: 07:00)", services.ErrValidation)

	status, msg := mapError(wrapped)
	if status != http.StatusBadRequest {
		t.Errorf("expected 400, got %d", status)
	}
	if !strings.Contains(msg, "format notify_time") {
		t.Errorf("expected the specific reason to survive wrapping, got %q", msg)
	}
}

// An unrecognised error must never leak its cause to the client, and must be
// reported as a generic 500.
func TestMapError_UnknownErrorIsGenericAndDoesNotLeak(t *testing.T) {
	cause := errors.New("SQLSTATE 42P01: relation \"habit_logs\" does not exist")
	status, msg := mapError(cause)

	if status != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", status)
	}
	if msg != genericInternalMessage {
		t.Errorf("expected the generic message, got %q", msg)
	}
	for _, marker := range []string{"SQLSTATE", "habit_logs", "does not exist"} {
		if strings.Contains(msg, marker) {
			t.Errorf("message leaks internal detail %q: %q", marker, msg)
		}
	}
}

// An internal error must be classified as internal and must not surface its
// cause through the mapped message.
func TestMapError_InternalErrorHidesCause(t *testing.T) {
	cause := errors.New("pq: password authentication failed for user \"postgres\"")
	wrapped := fmt.Errorf("%w: %w", services.ErrInternal, cause)

	status, msg := mapError(wrapped)
	if status != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", status)
	}
	if msg != genericInternalMessage {
		t.Errorf("expected the generic message, got %q", msg)
	}
	if strings.Contains(msg, "postgres") {
		t.Errorf("message leaks the cause: %q", msg)
	}
}
