// Subscription API Routes

const express = require('express');
const router = express.Router();
const subscriptionService = require('./services');
const auth = require('../../middleware/auth');

// Get available plans
router.get('/plans', async (req, res) => {
    try {
        const plans = await subscriptionService.getAvailablePlans();
        res.json({ subscriptions: plans });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get user subscription
router.get('/', auth, async (req, res) => {
    try {
        const subscription = await subscriptionService.getUserSubscription(req.user.id);
        res.json(subscription);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Subscribe to plan
router.post('/subscribe', auth, async (req, res) => {
    try {
        const { planId } = req.body;
        const subscription = await subscriptionService.subscribeToPlan(req.user.id, planId);
        res.json(subscription);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Cancel subscription
router.post('/cancel', auth, async (req, res) => {
    try {
        const result = await subscriptionService.cancelSubscription(req.user.id);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Upgrade plan
router.post('/upgrade', auth, async (req, res) => {
    try {
        const { planId } = req.body;
        const subscription = await subscriptionService.upgradePlan(req.user.id, planId);
        res.json(subscription);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get subscription history
router.get('/history', auth, async (req, res) => {
    try {
        const history = await subscriptionService.getSubscriptionHistory(req.user.id);
        res.json(history);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
