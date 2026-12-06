# Deploy Sport Desk on one server with Docker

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
3. **Shape:** **Ampere `VM.Standard.A1.Flex`**, 2 OCPUs and 12 GB of memory. This is an Arm server; the Docker images build natively on it. Several reports say Oracle reduced the free Arm allowance in 2026, so check the current limits on Oracle's Always Free page.
   - If Mumbai reports "Out of host capacity" for A1, use **`VM.Standard.E2.1.Micro`** (AMD, 1 OCPU, 1 GB, also Always Free). It runs the stack with 2 GB of swap, but it is too small to build the images itself: build them elsewhere (see [Prebuilt images](#prebuilt-images-small-servers-and-auto-deploy)).
4. **Networking:** keep the default virtual cloud network with a public subnet, and assign a public IPv4 address.
5. **SSH keys:** upload your public key (for example `~/.ssh/id_ed25519.pub`).
6. **Boot volume:** 50–100 GB is plenty (Always Free includes 200 GB in total).
7. Create the instance and note its **public IP address**.

Free-tier notes:

- Only **Always Free** shapes keep running after the 30-day trial credit ends. A1.Flex within the free limits and E2.1.Micro qualify; other shapes are stopped.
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

For notifications, generate VAPID keys on your own computer with `pnpm --filter @sportdesk/backend push:vapid-keys` and fill in all three `WEB_PUSH_*` values. Generate them once and keep them: new keys make every device's existing subscription stop working until each person turns notifications on again. `WEB_PUSH_SUBJECT` must be a real `mailto:` address or `https://` URL (Apple rejects placeholders).

For email (password reset, parent invites, and welcome emails for new coaches and staff), fill in `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, and `EMAIL_FROM` with your official mailbox's SMTP settings. See [Email](#email) below.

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

**Deploy a new version** (migrations run automatically before the API restarts). With auto-deploy set up, merging to `main` does this for you. Otherwise, on a server large enough to build:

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

## Prebuilt images (small servers and auto-deploy)

Building the web app needs about 2–3 GB of memory, so a 1 GB server (E2.1.Micro) should run images built somewhere else. Running them needs only about 450 MB.

### Option 1: build on your computer and copy

For an x86 (E2.1.Micro) server, build for `linux/amd64` (on an Apple-silicon Mac this is emulated and takes 10–20 minutes):

```sh
docker buildx build --platform linux/amd64 -f apps/backend/Dockerfile -t sportdesk-api:latest --load .
docker buildx build --platform linux/amd64 -f apps/admin/Dockerfile --build-arg NEXT_PUBLIC_API_URL=/api/v1 -t sportdesk-web:latest --load .
docker save sportdesk-api:latest sportdesk-web:latest | gzip -1 | ssh ubuntu@<server> 'gunzip | docker load'
ssh ubuntu@<server> 'cd sportdesk/deploy && docker compose up -d --no-build'
```

Add 2 GB of swap on a 1 GB server first (`fallocate -l 2G /swapfile`, `mkswap`, `swapon`, and an `/etc/fstab` entry).

### Option 2: auto-deploy from GitHub

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) runs after CI passes on every push to `main`. It builds both images on GitHub, pushes them to GitHub Container Registry (`ghcr.io/<owner>/sportdesk-api` and `-web`, tagged with the commit), then connects to the server over SSH and runs [`deploy.sh`](deploy.sh). That script switches `deploy/.env` to the new images, pulls them, restarts the stack (migrations run first), and waits until the API and web app are healthy. You can also start it by hand from the **Actions** tab (**Deploy → Run workflow**).

One-time setup:

1. Create a key pair used only by GitHub, and allow it on the server:

   ```sh
   ssh-keygen -t ed25519 -f deploy_key -N "" -C github-actions-deploy
   ssh ubuntu@<server> "cat >> ~/.ssh/authorized_keys" < deploy_key.pub
   ```

2. Add four repository secrets (**Settings → Secrets and variables → Actions**), or with the GitHub CLI:

   ```sh
   gh secret set DEPLOY_SSH_KEY < deploy_key
   ssh-keyscan -t ed25519 <server-ip> | gh secret set DEPLOY_KNOWN_HOSTS
   gh secret set DEPLOY_HOST --body <server-ip>
   gh secret set DEPLOY_USER --body ubuntu
   rm deploy_key deploy_key.pub
   ```

3. Optional: under **Settings → Environments → production**, add yourself as a required reviewer so each deploy waits for your approval.

The registry login on the server uses the workflow's short-lived token through a temporary Docker config that is deleted after each deploy, so no registry password is stored on the server. To roll back, run `deploy/deploy.sh <owner> <older-commit-sha>` on the server (with a registry token on stdin while the images are private), or re-run an older Deploy workflow. To revoke GitHub's access, remove the `github-actions-deploy` line from `~/.ssh/authorized_keys`.

## Email

The API sends email itself over SMTP, from your own address, through your mail provider. No email service account is needed.

| Provider | `SMTP_HOST` | `SMTP_PORT` | `SMTP_PASSWORD` |
| --- | --- | --- | --- |
| Google Workspace / Gmail | `smtp.gmail.com` | `587` | An [app password](https://myaccount.google.com/apppasswords) (needs 2-Step Verification) |
| Microsoft 365 / Outlook | `smtp.office365.com` | `587` | The mailbox password, with SMTP AUTH turned on for that mailbox in the admin center |
| Zoho Mail | `smtp.zoho.in` (or `smtp.zoho.com`) | `587` | An app-specific password |
| Hosting provider (cPanel and similar) | Usually `mail.yourdomain` | `587` or `465` | The mailbox password |

`SMTP_USER` is the full mailbox address. `EMAIL_FROM` is usually the same address, optionally with a name: `Sport Desk <no-reply@yourdomain>` (in `.env`, wrap it in double quotes). Most providers refuse to send from an address the mailbox doesn't own. For port 465 set `SMTP_SECURE=true`; for 587 leave it blank (STARTTLS, still encrypted). Oracle Cloud blocks outgoing port 25, so use 587 or 465.

After changing the settings, restart the API and send yourself a test:

```sh
docker compose up -d api
docker compose exec api node --import tsx src/scripts/email-test.ts you@yourdomain
```

To keep emails out of spam, make sure your domain has SPF and DKIM records for your provider (and ideally DMARC). Your provider's admin console shows the exact records.

## Is email or push turned on?

The API prints one line at startup:

```sh
docker compose logs api | grep -E '"features"|email_check|web_push_failed|email_failed'
```

- `"email":"off …"` or `"webPush":"off …"`: the settings in `deploy/.env` are blank. Fill them in and run `docker compose up -d api`.
- `email_check_failed`: the API couldn't sign in to your mail server; the `hint` says why.
- `web_push_failed` with status 401 or 403: the VAPID keys or subject are wrong. 404 or 410 means that device's subscription expired, and the API drops it.

**Push notifications checklist.** Notifications arrive when the app is closed and the phone is locked, on Android (Chrome) and on iPhone and iPad (iOS 16.4 or later, app added to the Home Screen and opened from there). In the app, go to Profile, turn notifications on, then tap **Send a test notification** and lock the phone; it arrives about 10 seconds later. If it doesn't:

1. Check the startup line says `"webPush":"on"`.
2. On iPhone, make sure the app was opened from the Home Screen icon, not a Safari tab.
3. Check that notifications for the app or browser are allowed in the phone's settings, and that Focus, Do Not Disturb, or battery saver isn't holding them back.
4. Turn notifications off and on again in Profile after changing the VAPID keys.

A phone that is switched off or offline gets its notifications when it reconnects, as long as that happens before the message expires (from 30 minutes for class reminders to 3 days for notices).

## Check on real phones

After the first deploy, on an Android phone and an iPhone:

1. Open `https://<DOMAIN>`, sign in as a coach, and add the app to the home screen.
2. Check in to a class (allow location), mark attendance, turn on airplane mode, save again, then reconnect and confirm it syncs.
3. Turn on notifications from Profile. On iPhone and iPad this works only when the app is opened from the Home Screen (iOS 16.4 or later).
4. Sign in as a parent and confirm attendance and notices arrive.
