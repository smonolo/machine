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

type netSample struct {
	rxBytes uint64
	txBytes uint64
	at      time.Time
}

type metricsCollector struct {
	mu       sync.Mutex
	lastCPU  *cpuSample
	lastNet  *netSample
	cached   *MetricsSnapshot
	cachedAt time.Time
}

const metricsCacheTTL = 2 * time.Second

type MetricsSnapshot struct {
	Timestamp     int64          `json:"timestamp"`
	Hostname      string         `json:"hostname"`
	OS            string         `json:"os"`
	Arch          string         `json:"arch"`
	Kernel        string         `json:"kernel"`
	AgentVersion  string         `json:"agentVersion"`
	CPUs          int            `json:"cpus"`
	UptimeSeconds float64        `json:"uptimeSeconds"`
	LoadAvg       [3]float64     `json:"loadAvg"`
	CPU           CPUMetrics     `json:"cpu"`
	Memory        MemoryMetrics  `json:"memory"`
	Disk          DiskMetrics    `json:"disk"`
	Disks         []DiskMetrics  `json:"disks"`
	Network       NetworkMetrics `json:"network"`
	Processes     []ProcessInfo  `json:"processes"`
}

type CPUMetrics struct {
	UsagePercent float64 `json:"usagePercent"`
}

type MemoryMetrics struct {
	TotalBytes     uint64  `json:"totalBytes"`
	UsedBytes      uint64  `json:"usedBytes"`
	AvailableBytes uint64  `json:"availableBytes"`
	SwapTotalBytes uint64  `json:"swapTotalBytes"`
	SwapUsedBytes  uint64  `json:"swapUsedBytes"`
	UsagePercent   float64 `json:"usagePercent"`
}

type DiskMetrics struct {
	Device       string  `json:"device"`
	Path         string  `json:"path"`
	FSType       string  `json:"fsType"`
	TotalBytes   uint64  `json:"totalBytes"`
	UsedBytes    uint64  `json:"usedBytes"`
	FreeBytes    uint64  `json:"freeBytes"`
	UsagePercent float64 `json:"usagePercent"`
}

type NetworkMetrics struct {
	RxBytes    uint64  `json:"rxBytes"`
	TxBytes    uint64  `json:"txBytes"`
	RxPerSec   float64 `json:"rxPerSec"`
	TxPerSec   float64 `json:"txPerSec"`
}

type ProcessInfo struct {
	PID     int     `json:"pid"`
	User    string  `json:"user"`
	CPU     float64 `json:"cpu"`
	Memory  float64 `json:"memory"`
	Command string  `json:"command"`
}

var virtualFSTypes = map[string]bool{
	"autofs":      true,
	"binfmt_misc": true,
	"bpf":         true,
	"cgroup":      true,
	"cgroup2":     true,
	"configfs":    true,
	"debugfs":     true,
	"devpts":      true,
	"devtmpfs":    true,
	"efivarfs":    true,
	"fusectl":     true,
	"hugetlbfs":   true,
	"mqueue":      true,
	"nsfs":        true,
	"overlay":     true,
	"proc":        true,
	"pstore":      true,
	"ramfs":       true,
	"rpc_pipefs":  true,
	"securityfs":  true,
	"squashfs":    true,
	"sysfs":       true,
	"tmpfs":       true,
	"tracefs":     true,
}

func newMetricsCollector() *metricsCollector {
	c := &metricsCollector{}
	if sample, err := readCPUSample(); err == nil {
		c.lastCPU = &sample
	}
	if rx, tx, err := readTotalNetBytes(); err == nil {
		c.lastNet = &netSample{rxBytes: rx, txBytes: tx, at: time.Now()}
	}
	return c
}

