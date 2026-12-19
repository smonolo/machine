package main

import (
	"bufio"
	"bytes"
	"context"
	"os"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type cpuSample struct {
	idle  uint64
	total uint64
}

type metricsCollector struct {
	mu      sync.Mutex
	lastCPU *cpuSample
}

type MetricsSnapshot struct {
	Timestamp     int64         `json:"timestamp"`
	Hostname      string        `json:"hostname"`
	OS            string        `json:"os"`
	Arch          string        `json:"arch"`
	Kernel        string        `json:"kernel"`
	CPUs          int           `json:"cpus"`
	UptimeSeconds float64       `json:"uptimeSeconds"`
	LoadAvg       [3]float64    `json:"loadAvg"`
	CPU           CPUMetrics    `json:"cpu"`
	Memory        MemoryMetrics `json:"memory"`
	Disk          DiskMetrics   `json:"disk"`
	Processes     []ProcessInfo `json:"processes"`
}

type CPUMetrics struct {
	UsagePercent float64 `json:"usagePercent"`
}

type MemoryMetrics struct {
	TotalBytes     uint64  `json:"totalBytes"`
	UsedBytes      uint64  `json:"usedBytes"`
	AvailableBytes uint64  `json:"availableBytes"`
	UsagePercent   float64 `json:"usagePercent"`
}

type DiskMetrics struct {
	Path         string  `json:"path"`
	TotalBytes   uint64  `json:"totalBytes"`
	UsedBytes    uint64  `json:"usedBytes"`
	FreeBytes    uint64  `json:"freeBytes"`
	UsagePercent float64 `json:"usagePercent"`
}

type ProcessInfo struct {
	PID     int     `json:"pid"`
	User    string  `json:"user"`
	CPU     float64 `json:"cpu"`
	Memory  float64 `json:"memory"`
	Command string  `json:"command"`
}

func newMetricsCollector() *metricsCollector {
	c := &metricsCollector{}
	if sample, err := readCPUSample(); err == nil {
		c.lastCPU = &sample
	}
	return c
}

func (c *metricsCollector) collect(ctx context.Context) MetricsSnapshot {
	hostname, _ := os.Hostname()
	snap := MetricsSnapshot{
		Timestamp: time.Now().UnixMilli(),
		Hostname:  hostname,
		OS:        runtime.GOOS,
		Arch:      runtime.GOARCH,
		Kernel:    readKernelVersion(),
		CPUs:      runtime.NumCPU(),
		Disk:      readDiskMetrics("/"),
		Processes: readTopProcesses(ctx, 20),
	}

	snap.UptimeSeconds = readUptime()
	snap.LoadAvg = readLoadAvg()
	snap.Memory = readMemoryMetrics()
	snap.CPU.UsagePercent = c.readCPUUsage()
	return snap
}

func (c *metricsCollector) readCPUUsage() float64 {
	curr, err := readCPUSample()
	if err != nil {
		return 0
	}

	c.mu.Lock()
	defer c.mu.Unlock()

	if c.lastCPU == nil {
		c.lastCPU = &curr
		return 0
	}

	totalDiff := curr.total - c.lastCPU.total
	idleDiff := curr.idle - c.lastCPU.idle
	c.lastCPU = &curr

	if totalDiff == 0 {
		return 0
	}
	used := float64(totalDiff-idleDiff) / float64(totalDiff) * 100
	if used < 0 {
		return 0
	}
	if used > 100 {
		return 100
	}
	return roundOne(used)
}

func readCPUSample() (cpuSample, error) {
	data, err := os.ReadFile("/proc/stat")
	if err != nil {
		return cpuSample{}, err
	}
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		line := scanner.Text()
		if !strings.HasPrefix(line, "cpu ") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 5 {
			break
		}
		var total, idle uint64
		for i := 1; i < len(fields); i++ {
			v, err := strconv.ParseUint(fields[i], 10, 64)
			if err != nil {
				continue
			}
			total += v
			// idle (4) + iowait (5)
			if i == 4 || i == 5 {
				idle += v
			}
		}
		return cpuSample{idle: idle, total: total}, nil
	}
	return cpuSample{}, os.ErrNotExist
}

