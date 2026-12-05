#!/usr/bin/env bash
# One-command setup for a fresh Ubuntu server (written for Oracle Cloud, works on any Ubuntu).
#
#   curl -fsSL https://raw.githubusercontent.com/Akshatthakur22/ImpactOS/main/deploy/server-setup.sh | bash -s -- app.yourdomain.com
#
# Leave out the domain to use <public-ip>.sslip.io for a trial. Safe to run again: it never
# overwrites deploy/.env and only adds firewall rules and the backup job once.
#
# What it does:
#   1. Opens ports 80 and 443 in the server's own firewall (the Oracle console Security List
#      must also allow them; see deploy/README.md step 2).
#   2. Installs Docker if missing.
#   3. Clones (or updates) the repository.
#   4. Creates deploy/.env with freshly generated secrets.
#   5. Builds and starts the stack, and schedules a daily database backup.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Akshatthakur22/ImpactOS.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-$HOME/sportdesk}"
DOMAIN="${1:-}"

say() { printf '\n==> %s\n' "$*"; }

if [ "$(id -u)" -eq 0 ]; then
  echo "Run this as your normal user (for example ubuntu), not root. It uses sudo where needed." >&2
  exit 1
fi

if [ -z "$DOMAIN" ]; then
  public_ip="$(curl -fsS --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]')"
  if [ -z "$public_ip" ]; then
    echo "Could not detect the public IP. Pass the domain: server-setup.sh app.yourdomain.com" >&2
    exit 1
  fi
  DOMAIN="${public_ip//./-}.sslip.io"
  echo "No domain given; using $DOMAIN for a trial."
fi

say "1/5 Opening ports 80 and 443 in the server firewall"
if command -v iptables >/dev/null 2>&1; then
  for rule in "tcp 80" "tcp 443" "udp 443"; do
    set -- $rule
    if ! sudo iptables -C INPUT -m state --state NEW -p "$1" --dport "$2" -j ACCEPT 2>/dev/null; then
      reject_line="$(sudo iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" { print $1; exit }')"
      if [ -n "$reject_line" ]; then
        sudo iptables -I INPUT "$reject_line" -m state --state NEW -p "$1" --dport "$2" -j ACCEPT
      else
        sudo iptables -A INPUT -m state --state NEW -p "$1" --dport "$2" -j ACCEPT
      fi
    fi
  done
  if command -v netfilter-persistent >/dev/null 2>&1; then
    sudo netfilter-persistent save >/dev/null
  fi
else
  echo "iptables not found; skipping."
fi

say "2/5 Installing Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER"
sudo systemctl enable --now docker >/dev/null

say "3/5 Getting the code ($BRANCH)"
if ! command -v git >/dev/null 2>&1; then
  sudo apt-get update -qq && sudo apt-get install -y -qq git
fi
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --quiet origin "$BRANCH"
  git -C "$APP_DIR" checkout --quiet "$BRANCH"
  git -C "$APP_DIR" pull --quiet --ff-only origin "$BRANCH"
else
  git clone --quiet --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

say "4/5 Writing deploy/.env"
env_file="$APP_DIR/deploy/.env"
if [ -f "$env_file" ]; then
  echo "Keeping the existing deploy/.env (DOMAIN=$(grep -E '^DOMAIN=' "$env_file" | cut -d= -f2-))."
else
  umask 077
  sed \
    -e "s|^DOMAIN=.*|DOMAIN=$DOMAIN|" \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 32)|" \
    -e "s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 32)|" \
    "$APP_DIR/deploy/.env.example" >"$env_file"
  chmod 600 "$env_file"
  echo "Created with new random database password and sign-in secret."
fi

say "5/5 Building and starting (the first build takes several minutes)"
cd "$APP_DIR/deploy"
sudo docker compose up -d --build
sudo docker compose ps

backup_job="30 2 * * * $APP_DIR/deploy/backup.sh >> $APP_DIR/deploy/backups/backup.log 2>&1"
mkdir -p "$APP_DIR/deploy/backups"
if ! crontab -l 2>/dev/null | grep -Fq "$APP_DIR/deploy/backup.sh"; then
  (crontab -l 2>/dev/null; echo "$backup_job") | crontab -
  echo "Scheduled a daily database backup at 02:30 (server time)."
fi

domain_now="$(grep -E '^DOMAIN=' "$env_file" | cut -d= -f2-)"
cat <<EOF

Done. Open https://$domain_now
(If it doesn't load, check: docker compose logs caddy. Usually DNS or the Oracle Security List.)

Create the first owner account (asks for details; the password is hidden):
  cd $APP_DIR/deploy && sudo docker compose run --rm api node --import tsx src/db/setup-owner.ts

Update later:
  cd $APP_DIR && git pull && cd deploy && sudo docker compose up -d --build

Log out and back in once so you can run docker without sudo.
EOF
