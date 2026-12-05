// Cart API Routes

const express = require('express');
const router = express.Router();
const cartService = require('./services');
const auth = require('../../middleware/auth');

router.get('/', auth, async (req, res) => {
    try {
        const cart = await cartService.getCart(req.user.id);
        res.json(cart);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/add', auth, async (req, res) => {
    try {
        const { collegeId, quantity } = req.body;
        const cart = await cartService.addToCart(req.user.id, collegeId, quantity);
        res.json(cart);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/remove/:itemId', auth, async (req, res) => {
    try {
        const cart = await cartService.removeFromCart(req.user.id, req.params.itemId);
        res.json(cart);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/checkout', auth, async (req, res) => {
    try {
        const order = await cartService.checkout(req.user.id);
        res.json(order);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
