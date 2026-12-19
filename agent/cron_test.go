package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestParseCrontabSystem(t *testing.T) {
	input := `
# comment
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin

17 * * * * root cd / && run-parts --report /etc/cron.hourly
@reboot www-data /usr/bin/php /var/www/app/artisan schedule:run
`
	jobs := parseCrontab([]byte(input), "/etc/crontab", "", true)
	if len(jobs) != 2 {
		t.Fatalf("expected 2 jobs, got %d: %+v", len(jobs), jobs)
	}
	if jobs[0].Schedule != "17 * * * *" || jobs[0].User != "root" || jobs[0].Command != "cd / && run-parts --report /etc/cron.hourly" {
		t.Fatalf("unexpected job[0]: %+v", jobs[0])
	}
	if jobs[1].Schedule != "@reboot" || jobs[1].User != "www-data" {
		t.Fatalf("unexpected job[1]: %+v", jobs[1])
	}
}

func TestParseCrontabUser(t *testing.T) {
	input := `
MAILTO=""
0 3 * * * /home/alice/backup.sh
@daily /usr/local/bin/cleanup
`
	jobs := parseCrontab([]byte(input), "/var/spool/cron/crontabs/alice", "alice", false)
	if len(jobs) != 2 {
		t.Fatalf("expected 2 jobs, got %d: %+v", len(jobs), jobs)
	}
	if jobs[0].User != "alice" || jobs[0].Schedule != "0 3 * * *" || jobs[0].Command != "/home/alice/backup.sh" {
		t.Fatalf("unexpected job[0]: %+v", jobs[0])
	}
	if jobs[1].Schedule != "@daily" || jobs[1].Command != "/usr/local/bin/cleanup" {
		t.Fatalf("unexpected job[1]: %+v", jobs[1])
	}
}

func TestReadCronFrom(t *testing.T) {
	dir := t.TempDir()
	etcCrontab := filepath.Join(dir, "crontab")
	cronD := filepath.Join(dir, "cron.d")
	daily := filepath.Join(dir, "cron.daily")
	spool := filepath.Join(dir, "crontabs")

	for _, d := range []string{cronD, daily, spool} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}

	if err := os.WriteFile(etcCrontab, []byte("5 * * * * root echo etc\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(cronD, "job1"), []byte("10 * * * * bob echo d\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(cronD, ".hidden"), []byte("1 * * * * root echo hidden\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(spool, "alice"), []byte("15 * * * * echo alice\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(daily, "enabled-script"), []byte("#!/bin/sh\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(daily, "disabled-script"), []byte("#!/bin/sh\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	res := readCronFrom(context.Background(), cronLocations{
		etcCrontab: etcCrontab,
		cronDDir:   cronD,
		periodDirs: []struct{ period, path string }{
			{period: "daily", path: daily},
		},
		spoolDirs:  []string{spool},
		skipTimers: true,
	})

	if len(res.Jobs) != 3 {
		t.Fatalf("expected 3 jobs, got %d: %+v", len(res.Jobs), res.Jobs)
	}
	if len(res.DirEntries) != 2 {
		t.Fatalf("expected 2 dir entries, got %d: %+v", len(res.DirEntries), res.DirEntries)
	}
	enabledByName := map[string]bool{}
	for _, e := range res.DirEntries {
		enabledByName[e.Name] = e.Enabled
	}
	if !enabledByName["enabled-script"] || enabledByName["disabled-script"] {
		t.Fatalf("unexpected enabled states: %+v", enabledByName)
	}
}

func TestParseSystemdTimers(t *testing.T) {
	out := `Sat 2026-12-19 19:00:00 UTC 30min left Sat 2026-12-19 18:00:00 UTC 30min ago apt-daily.timer apt-daily.service
- - Sat 2026-12-19 10:00:00 UTC 8h ago fstrim.timer fstrim.service
Sun 2026-12-20 00:00:00 UTC 5h left - - logrotate.timer logrotate.service
`
	timers := parseSystemdTimers([]byte(out))
	if len(timers) != 3 {
		t.Fatalf("expected 3 timers, got %d: %+v", len(timers), timers)
	}
	if timers[0].Unit != "apt-daily.timer" || timers[0].Activates != "apt-daily.service" {
		t.Fatalf("unexpected timer[0]: %+v", timers[0])
	}
	if timers[0].Next != "Sat 2026-12-19 19:00:00 UTC" || timers[0].Last != "Sat 2026-12-19 18:00:00 UTC" {
		t.Fatalf("unexpected timer[0] times: %+v", timers[0])
	}
	if timers[1].Next != "-" || timers[1].Last != "Sat 2026-12-19 10:00:00 UTC" {
		t.Fatalf("unexpected timer[1] times: %+v", timers[1])
	}
	if timers[2].Next != "Sun 2026-12-20 00:00:00 UTC" || timers[2].Last != "-" {
		t.Fatalf("unexpected timer[2] times: %+v", timers[2])
	}
}
