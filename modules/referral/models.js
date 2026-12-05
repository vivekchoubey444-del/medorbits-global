// Referral Model

const mongoose = require('mongoose');

const referralSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true
    },
    code: {
        type: String,
        unique: true,
        required: true
    },
    active: { type: Boolean, default: true },
    referrals: [{
        userId: mongoose.Schema.Types.ObjectId,
        appliedAt: { type: Date, default: Date.now }
    }],
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Referral', referralSchema);