func (c *metricsCollector) collect(ctx context.Context) MetricsSnapshot {
	c.mu.Lock()
	if c.cached != nil && time.Since(c.cachedAt) < metricsCacheTTL {
		snap := *c.cached
		c.mu.Unlock()
		return snap
	}
	c.mu.Unlock()

	hostname, _ := os.Hostname()
	disks := readAllDiskMetrics()
	primaryDisk := DiskMetrics{Path: "/"}
	if len(disks) > 0 {
		primaryDisk = disks[0]
		for _, d := range disks {
			if d.Path == "/" {
				primaryDisk = d
				break
			}
		}
	}

	snap := MetricsSnapshot{
		Timestamp:     time.Now().UnixMilli(),
		Hostname:      hostname,
		OS:            runtime.GOOS,
		Arch:          runtime.GOARCH,
		Kernel:        readKernelVersion(),
		AgentVersion:  agentVersion,
		CPUs:          runtime.NumCPU(),
		UptimeSeconds: readUptime(),
		LoadAvg:       readLoadAvg(),
		Memory:        readMemoryMetrics(),
		Disk:          primaryDisk,
		Disks:         disks,
		Network:       c.readNetworkMetrics(),
		Processes:     readTopProcesses(ctx, 40),
	}
	snap.CPU.UsagePercent = c.readCPUUsage()

	c.mu.Lock()
	copied := snap
	c.cached = &copied
	c.cachedAt = time.Now()
	c.mu.Unlock()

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

func (c *metricsCollector) readNetworkMetrics() NetworkMetrics {
	rx, tx, err := readTotalNetBytes()
	if err != nil {
		return NetworkMetrics{}
	}

	now := time.Now()
	c.mu.Lock()
	defer c.mu.Unlock()

	out := NetworkMetrics{RxBytes: rx, TxBytes: tx}
	if c.lastNet != nil {
		elapsed := now.Sub(c.lastNet.at).Seconds()
		if elapsed > 0.1 {
			if rx >= c.lastNet.rxBytes {
				out.RxPerSec = roundOne(float64(rx-c.lastNet.rxBytes) / elapsed)
			}
			if tx >= c.lastNet.txBytes {
				out.TxPerSec = roundOne(float64(tx-c.lastNet.txBytes) / elapsed)
			}
		}
	}
	c.lastNet = &netSample{rxBytes: rx, txBytes: tx, at: now}
	return out
}

func readTotalNetBytes() (uint64, uint64, error) {
	data, err := os.ReadFile("/proc/net/dev")
	if err != nil {
		return 0, 0, err
	}
	var totalRx, totalTx uint64
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		colon := strings.IndexByte(line, ':')
		if colon < 0 {
			continue
		}
		iface := strings.TrimSpace(line[:colon])
		if iface == "lo" || iface == "" {
			continue
		}
		fields := strings.Fields(line[colon+1:])
		if len(fields) < 9 {
			continue
		}
		rx, _ := strconv.ParseUint(fields[0], 10, 64)
		tx, _ := strconv.ParseUint(fields[8], 10, 64)
		totalRx += rx
		totalTx += tx
	}
	return totalRx, totalTx, nil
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
	var totalKB, availKB, freeKB, buffersKB, cachedKB, swapTotalKB, swapFreeKB uint64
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
		case "SwapTotal:":
			swapTotalKB = val
		case "SwapFree:":
			swapFreeKB = val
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
	swapUsedKB := uint64(0)
	if swapTotalKB > swapFreeKB {
		swapUsedKB = swapTotalKB - swapFreeKB
	}
	return MemoryMetrics{
		TotalBytes:     totalKB * 1024,
		UsedBytes:      usedKB * 1024,
		AvailableBytes: availKB * 1024,
		SwapTotalBytes: swapTotalKB * 1024,
		SwapUsedBytes:  swapUsedKB * 1024,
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

func unescapeMountPath(s string) string {
	r := strings.NewReplacer(
		`\040`, " ",
		`\011`, "\t",
		`\012`, "\n",
		`\134`, `\`,
	)
	return r.Replace(s)
}

func readAllDiskMetrics() []DiskMetrics {
	data, err := os.ReadFile("/proc/mounts")
	if err != nil {
		return []DiskMetrics{readDiskMetrics("/", "", "")}
	}

	seenDevices := map[string]bool{}
	seenPaths := map[string]bool{}
	var disks []DiskMetrics

	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 3 {
			continue
		}
		device := fields[0]
		mountPath := unescapeMountPath(fields[1])
		fsType := fields[2]

		if virtualFSTypes[fsType] {
			continue
		}
		if strings.HasPrefix(mountPath, "/proc") ||
			strings.HasPrefix(mountPath, "/sys") ||
			strings.HasPrefix(mountPath, "/dev") ||
			strings.HasPrefix(mountPath, "/run") ||
			strings.HasPrefix(mountPath, "/snap") {
			continue
		}
		// Skip duplicate bind mounts of the same block device (keep first, prefer /).
		if strings.HasPrefix(device, "/dev/") && seenDevices[device] && mountPath != "/" {
			continue
		}
		if seenPaths[mountPath] {
			continue
		}

		dm := readDiskMetrics(mountPath, device, fsType)
		if dm.TotalBytes == 0 {
			continue
		}
		seenPaths[mountPath] = true
		if strings.HasPrefix(device, "/dev/") {
			seenDevices[device] = true
		}
		disks = append(disks, dm)
	}

	if len(disks) == 0 {
		return []DiskMetrics{readDiskMetrics("/", "", "")}
	}
	return disks
}

func readDiskMetrics(path, device, fsType string) DiskMetrics {
	var stat syscall.Statfs_t
	if err := syscall.Statfs(path, &stat); err != nil {
		return DiskMetrics{Path: path, Device: device, FSType: fsType}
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
		Device:       device,
		Path:         path,
		FSType:       fsType,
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
