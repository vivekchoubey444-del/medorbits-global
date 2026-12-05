/**
 * Integration Tests
 * Test all major API endpoints
 */

const request = require('supertest');
const app = require('../../server');
const { User } = require('../../modules/auth/models');
const logger = require('../../config/logger');

describe('MedOrbits API Integration Tests', () => {
  let authToken;
  let testUser;
  let testPaymentId;

  before(async () => {
    logger.info('Starting integration tests');
  });

  describe('Authentication', () => {
    it('should register a new user', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'test@example.com',
          password: 'TestPassword123!',
          firstName: 'Test',
          lastName: 'User',
          phone: '9876543210',
        });

      expect(res.status).to.be.oneOf([201, 200]);
      expect(res.body).to.have.property('data');
    });

    it('should login user', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: 'TestPassword123!',
        });

      expect(res.status).to.be.oneOf([200, 201]);
      expect(res.body.data).to.have.property('accessToken');
      
      authToken = res.body.data.accessToken;
    });

    it('should get user profile', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).to.equal(200);
      expect(res.body.data).to.have.property('email');
    });
  });

  describe('Payments', () => {
    it('should create payment order', async () => {
      const res = await request(app)
        .post('/api/payments/create-order')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          amount: 99900,
          currency: 'INR',
          description: 'Premium Subscription',
        });

      expect(res.status).to.be.oneOf([200, 201]);
      if (res.body.data) {
        testPaymentId = res.body.data.id;
      }
    });

    it('should verify payment', async () => {
      if (!testPaymentId) this.skip();

      const res = await request(app)
        .post('/api/payments/verify')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          paymentId: testPaymentId,
          signature: 'test_signature',
        });

      expect(res.status).to.be.oneOf([200, 400]);
    });
  });

  describe('Subscriptions', () => {
    it('should get available plans', async () => {
      const res = await request(app)
        .get('/api/subscriptions/plans');

      expect(res.status).to.equal(200);
      expect(res.body).to.have.property('data');
    });

    it('should get user subscription', async () => {
      const res = await request(app)
        .get('/api/subscriptions/my-subscription')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).to.equal(200);
    });
  });

  describe('Cart', () => {
    it('should add item to cart', async () => {
      const res = await request(app)
        .post('/api/cart/add')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          itemId: '123',
          quantity: 1,
        });

      expect(res.status).to.be.oneOf([200, 201]);
    });

    it('should get cart', async () => {
      const res = await request(app)
        .get('/api/cart')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).to.equal(200);
    });
  });

  describe('Health Checks', () => {
    it('should return health status', async () => {
      const res = await request(app)
        .get('/health');

      expect(res.status).to.equal(200);
      expect(res.body).to.have.property('status', 'ok');
    });
  });

  after(async () => {
    logger.info('Integration tests completed');
  });
});
