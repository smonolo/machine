package main

import (
	"bufio"
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

type CronJob struct {
	Schedule string `json:"schedule"`
	User     string `json:"user"`
	Command  string `json:"command"`
	Source   string `json:"source"`
}

type CronDirEntry struct {
	Period  string `json:"period"`
	Name    string `json:"name"`
	Path    string `json:"path"`
	Enabled bool   `json:"enabled"`
}

type SystemdTimer struct {
	Unit      string `json:"unit"`
	Activates string `json:"activates"`
	Next      string `json:"next"`
	Last      string `json:"last"`
}

type CronResponse struct {
	Jobs       []CronJob      `json:"jobs"`
	DirEntries []CronDirEntry `json:"dirEntries"`
	Timers     []SystemdTimer `json:"timers"`
}

type cronLocations struct {
	etcCrontab  string
	cronDDir    string
	periodDirs  []struct{ period, path string }
	spoolDirs   []string
	skipTimers  bool
}

func defaultCronLocations() cronLocations {
	return cronLocations{
		etcCrontab: "/etc/crontab",
		cronDDir:   "/etc/cron.d",
		periodDirs: []struct{ period, path string }{
			{period: "hourly", path: "/etc/cron.hourly"},
			{period: "daily", path: "/etc/cron.daily"},
			{period: "weekly", path: "/etc/cron.weekly"},
			{period: "monthly", path: "/etc/cron.monthly"},
		},
		spoolDirs: []string{
			"/var/spool/cron/crontabs", // Debian / Ubuntu
			"/var/spool/cron",          // RHEL / Fedora / Arch
		},
	}
}

func readCron(ctx context.Context) CronResponse {
	return readCronFrom(ctx, defaultCronLocations())
}

func readCronFrom(ctx context.Context, loc cronLocations) CronResponse {
	jobs := []CronJob{}

	if loc.etcCrontab != "" {
		if data, err := os.ReadFile(loc.etcCrontab); err == nil {
			jobs = append(jobs, parseCrontab(data, loc.etcCrontab, "", true)...)
		}
	}

	if loc.cronDDir != "" {
		if entries, err := os.ReadDir(loc.cronDDir); err == nil {
			for _, e := range entries {
				if e.IsDir() || strings.HasPrefix(e.Name(), ".") || e.Name() == "README" {
					continue
				}
				full := filepath.Join(loc.cronDDir, e.Name())
				if data, err := os.ReadFile(full); err == nil {
					jobs = append(jobs, parseCrontab(data, full, "", true)...)
				}
			}
		}
	}

	seenSpool := map[string]bool{}
	for _, dir := range loc.spoolDirs {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, e := range entries {
			if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
				continue
			}
			user := e.Name()
			if seenSpool[user] {
				continue
			}
			full := filepath.Join(dir, user)
			if data, err := os.ReadFile(full); err == nil {
				seenSpool[user] = true
				jobs = append(jobs, parseCrontab(data, full, user, false)...)
			}
		}
	}

	dirEntries := []CronDirEntry{}
	for _, pd := range loc.periodDirs {
		entries, err := os.ReadDir(pd.path)
		if err != nil {
			continue
		}
		for _, e := range entries {
			if e.IsDir() || strings.HasPrefix(e.Name(), ".") || e.Name() == "README" {
				continue
			}
			full := filepath.Join(pd.path, e.Name())
			enabled := true
			if info, err := os.Stat(full); err == nil {
				enabled = info.Mode()&0o111 != 0
			}
			dirEntries = append(dirEntries, CronDirEntry{
				Period:  pd.period,
				Name:    e.Name(),
				Path:    full,
				Enabled: enabled,
			})
		}
	}

	sort.Slice(jobs, func(i, j int) bool {
		if jobs[i].Source != jobs[j].Source {
			return jobs[i].Source < jobs[j].Source
		}
		return jobs[i].Command < jobs[j].Command
	})

	timers := []SystemdTimer{}
	if !loc.skipTimers {
		timers = readSystemdTimers(ctx)
	}

	return CronResponse{
		Jobs:       jobs,
		DirEntries: dirEntries,
		Timers:     timers,
	}
}

