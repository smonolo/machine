#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="machine-agent"
SERVICE_USER="machine"
BIN_PATH="/usr/local/bin/machine-agent"
ENV_DIR="/etc/machine-agent"
UNIT_PATH="/etc/systemd/system/${SERVICE_NAME}.service"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Error: please run as root (e.g. sudo ./agent/uninstall.sh)" >&2
  exit 1
fi

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "Error: this uninstaller is for Linux VMs with systemd." >&2
  exit 1
fi

if command -v systemctl >/dev/null 2>&1; then
  if systemctl list-unit-files --type=service "${SERVICE_NAME}.service" >/dev/null 2>&1; then
    echo "Stopping and disabling ${SERVICE_NAME}..."
    systemctl stop "${SERVICE_NAME}" 2>/dev/null || true
    systemctl disable "${SERVICE_NAME}" 2>/dev/null || true
  fi

  if [[ -f "${UNIT_PATH}" ]]; then
    echo "Removing ${UNIT_PATH}..."
    rm -f "${UNIT_PATH}"
  fi

  systemctl daemon-reload 2>/dev/null || true
  systemctl reset-failed "${SERVICE_NAME}" 2>/dev/null || true
fi

if [[ -f "${BIN_PATH}" ]]; then
  echo "Removing ${BIN_PATH}..."
  rm -f "${BIN_PATH}"
fi

if [[ -d "${ENV_DIR}" ]]; then
  echo "Removing ${ENV_DIR}..."
  rm -rf "${ENV_DIR}"
fi

if id -u "${SERVICE_USER}" >/dev/null 2>&1; then
  echo "Removing system user '${SERVICE_USER}'..."
  userdel "${SERVICE_USER}" 2>/dev/null || true
fi

if getent group "${SERVICE_USER}" >/dev/null 2>&1; then
  echo "Removing group '${SERVICE_USER}'..."
  groupdel "${SERVICE_USER}" 2>/dev/null || true
fi

echo ""
echo "Done! ${SERVICE_NAME} has been completely removed."
echo "Note: if you want, you can also delete the cloned repository and remove any Cloudflare Tunnel/Caddy route for port 8787."
