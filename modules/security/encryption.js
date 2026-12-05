// Encryption Module

const crypto = require('crypto');

class Encryption {
    constructor() {
        this.algorithm = 'aes-256-gcm';
        this.keyDerivationIterations = 100000;
    }

    // Derive key from password
    deriveKey(password, salt) {
        return crypto.pbkdf2Sync(
            password,
            salt,
            this.keyDerivationIterations,
            32,
            'sha256'
        );
    }

    // Encrypt data
    encrypt(data, password) {
        const salt = crypto.randomBytes(16);
        const iv = crypto.randomBytes(12);
        const key = this.deriveKey(password, salt);

        const cipher = crypto.createCipheriv(this.algorithm, key, iv);
        let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
        encrypted += cipher.final('hex');
        const authTag = cipher.getAuthTag();

        return {
            salt: salt.toString('hex'),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex'),
            encrypted
        };
    }

    // Decrypt data
    decrypt(encryptedData, password) {
        const salt = Buffer.from(encryptedData.salt, 'hex');
        const iv = Buffer.from(encryptedData.iv, 'hex');
        const authTag = Buffer.from(encryptedData.authTag, 'hex');
        const key = this.deriveKey(password, salt);

        const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
        decipher.setAuthTag(authTag);

        let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        return JSON.parse(decrypted);
    }

    // Hash data
    hash(data) {
        return crypto.createHash('sha256').update(data).digest('hex');
    }

    // Generate random token
    generateToken(length = 32) {
        return crypto.randomBytes(length).toString('hex');
    }

    // Verify HMAC
    verifyHMAC(data, signature, secret) {
        const hmac = crypto.createHmac('sha256', secret);
        hmac.update(data);
        const expectedSignature = hmac.digest('hex');
        return crypto.timingSafeEqual(
            Buffer.from(signature),
            Buffer.from(expectedSignature)
        );
    }

    // Create HMAC
    createHMAC(data, secret) {
        const hmac = crypto.createHmac('sha256', secret);
        hmac.update(data);
        return hmac.digest('hex');
    }
}

module.exports = new Encryption();
