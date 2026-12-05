// Payment Service Layer

const crypto = require('crypto');
const Payment = require('./models');

class PaymentService {
    // Initiate payment with Razorpay
    async initiatePayment(userId, amount, description) {
        const Razorpay = require('razorpay');
        const razorpay = new Razorpay({
            key_id: process.env.RAZORPAY_KEY_ID,
            key_secret: process.env.RAZORPAY_KEY_SECRET
        });

        try {
            const order = await razorpay.orders.create({
                amount: amount * 100, // Convert to paise
                currency: 'INR',
                receipt: `order_${userId}_${Date.now()}`,
                description: description
            });

            // Save order in database
            await Payment.create({
                userId,
                orderId: order.id,
                amount,
                description,
                status: 'pending',
                currency: 'INR'
            });

            return {
                orderId: order.id,
                amount,
                key: process.env.RAZORPAY_KEY_ID,
                prefill: {
                    name: '', // Will be filled from frontend
                    email: '', // Will be filled from frontend
                    contact: ''
                }
            };
        } catch (error) {
            throw new Error('Failed to initiate payment: ' + error.message);
        }
    }

    // Verify payment signature
    async verifyPayment(orderId, paymentId, signature, userId) {
        try {
            const shasum = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET);
            shasum.update(`${orderId}|${paymentId}`);
            const digest = shasum.digest('hex');

            if (digest !== signature) {
                throw new Error('Invalid payment signature');
            }

            // Update payment status
            const payment = await Payment.findOne({ orderId });
            if (payment) {
                payment.paymentId = paymentId;
                payment.signature = signature;
                payment.status = 'completed';
                payment.completedAt = new Date();
                await payment.save();
            }

            return true;
        } catch (error) {
            throw new Error('Payment verification failed: ' + error.message);
        }
    }

    // Get transaction history
    async getTransactionHistory(userId) {
        try {
            const transactions = await Payment.find({ userId })
                .sort({ createdAt: -1 })
                .limit(50);
            return transactions;
        } catch (error) {
            throw new Error('Failed to fetch transaction history: ' + error.message);
        }
    }

    // Get invoice
    async getInvoice(paymentId, userId) {
        try {
            const payment = await Payment.findOne({ _id: paymentId, userId });
            if (!payment) {
                throw new Error('Payment not found');
            }
            return payment;
        } catch (error) {
            throw new Error('Failed to fetch invoice: ' + error.message);
        }
    }

    // Generate invoice PDF
    async generateInvoicePDF(paymentId, userId) {
        const PDFDocument = require('pdfkit');
        const payment = await this.getInvoice(paymentId, userId);

        const doc = new PDFDocument();
        
        doc.fontSize(20).text('INVOICE', { align: 'center' });
        doc.fontSize(12).text(`Invoice #: ${payment._id}`);
        doc.text(`Date: ${payment.createdAt.toLocaleDateString()}`);
        doc.text(`Amount: ₹${payment.amount}`);
        doc.text(`Status: ${payment.status}`);
        
        return doc;
    }

    // Initiate refund
    async initiateRefund(transactionId, userId) {
        try {
            const payment = await Payment.findOne({ _id: transactionId, userId });
            if (!payment) {
                throw new Error('Payment not found');
            }

            const Razorpay = require('razorpay');
            const razorpay = new Razorpay({
                key_id: process.env.RAZORPAY_KEY_ID,
                key_secret: process.env.RAZORPAY_KEY_SECRET
            });

            const refund = await razorpay.payments.refund(payment.paymentId, {
                amount: payment.amount * 100
            });

            payment.status = 'refunded';
            payment.refundId = refund.id;
            await payment.save();

            return refund;
        } catch (error) {
            throw new Error('Failed to process refund: ' + error.message);
        }
    }
}

module.exports = new PaymentService();
