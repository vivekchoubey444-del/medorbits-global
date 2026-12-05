// User Model

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    fullname: {
        type: String,
        required: true
    },
    phone: String,
    avatar: String,
    role: {
        type: String,
        enum: ['student', 'parent', 'educator', 'admin'],
        default: 'student'
    },
    emailVerified: {
        type: Boolean,
        default: false
    },
    emailToken: String,
    twoFactorEnabled: {
        type: Boolean,
        default: false
    },
    twoFactorSecret: String,
    resetToken: String,
    resetTokenExpiry: Date,
    lastLogin: Date,
    lastLogout: Date,
    status: {
        type: String,
        enum: ['active', 'suspended', 'deleted'],
        default: 'active'
    },
    metadata: {
        type: Map,
        default: {}
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Index for performance
userSchema.index({ email: 1 });
userSchema.index({ status: 1 });

module.exports = mongoose.model('User', userSchema);
