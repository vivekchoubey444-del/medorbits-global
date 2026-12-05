// Notifications Service

const Notification = require('./models');

class NotificationService {
    async getNotifications(userId, limit = 50) {
        return await Notification.find({ userId })
            .sort({ createdAt: -1 })
            .limit(limit);
    }

    async markAsRead(notificationId, userId) {
        return await Notification.findOneAndUpdate(
            { _id: notificationId, userId },
            { read: true }
        );
    }

    async markAllAsRead(userId) {
        return await Notification.updateMany({ userId }, { read: true });
    }

    async sendNotification(userId, title, message, type = 'info') {
        return await Notification.create({
            userId,
            title,
            message,
            type,
            read: false
        });
    }

    async updatePreferences(userId, preferences) {
        // Store notification preferences for the user
        return preferences;
    }
}

module.exports = new NotificationService();
