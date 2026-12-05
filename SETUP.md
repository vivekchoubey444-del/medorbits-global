# MedOrbits Platform - Setup & Deployment Guide

## Quick Start

### Prerequisites
- Node.js 22+
- npm 10.8+
- MongoDB 6.0+
- Redis 7.0+ (optional, for caching)
- Python 3.12+ (for utility scripts)

### Environment Setup

1. **Clone the repository**
```bash
git clone https://github.com/vivekchoubey444-del/medorbits-global.git
cd medorbits-global
```

2. **Install dependencies**
```bash
npm install
```

3. **Configure environment variables**
```bash
cp .env.example .env
```

Edit `.env` with your configuration:
```env
# Server
NODE_ENV=development
PORT=3000
API_URL=http://localhost:3000

# Database
MONGODB_URI=mongodb://localhost:27017/medorbits
DATABASE_POOL_SIZE=10

# Authentication
JWT_SECRET=your-jwt-secret-key-min-32-chars-long
JWT_REFRESH_SECRET=your-refresh-secret-key-min-32-chars-long
JWT_EXPIRY=24h
JWT_REFRESH_EXPIRY=7d

# Email (Optional - for registration/password reset)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
EMAIL_FROM=noreply@medorbits.com

# Payment Gateway (Razorpay)
RAZORPAY_KEY=your-razorpay-key
RAZORPAY_SECRET=your-razorpay-secret
RAZORPAY_WEBHOOK_SECRET=your-webhook-secret

# Security
CORS_ORIGIN=http://localhost:3000,https://medorbits.com
API_KEY=your-api-key-for-service-calls
ENCRYPTION_KEY=your-32-char-encryption-key

# Logging
LOG_LEVEL=info
LOG_DIR=./logs

# Session
SESSION_SECRET=your-session-secret-key
REDIS_URL=redis://localhost:6379

# External APIs
OPENAI_API_KEY=your-openai-key
SENDGRID_API_KEY=your-sendgrid-key
```

### Local Development

1. **Start MongoDB** (if using local)
```bash
# macOS with Homebrew
brew services start mongodb-community

# Docker
docker run -d -p 27017:27017 --name mongodb mongo:latest
```

2. **Start the server**
```bash
npm run dev
```

The server will start at `http://localhost:3000`

3. **Access the application**
- Frontend: `http://localhost:3000`
- Login page: `http://localhost:3000/pages/login`
- Dashboard: `http://localhost:3000/pages/dashboard`

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test tests/integration/api.integration.test.js

# Run with coverage
npm run test:coverage

# Run security tests
npm run test:security

# Run performance tests
npm run test:performance
```

### Database Migrations

```bash
# Run all pending migrations
npm run migrate

# Check migration status
npm run migrate:status

# Rollback last migration
npm run migrate:rollback

# Create new migration
npm run migrate:create -- --name=add_new_field
```

## Production Deployment

### Pre-deployment Checklist

- [ ] All tests passing
- [ ] Environment variables configured
- [ ] Database backed up
- [ ] SSL certificates ready
- [ ] CDN configured
- [ ] Email service configured
- [ ] Payment gateway credentials verified
- [ ] Monitoring setup complete

### Deployment Steps

1. **Build for production**
```bash
npm run build
```

2. **Run migrations**
```bash
NODE_ENV=production npm run migrate
```

3. **Start the server**
```bash
NODE_ENV=production npm start
```

### Docker Deployment

```dockerfile
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000
CMD ["npm", "start"]
```

Build and run:
```bash
docker build -t medorbits:latest .
docker run -d -p 3000:3000 --env-file .env medorbits:latest
```

### Docker Compose

```bash
# Start all services
docker-compose up -d

# Stop all services
docker-compose down

# View logs
docker-compose logs -f app
```

## API Documentation

### Authentication Endpoints

**Register User**
```
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "firstName": "John",
  "lastName": "Doe",
  "phone": "9876543210"
}
```

**Login**
```
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!"
}

Response:
{
  "success": true,
  "data": {
    "accessToken": "jwt_token",
    "refreshToken": "refresh_token",
    "user": { ... }
  }
}
```

**Get Profile**
```
GET /api/auth/me
Authorization: Bearer {accessToken}
```

**Logout**
```
POST /api/auth/logout
Authorization: Bearer {accessToken}
```

### Payment Endpoints

**Create Order**
```
POST /api/payments/create-order
Authorization: Bearer {accessToken}
Content-Type: application/json

{
  "amount": 99900,
  "currency": "INR",
  "description": "Premium Subscription"
}
```

**Verify Payment**
```
POST /api/payments/verify
Authorization: Bearer {accessToken}
Content-Type: application/json

{
  "paymentId": "razorpay_payment_id",
  "signature": "signature_from_razorpay"
}
```

### Subscription Endpoints

**Get Plans**
```
GET /api/subscriptions/plans
```

**Get Current Subscription**
```
GET /api/subscriptions/my-subscription
Authorization: Bearer {accessToken}
```

**Create Subscription**
```
POST /api/subscriptions/create
Authorization: Bearer {accessToken}
Content-Type: application/json

{
  "planId": "premium_annual"
}
```

## Monitoring & Logging

### View Logs
```bash
# Real-time logs
tail -f logs/app.log

# Filter by level
grep "ERROR" logs/app.log

# Search by timestamp
grep "2024-01-15" logs/app.log
```

### Health Check
```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00Z",
  "database": {
    "connected": true,
    "responseTime": "2ms"
  }
}
```

## Security Best Practices

1. **Keep secrets secure**
   - Never commit `.env` file
   - Use environment variables for all secrets
   - Rotate keys regularly

2. **Database Security**
   - Enable authentication
   - Use strong passwords
   - Regular backups
   - Encrypt sensitive data

3. **API Security**
   - Validate all inputs
   - Use HTTPS in production
   - Implement rate limiting
   - Add CSRF protection

4. **User Security**
   - Enforce strong passwords (8+ chars, uppercase, number)
   - Use JWT with short expiry (24h access, 7d refresh)
   - Implement 2FA for sensitive operations
   - Log all authentication attempts

## Troubleshooting

### Common Issues

**Port Already in Use**
```bash
# Find process using port 3000
lsof -i :3000

# Kill the process
kill -9 <PID>
```

**Database Connection Error**
```bash
# Check MongoDB is running
mongo --version

# Try connecting directly
mongo mongodb://localhost:27017/medorbits
```

**JWT Token Expired**
- Use refresh token to get new access token
- POST /api/auth/refresh with refresh token

**Email Not Sending**
- Verify SMTP credentials in .env
- Check email service logs
- Ensure "Less secure apps" is enabled (Gmail)

## Performance Optimization

```bash
# Enable compression
npm install compression

# Cache static assets
# Configure CDN for /assets and /pages

# Database indexing
npm run migrate  # Creates necessary indexes

# Monitor performance
npm run monitor
```

## Support & Documentation

- **API Docs**: `http://localhost:3000/api/docs`
- **GitHub**: https://github.com/vivekchoubey444-del/medorbits-global
- **Issues**: Create GitHub issue for bugs
- **Discussions**: Use GitHub discussions for questions

## License

Proprietary - MedOrbits Platform
