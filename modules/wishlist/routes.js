// Wishlist API Routes

const express = require('express');
const router = express.Router();
const wishlistService = require('./services');
const auth = require('../../middleware/auth');

router.get('/', auth, async (req, res) => {
    try {
        const wishlist = await wishlistService.getWishlist(req.user.id);
        res.json(wishlist);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/add', auth, async (req, res) => {
    try {
        const { collegeId } = req.body;
        const wishlist = await wishlistService.addToWishlist(req.user.id, collegeId);
        res.json(wishlist);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/remove/:collegeId', auth, async (req, res) => {
    try {
        const wishlist = await wishlistService.removeFromWishlist(req.user.id, req.params.collegeId);
        res.json(wishlist);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
