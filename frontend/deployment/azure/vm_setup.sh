#!/usr/bin/env bash
# Prepare an Ubuntu 24.04 x86-64 Azure VM to serve the frozen ChequeVerify backend. Run as root on the VM:
#
#   sudo bash vm_setup.sh backend                      # packages, verified build, runtime, systemd service (127.0.0.1:8000)
#   sudo FQDN=<host> bash vm_setup.sh gateway          # nginx gateway for that host name (HTTP)
#   sudo FQDN=<host> LE_AGREE_TOS=yes [LE_EMAIL=<email>] bash vm_setup.sh tls   # trusted certificate + redirect
#
# backend (safe to rerun):
#  1. system packages: git, nginx, certbot, Python 3.11 (deadsnakes), a 2 GB swap file, bounded journald;
#  2. clone the repository at COMMIT and run scripts/setup_env.py unchanged. That checks every frozen file against
#     FROZEN_MANIFEST.json, clones upstream LoGo-HTR at the pinned commit, downloads the official checkpoint and checks
#     its SHA-256, and runs the backend unit and integration tests. It must print SETUP COMPLETE;
#  3. build /opt/chequeverify/runtime from only the files listed in runtime_files.json (backend, 4 scripts, the two
#     frozen artifacts, upstream model code, checkpoint) with a venv from requirements-runtime.txt;
#  4. delete the build checkout, so no datasets, recordings, frontend files or test packages stay on the server;
#  5. install and start the systemd service.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO_URL="${REPO_URL:-https://github.com/Hasee10/ChequeVerify.git}"
COMMIT="${COMMIT:-f96c647c81d79b6216fa0fe963cc81d28dec45fe}"
ORIGIN="${ORIGIN:-https://cheque-verify-beta.vercel.app}"
CKPT_SHA256="25db3a51f70a08cd5cbbf88409470bc4b37821aff95bc5ee6ab89e1e4298c432"
UPSTREAM_COMMIT="9eaea5fe52e908ebf3b625ca4c05da3d1905a6af"
BASE=/opt/chequeverify

say() { printf '\n== %s\n' "$*"; }

packages() {
  say "1. system packages"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -y -q git nginx certbot python3-certbot-nginx software-properties-common ca-certificates curl
  if ! command -v python3.11 >/dev/null; then
    add-apt-repository -y ppa:deadsnakes/ppa
    apt-get update -q
    apt-get install -y -q python3.11 python3.11-venv
  fi
  python3.11 --version
  if ! swapon --show | grep -q /swapfile; then
    if fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile; then
      grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    else
      rm -f /swapfile; echo "swap not available here (container?)"
    fi
  fi
  # Bounded logs: the backend logs request id, method, path, status and time only (no images, values or secrets).
  mkdir -p /etc/systemd/journald.conf.d
  printf '[Journal]\nSystemMaxUse=200M\nMaxRetentionSec=14day\n' > /etc/systemd/journald.conf.d/chequeverify.conf
  [[ -d /run/systemd/system ]] && systemctl restart systemd-journald || true
  id chequeverify >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin chequeverify
  mkdir -p "$BASE"
  df -h / | tail -1
}

