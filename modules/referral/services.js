// Referral Service

const Referral = require('./models');
const crypto = require('crypto');

class ReferralService {
    async generateReferralCode(userId) {
        const code = 'REF' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const referral = await Referral.create({ userId, code, active: true });
        return code;
    }

    async getReferralInfo(userId) {
        return await Referral.findOne({ userId }).populate('referrals.userId');
    }

    async applyReferralCode(code, userId) {
        const referral = await Referral.findOne({ code, active: true });
        if (!referral) {
            throw new Error('Invalid referral code');
        }
        
        referral.referrals.push({ userId, appliedAt: new Date() });
        await referral.save();
        
        return { reward: 500, message: 'Reward credited successfully' };
    }

    async getReferralHistory(userId) {
        return await Referral.findOne({ userId });
    }
}

module.exports = new ReferralService();
