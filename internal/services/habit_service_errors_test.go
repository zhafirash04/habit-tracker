package services

import (
	"errors"
	"testing"
)

// These tests lock the classification of failures at the service boundary.
// They assert on error identity, never on message text, so that rewording a
// user-facing message can never change how a failure is classified.

func TestHabitService_Create_InvalidNotifyTimeIsValidationError(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "valuser", "Habit", "health")

	bad := "25:99"
	_, err := svc.Create(userID, CreateHabitInput{Name: "X", NotifyTime: &bad})
	if err == nil {
		t.Fatal("expected an error for invalid notify_time")
	}
	if !errors.Is(err, ErrValidation) {
		t.Errorf("expected ErrValidation, got %v", err)
	}
	if err.Error() == "" {
		t.Error("validation error must carry a user-facing message")
	}
}

func TestHabitService_Update_InvalidNotifyTimeIsValidationError(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "valuser2", "Habit", "health")

	created, err := svc.Create(userID, CreateHabitInput{Name: "X"})
	if err != nil {
		t.Fatalf("setup create failed: %v", err)
	}

	bad := "7:00"
	_, err = svc.Update(userID, created.ID, UpdateHabitInput{NotifyTime: &bad})
	if err == nil {
		t.Fatal("expected an error for invalid notify_time")
	}
	if !errors.Is(err, ErrValidation) {
		t.Errorf("expected ErrValidation, got %v", err)
	}
}

func TestHabitService_Update_MissingHabitIsNotFound(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "nfuser", "Habit", "health")

	name := "New"
	_, err := svc.Update(userID, 999999, UpdateHabitInput{Name: &name})
	if err == nil {
		t.Fatal("expected an error for a missing habit")
	}
	if !errors.Is(err, ErrNotFound) {
		t.Errorf("expected ErrNotFound, got %v", err)
	}
}

func TestHabitService_GetByID_MissingHabitIsNotFound(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "nfuser2", "Habit", "health")

	_, err := svc.GetByID(userID, 999999)
	if err == nil {
		t.Fatal("expected an error for a missing habit")
	}
	if !errors.Is(err, ErrNotFound) {
		t.Errorf("expected ErrNotFound, got %v", err)
	}
}

func TestHabitService_Delete_MissingHabitIsNotFound(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "nfuser3", "Habit", "health")

	err := svc.Delete(userID, 999999)
	if err == nil {
		t.Fatal("expected an error for a missing habit")
	}
	if !errors.Is(err, ErrNotFound) {
		t.Errorf("expected ErrNotFound, got %v", err)
	}
}

// A validation failure must be distinguishable from a missing record: that
// distinction is what the HTTP layer maps to 400 versus 404.
func TestHabitService_ValidationIsDistinctFromNotFound(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "distinct", "Habit", "health")

	bad := "99:99"
	_, validationErr := svc.Create(userID, CreateHabitInput{Name: "X", NotifyTime: &bad})
	_, notFoundErr := svc.GetByID(userID, 999999)

	if errors.Is(validationErr, ErrNotFound) {
		t.Error("a validation failure must not be classified as not-found")
	}
	if errors.Is(notFoundErr, ErrValidation) {
		t.Error("a missing record must not be classified as a validation failure")
	}
}

func TestHabitService_Checkin_MissingHabitIsNotFound(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, _ := seedHabit(t, db, "checkin_missing", "Habit", "health")

	_, err := svc.Checkin(userID, 999999, nil)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
