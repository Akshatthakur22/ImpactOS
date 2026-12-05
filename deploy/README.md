# Deploy SportDesk on one server with Docker

This runs the whole product on a single Linux server, built and run with Docker Compose:

| Container  | What it does                                                                           |
| ---------- | -------------------------------------------------------------------------------------- |
| `caddy`    | Public HTTPS on ports 80 and 443. Gets and renews the certificate automatically.       |
| `web`      | Next.js app: admin workspace, coach app (`/coach`), parent app (`/parent`), PWA files. |
| `api`      | Express API. Also sends coach class reminders, so run exactly one.                     |
| `migrate`  | Applies database migrations, then exits. Runs before the API on every deploy.          |
| `postgres` | PostgreSQL 17. Not reachable from the internet.                                        |

Caddy sends `/api/*` to the API and everything else to the web app, so the app and API share one address. The sign-in cookie stays same-origin and the browser makes no cross-origin calls.

The guide uses Oracle Cloud's free tier, but any Ubuntu server with Docker works the same way from step 3.

**Quick start.** After steps 1, 2a, and 4, SSH in and run one command. It does steps 2b, 3, 5, and 6, generates the secrets, and schedules a daily backup:

```sh
curl -fsSL https://raw.githubusercontent.com/Akshatthakur22/ImpactOS/main/deploy/server-setup.sh | bash -s -- app.yourdomain.com
```

Leave out the domain to use `<public-ip>.sslip.io` for a trial. Then continue with step 7.

## 1. Create the Oracle server

1. In the Oracle Cloud console, go to **Compute → Instances → Create instance**.
2. **Image:** Canonical Ubuntu 24.04 (pick the aarch64 build that matches the shape below).
3. **Shape:** **Ampere `VM.Standard.A1.Flex`**, 2 OCPUs and 12 GB of memory (up to 4 OCPUs and 24 GB is within Always Free). This is an Arm server; the Docker images build natively on it.
4. **Networking:** keep the default virtual cloud network with a public subnet, and assign a public IPv4 address.
5. **SSH keys:** upload your public key (for example `~/.ssh/id_ed25519.pub`).
6. **Boot volume:** 50–100 GB is plenty (Always Free includes 200 GB in total).
7. Create the instance and note its **public IP address**.

Free-tier notes:

- Only **Always Free** shapes keep running after the 30-day trial credit ends. A1.Flex within the limits above qualifies; other shapes are stopped.
- If you see "Out of host capacity", retry later or try another availability domain.
- Oracle can reclaim Always Free instances that stay almost idle for a week. Upgrading the account to Pay As You Go removes this; Always Free resources stay free.

## 2. Open ports 80 and 443

Oracle blocks these in **two** places. You need both.

**a. Cloud firewall.** Instance → its subnet → **Security List** → **Add Ingress Rules**:

- Source `0.0.0.0/0`, TCP, destination port `80`
- Source `0.0.0.0/0`, TCP, destination port `443`
- (Optional, for HTTP/3) Source `0.0.0.0/0`, UDP, destination port `443`

**b. The server's own firewall.** Oracle's Ubuntu images ship with iptables rules that reject everything except SSH. SSH in (`ssh ubuntu@<public-ip>`) and run:

```sh
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

## 3. Install Docker and get the code

```sh
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
exit   # log out and SSH back in so the group change applies
```

```sh
git clone <your repository URL> sportdesk
cd sportdesk
```

The server builds from what is in git, so commit and push your changes first.

## 4. Point a domain at the server

Create a DNS **A record**, for example `app.yourdomain.com` → the server's public IP. HTTPS needs a domain name; phones need HTTPS to install the app, share location for check-in, and receive notifications.

No domain yet? For a trial, use `<ip-with-dashes>.sslip.io` (for example `129-154-10-20.sslip.io`). It resolves to that IP with no setup. Move to a real domain before real families use it.

## 5. Configure

```sh
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
nano deploy/.env
```

Set at least:

- `DOMAIN`: the address from step 4, without `https://`.
- `POSTGRES_PASSWORD` and `JWT_ACCESS_SECRET`: run `openssl rand -hex 32` once for each.

For notifications, generate VAPID keys on your own computer with `pnpm --filter @sportdesk/backend push:vapid-keys` and fill in all three `WEB_PUSH_*` values. For password-reset email, add `RESEND_API_KEY` and `EMAIL_FROM`.

## 6. Start everything

```sh
cd deploy
docker compose up -d --build
docker compose ps
```

The first build takes several minutes. `migrate` should show as exited (0), and the others as running and healthy. Open `https://<DOMAIN>`. If the certificate is not ready yet, check `docker compose logs caddy`. It is usually DNS or a closed port from step 2.

## 7. Create the first owner account

Run this once. It asks for the academy and owner details (the password is hidden as you type) and refuses to run if any account already exists:

```sh
docker compose run --rm api node --import tsx src/db/setup-owner.ts
```

Sign in at `https://<DOMAIN>` as that owner, then add coaches, students, and parent invites from the admin workspace.

Don't run `db:seed-demo` here. It is for local review data and refuses production.

## Day-to-day

**Deploy a new version** (migrations run automatically before the API restarts):

```sh
cd ~/sportdesk && git pull
cd deploy && docker compose up -d --build
docker image prune -f
```

**Logs:** `docker compose logs -f api` (or `web`, `caddy`, `postgres`).

**Backups.** `deploy/backup.sh` writes a compressed database dump to `deploy/backups/` and keeps the newest 14. Schedule it daily with `crontab -e`:

```
30 2 * * * /home/ubuntu/sportdesk/deploy/backup.sh >> /home/ubuntu/sportdesk/deploy/backups/backup.log 2>&1
```

Copies on the same server don't survive losing the server. Also copy them elsewhere regularly (for example `scp` to your computer, or Oracle Object Storage). Restore into the running database with:

```sh
docker compose exec -T postgres pg_restore --username sportdesk --dbname sportdesk --clean --if-exists < backups/<file>.dump
```

Test a restore before relying on backups.

**Server updates:** `sudo apt update && sudo apt upgrade`, and keep only SSH, 80, and 443 open.

## Check on real phones

After the first deploy, on an Android phone and an iPhone:

1. Open `https://<DOMAIN>`, sign in as a coach, and add the app to the home screen.
2. Check in to a class (allow location), mark attendance, turn on airplane mode, save again, then reconnect and confirm it syncs.
3. Turn on notifications from Profile. On iPhone and iPad this works only when the app is opened from the Home Screen (iOS 16.4 or later).
4. Sign in as a parent and confirm attendance and notices arrive.
