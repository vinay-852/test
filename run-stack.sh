#!/usr/bin/env bash
# Starts the whole Approvelt stack with Podman (no compose plugin needed):
#   ./run-stack.sh          start Mongo + API + web, then seed demo data
#   ./run-stack.sh stop     stop and remove the containers (the Mongo volume is kept)
#   ./run-stack.sh reset    stop and also delete the database volume
set -euo pipefail
cd "$(dirname "$0")"

NET=approveit-net
MONGO=approveit_mongo
API=approveit_api
WEB=approveit_web
VOL=approveit-mongo

stop() {
  podman rm -f "$WEB" "$API" "$MONGO" >/dev/null 2>&1 || true
  podman network rm "$NET" >/dev/null 2>&1 || true
}

case "${1:-up}" in
  stop) stop; echo "Stopped."; exit 0 ;;
  reset) stop; podman volume rm -f "$VOL" >/dev/null 2>&1 || true; echo "Stopped and wiped the database."; exit 0 ;;
esac

stop
podman network create "$NET" >/dev/null 2>&1 || true

echo "→ MongoDB"
podman run -d --name "$MONGO" --network "$NET" \
  -e MONGO_INITDB_DATABASE=approveit \
  -p 27017:27017 -v "$VOL":/data/db \
  docker.io/library/mongo:7.0 >/dev/null
for _ in $(seq 1 60); do
  podman exec "$MONGO" mongosh --quiet --eval "db.adminCommand('ping').ok" >/dev/null 2>&1 && break
  sleep 2
done
echo "  ready on localhost:27017"

echo "→ API (building if needed)"
podman build -q -f server/Dockerfile -t approveit-api . >/dev/null
podman run -d --name "$API" --network "$NET" \
  -e NODE_ENV=production -e PORT=4000 \
  -e MONGO_URI=mongodb://"$MONGO":27017/approveit \
  -e JWT_SECRET="${JWT_SECRET:-local-development-secret-change-me-please}" \
  -e CORS_ORIGIN=http://localhost:8080 \
  -p 4000:4000 approveit-api >/dev/null
for _ in $(seq 1 45); do
  curl -fsS http://localhost:4000/api/v1/health >/dev/null 2>&1 && break
  sleep 2
done
echo "  ready on http://localhost:4000/api/v1 (docs at /api-docs)"

echo "→ Seed"
podman exec "$API" npm run seed --workspace=@approveit/server

echo "→ Web (building if needed)"
podman build -q -f client/Dockerfile -t approveit-web . >/dev/null
podman run -d --name "$WEB" --network "$NET" -p 8080:80 approveit-web >/dev/null
echo "  ready on http://localhost:8080"

cat <<'TXT'

Done. Sign in at http://localhost:8080 with any demo account
(password Welcome@12):
  dana.paul@approveit.test    Admin      – workflows, users, manager requests
  isha.rao@approveit.test     HR         – inbox, all requests, audit
  priya.nair@approveit.test   Manager    – inbox (6 waiting), delegations
  rahul.menon@approveit.test  Manager    – holds Priya's delegation
  alex.smith@approveit.test   Employee   – my requests, new request
  chris.jones@approveit.test  Employee   – decided history
  mei.tan@approveit.test      Employee   – pending manager change

Stop:  ./run-stack.sh stop      Reset DB: ./run-stack.sh reset
TXT
