// Subscription Service Layer

const Subscription = require('./models');
const SubscriptionPlan = require('./planModels');

class SubscriptionService {
    // Get available plans
    async getAvailablePlans() {
        try {
            const plans = await SubscriptionPlan.find({ active: true }).sort({ price: 1 });
            return plans;
        } catch (error) {
            throw new Error('Failed to fetch plans: ' + error.message);
        }
    }

    // Get user subscription
    async getUserSubscription(userId) {
        try {
            const subscription = await Subscription.findOne({ userId, active: true })
                .populate('planId');
            return subscription;
        } catch (error) {
            throw new Error('Failed to fetch subscription: ' + error.message);
        }
    }

    // Subscribe to plan
    async subscribeToPlan(userId, planId) {
        try {
            const plan = await SubscriptionPlan.findById(planId);
            if (!plan) {
                throw new Error('Plan not found');
            }

            // Cancel existing subscription if any
            await Subscription.updateOne(
                { userId, active: true },
                { active: false, cancelledAt: new Date() }
            );

            // Create new subscription
            const subscription = await Subscription.create({
                userId,
                planId,
                status: 'active',
                active: true,
                startDate: new Date(),
                renewalDate: this.calculateRenewalDate(plan.billingCycle)
            });

            return {
                paymentUrl: `https://payment.medorbits.com/checkout/${subscription._id}`,
                subscription
            };
        } catch (error) {
            throw new Error('Failed to subscribe: ' + error.message);
        }
    }

    // Cancel subscription
    async cancelSubscription(userId) {
        try {
            const subscription = await Subscription.findOne({ userId, active: true });
            if (!subscription) {
                throw new Error('No active subscription found');
            }

            subscription.active = false;
            subscription.status = 'cancelled';
            subscription.cancelledAt = new Date();
            await subscription.save();

            return { message: 'Subscription cancelled successfully' };
        } catch (error) {
            throw new Error('Failed to cancel subscription: ' + error.message);
        }
    }

    // Upgrade plan
    async upgradePlan(userId, newPlanId) {
        try {
            const currentSubscription = await Subscription.findOne({ userId, active: true });
            if (!currentSubscription) {
                throw new Error('No active subscription found');
            }

            const newPlan = await SubscriptionPlan.findById(newPlanId);
            if (!newPlan) {
                throw new Error('New plan not found');
            }

            currentSubscription.planId = newPlanId;
            currentSubscription.upgradedAt = new Date();
            await currentSubscription.save();

            return { subscription: currentSubscription };
        } catch (error) {
            throw new Error('Failed to upgrade plan: ' + error.message);
        }
    }

    // Get subscription history
    async getSubscriptionHistory(userId) {
        try {
            const history = await Subscription.find({ userId })
                .populate('planId')
                .sort({ createdAt: -1 });
            return history;
        } catch (error) {
            throw new Error('Failed to fetch subscription history: ' + error.message);
        }
    }

    // Calculate renewal date
    calculateRenewalDate(billingCycle) {
        const date = new Date();
        if (billingCycle === 'monthly') {
            date.setMonth(date.getMonth() + 1);
        } else if (billingCycle === 'quarterly') {
            date.setMonth(date.getMonth() + 3);
        } else if (billingCycle === 'yearly') {
            date.setFullYear(date.getFullYear() + 1);
        }
        return date;
    }

    // Auto-renew subscriptions
    async autoRenewSubscriptions() {
        try {
            const subscriptions = await Subscription.find({
                active: true,
                renewalDate: { $lte: new Date() }
            }).populate('planId');

            for (const subscription of subscriptions) {
                subscription.renewalDate = this.calculateRenewalDate(subscription.planId.billingCycle);
                await subscription.save();
            }
            return { renewed: subscriptions.length };
        } catch (error) {
            throw new Error('Auto-renewal failed: ' + error.message);
        }
    }
}

module.exports = new SubscriptionService();
