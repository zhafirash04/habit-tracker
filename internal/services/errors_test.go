package services

import (
	"errors"
	"strings"
	"testing"
)

func TestClassificationError_SeparatesIdentityFromMessage(t *testing.T) {
	err := newValidationError("format waktu salah")

	if !errors.Is(err, ErrValidation) {
		t.Error("expected errors.Is to report ErrValidation")
	}
	if err.Error() != "format waktu salah" {
		t.Errorf("expected the public message, got %q", err.Error())
	}
	if errors.Is(err, ErrNotFound) {
		t.Error("a validation error must not report as NotFound")
	}
}

func TestInternalError_KeepsCauseUnwrappable(t *testing.T) {
	cause := errors.New("SQLSTATE 23505: duplicate key value")
	err := internalError(cause)

	if !errors.Is(err, ErrInternal) {
		t.Error("expected errors.Is to report ErrInternal")
	}
	// The cause must stay reachable so the server log can show it, even though
	// the message is never sent to a client.
	if !errors.Is(err, cause) {
		t.Error("expected the original cause to remain unwrappable")
	}
	if !strings.Contains(err.Error(), "SQLSTATE") {
		t.Error("expected the cause text to be preserved for logging")
	}
}

func TestInternalError_ToleratesNilCause(t *testing.T) {
	err := internalError(nil)
	if !errors.Is(err, ErrInternal) {
		t.Error("expected ErrInternal even with a nil cause")
	}
}
