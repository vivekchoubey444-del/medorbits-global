// Notifications API Routes

const express = require('express');
const router = express.Router();
const notificationService = require('./services');
const auth = require('../../middleware/auth');

router.get('/', auth, async (req, res) => {
    try {
        const notifications = await notificationService.getNotifications(req.user.id);
        res.json({ notifications });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/mark-read/:id', auth, async (req, res) => {
    try {
        const notification = await notificationService.markAsRead(req.params.id, req.user.id);
        res.json(notification);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/mark-all-read', auth, async (req, res) => {
    try {
        await notificationService.markAllAsRead(req.user.id);
        res.json({ message: 'All notifications marked as read' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/preferences', auth, async (req, res) => {
    try {
        const prefs = await notificationService.updatePreferences(req.user.id, req.body);
        res.json(prefs);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
