// Security Validators

const validator = require('validator');

class SecurityValidator {
    // Validate input against SQL injection
    validateSQLSafety(input) {
        const sqlKeywords = ['DROP', 'DELETE', 'INSERT', 'UPDATE', 'SELECT', 'EXEC', 'SCRIPT'];
        const upperInput = input.toUpperCase();
        
        for (let keyword of sqlKeywords) {
            if (upperInput.includes(keyword)) {
                return false;
            }
        }
        return true;
    }

    // Validate XSS safety
    validateXSSSafety(input) {
        const xssPatterns = [/<script/i, /javascript:/i, /on\w+\s*=/i];
        return !xssPatterns.some(pattern => pattern.test(input));
    }

    // Sanitize input
    sanitizeInput(input) {
        if (typeof input !== 'string') return input;
        
        return input
            .replace(/[<>]/g, '')
            .trim()
            .substring(0, 1000);
    }

    // Validate email
    validateEmail(email) {
        return validator.isEmail(email);
    }

    // Validate URL
    validateURL(url) {
        try {
            new URL(url);
            return true;
        } catch {
            return false;
        }
    }

    // Validate credit card
    validateCreditCard(cc) {
        return validator.isCreditCard(cc);
    }

    // Validate file upload
    validateFileUpload(file, allowedMimes = ['image/jpeg', 'image/png', 'application/pdf']) {
        if (!file) return false;
        if (file.size > 10 * 1024 * 1024) return false; // 10MB max
        return allowedMimes.includes(file.mimetype);
    }

    // Validate phone
    validatePhone(phone) {
        return validator.isMobilePhone(phone);
    }
}

module.exports = new SecurityValidator();
