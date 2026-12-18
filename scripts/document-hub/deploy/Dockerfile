# Nextwise Document Hub scanner — container alternative to the systemd install (needs ≥ 3 GB RAM for clamd).
# Build after `npm run build:scanner`:  docker build -f scripts/document-hub/deploy/Dockerfile -t nextwise-document-scanner .
# Run (one container per environment; secrets via the platform's secret store or --env-file, never baked in):
#   docker run -d --restart=always --name scanner-qa --env-file /secure/document-scanner-qa.env \
#     -v scanner-clamdb:/var/lib/clamav nextwise-document-scanner
# NOTE: not built in the session that wrote it (no Docker daemon there) — build and run the self-test before use.
FROM node:22-bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends clamav-daemon clamav-freshclam tini ca-certificates \
 && rm -rf /var/lib/apt/lists/* && mkdir -p /run/clamav && chown clamav /run/clamav
COPY scripts/document-hub/deploy/clamd-nextwise.conf /tmp/clamd-nextwise.conf
RUN cat /tmp/clamd-nextwise.conf >> /etc/clamav/clamd.conf && sed -i 's/^Foreground .*/Foreground false/' /etc/clamav/clamd.conf
COPY dist/document-scanner/ /opt/nextwise-scanner/
COPY scripts/document-hub/deploy/container-start.sh /usr/local/bin/container-start.sh
RUN chmod +x /usr/local/bin/container-start.sh && useradd --system --no-create-home nextwise-scanner && usermod -aG clamav nextwise-scanner \
 && mkdir -p /var/lib/nextwise-scanner && chown nextwise-scanner /var/lib/nextwise-scanner
ENV DOCUMENT_SCANNER_COMMAND="clamdscan --no-summary --stdout -" DOCUMENT_SCANNER_STATUS_FILE=/var/lib/nextwise-scanner/status.json
HEALTHCHECK --interval=60s --timeout=20s --start-period=300s --retries=3 CMD node /opt/nextwise-scanner/scanner-health.mjs --local
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/container-start.sh"]
