# Deployment Guide

## Prerequisites

- Node.js >= 22.0.0
- npm >= 10.8.0
- Python >= 3.12
- PostgreSQL database
- Docker (optional)

## Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm start
```

## Environment Configuration

Create `.env` file from `.env.example`:

```bash
cp .env.example .env
```

Configure required variables:
- DATABASE_URL
- API_SECRET
- NODE_ENV
- PORT

## Database

Run migrations:
```bash
npm run db:migrate
```

## Health Checks

Monitor application health:
```bash
npm run health-check
```

## Scaling

For production:
- Use process manager (PM2, systemd)
- Configure load balancer
- Set up monitoring and logging
- Use environment-specific configs

## Troubleshooting

See deployment/health-check.py for diagnostics.