// parseCrontab parses cron job lines. When hasUserField is true (system
// crontabs like /etc/crontab and /etc/cron.d/*), the column immediately after
// the schedule is treated as the username; otherwise defaultUser is used.
func parseCrontab(data []byte, source string, defaultUser string, hasUserField bool) []CronJob {
	var jobs []CronJob
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		// Skip environment variable assignments like SHELL=/bin/sh or PATH=...
		if isEnvAssignment(line) {
			continue
		}

		var schedule string
		var rest []string
		fields := strings.Fields(line)
		if strings.HasPrefix(fields[0], "@") {
			if len(fields) < 2 {
				continue
			}
			schedule = fields[0]
			rest = fields[1:]
		} else {
			if len(fields) < 6 {
				continue
			}
			schedule = strings.Join(fields[:5], " ")
			rest = fields[5:]
		}

		user := defaultUser
		if hasUserField {
			if len(rest) < 2 {
				continue
			}
			user = rest[0]
			rest = rest[1:]
		} else if len(rest) < 1 {
			continue
		}

		command := strings.Join(rest, " ")
		if command == "" {
			continue
		}

		jobs = append(jobs, CronJob{
			Schedule: schedule,
			User:     user,
			Command:  command,
			Source:   source,
		})
	}
	return jobs
}

func isEnvAssignment(line string) bool {
	eq := strings.IndexByte(line, '=')
	if eq <= 0 {
		return false
	}
	left := strings.TrimSpace(line[:eq])
	if left == "" || strings.ContainsAny(left, " \t") {
		return false
	}
	// Cron schedules start with digits, '*', or '@'; env vars start with letters or '_'.
	first := left[0]
	return (first >= 'A' && first <= 'Z') || (first >= 'a' && first <= 'z') || first == '_'
}

func readSystemdTimers(ctx context.Context) []SystemdTimer {
	cmdCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	out, err := exec.CommandContext(
		cmdCtx,
		"systemctl",
		"list-timers",
		"--all",
		"--no-pager",
		"--no-legend",
		"--plain",
	).Output()
	if err != nil {
		return []SystemdTimer{}
	}
	return parseSystemdTimers(out)
}

func parseSystemdTimers(out []byte) []SystemdTimer {
	timers := []SystemdTimer{}
	scanner := bufio.NewScanner(bytes.NewReader(out))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		fields := strings.Fields(line)
		// Expected columns end with "<timer>.timer <service>" (or just "<timer>.timer").
		timerIdx := -1
		for i := len(fields) - 1; i >= 0; i-- {
			if strings.HasSuffix(fields[i], ".timer") {
				timerIdx = i
				break
			}
		}
		if timerIdx < 0 {
			continue
		}

		unit := fields[timerIdx]
		activates := ""
		if timerIdx+1 < len(fields) {
			activates = fields[timerIdx+1]
		}

		before := fields[:timerIdx]
		next, last := splitTimerTimes(before)

		timers = append(timers, SystemdTimer{
			Unit:      unit,
			Activates: activates,
			Next:      next,
			Last:      last,
		})
	}
	return timers
}

// splitTimerTimes splits the prefix columns of `systemctl list-timers` (NEXT LEFT LAST PASSED)
// into human-readable Next and Last strings.
func splitTimerTimes(fields []string) (next string, last string) {
	if len(fields) == 0 {
		return "-", "-"
	}
	// Typical timestamp format: "Sat 2026-12-19 18:30:00 UTC" (4 tokens) or "-" / "n/a".
	// Heuristic: locate date tokens YYYY-MM-DD to separate NEXT and LAST cleanly.
	var dateIdxs []int
	for i, f := range fields {
		if len(f) == 10 && f[4] == '-' && f[7] == '-' {
			dateIdxs = append(dateIdxs, i)
		}
	}

	if len(dateIdxs) >= 2 {
		nStart := max(0, dateIdxs[0]-1)
		nEnd := min(len(fields), dateIdxs[0]+3)
		lStart := max(0, dateIdxs[1]-1)
		lEnd := min(len(fields), dateIdxs[1]+3)
		return strings.Join(fields[nStart:nEnd], " "), strings.Join(fields[lStart:lEnd], " ")
	}
	if len(dateIdxs) == 1 {
		start := max(0, dateIdxs[0]-1)
		end := min(len(fields), dateIdxs[0]+3)
		ts := strings.Join(fields[start:end], " ")
		if dateIdxs[0] <= 2 {
			return ts, "-"
		}
		return "-", ts
	}
	return fields[0], "-"
}
