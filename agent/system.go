package main

import (
	"bufio"
	"bytes"
	"context"
	"net"
	"os"
	"os/exec"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

var safeUnitRe = regexp.MustCompile(`^[a-zA-Z0-9@_.-]{1,128}$`)

type SystemUser struct {
	Username  string   `json:"username"`
	UID       int      `json:"uid"`
	GID       int      `json:"gid"`
	Home      string   `json:"home"`
	Shell     string   `json:"shell"`
	Groups    []string `json:"groups"`
	CanLogin  bool     `json:"canLogin"`
	LoggedIn  bool     `json:"loggedIn"`
}

type ActiveSession struct {
	Username string `json:"username"`
	TTY      string `json:"tty"`
	LoginAt  string `json:"loginAt"`
	From     string `json:"from"`
}

type UsersResponse struct {
	Users    []SystemUser    `json:"users"`
	Sessions []ActiveSession `json:"sessions"`
}

type ServiceInfo struct {
	Unit        string `json:"unit"`
	Load        string `json:"load"`
	Active      string `json:"active"`
	Sub         string `json:"sub"`
	Description string `json:"description"`
}

type ServicesResponse struct {
	Services []ServiceInfo `json:"services"`
}

type NetworkInterface struct {
	Name      string   `json:"name"`
	MAC       string   `json:"mac"`
	Flags     string   `json:"flags"`
	Addresses []string `json:"addresses"`
}

type ListeningPort struct {
	Protocol string `json:"protocol"`
	Local    string `json:"local"`
	State    string `json:"state"`
	Process  string `json:"process"`
}

type NetworkResponse struct {
	Interfaces []NetworkInterface `json:"interfaces"`
	Ports      []ListeningPort    `json:"ports"`
}

type LogsResponse struct {
	Unit  string   `json:"unit"`
	Lines []string `json:"lines"`
}

func isLoginShell(shell string) bool {
	if shell == "" {
		return false
	}
	return !strings.HasSuffix(shell, "/nologin") &&
		!strings.HasSuffix(shell, "/false") &&
		shell != "/bin/sync"
}

func readUsers(ctx context.Context) UsersResponse {
	sessions := readActiveSessions(ctx)
	onlineUsers := map[string]bool{}
	for _, s := range sessions {
		onlineUsers[s.Username] = true
	}

	userGroups := readUserGroups()
	var users []SystemUser

	data, err := os.ReadFile("/etc/passwd")
	if err == nil {
		scanner := bufio.NewScanner(bytes.NewReader(data))
		for scanner.Scan() {
			line := scanner.Text()
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			parts := strings.Split(line, ":")
			if len(parts) < 7 {
				continue
			}
			uid, _ := strconv.Atoi(parts[2])
			gid, _ := strconv.Atoi(parts[3])
			username := parts[0]
			shell := parts[6]
			groups := userGroups[username]
			if groups == nil {
				groups = []string{}
			}
			users = append(users, SystemUser{
				Username: username,
				UID:      uid,
				GID:      gid,
				Home:     parts[5],
				Shell:    shell,
				Groups:   groups,
				CanLogin: isLoginShell(shell),
				LoggedIn: onlineUsers[username],
			})
		}
	}

	sort.Slice(users, func(i, j int) bool {
		if users[i].CanLogin != users[j].CanLogin {
			return users[i].CanLogin
		}
		return users[i].UID < users[j].UID
	})

	if users == nil {
		users = []SystemUser{}
	}
	return UsersResponse{Users: users, Sessions: sessions}
}

func readUserGroups() map[string][]string {
	out := map[string][]string{}
	data, err := os.ReadFile("/etc/group")
	if err != nil {
		return out
	}
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		line := scanner.Text()
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.Split(line, ":")
		if len(parts) < 4 || parts[3] == "" {
			continue
		}
		groupName := parts[0]
		for _, member := range strings.Split(parts[3], ",") {
			m := strings.TrimSpace(member)
			if m != "" {
				out[m] = append(out[m], groupName)
			}
		}
	}
	return out
}