func readMemoryMetrics() MemoryMetrics {
	data, err := os.ReadFile("/proc/meminfo")
	if err != nil {
		return MemoryMetrics{}
	}
	var totalKB, availKB, freeKB, buffersKB, cachedKB uint64
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 2 {
			continue
		}
		val, err := strconv.ParseUint(fields[1], 10, 64)
		if err != nil {
			continue
		}
		switch fields[0] {
		case "MemTotal:":
			totalKB = val
		case "MemAvailable:":
			availKB = val
		case "MemFree:":
			freeKB = val
		case "Buffers:":
			buffersKB = val
		case "Cached:":
			cachedKB = val
		}
	}
	if availKB == 0 {
		availKB = freeKB + buffersKB + cachedKB
	}
	if totalKB == 0 {
		return MemoryMetrics{}
	}
	usedKB := uint64(0)
	if totalKB > availKB {
		usedKB = totalKB - availKB
	}
	return MemoryMetrics{
		TotalBytes:     totalKB * 1024,
		UsedBytes:      usedKB * 1024,
		AvailableBytes: availKB * 1024,
		UsagePercent:   roundOne(float64(usedKB) / float64(totalKB) * 100),
	}
}

func readLoadAvg() [3]float64 {
	var out [3]float64
	data, err := os.ReadFile("/proc/loadavg")
	if err != nil {
		return out
	}
	fields := strings.Fields(string(data))
	for i := 0; i < 3 && i < len(fields); i++ {
		if v, err := strconv.ParseFloat(fields[i], 64); err == nil {
			out[i] = v
		}
	}
	return out
}

func readUptime() float64 {
	data, err := os.ReadFile("/proc/uptime")
	if err != nil {
		return 0
	}
	fields := strings.Fields(string(data))
	if len(fields) == 0 {
		return 0
	}
	v, err := strconv.ParseFloat(fields[0], 64)
	if err != nil {
		return 0
	}
	return v
}

func readKernelVersion() string {
	data, err := os.ReadFile("/proc/sys/kernel/osrelease")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(data))
}

func readDiskMetrics(path string) DiskMetrics {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(path, &stat); err != nil {
		return DiskMetrics{Path: path}
	}
	blockSize := uint64(stat.Bsize)
	total := stat.Blocks * blockSize
	free := stat.Bavail * blockSize
	used := uint64(0)
	if total > free {
		used = total - free
	}
	pct := float64(0)
	if total > 0 {
		pct = roundOne(float64(used) / float64(total) * 100)
	}
	return DiskMetrics{
		Path:         path,
		TotalBytes:   total,
		UsedBytes:    used,
		FreeBytes:    free,
		UsagePercent: pct,
	}
}

func readTopProcesses(ctx context.Context, limit int) []ProcessInfo {
	cmdCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	cmd := exec.CommandContext(cmdCtx, "ps", "-eo", "pid=,user=,pcpu=,pmem=,comm=", "--sort=-pcpu")
	out, err := cmd.Output()
	if err != nil {
		// Fallback for systems without --sort (e.g. macOS)
		cmd = exec.CommandContext(cmdCtx, "ps", "-eo", "pid=,user=,pcpu=,pmem=,comm=")
		out, err = cmd.Output()
		if err != nil {
			return []ProcessInfo{}
		}
	}

	procs := make([]ProcessInfo, 0, limit)
	scanner := bufio.NewScanner(bytes.NewReader(out))
	for scanner.Scan() && len(procs) < limit {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 5 {
			continue
		}
		pid, err := strconv.Atoi(fields[0])
		if err != nil {
			continue
		}
		cpu, _ := strconv.ParseFloat(fields[2], 64)
		mem, _ := strconv.ParseFloat(fields[3], 64)
		procs = append(procs, ProcessInfo{
			PID:     pid,
			User:    fields[1],
			CPU:     cpu,
			Memory:  mem,
			Command: strings.Join(fields[4:], " "),
		})
	}
	return procs
}

func roundOne(v float64) float64 {
	return float64(int(v*10+0.5)) / 10
}