build() {
  say "2. verified build checkout at $COMMIT"
  rm -rf "$BASE/src"
  git clone -q "$REPO_URL" "$BASE/src"
  git -C "$BASE/src" checkout -q "$COMMIT"
  (cd "$BASE/src" && python3.11 scripts/setup_env.py) 2>&1 | tee "$BASE/setup_env.log"
  grep -q "SETUP COMPLETE" "$BASE/setup_env.log" || { echo "setup_env.py did not complete; stopping"; exit 1; }
  df -h / | tail -1

  say "3. runtime directory with only the traced files"
  rm -rf "$BASE/runtime.new"
  python3.11 - "$HERE/runtime_files.json" "$BASE/src" "$BASE/runtime.new" <<'PY'
import json, shutil, sys
from pathlib import Path
files, src, dst = json.loads(Path(sys.argv[1]).read_text())["files"], Path(sys.argv[2]), Path(sys.argv[3])
for f in files:
    (dst / f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src / f, dst / f)
print(len(files), "files copied")
PY
  echo "$CKPT_SHA256  $BASE/runtime.new/models/logo_htr/Downstream_Full_Model_Best.ckpt" | sha256sum -c -
  test "$(git -C "$BASE/src/third_party/LoGoHTR" rev-parse HEAD)" = "$UPSTREAM_COMMIT" && echo "upstream at $UPSTREAM_COMMIT"
  python3.11 -m venv "$BASE/runtime.new/.venv"
  "$BASE/runtime.new/.venv/bin/pip" install -q --no-cache-dir --disable-pip-version-check -r "$HERE/requirements-runtime.txt"
  "$BASE/runtime.new/.venv/bin/pip" check
  "$BASE/runtime.new/.venv/bin/pip" freeze --disable-pip-version-check > "$BASE/runtime-freeze.txt"
  (cd "$BASE/runtime.new" && .venv/bin/python -X utf8 "$HERE/measure_load.py") 2>/dev/null | tail -1 | tee "$BASE/measure_load.json"
  grep -q '"ready": true' "$BASE/measure_load.json"
  [[ -d /run/systemd/system ]] && systemctl stop chequeverify 2>/dev/null || true
  rm -rf "$BASE/runtime" && mv "$BASE/runtime.new" "$BASE/runtime"
  find "$BASE/runtime" -name __pycache__ -prune -exec rm -rf {} +
  chown -R root:root "$BASE/runtime" && chmod -R a+rX "$BASE/runtime"

  say "4. remove the build checkout"
  git -C "$BASE/src" rev-parse HEAD > "$BASE/DEPLOYED_COMMIT"
  rm -rf "$BASE/src"
  du -sh "$BASE/runtime" "$BASE/runtime/.venv"
  df -h / | tail -1
}

service() {
  say "5. systemd service"
  sed "s|__ORIGIN__|$ORIGIN|g" "$HERE/chequeverify.service" > /etc/systemd/system/chequeverify.service
  systemctl daemon-reload
  systemctl enable chequeverify
  systemctl restart chequeverify
  for _ in $(seq 1 90); do curl -fs http://127.0.0.1:8000/health | grep -q '"model_loaded":true' && break; sleep 2; done
  curl -s http://127.0.0.1:8000/health; echo
}

gateway() {
  : "${FQDN:?set FQDN to the public DNS name of the VM}"
  say "nginx gateway for $FQDN"
  sed -e "s|__FQDN__|$FQDN|g" -e "s|__ORIGIN__|$ORIGIN|g" "$HERE/nginx-chequeverify.conf" > /etc/nginx/sites-available/chequeverify
  ln -sf /etc/nginx/sites-available/chequeverify /etc/nginx/sites-enabled/chequeverify
  rm -f /etc/nginx/sites-enabled/default
  # Rewriting the site removes what certbot added, so put an existing certificate back before reloading.
  if [[ -d "/etc/letsencrypt/live/$FQDN" ]]; then
    certbot install --nginx -n --cert-name "$FQDN" -d "$FQDN" --redirect
  fi
  nginx -t && systemctl reload nginx
}

tls() {
  : "${FQDN:?set FQDN}"
  [[ "${LE_AGREE_TOS:-}" == "yes" ]] || { echo "Set LE_AGREE_TOS=yes after reading https://letsencrypt.org/repository/ (LE_EMAIL optional)"; exit 1; }
  if [[ -n "${LE_EMAIL:-}" ]]; then contact=(-m "$LE_EMAIL"); else contact=(--register-unsafely-without-email); fi
  certbot --nginx -n -d "$FQDN" --redirect --agree-tos "${contact[@]}"
  nginx -t && systemctl reload nginx
  systemctl list-timers certbot.timer --no-pager | head -3
  say "HTTPS ready: https://$FQDN/health"
}

case "${1:-}" in
  backend) packages; build; service ;;
  service) service ;;
  gateway) gateway ;;
  tls) tls ;;
  *) sed -n '2,6p' "$0"; exit 1 ;;
esac
