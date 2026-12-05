// Referral API Routes

const express = require('express');
const router = express.Router();
const referralService = require('./services');
const auth = require('../../middleware/auth');

router.get('/info', auth, async (req, res) => {
    try {
        const info = await referralService.getReferralInfo(req.user.id);
        res.json(info);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/generate-code', auth, async (req, res) => {
    try {
        const code = await referralService.generateReferralCode(req.user.id);
        res.json({ code });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/apply', async (req, res) => {
    try {
        const { code, userId } = req.body;
        const reward = await referralService.applyReferralCode(code, userId);
        res.json(reward);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/history', auth, async (req, res) => {
    try {
        const history = await referralService.getReferralHistory(req.user.id);
        res.json(history);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
