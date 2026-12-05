// Authentication Service

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('./models');
const crypto = require('crypto');

class AuthService {
    // Register new user
    async register(email, password, fullname, phone, role) {
        // Check if user exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            throw new Error('Email already registered');
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Generate email verification token
        const emailToken = crypto.randomBytes(32).toString('hex');

        // Create user
        const user = await User.create({
            email,
            password: hashedPassword,
            fullname,
            phone,
            role,
            emailToken,
            emailVerified: false
        });

        // Generate tokens
        const tokens = this.generateTokens(user);

        return {
            user: {
                id: user._id,
                email: user.email,
                fullname: user.fullname,
                role: user.role
            },
            ...tokens
        };
    }

    // Login user
    async login(email, password) {
        // Find user
        const user = await User.findOne({ email });
        if (!user) {
            throw new Error('Invalid credentials');
        }

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            throw new Error('Invalid credentials');
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        // Generate tokens
        const tokens = this.generateTokens(user);

        return {
            user: {
                id: user._id,
                email: user.email,
                fullname: user.fullname,
                role: user.role,
                emailVerified: user.emailVerified
            },
            ...tokens
        };
    }

    // Generate JWT tokens
    generateTokens(user) {
        const accessToken = jwt.sign(
            { id: user._id, email: user.email, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        const refreshToken = jwt.sign(
            { id: user._id },
            process.env.JWT_REFRESH_SECRET,
            { expiresIn: '7d' }
        );

        return { accessToken, refreshToken };
    }

    // Refresh token
    async refreshToken(refreshToken) {
        try {
            const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
            const user = await User.findById(decoded.id);
            if (!user) {
                throw new Error('User not found');
            }
            return this.generateTokens(user);
        } catch (error) {
            throw new Error('Invalid refresh token');
        }
    }

    // Logout
    async logout(userId) {
        const user = await User.findByIdAndUpdate(userId, {
            lastLogout: new Date()
        });
        return user;
    }

    // Request password reset
    async requestPasswordReset(email) {
        const user = await User.findOne({ email });
        if (!user) {
            throw new Error('User not found');
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenHash = crypto
            .createHash('sha256')
            .update(resetToken)
            .digest('hex');

        user.resetToken = resetTokenHash;
        user.resetTokenExpiry = Date.now() + 3600000; // 1 hour
        await user.save();

        // TODO: Send email with reset link
        return { resetToken };
    }

    // Reset password
    async resetPassword(token, password) {
        const resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');

        const user = await User.findOne({
            resetToken: resetTokenHash,
            resetTokenExpiry: { $gt: Date.now() }
        });

        if (!user) {
            throw new Error('Invalid or expired reset token');
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        user.password = hashedPassword;
        user.resetToken = undefined;
        user.resetTokenExpiry = undefined;
        await user.save();

        return user;
    }

    // Verify email
    async verifyEmail(token) {
        const user = await User.findOne({ emailToken: token });
        if (!user) {
            throw new Error('Invalid verification token');
        }

        user.emailVerified = true;
        user.emailToken = undefined;
        await user.save();

        return user;
    }

    // Get current user
    async getCurrentUser(userId) {
        const user = await User.findById(userId).select('-password');
        return user;
    }
}

module.exports = new AuthService();
