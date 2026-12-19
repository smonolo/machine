#!/usr/bin/env bash
set -euo pipefail

SERVICE_NAME="machine-agent"
SERVICE_USER="machine"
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

echo "Running agent tests..."
(cd "${SCRIPT_DIR}" && go test ./...)

echo "Building ${SERVICE_NAME}..."
TMP_BIN="$(mktemp)"
trap 'rm -f "${TMP_BIN}"' EXIT
(cd "${SCRIPT_DIR}" && go build -trimpath -ldflags='-s -w' -o "${TMP_BIN}" .)
install -m 755 "${TMP_BIN}" "${BIN_PATH}"

if ! id -u "${SERVICE_USER}" >/dev/null 2>&1; then
  echo "Creating system user '${SERVICE_USER}'..."
  useradd --system --no-create-home --shell /usr/sbin/nologin "${SERVICE_USER}"
fi

mkdir -p "${ENV_DIR}"
GENERATED_SECRET=""
if [[ ! -f "${ENV_FILE}" ]]; then
  if command -v openssl >/dev/null 2>&1; then
    GENERATED_SECRET="$(openssl rand -base64 32)"
  else
    GENERATED_SECRET="$(head -c 32 /dev/urandom | base64 | tr -d '\n')"
  fi

  cat <<EOF > "${ENV_FILE}"
AGENT_SECRET=${GENERATED_SECRET}
AGENT_ADDR=127.0.0.1:8787
AGENT_ALLOWED_ROOTS=/home,/var/log,/etc,/tmp
EOF
  chown "root:${SERVICE_USER}" "${ENV_FILE}"
  chmod 640 "${ENV_FILE}"
  echo "Created ${ENV_FILE} with a new AGENT_SECRET."
else
  echo "Keeping existing ${ENV_FILE}."
fi

echo "Installing systemd service..."
cp "${SCRIPT_DIR}/machine-agent.service" "${UNIT_PATH}"
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}" >/dev/null
systemctl restart "${SERVICE_NAME}"

if command -v curl >/dev/null 2>&1; then
  sleep 1
  if curl -fsS http://127.0.0.1:8787/health >/dev/null 2>&1; then
    echo "Health check passed: http://127.0.0.1:8787/health"
  else
    echo "Warning: health check failed. Inspect logs with: journalctl -u ${SERVICE_NAME} -n 30" >&2
  fi
fi

echo ""
echo "Done! ${SERVICE_NAME} is running."
if [[ -n "${GENERATED_SECRET}" ]]; then
  echo ""
  echo "Add this to Vercel as AGENT_SECRET:"
  echo "  ${GENERATED_SECRET}"
fi
echo ""
echo "Next: expose 127.0.0.1:8787 over HTTPS (Cloudflare Tunnel or Caddy) and set AGENT_URL on Vercel."