func readActiveSessions(ctx context.Context) []ActiveSession {
	cmdCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	out, err := exec.CommandContext(cmdCtx, "who").Output()
	if err != nil {
		return []ActiveSession{}
	}

	var sessions []ActiveSession
	scanner := bufio.NewScanner(bytes.NewReader(out))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 3 {
			continue
		}
		loginAt := strings.Join(fields[2:min(len(fields), 4)], " ")
		from := ""
		if len(fields) > 4 {
			from = strings.Trim(fields[len(fields)-1], "()")
		}
		sessions = append(sessions, ActiveSession{
			Username: fields[0],
			TTY:      fields[1],
			LoginAt:  loginAt,
			From:     from,
		})
	}
	if sessions == nil {
		sessions = []ActiveSession{}
	}
	return sessions
}

func readServices(ctx context.Context) ServicesResponse {
	cmdCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	out, err := exec.CommandContext(
		cmdCtx,
		"systemctl",
		"list-units",
		"--type=service",
		"--all",
		"--no-pager",
		"--no-legend",
		"--plain",
	).Output()
	if err != nil {
		return ServicesResponse{Services: []ServiceInfo{}}
	}

	var services []ServiceInfo
	scanner := bufio.NewScanner(bytes.NewReader(out))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) < 4 {
			continue
		}
		desc := ""
		if len(fields) > 4 {
			desc = strings.Join(fields[4:], " ")
		}
		services = append(services, ServiceInfo{
			Unit:        fields[0],
			Load:        fields[1],
			Active:      fields[2],
			Sub:         fields[3],
			Description: desc,
		})
	}
	if services == nil {
		services = []ServiceInfo{}
	}
	return ServicesResponse{Services: services}
}

func readNetworkInfo(ctx context.Context) NetworkResponse {
	var ifaces []NetworkInterface
	if list, err := net.Interfaces(); err == nil {
		for _, iface := range list {
			addrs, _ := iface.Addrs()
			addrStrings := make([]string, 0, len(addrs))
			for _, a := range addrs {
				addrStrings = append(addrStrings, a.String())
			}
			ifaces = append(ifaces, NetworkInterface{
				Name:      iface.Name,
				MAC:       iface.HardwareAddr.String(),
				Flags:     iface.Flags.String(),
				Addresses: addrStrings,
			})
		}
	}
	if ifaces == nil {
		ifaces = []NetworkInterface{}
	}

	return NetworkResponse{
		Interfaces: ifaces,
		Ports:      readListeningPorts(ctx),
	}
}

func readListeningPorts(ctx context.Context) []ListeningPort {
	cmdCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	out, err := exec.CommandContext(cmdCtx, "ss", "-tulnp").Output()
	if err != nil {
		out, err = exec.CommandContext(cmdCtx, "ss", "-tuln").Output()
		if err != nil {
			return []ListeningPort{}
		}
	}

	var ports []ListeningPort
	scanner := bufio.NewScanner(bytes.NewReader(out))
	first := true
	for scanner.Scan() {
		if first {
			first = false
			continue
		}
		fields := strings.Fields(scanner.Text())
		if len(fields) < 5 {
			continue
		}
		proc := ""
		if len(fields) >= 7 {
			proc = strings.Join(fields[6:], " ")
		}
		ports = append(ports, ListeningPort{
			Protocol: fields[0],
			State:    fields[1],
			Local:    fields[4],
			Process:  proc,
		})
	}
	if ports == nil {
		ports = []ListeningPort{}
	}
	return ports
}

func readLogs(ctx context.Context, unit string, lines int) LogsResponse {
	unit = strings.TrimSpace(unit)
	if unit != "" && !safeUnitRe.MatchString(unit) {
		return LogsResponse{Unit: unit, Lines: []string{"Invalid unit name."}}
	}
	if lines <= 0 {
		lines = 100
	}
	if lines > 300 {
		lines = 300
	}

	cmdCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	args := []string{"--no-pager", "-n", strconv.Itoa(lines), "-o", "short-iso"}
	if unit != "" {
		args = append(args, "-u", unit)
	}

	out, err := exec.CommandContext(cmdCtx, "journalctl", args...).CombinedOutput()
	if err != nil && len(out) == 0 {
		return LogsResponse{
			Unit:  unit,
			Lines: []string{"journalctl unavailable or permission denied (add agent user to adm/systemd-journal group)."},
		}
	}

	rawLines := strings.Split(strings.TrimRight(string(out), "\n"), "\n")
	if len(rawLines) == 1 && rawLines[0] == "" {
		rawLines = []string{}
	}
	return LogsResponse{Unit: unit, Lines: rawLines}
}
