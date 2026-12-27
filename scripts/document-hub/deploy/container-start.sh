#!/bin/sh
# Container entrypoint: signatures → clamd → worker (as an unprivileged user). Exits if any part fails, so the
# platform restarts the container; uploads close on their own while it is down.
set -e
freshclam --stdout
freshclam -d --checks=12
clamd
i=0; while [ ! -S /var/run/clamav/clamd.ctl ] && [ $i -lt 120 ]; do sleep 2; i=$((i+1)); done
exec su -s /bin/sh nextwise-scanner -c "exec node /opt/nextwise-scanner/scanner.mjs"
