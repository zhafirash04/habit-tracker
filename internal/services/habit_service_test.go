package services

import (
	"testing"
)

func TestHabitService_CRUD(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)

	userID, _ := seedHabit(t, db, "habituser", "Initial Habit", "Health")

	// 1. Create habit
	notifyTime := "08:30"
	created, err := svc.Create(userID, CreateHabitInput{
		Name:       "Minum Air 2L",
		Category:   "Health",
		NotifyTime: &notifyTime,
	})
	if err != nil {
		t.Fatalf("unexpected error on create: %v", err)
	}
	if created.Name != "Minum Air 2L" || created.ID == 0 {
		t.Fatalf("invalid created habit: %+v", created)
	}

	// 2. GetAll habits
	habits, err := svc.GetAll(userID)
	if err != nil {
		t.Fatalf("unexpected error on get all: %v", err)
	}
	if len(habits) != 2 {
		t.Fatalf("expected 2 habits, got %d", len(habits))
	}

	// 3. GetByID
	h, err := svc.GetByID(userID, created.ID)
	if err != nil {
		t.Fatalf("unexpected error on get by id: %v", err)
	}
	if h.ID != created.ID || h.Name != "Minum Air 2L" {
		t.Fatalf("mismatch habit retrieved: %+v", h)
	}

	// 4. Update
	newName := "Minum Air 3L"
	updated, err := svc.Update(userID, created.ID, UpdateHabitInput{
		Name: &newName,
	})
	if err != nil {
		t.Fatalf("unexpected error on update: %v", err)
	}
	if updated.Name != "Minum Air 3L" {
		t.Fatalf("expected name to be Minum Air 3L, got %s", updated.Name)
	}

	// 5. Delete
	if err := svc.Delete(userID, created.ID); err != nil {
		t.Fatalf("unexpected error on delete: %v", err)
	}

	// Verify habit is inactive or not present in active GetAll
	hAfterDelete, err := svc.GetByID(userID, created.ID)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if hAfterDelete.IsActive {
		t.Fatal("expected habit to be inactive after delete, got active")
	}

	habitsAfter, err := svc.GetAll(userID)
	if err != nil {
		t.Fatalf("unexpected error on get all after delete: %v", err)
	}
	if len(habitsAfter) != 1 {
		t.Fatalf("expected 1 active habit after delete, got %d", len(habitsAfter))
	}
}

func TestHabitService_EdgeCases(t *testing.T) {
	db := setupTestDB(t)
	svc := NewHabitService(db)
	userID, habitID := seedHabit(t, db, "edgeuser", "Base Habit", "Study")

	// Invalid notify_time format
	invalidTime := "25:99"
	_, err := svc.Create(userID, CreateHabitInput{
		Name:       "Test Invalid Time",
		NotifyTime: &invalidTime,
	})
	if err == nil {
		t.Fatal("expected error on invalid notify_time, got nil")
	}

	// Unauthorized access to another user's habit
	otherUserID := userID + 99
	_, err = svc.GetByID(otherUserID, habitID)
	if err == nil {
		t.Fatal("expected error accessing other user's habit, got nil")
	}

	// Delete non-existent habit
	err = svc.Delete(userID, 99999)
	if err == nil {
		t.Fatal("expected error deleting non-existent habit, got nil")
	}
}
