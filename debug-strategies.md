# HabitFlow — Walkthrough Logika Utama

> Dibuat menggunakan `/debugging-strategies` · 2026-04-06

---

## 1. Bagaimana Habit Dibuat

**File:** `internal/handlers/habit_handler.go` → `internal/services/habit_service.go`

```
POST /api/v1/habits
  → HabitHandler.Create (habit_handler.go:23)
    → HabitService.Create (habit_service.go:81)
```

**Alur:**
1. Handler mengambil `user_id` dari JWT context (`c.GetUint("user_id")`)
2. Bind JSON body ke `CreateHabitInput` (fields: `name`, `category`, `notify_time`)
3. Validasi format `notify_time` dengan regex `^([01]\d|2[0-3]):([0-5]\d)$` — harus format `HH:MM`
4. Default category = `"general"` jika kosong
5. Insert ke tabel `habits` dengan `is_active = true`
6. **Langsung buat record `Streak`** dengan `current_streak = 0, longest_streak = 0` — ini penting agar streak selalu ada sejak habit pertama dibuat

```go
// habit_service.go:105-110
streak := models.Streak{
    HabitID:       habit.ID,
    CurrentStreak: 0,
    LongestStreak: 0,
}
s.DB.Create(&streak)
```

**Delete** adalah soft delete: hanya set `is_active = false`, data tidak dihapus.

---

## 2. Bagaimana Completion Di-tracking (Check-in)

**File:** `internal/handlers/checkin_handler.go` → `internal/services/streak_service.go`

```
POST /api/v1/habits/:id/check
  → CheckinHandler.Check (checkin_handler.go:32)
    → StreakService.Checkin (streak_service.go:48)
```

**Seluruh proses berjalan dalam satu database transaction:**

```
Langkah 1: Verifikasi habit milik user & is_active = true
Langkah 2: Cek apakah sudah check-in hari ini → return ErrAlreadyCheckedIn jika ya
Langkah 3: Insert/Update HabitLog (date=today, is_done=true, completed_at=now WIB)
Langkah 4: Lock baris Streak dengan SELECT FOR UPDATE → cegah race condition
Langkah 5: Hitung streak baru:
           - LastDoneDate = kemarin → streak++  (consecutive)
           - LastDoneDate = hari ini → skip      (sudah terhitung)
           - LastDoneDate = lainnya → streak = 1 (gap, mulai ulang)
           - LastDoneDate = nil    → streak = 1  (pertama kali)
Langkah 6: Update longest_streak jika current_streak melebihinya
```

**Semua waktu menggunakan timezone WIB (Asia/Jakarta = UTC+7):**
```go
// streak_service.go:13
var WIB = time.FixedZone("WIB", 7*3600)
```

**Undo check-in** (`DELETE /api/v1/habits/:id/check`, `streak_service.go:154`): Hapus log hari ini, lalu hitung ulang streak dari scratch dengan membaca semua log dan menghitung hari berturut-turut mundur dari yang terbaru.

---

## 3. Bagaimana Consistency Score Dihitung

**File:** `internal/services/score_service.go`

```
GET /api/v1/reports/score?days=7  (atau 30)
  → ScoreService.Calculate (score_service.go:39)
```

**Formula per habit:**

```
Score (0-100) = (jumlah hari done dalam range) / (total hari yang mungkin) × 100
```

**Detail `total hari yang mungkin`** — tidak selalu = `days`:
- Jika habit dibuat setelah `startDate`, maka dihitung dari tanggal pembuatan habit (bukan awal range)
- Ini adil: habit yang baru dibuat 3 hari lalu tidak dihukum karena 4 hari sebelumnya

```go
// score_service.go:62-75
habitStart := habit.CreatedAt
if habitStart.Before(startDate) {
    habitStart = startDate  // ambil yang lebih baru
}
totalDays := int(endDay.Sub(habitStartDay).Hours()/24) + 1
```

**Overall Score** = rata-rata dari semua score habit, dibulatkan 2 desimal:

```go
// score_service.go:93-96
overall = math.Round(totalScore/float64(len(scores))*100) / 100
```

**Contoh konkret:**
```
Habit "Olahraga", dibuat 10 hari lalu, request last_7_days
→ totalDays = 7 (karena habit lebih lama dari range)
→ done = 5 hari
→ Score = 5/7 × 100 = 71.43

Habit "Baca Buku", dibuat 3 hari lalu, request last_7_days
→ totalDays = 3 (bukan 7, karena habit baru)
→ done = 3 hari
→ Score = 3/3 × 100 = 100.00

Overall = (71.43 + 100.00) / 2 = 85.72
```

---

## Ringkasan Alur Data

```
User → POST /habits → HabitService.Create
                       ↳ INSERT habits + INSERT streak (streak=0)

User → POST /habits/:id/check → StreakService.Checkin [TRANSACTION]
                                  ↳ INSERT/UPDATE habit_logs
                                  ↳ UPDATE streak (current, longest)

User → GET /reports/score → ScoreService.Calculate
                              ↳ COUNT habit_logs per habit
                              ↳ done/totalDays × 100 per habit
                              ↳ avg semua habit = overall score
```

---

## File-file Kunci

| File | Tanggung Jawab |
|------|----------------|
| `internal/services/habit_service.go` | CRUD habit, inisialisasi streak |
| `internal/services/streak_service.go` | Check-in, kalkulasi streak, undo |
| `internal/services/score_service.go` | Kalkulasi consistency score |
| `internal/handlers/habit_handler.go` | HTTP binding untuk habit CRUD |
| `internal/handlers/checkin_handler.go` | HTTP binding untuk check-in & today status |
