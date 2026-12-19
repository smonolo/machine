package main

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"
)

const (
	maxPreviewBytes  = 512 * 1024       // 512 KiB
	maxDownloadBytes = 50 * 1024 * 1024 // 50 MiB
)

var (
	errPathForbidden = errors.New("path is outside allowed roots")
	errIsDirectory   = errors.New("path is a directory")
	errNotDirectory  = errors.New("path is not a directory")
	errFileTooLarge  = errors.New("file exceeds download limit")
)

type FileEntry struct {
	Name    string `json:"name"`
	Path    string `json:"path"`
	IsDir   bool   `json:"isDir"`
	Size    int64  `json:"size"`
	Mode    string `json:"mode"`
	ModTime int64  `json:"modTime"`
}

type DirectoryListing struct {
	Path         string      `json:"path"`
	Parent       *string     `json:"parent"`
	AllowedRoots []string    `json:"allowedRoots"`
	Entries      []FileEntry `json:"entries"`
}

type FilePreview struct {
	Path      string `json:"path"`
	Name      string `json:"name"`
	Size      int64  `json:"size"`
	Truncated bool   `json:"truncated"`
	IsBinary  bool   `json:"isBinary"`
	Content   string `json:"content"`
}

func normalizeAllowedRoots(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		raw = "/home,/var/log,/etc,/tmp"
	}
	parts := strings.Split(raw, ",")
	roots := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed == "" {
			continue
		}
		abs, err := filepath.Abs(trimmed)
		if err != nil {
			continue
		}
		clean := filepath.Clean(abs)
		if resolved, err := filepath.EvalSymlinks(clean); err == nil {
			clean = resolved
		}
		roots = append(roots, clean)
	}
	return roots
}

func isWithinRoot(target, root string) bool {
	if root == string(filepath.Separator) {
		return strings.HasPrefix(target, root)
	}
	return target == root || strings.HasPrefix(target, root+string(filepath.Separator))
}

func resolveAllowedPath(rawPath string, roots []string) (string, error) {
	if rawPath == "" {
		if len(roots) == 0 {
			return "", errPathForbidden
		}
		rawPath = roots[0]
	}

	abs, err := filepath.Abs(filepath.Clean(rawPath))
	if err != nil {
		return "", errPathForbidden
	}

	resolved := abs
	if r, err := filepath.EvalSymlinks(abs); err == nil {
		resolved = r
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", err
	}

	for _, root := range roots {
		if isWithinRoot(resolved, root) {
			return resolved, nil
		}
	}
	return "", errPathForbidden
}

func listDirectory(rawPath string, roots []string) (DirectoryListing, error) {
	resolved, err := resolveAllowedPath(rawPath, roots)
	if err != nil {
		return DirectoryListing{}, err
	}

	info, err := os.Stat(resolved)
	if err != nil {
		return DirectoryListing{}, err
	}
	if !info.IsDir() {
		return DirectoryListing{}, errNotDirectory
	}

	dirEntries, err := os.ReadDir(resolved)
	if err != nil {
		return DirectoryListing{}, err
	}

	entries := make([]FileEntry, 0, len(dirEntries))
	for _, de := range dirEntries {
		entryPath := filepath.Join(resolved, de.Name())
		fi, err := de.Info()
		if err != nil {
			continue
		}
		entries = append(entries, FileEntry{
			Name:    de.Name(),
			Path:    entryPath,
			IsDir:   de.IsDir(),
			Size:    fi.Size(),
			Mode:    fi.Mode().String(),
			ModTime: fi.ModTime().UnixMilli(),
		})
	}

	sort.Slice(entries, func(i, j int) bool {
		if entries[i].IsDir != entries[j].IsDir {
			return entries[i].IsDir
		}
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})

	var parent *string
	candidate := filepath.Dir(resolved)
	if candidate != resolved {
		for _, root := range roots {
			if isWithinRoot(candidate, root) {
				p := candidate
				parent = &p
				break
			}
		}
	}

	return DirectoryListing{
		Path:         resolved,
		Parent:       parent,
		AllowedRoots: roots,
		Entries:      entries,
	}, nil
}

func readFilePreview(rawPath string, roots []string) (FilePreview, error) {
	resolved, err := resolveAllowedPath(rawPath, roots)
	if err != nil {
		return FilePreview{}, err
	}

	info, err := os.Stat(resolved)
	if err != nil {
		return FilePreview{}, err
	}
	if info.IsDir() {
		return FilePreview{}, errIsDirectory
	}

	f, err := os.Open(resolved)
	if err != nil {
		return FilePreview{}, err
	}
	defer f.Close()

	data, err := io.ReadAll(io.LimitReader(f, maxPreviewBytes+1))
	if err != nil {
		return FilePreview{}, err
	}

	truncated := len(data) > maxPreviewBytes
	if truncated {
		data = data[:maxPreviewBytes]
	}

	isBinary := !utf8.Valid(data) || strings.ContainsRune(string(data), 0)
	content := ""
	if !isBinary {
		content = string(data)
	}

	return FilePreview{
		Path:      resolved,
		Name:      filepath.Base(resolved),
		Size:      info.Size(),
		Truncated: truncated,
		IsBinary:  isBinary,
		Content:   content,
	}, nil
}

func openFileForDownload(rawPath string, roots []string) (*os.File, os.FileInfo, string, error) {
	resolved, err := resolveAllowedPath(rawPath, roots)
	if err != nil {
		return nil, nil, "", err
	}

	info, err := os.Stat(resolved)
	if err != nil {
		return nil, nil, "", err
	}
	if info.IsDir() {
		return nil, nil, "", errIsDirectory
	}
	if info.Size() > maxDownloadBytes {
		return nil, nil, "", errFileTooLarge
	}

	f, err := os.Open(resolved)
	if err != nil {
		return nil, nil, "", err
	}
	return f, info, filepath.Base(resolved), nil
}
