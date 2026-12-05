// Payment API Routes

const express = require('express');
const router = express.Router();
const paymentService = require('./services');
const auth = require('../../middleware/auth');

// Get payment history
router.get('/history', auth, async (req, res) => {
    try {
        const transactions = await paymentService.getTransactionHistory(req.user.id);
        res.json({ transactions });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Initiate payment
router.post('/initiate', auth, async (req, res) => {
    try {
        const { amount, description } = req.body;
        const paymentData = await paymentService.initiatePayment(
            req.user.id,
            amount,
            description
        );
        res.json(paymentData);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Verify payment
router.post('/verify', auth, async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
        const verified = await paymentService.verifyPayment(
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            req.user.id
        );
        res.json({ success: verified });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get invoice
router.get('/invoice/:id', auth, async (req, res) => {
    try {
        const invoice = await paymentService.getInvoice(req.params.id, req.user.id);
        res.json(invoice);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Download invoice
router.get('/invoice/:id/download', auth, async (req, res) => {
    try {
        const pdf = await paymentService.generateInvoicePDF(req.params.id, req.user.id);
        res.setHeader('Content-Type', 'application/pdf');
        res.send(pdf);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Refund payment
router.post('/refund', auth, async (req, res) => {
    try {
        const { transactionId } = req.body;
        const refund = await paymentService.initiateRefund(transactionId, req.user.id);
        res.json(refund);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
