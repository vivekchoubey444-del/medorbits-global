
# MEDORBITS — Deployment & Infrastructure

Production deployment documentation for the MEDORBITS ecosystem.

Version: 1.0.0  
Environment: Production / Staging  
Runtime: Node.js 20+  
Containerization: Docker  
Orchestration: Docker Compose  
Cloud Hosting: Render  
Reverse Proxy: Nginx  
Database: MySQL or PostgreSQL (select one)

—

## 1. Deployment Architecture

MEDORBITS supports two deployment approaches.

### Option A — Render Deployment

GitHub → Render Build → Node.js Application → Managed Database

Recommended for managed cloud hosting.

### Option B — Docker Deployment

Internet → Nginx → Node.js / Express → Database

Recommended for self-managed VPS or Linux infrastructure.

Important:
- Do not deploy both approaches as competing production stacks.
- Render provides HTTPS and reverse proxy infrastructure.
- Nginx is optional on Render.
- Choose the database engine that matches the application code.

—

## 2. Deployment Directory

```text
deployment/
├── Dockerfile
├── docker-compose.yml
├── health-check.py
├── nginx.conf
├── render.yaml
└── README.md
```

Additional repository files:

```text
MEDORBITS/
├── deployment/
├── .github/
│   └── workflows/
├── public/
├── assets/
├── config/
├── controllers/
├── middleware/
├── models/
├── routes/
├── services/
├── tests/
├── scripts/
├── server.js
├── package.json
├── package-lock.json
├── .dockerignore
├── .gitignore
└── .env.example
```

—

## 3. System Requirements

### Minimum software

| Component | Requirement |
|—|—|
| Node.js | 20+ |
| npm | Compatible with Node.js |
| Docker | Latest stable |
| Docker Compose | V2 |
| Python | 3.10+ |
| Git | Latest stable |
| Database | MySQL 8+ or PostgreSQL |

### Production recommendations

- 2+ CPU cores
- 2–4 GB RAM as a starting point
- Persistent database storage
- Automated database backups
- HTTPS enabled
- Centralized logs
- Monitoring and alerting

Actual resources should be sized from measured traffic and workload.

—

## 4. Environment Configuration

Create a root `.env` file for local Docker deployment.

Never commit `.env` to GitHub.

Example:

```dotenv
NODE_ENV=production
PORT=10000

APP_NAME=MEDORBITS
APP_URL=https://medorbits.in

# DATABASE
DB_HOST=mysql
DB_PORT=3306
DB_NAME=medorbits
DB_USER=medorbits
DB_PASSWORD=CHANGE_ME
DB_ROOT_PASSWORD=CHANGE_ME

# APPLICATION SECURITY
SESSION_SECRET=CHANGE_ME
JWT_SECRET=CHANGE_ME

# AI SERVICES
AI_API_KEY=
AI_API_URL=
AI_MODEL=

# EMAIL
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=

# PAYMENT
PAYMENT_PROVIDER=razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=

# LOGGING
LOG_LEVEL=info
```

Generate secure random secrets rather than using the example values.

For example:

```bash
openssl rand -hex 32
```

Use different secrets for JWT and sessions.

—

## 5. Docker Deployment

Run all commands from the repository root.

### Validate Docker Compose

```bash
docker compose -f deployment/docker-compose.yml config
```

### Build application

```bash
docker compose -f deployment/docker-compose.yml build
```

### Start services

```bash
docker compose -f deployment/docker-compose.yml up -d
```

### Verify containers

```bash
docker compose -f deployment/docker-compose.yml ps
```

### Application logs

```bash
docker compose -f deployment/docker-compose.yml logs -f medorbits
```

### Database logs

```bash
docker compose -f deployment/docker-compose.yml logs -f mysql
```

### Stop services

```bash
docker compose -f deployment/docker-compose.yml down
```

Warning: Do not use `docker compose down -v` unless you intend to delete persistent database volumes.

—

## 6. Nginx Configuration

The Nginx configuration is intended for a self-managed Docker or Linux deployment.

Responsibilities:

- HTTPS termination
- HTTP to HTTPS redirection
- Reverse proxy
- Static asset caching
- Gzip compression
- Request-size restrictions
- Rate limiting
- Security headers

### Validate Nginx

```bash
nginx -t
```

### Reload Nginx

```bash
nginx -s reload
```

### Docker Nginx validation

```bash
docker exec medorbits-nginx nginx -t
```

The Compose configuration must include a separate Nginx service and mount `deployment/nginx.conf` into `/etc/nginx/nginx.conf`.

The supplied Compose file does not yet include that Nginx service.

—

## 7. Render Cloud Deployment

Render Blueprint configuration:

```text
deployment/render.yaml
```

For automatic Blueprint discovery, place a copy of the configuration at the repository root as:

```text
render.yaml
```

### Deployment procedure

1. Push MEDORBITS to GitHub.
2. Open Render Dashboard.
3. Create a Blueprint.
4. Connect the GitHub repository.
5. Select the Blueprint configuration.
6. Review environment variables.
7. Verify database compatibility.
8. Deploy the service.
9. Test the health endpoint.

Render dashboard:

https://dashboard.render.com/

Render Blueprint documentation:

https://render.com/docs/blueprint-spec

### Important database compatibility

The supplied Render Blueprint uses PostgreSQL.

The supplied Docker Compose configuration uses MySQL.

Do not use both configurations interchangeably.

Before production deployment, select one database and align:
- Database driver
- Connection variables
- ORM or query layer
- Schema and migrations
- Backup and restore procedures

—

## 8. Application Health Checks

Health-check script:

