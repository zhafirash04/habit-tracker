package services

import (
	"testing"

	"habitflow/internal/config"
)

func TestAuthService_FullFlow(t *testing.T) {
	db := setupTestDB(t)
	cfg := &config.Config{
		JWTSecret: "test-secret-key-32-chars-long-123456",
	}
	svc := NewAuthService(db, cfg)

	// 1. Register
	regRes, err := svc.Register(RegisterInput{
		Name:     "Test User",
		Email:    "testuser@habitflow.app",
		Password: "securepassword123",
	})
	if err != nil {
		t.Fatalf("unexpected error on register: %v", err)
	}
	if regRes.User.ID == 0 || regRes.Tokens.AccessToken == "" || regRes.Tokens.RefreshToken == "" {
		t.Fatalf("invalid register response: %+v", regRes)
	}

	// 2. Duplicate Register
	_, err = svc.Register(RegisterInput{
		Name:     "Another Name",
		Email:    "testuser@habitflow.app",
		Password: "password123",
	})
	if err == nil {
		t.Fatal("expected error on duplicate register, got nil")
	}

	// 3. Login Wrong Password
	_, err = svc.Login(LoginInput{
		Email:    "testuser@habitflow.app",
		Password: "wrongpassword",
	})
	if err == nil {
		t.Fatal("expected error on wrong password, got nil")
	}

	// 4. Login Unknown Email
	_, err = svc.Login(LoginInput{
		Email:    "unknown@habitflow.app",
		Password: "securepassword123",
	})
	if err == nil {
		t.Fatal("expected error on unknown email, got nil")
	}

	// 5. Login Success
	loginRes, err := svc.Login(LoginInput{
		Email:    "testuser@habitflow.app",
		Password: "securepassword123",
	})
	if err != nil {
		t.Fatalf("unexpected error on login: %v", err)
	}
	if loginRes.Tokens.AccessToken == "" {
		t.Fatal("expected non-empty access token")
	}

	// 6. Refresh Token
	refreshRes, err := svc.RefreshToken(loginRes.Tokens.RefreshToken)
	if err != nil {
		t.Fatalf("unexpected error on refresh token: %v", err)
	}
	if refreshRes.AccessToken == "" || refreshRes.RefreshToken == "" {
		t.Fatal("expected new access and refresh tokens")
	}

	// 7. Old refresh token should be rejected (token rotation)
	_, err = svc.RefreshToken(loginRes.Tokens.RefreshToken)
	if err == nil {
		t.Fatal("expected error reusing old refresh token, got nil")
	}

	// 8. Revoke Refresh Token
	err = svc.RevokeRefreshToken(refreshRes.RefreshToken)
	if err != nil {
		t.Fatalf("unexpected error on revoke refresh token: %v", err)
	}

	// 9. Revoked token cannot be used
	_, err = svc.RefreshToken(refreshRes.RefreshToken)
	if err == nil {
		t.Fatal("expected error using revoked refresh token, got nil")
	}
}
