#!/usr/bin/env bash
# Switches the server to prebuilt images from GitHub Container Registry and restarts the stack.
# Called by .github/workflows/deploy.yml over SSH; can also be run by hand on the server.
#
#   deploy/deploy.sh <registry-owner> <image-tag>
#
# A registry token may be piped on stdin (needed while the images are private). It is used
# only through a temporary Docker config that is deleted on exit, so no login stays on disk.
# Migrations run automatically before the API restarts (the `migrate` service).
set -euo pipefail
cd "$(dirname "$0")"

owner="${1:?Usage: deploy.sh <registry-owner> <image-tag>}"
tag="${2:?Usage: deploy.sh <registry-owner> <image-tag>}"
api_image="ghcr.io/${owner}/sportdesk-api:${tag}"
web_image="ghcr.io/${owner}/sportdesk-web:${tag}"

DOCKER_CONFIG="$(mktemp -d)"
export DOCKER_CONFIG
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
if [ ! -t 0 ]; then
  token="$(cat)"
  if [ -n "$token" ]; then
    printf '%s' "$token" | docker login ghcr.io --username "$owner" --password-stdin >/dev/null
  fi
fi

# Record the deployed version in .env so a manual `docker compose up -d` keeps it.
# Roll back by running this script again with an older tag.
set_env() {
  if grep -q "^$1=" .env; then
    sed -i "s|^$1=.*|$1=$2|" .env
  else
    printf '%s=%s\n' "$1" "$2" >>.env
  fi
}
set_env API_IMAGE "$api_image"
set_env WEB_IMAGE "$web_image"

docker compose pull --quiet migrate api web
docker compose up -d --no-build --remove-orphans

echo "Waiting for the API and web app to report healthy..."
for _ in $(seq 1 36); do
  api_state="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q api)" 2>/dev/null || true)"
  web_state="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q web)" 2>/dev/null || true)"
  if [ "$api_state" = "healthy" ] && [ "$web_state" = "healthy" ]; then
    docker image prune -f >/dev/null
    echo "Deployed ${tag}."
    exit 0
  fi
  sleep 5
done

echo "Deploy did not become healthy (api: ${api_state:-unknown}, web: ${web_state:-unknown})." >&2
docker compose ps >&2
docker compose logs --tail 40 migrate api web >&2
exit 1
