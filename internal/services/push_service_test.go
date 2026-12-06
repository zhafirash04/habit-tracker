package services

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"

	"habitflow/internal/config"
	"habitflow/internal/models"

	webpush "github.com/SherClockHolmes/webpush-go"
)

func TestPushService_SubscribeAndUnsubscribe(t *testing.T) {
	db := setupTestDB(t)
	cfg := &config.Config{
		VAPIDPublicKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-Skv6QujElssLnvOd4D5eA1g30OH4yDxwpqYbG_Rz-0pxqR7YVErHeVo",
	}
	svc := NewPushService(db, cfg, nil)

	user := models.User{Name: "pushuser", Email: "push@test.com", PasswordHash: "hash"}
	db.Create(&user)

	// Valid subscription
	input := SubscribeInput{
		Endpoint: "https://fcm.googleapis.com/fcm/send/sample-token-12345",
		Keys: SubscribeKeys{
			P256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QT9bP04IfAs-1G9iZ4lXf8yL8D6aR7n8_u7v9rA",
			Auth:   "tBHItJAhOKFs0t19EmwZeA",
		},
	}

	sub, err := svc.Subscribe(user.ID, input)
	if err != nil {
		t.Fatalf("unexpected error on subscribe: %v", err)
	}
	if sub.ID == 0 || sub.Endpoint != input.Endpoint {
		t.Fatalf("invalid subscription result: %+v", sub)
	}

	// Idempotent resubscribe (replaces record)
	sub2, err := svc.Subscribe(user.ID, input)
	if err != nil {
		t.Fatalf("unexpected error on resubscribe: %v", err)
	}
	if sub2.Endpoint != sub.Endpoint {
		t.Fatalf("expected same endpoint, got %s vs %s", sub2.Endpoint, sub.Endpoint)
	}
	var count int64
	db.Model(&models.PushSubscription{}).Where("user_id = ?", user.ID).Count(&count)
	if count != 1 {
		t.Fatalf("expected exactly 1 subscription, got %d", count)
	}

	// VAPID Public Key
	vapidKey := svc.GetVAPIDPublicKey()
	if vapidKey != cfg.VAPIDPublicKey {
		t.Fatalf("expected %s, got %s", cfg.VAPIDPublicKey, vapidKey)
	}

	// Unsubscribe
	if err := svc.Unsubscribe(user.ID, input.Endpoint); err != nil {
		t.Fatalf("unexpected error on unsubscribe: %v", err)
	}

	// Verify subscription removed
	var remainingCount int64
	db.Model(&models.PushSubscription{}).Where("user_id = ? AND endpoint = ?", user.ID, input.Endpoint).Count(&remainingCount)
	if remainingCount != 0 {
		t.Fatalf("expected 0 subscriptions remaining, got %d", remainingCount)
	}
}

func TestPushService_ValidationEdgeCases(t *testing.T) {
	db := setupTestDB(t)
	cfg := &config.Config{VAPIDPublicKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-Skv6QujElssLnvOd4D5eA1g30OH4yDxwpqYbG_Rz-0pxqR7YVErHeVo"}
	svc := NewPushService(db, cfg, nil)

	testCases := []struct {
		name     string
		input    SubscribeInput
		hasError bool
	}{
		{
			name: "Non-HTTPS endpoint",
			input: SubscribeInput{
				Endpoint: "http://fcm.googleapis.com/send/123",
				Keys:     SubscribeKeys{P256dh: "p256", Auth: "auth"},
			},
			hasError: true,
		},
		{
			name: "Localhost SSRF attempt",
			input: SubscribeInput{
				Endpoint: "https://localhost:8080/push",
				Keys:     SubscribeKeys{P256dh: "p256", Auth: "auth"},
			},
			hasError: true,
		},
		{
			name: "Private IPv4 SSRF attempt",
			input: SubscribeInput{
				Endpoint: "https://192.168.1.1/push",
				Keys:     SubscribeKeys{P256dh: "p256", Auth: "auth"},
			},
			hasError: true,
		},
		{
			name: "Loopback IPv4 SSRF attempt",
			input: SubscribeInput{
				Endpoint: "https://127.0.0.1/push",
				Keys:     SubscribeKeys{P256dh: "p256", Auth: "auth"},
			},
			hasError: true,
		},
		{
			name: "Missing keys",
			input: SubscribeInput{
				Endpoint: "https://fcm.googleapis.com/send/123",
				Keys:     SubscribeKeys{P256dh: "", Auth: ""},
			},
			hasError: true,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := svc.Subscribe(1, tc.input)
			if tc.hasError && err == nil {
				t.Fatalf("expected error for case %s, got nil", tc.name)
			}
		})
	}
}