```text
deployment/health-check.py
```

Install its optional MySQL dependency:

```bash
pip install mysql-connector-python
```

Run:

```bash
python deployment/health-check.py
```

Skip database validation:

```bash
python deployment/health-check.py —skip-database
```

Strict validation:

```bash
python deployment/health-check.py —strict
```

Custom deployment URL:

```bash
python deployment/health-check.py \
  —url https://medorbits.in
```

### Required application endpoint

Your Express application must implement:

```javascript
app.get(“/health”, (req, res) => {
    res.status(200).json({
        status: “healthy”,
        application: “MEDORBITS”,
        timestamp: new Date().toISOString()
    });
});
```

Register this route before any catch-all route.

A separate readiness endpoint should be added if database availability must determine whether the service can receive traffic.

—

## 9. Production Security Checklist

### Application security

- [ ] Use HTTPS.
- [ ] Keep secrets outside source code.
- [ ] Use secure session cookies.
- [ ] Validate all incoming data.
- [ ] Implement authentication and authorization.
- [ ] Configure CORS with trusted origins.
- [ ] Add API rate limiting.
- [ ] Configure security headers.
- [ ] Protect administrative routes.
- [ ] Validate uploaded files.
- [ ] Keep dependencies updated.

### Database security

- [ ] Use a dedicated application database user.
- [ ] Restrict external database access.
- [ ] Use strong credentials.
- [ ] Enable automated backups.
- [ ] Test database restoration.
- [ ] Apply schema migrations safely.

### Infrastructure security

- [ ] Run containers as non-root users.
- [ ] Do not expose database ports publicly.
- [ ] Restrict SSH access.
- [ ] Enable firewall rules.
- [ ] Monitor server resources.
- [ ] Rotate compromised credentials.

—

## 10. Database Backup

Database backup procedures depend on the selected engine.

### MySQL

```bash
docker exec medorbits-mysql \
  sh -c ‘exec mysqldump -uroot -p”$MYSQL_ROOT_PASSWORD” “$MYSQL_DATABASE”’ \
  > medorbits-backup.sql
```

### PostgreSQL

```bash
pg_dump “$DATABASE_URL” > medorbits-backup.sql
```

Store backups securely outside the application container.

Do not commit database dumps or user records to GitHub.

—

## 11. Database Restore

### MySQL

```bash
docker exec -i medorbits-mysql \
  sh -c ‘exec mysql -uroot -p”$MYSQL_ROOT_PASSWORD” “$MYSQL_DATABASE”’ \
  < medorbits-backup.sql
```

### PostgreSQL

```bash
psql “$DATABASE_URL” < medorbits-backup.sql
```

Test restores in staging before relying on backups for production recovery.

—

## 12. Deployment Verification

After every deployment, verify:

| Test | Expected result |
|—|—|
| Homepage | HTTP 200 |
| Health endpoint | HTTP 200 |
| API routes | Expected responses |
| Database | Successful connection |
| Authentication | Correct access control |
| Static assets | Successfully loaded |
| HTTPS | Valid certificate |
| Logs | No critical errors |
| Uploads | Correct storage behavior |

Run:

```bash
python deployment/health-check.py \
  —url https://medorbits.in
```

—

## 13. Rollback Procedure

### Render

1. Open the MEDORBITS service.
2. Open deployment history.
3. Select the last known good deployment.
4. Redeploy that version.
5. Run the health check.
6. Verify database compatibility.

### Docker

If the previous image has been retained:

```bash
docker image ls
```

Restore the previously validated image tag and restart the service.

Do not overwrite the previous working image before verifying a new release.

Database migrations may require a separate recovery procedure.

—

## 14. Monitoring

Recommended monitoring:

- Application uptime
- HTTP response time
- API error rate
- Database connection failures
- CPU utilization
- Memory utilization
- Disk usage
- Failed authentication attempts
- Background job failures
- Payment webhook failures

Maintain structured application logs and avoid recording passwords, tokens, payment credentials, or sensitive user documents.

—

## 15. Production Release Checklist

Before enabling production traffic:

- [ ] Repository builds successfully.
- [ ] Dependencies are locked.
- [ ] Automated tests pass.
- [ ] Security audit passes.
- [ ] Database engine is confirmed.
- [ ] Database migrations are tested.
- [ ] Secrets are configured.
- [ ] Health endpoint works.
- [ ] HTTPS is valid.
- [ ] Backup and restoration are tested.
- [ ] Error monitoring is enabled.
- [ ] Rollback procedure is documented.
- [ ] Production deployment is approved.

—

## 16. Useful Commands

```bash
# Check Node version
node —version

# Check npm
npm —version

# Install dependencies
npm ci

# Run tests
npm test

# Start application
npm start

# Docker services
docker compose -f deployment/docker-compose.yml ps

# View logs
docker compose -f deployment/docker-compose.yml logs -f

# Validate Nginx
nginx -t

# Health check
python deployment/health-check.py
```

—

## 17. Important Production Notes

1. This deployment directory contains infrastructure configuration, not a complete deployment implementation by itself.
2. The Dockerfile expects a root-level `package.json` and `npm start`.
3. The Compose configuration must be aligned with the actual database driver.
4. The Render Blueprint must be aligned with the selected database.
5. The Nginx file requires a valid certificate and a matching Compose service.
6. Persistent user uploads should use durable object storage in production.
7. Secrets must be stored in the hosting provider’s environment configuration.
8. Never expose database credentials or private API keys in client-side JavaScript.

—

MEDORBITS
Production Deployment & Infrastructure

Documentation maintained with the MEDORBITS repository.
