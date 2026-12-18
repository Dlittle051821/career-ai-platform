#!/usr/bin/env bash
# Nextwise Document Hub — scanner host setup (Ubuntu 24.04 LTS, 4 GB RAM or more). Run as root.
#   1. On a build machine: npm ci && npm run build:scanner   → dist/document-scanner/{scanner,scanner-health}.mjs
#   2. Copy that folder, this deploy/ folder and NOTHING ELSE to the host, then:
#      sudo bash install-scanner-host.sh /path/to/dist/document-scanner qa         (and/or production)
#   3. Put the real values in /etc/nextwise/document-scanner-<env>.env (mode 0600), then
#      sudo systemctl enable --now nextwise-document-scanner@<env> nextwise-scanner-check@<env>.timer
# Secrets are never passed on the command line and never written by this script.
set -euo pipefail
BUNDLE="${1:?path to dist/document-scanner}"; ENVNAME="${2:?qa or production}"
case "$ENVNAME" in qa|production) ;; *) echo "environment must be qa or production"; exit 1;; esac
HERE="$(cd "$(dirname "$0")" && pwd)"

apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq clamav-daemon clamav-freshclam ca-certificates curl
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  echo "Install Node.js 18+ (22 LTS recommended) first, e.g. from https://nodejs.org or NodeSource."; exit 1
fi
[ -x /usr/bin/node ] || ln -sf "$(command -v node)" /usr/bin/node

# ClamAV: Nextwise limits, then the full official signature database.
grep -q "Nextwise Document Hub" /etc/clamav/clamd.conf || { echo; cat "$HERE/clamd-nextwise.conf"; } >> /etc/clamav/clamd.conf
systemctl stop clamav-freshclam || true
freshclam --stdout
systemctl enable --now clamav-freshclam clamav-daemon
for i in $(seq 1 60); do [ -S /var/run/clamav/clamd.ctl ] && break; sleep 2; done

# Worker, service user, state and config.
id nextwise-scanner >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin nextwise-scanner
install -d -m 0755 /opt/nextwise-scanner
install -m 0644 "$BUNDLE/scanner.mjs" "$BUNDLE/scanner-health.mjs" /opt/nextwise-scanner/
install -d -m 0750 /etc/nextwise
[ -f "/etc/nextwise/document-scanner-$ENVNAME.env" ] || install -m 0600 "$HERE/document-scanner.env.example" "/etc/nextwise/document-scanner-$ENVNAME.env"
install -m 0644 "$HERE"/systemd/nextwise-* /etc/systemd/system/
systemctl daemon-reload

# Engine self-test with the real database (EICAR must be detected, a clean PDF must pass). Touches no Supabase data.
sudo -u nextwise-scanner DOCUMENT_SCANNER_COMMAND="clamdscan --no-summary --stdout -" node /opt/nextwise-scanner/scanner.mjs --self-test

echo
echo "Next: edit /etc/nextwise/document-scanner-$ENVNAME.env (URL + service-role key for $ENVNAME ONLY), then"
echo "  systemctl enable --now nextwise-document-scanner@$ENVNAME nextwise-scanner-check@$ENVNAME.timer"
echo "  journalctl -u nextwise-document-scanner@$ENVNAME -f      # expect 'cycle: healthy=true'"