func TestPushService_SendToUser_DeliversPayload(t *testing.T) {
	db := setupTestDB(t)
	cfg := &config.Config{
		VAPIDPublicKey:  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-Skv6QujElssLnvOd4D5eA1g30OH4yDxwpqYbG_Rz-0pxqR7YVErHeVo",
		VAPIDPrivateKey: "test-private-key",
		VAPIDSubject:    "mailto:test@habitflow.app",
	}

	user := models.User{Name: "sender_u", Email: "sender@test.com", PasswordHash: "hash"}
	db.Create(&user)
	db.Create(&models.PushSubscription{UserID: user.ID, Endpoint: "https://push.example/1", P256dh: "p1", Auth: "a1"})
	db.Create(&models.PushSubscription{UserID: user.ID, Endpoint: "https://push.example/2", P256dh: "p2", Auth: "a2"})

	var sentEndpoints []string
	var sentPayload PushPayload
	mockSender := func(payload []byte, sub *webpush.Subscription, opts *webpush.Options) (*http.Response, error) {
		sentEndpoints = append(sentEndpoints, sub.Endpoint)
		if err := json.Unmarshal(payload, &sentPayload); err != nil {
			t.Fatalf("invalid payload JSON: %v", err)
		}
		if opts.VAPIDPublicKey != cfg.VAPIDPublicKey || opts.VAPIDPrivateKey != cfg.VAPIDPrivateKey {
			t.Fatalf("unexpected VAPID options: %+v", opts)
		}
		return &http.Response{
			StatusCode: http.StatusCreated,
			Body:       io.NopCloser(strings.NewReader("")),
		}, nil
	}

	svc := NewPushService(db, cfg, mockSender)
	err := svc.SendToUser(user.ID, PushPayload{Title: "Reminder", Body: "Minum Air"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(sentEndpoints) != 2 {
		t.Fatalf("expected 2 deliveries, got %d", len(sentEndpoints))
	}
	if sentPayload.Title != "Reminder" || sentPayload.Body != "Minum Air" {
		t.Fatalf("unexpected payload: %+v", sentPayload)
	}
}

func TestPushService_SendToUser_RemovesExpiredSubscriptions(t *testing.T) {
	db := setupTestDB(t)
	cfg := &config.Config{
		VAPIDPublicKey:  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-Skv6QujElssLnvOd4D5eA1g30OH4yDxwpqYbG_Rz-0pxqR7YVErHeVo",
		VAPIDPrivateKey: "test-private-key",
		VAPIDSubject:    "mailto:test@habitflow.app",
	}

	user := models.User{Name: "expire_u", Email: "expire@test.com", PasswordHash: "hash"}
	db.Create(&user)
	db.Create(&models.PushSubscription{UserID: user.ID, Endpoint: "https://push.example/gone", P256dh: "p1", Auth: "a1"})
	db.Create(&models.PushSubscription{UserID: user.ID, Endpoint: "https://push.example/valid", P256dh: "p2", Auth: "a2"})

	mockSender := func(payload []byte, sub *webpush.Subscription, opts *webpush.Options) (*http.Response, error) {
		if sub.Endpoint == "https://push.example/gone" {
			return &http.Response{
				StatusCode: http.StatusGone,
				Body:       io.NopCloser(strings.NewReader("")),
			}, errors.New("subscription expired")
		}
		return &http.Response{
			StatusCode: http.StatusCreated,
			Body:       io.NopCloser(strings.NewReader("")),
		}, nil
	}

	svc := NewPushService(db, cfg, mockSender)
	if err := svc.SendToUser(user.ID, PushPayload{Title: "Test", Body: "Body"}); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	var remaining []models.PushSubscription
	db.Where("user_id = ?", user.ID).Find(&remaining)
	if len(remaining) != 1 || remaining[0].Endpoint != "https://push.example/valid" {
		t.Fatalf("expected only valid subscription to remain, got %+v", remaining)
	}
}

func TestPushService_SendToUser_SkipsWhenVAPIDMissing(t *testing.T) {
	db := setupTestDB(t)
	cfg := &config.Config{}

	called := false
	mockSender := func(payload []byte, sub *webpush.Subscription, opts *webpush.Options) (*http.Response, error) {
		called = true
		return nil, nil
	}

	svc := NewPushService(db, cfg, mockSender)
	if err := svc.SendToUser(1, PushPayload{Title: "Test", Body: "Body"}); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if called {
		t.Fatal("expected sender not to be called when VAPID keys are missing")
	}
}
