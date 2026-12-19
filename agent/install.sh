#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="machine-agent"
DEFAULT_USER="machine"
BIN_PATH="/usr/local/bin/machine-agent"
ENV_DIR="/etc/machine-agent"
ENV_FILE="${ENV_DIR}/agent.env"
UNIT_PATH="/etc/systemd/system/${SERVICE_NAME}.service"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Error: please run as root (e.g. sudo ./agent/install.sh)" >&2
  exit 1
fi

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "Error: this installer is for Linux VMs with systemd." >&2
  exit 1
fi

if ! command -v go >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then
    echo "Installing Go..."
    apt-get update -qq
    apt-get install -y -qq golang-go
  else
    echo "Error: Go is not installed. Please install Go 1.22+ and re-run." >&2
    exit 1
  fi
fi

# Determine version from git commit if available.
VERSION="dev"
if command -v git >/dev/null 2>&1 && git -C "${SCRIPT_DIR}" rev-parse --short HEAD >/dev/null 2>&1; then
  VERSION="$(git -C "${SCRIPT_DIR}" rev-parse --short HEAD)"
fi

echo "Running agent tests..."
(cd "${SCRIPT_DIR}" && go test ./...)

echo "Building ${SERVICE_NAME} (${VERSION})..."
TMP_BIN="$(mktemp)"
trap 'rm -f "${TMP_BIN}"' EXIT
(cd "${SCRIPT_DIR}" && go build -trimpath -ldflags="-s -w -X main.agentVersion=${VERSION}" -o "${TMP_BIN}" .)
install -m 755 "${TMP_BIN}" "${BIN_PATH}"

# Preserve customized User=/Group= if the unit already exists; otherwise use default 'machine'.
SERVICE_USER="${DEFAULT_USER}"
if [[ -f "${UNIT_PATH}" ]]; then
  EXISTING_USER="$(grep -E '^User=' "${UNIT_PATH}" | head -n1 | cut -d= -f2- | xargs || true)"
  if [[ -n "${EXISTING_USER}" ]]; then
    SERVICE_USER="${EXISTING_USER}"
  fi
fi

if ! id -u "${SERVICE_USER}" >/dev/null 2>&1; then
  echo "Creating system user '${SERVICE_USER}'..."
  useradd --system --no-create-home --shell /usr/sbin/nologin "${SERVICE_USER}"
fi

# Grant read-only log access via standard groups if using the dedicated service user.
if [[ "${SERVICE_USER}" == "${DEFAULT_USER}" ]]; then
  for grp in adm systemd-journal; do
    if getent group "${grp}" >/dev/null 2>&1; then
      usermod -aG "${grp}" "${SERVICE_USER}" 2>/dev/null || true
    fi
  done
fi

mkdir -p "${ENV_DIR}"
GENERATED_SECRET=""

ensure_env_key() {
  local key="$1"
  local default_value="$2"
  if ! grep -qE "^${key}=" "${ENV_FILE}"; then
    echo "${key}=${default_value}" >> "${ENV_FILE}"
    echo "Added missing config key: ${key}"
  fi
}

if [[ ! -f "${ENV_FILE}" ]]; then
  if command -v openssl >/dev/null 2>&1; then
    GENERATED_SECRET="$(openssl rand -base64 32)"
  else
    GENERATED_SECRET="$(head -c 32 /dev/urandom | base64 | tr -d '\n')"
  fi

  cat <<EOF > "${ENV_FILE}"
AGENT_SECRET=${GENERATED_SECRET}
AGENT_ADDR=127.0.0.1:8787
AGENT_ALLOWED_ROOTS=/
EOF
  echo "Created ${ENV_FILE} with a new AGENT_SECRET."
else
  echo "Updating ${ENV_FILE} (preserving existing values)..."
  ensure_env_key "AGENT_ADDR" "127.0.0.1:8787"
  ensure_env_key "AGENT_ALLOWED_ROOTS" "/"
  # Upgrade previous restrictive default automatically so full read-only browsing works.
  if grep -qE '^AGENT_ALLOWED_ROOTS=/home,/var/log,/etc,/tmp$' "${ENV_FILE}"; then
    sed -i 's|^AGENT_ALLOWED_ROOTS=/home,/var/log,/etc,/tmp$|AGENT_ALLOWED_ROOTS=/|' "${ENV_FILE}"
    echo "Updated AGENT_ALLOWED_ROOTS to / (read-only enforced by systemd)."
  fi
fi

chown "root:${SERVICE_USER}" "${ENV_FILE}"
chmod 640 "${ENV_FILE}"

echo "Installing systemd service (User=${SERVICE_USER})..."
if [[ "${SERVICE_USER}" == "${DEFAULT_USER}" ]]; then
  cp "${SCRIPT_DIR}/machine-agent.service" "${UNIT_PATH}"
else
  # Preserve user-customized service account when updating.
  sed -e "s/^User=.*/User=${SERVICE_USER}/" -e "s/^Group=.*/Group=${SERVICE_USER}/" \
    "${SCRIPT_DIR}/machine-agent.service" > "${UNIT_PATH}"
fi

systemctl daemon-reload
systemctl reset-failed "${SERVICE_NAME}" 2>/dev/null || true
systemctl enable "${SERVICE_NAME}" >/dev/null
systemctl restart "${SERVICE_NAME}"

# Check health against the configured AGENT_ADDR (supports Docker bridge IPs like 172.17.0.1:8787).
CONFIGURED_ADDR="$(grep -E '^AGENT_ADDR=' "${ENV_FILE}" | head -n1 | cut -d= -f2- | xargs || true)"
CONFIGURED_ADDR="${CONFIGURED_ADDR:-127.0.0.1:8787}"
HEALTH_HOST="${CONFIGURED_ADDR%:*}"
HEALTH_PORT="${CONFIGURED_ADDR##*:}"
if [[ -z "${HEALTH_HOST}" || "${HEALTH_HOST}" == "0.0.0.0" ]]; then
  HEALTH_HOST="127.0.0.1"
fi
HEALTH_URL="http://${HEALTH_HOST}:${HEALTH_PORT}/health"

if command -v curl >/dev/null 2>&1; then
  sleep 1
  if curl -fsS "${HEALTH_URL}" >/dev/null 2>&1; then
    echo "Health check passed: ${HEALTH_URL} (version=${VERSION})"
  else
    echo "Warning: health check failed at ${HEALTH_URL}. Inspect logs with: journalctl -u ${SERVICE_NAME} -n 30" >&2
  fi
fi

echo ""
echo "Done! ${SERVICE_NAME} (${VERSION}) is running."
if [[ -n "${GENERATED_SECRET}" ]]; then
  echo ""
  echo "Add this to Vercel as AGENT_SECRET:"
  echo "  ${GENERATED_SECRET}"
fi
echo ""
echo "Note: to inspect additional app directories, add '${SERVICE_USER}' to their group and update AGENT_ALLOWED_ROOTS in ${ENV_FILE}."
