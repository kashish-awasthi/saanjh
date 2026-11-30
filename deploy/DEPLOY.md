# Deploying Saanjh on a VPS (Ubuntu 24.04, Nginx, PM2, Let's Encrypt)

This puts the whole store on one small Linux server: Next.js and Express run under PM2,
MongoDB runs locally, and Nginx is the only thing open to the internet.

```
Internet ──443──▶ Nginx ──┬── /api, /uploads ──▶ Express :4000 ──▶ MongoDB :27017
                          └── everything else ─▶ Next.js :3000
```

A 1 vCPU / 2 GB RAM VPS is enough (DigitalOcean, Hetzner, AWS Lightsail, Hostinger and similar).
You also need a domain name with an **A record** pointing at the server's IP.

## 1. First login and a safe user

```bash
ssh root@SERVER_IP
adduser deploy && usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy   # reuse your SSH key
```

Log in again as `deploy`. Then turn off password and root logins in `/etc/ssh/sshd_config`
(`PasswordAuthentication no`, `PermitRootLogin no`) and run `sudo systemctl restart ssh`.

## 2. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'     # ports 80 and 443
sudo ufw enable
```

Ports 3000, 4000 and 27017 stay closed: only Nginx talks to the apps, and both apps listen on 127.0.0.1.

## 3. Install Node.js, MongoDB, Nginx, PM2

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx git
sudo npm install -g pm2
```

MongoDB Community: follow the official Ubuntu guide at mongodb.com/docs/manual/tutorial/install-mongodb-on-ubuntu,
then `sudo systemctl enable --now mongod`. It listens only on 127.0.0.1 by default; keep it that way.
(Or use a free MongoDB Atlas cluster and put its connection string in `MONGO_URI`.)

## 4. Get the code and configure it

```bash
git clone YOUR_REPO_URL ~/saanjh && cd ~/saanjh
cp server/.env.example server/.env
nano server/.env      # set NODE_ENV=production, JWT_SECRET (openssl rand -hex 32), CLIENT_URL=https://yourdomain, and any provider keys
cp web/.env.example web/.env.production
nano web/.env.production   # NEXT_PUBLIC_SITE_URL=https://yourdomain
```

## 5. Install, seed, build

```bash
cd ~/saanjh/server && npm ci --omit=dev
npm run seed          # demo data; skip this on a real store and create the admin user instead
cd ~/saanjh/web && npm ci
pm2 start ~/saanjh/deploy/ecosystem.config.cjs --only saanjh-api   # the build reads products from the API
npm run build
```

## 6. Run both apps with PM2

```bash
cd ~/saanjh
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup            # prints one sudo command: run it so the apps start after a reboot
pm2 status             # both should be "online"; logs: pm2 logs saanjh-api
```

## 7. Nginx and the domain

```bash
sudo cp ~/saanjh/deploy/nginx.conf /etc/nginx/sites-available/saanjh
sudo nano /etc/nginx/sites-available/saanjh       # put your domain in server_name
sudo ln -s /etc/nginx/sites-available/saanjh /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Open `http://yourdomain` and you should see the store.

## 8. Free SSL certificate (HTTPS)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com --redirect
sudo certbot renew --dry-run      # renewal runs automatically twice a day
```

The login cookie is marked `Secure` in production, so the site must be served over HTTPS.

**Subdomains** (for example `shop.brand.com` for a second brand): add another A record,
copy the Nginx file with the new `server_name`, and run certbot again with `-d shop.brand.com`.

## 9. Backups

```bash
chmod +x ~/saanjh/deploy/backup.sh
crontab -e
# add:  30 2 * * *  /home/deploy/saanjh/deploy/backup.sh >> /home/deploy/backup.log 2>&1
```

Copy `~/backups` off the server now and then (for example with `rclone` to Google Drive or S3).
A backup that only lives on the same server is lost with the server.

## 10. Going live with payments and shipping

1. **Razorpay:** put the `rzp_test_` keys in `.env`, do a test purchase, then switch to live keys after KYC.
   Add a webhook to `https://yourdomain/api/webhooks/razorpay` for `payment.captured` and `order.paid`,
   with the same secret as `RAZORPAY_WEBHOOK_SECRET`.
2. **Shiprocket:** create an API user, add the pickup address (its name goes in `SHIPROCKET_PICKUP`),
   and add a webhook to `https://yourdomain/api/webhooks/shiprocket` with `x-api-key` = `SHIPROCKET_WEBHOOK_TOKEN`.
3. **Email / SMS / WhatsApp:** add the keys; the admin **Notifications** page shows each message as `sent` once they work.

Restart after editing `.env`: `pm2 restart saanjh-api`. The admin dashboard shows which integrations are live.

## Updating the site

```bash
cd ~/saanjh && git pull
cd server && npm ci --omit=dev && pm2 restart saanjh-api
cd ../web && npm ci && npm run build && pm2 restart saanjh-web
```

## Monitoring and troubleshooting

- `pm2 status`, `pm2 logs`, `pm2 monit`: app health and logs
- `curl -s localhost:4000/api/health`: API and database status (point a free uptime checker such as UptimeRobot at `https://yourdomain/api/health`)
- `sudo tail -f /var/log/nginx/error.log`: proxy errors (a 502 usually means an app is down: check `pm2 status`)
- `df -h` and `free -m`: disk and memory
