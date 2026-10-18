package services

import (
	"errors"
	"fmt"
)

// Sentinel errors for check-in operations.
var (
	ErrAlreadyCheckedIn    = errors.New("habit sudah dicheckin hari ini")
	ErrNoCheckinToday      = errors.New("tidak ada checkin hari ini untuk di-undo")
	ErrInvalidSubscription = errors.New("subscription push tidak valid")
	ErrSubscriptionLimit   = errors.New("batas subscription perangkat tercapai")
)

// Classification sentinels. These carry no user-facing text of their own: they
// exist so the HTTP layer can decide a status code by error identity rather
// than by comparing message strings. Wrap them with a message at the point of
// failure so the client still gets a specific reason.
var (
	// ErrValidation marks a failure caused by invalid input.
	ErrValidation = errors.New("validasi gagal")

	// ErrNotFound marks a failure where the requested record does not exist,
	// or does not belong to the caller.
	ErrNotFound = errors.New("data tidak ditemukan")

	// ErrConflict marks a failure caused by the request colliding with
	// existing state.
	ErrConflict = errors.New("konflik data")

	// ErrUnauthorized marks a failure where credentials are missing, invalid,
	// or no longer usable.
	ErrUnauthorized = errors.New("tidak terautentikasi")

	// ErrInternal marks a failure the caller cannot act on. Its message is
	// never shown to clients; it exists so the HTTP layer can log the cause
	// and fall back to a generic response.
	ErrInternal = errors.New("kesalahan internal")
)

// domainError classifies a failure by wrapping a sentinel while exposing a
// message that is safe to show the client. errors.Is reports the sentinel;
// Error returns the public message.
type domainError struct {
	sentinel error
	message  string
}

func (e *domainError) Error() string { return e.message }
func (e *domainError) Unwrap() error { return e.sentinel }

func classification(sentinel error, message string) error {
	return &domainError{sentinel: sentinel, message: message}
}

// newValidationError reports invalid input with a message safe to show.
func newValidationError(message string) error {
	return classification(ErrValidation, message)
}

// newNotFoundError reports a missing record with a message safe to show.
func newNotFoundError(message string) error {
	return classification(ErrNotFound, message)
}

// newConflictError reports a collision with existing state.
func newConflictError(message string) error {
	return classification(ErrConflict, message)
}

// newUnauthorizedError reports a credential failure. The message is shown to
// the client, so it must not reveal which part of the credential was wrong.
func newUnauthorizedError(message string) error {
	return classification(ErrUnauthorized, message)
}

// internalError wraps an unexpected failure. Both the sentinel and the cause
// stay unwrappable, so the HTTP layer can classify it while the server log
// keeps the driver-level detail that the client must never see.
func internalError(cause error) error {
	if cause == nil {
		cause = errors.New("penyebab tidak diketahui")
	}
	return fmt.Errorf("%w: %w", ErrInternal, cause)
}
