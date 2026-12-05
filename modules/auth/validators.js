// Authentication Validators

function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

function validatePassword(password) {
    // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    return passwordRegex.test(password);
}

function validatePhone(phone) {
    const phoneRegex = /^[+]?[(]?[0-9]{3}[)]?[-\s.]?[0-9]{3}[-\s.]?[0-9]{4,6}$/;
    return phoneRegex.test(phone);
}

const validateRegister = (req, res, next) => {
    const { email, password, fullname, phone, role } = req.body;

    if (!email || !validateEmail(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
    }

    if (!password || !validatePassword(password)) {
        return res.status(400).json({ 
            error: 'Password must be at least 8 characters with uppercase, lowercase, and numbers' 
        });
    }

    if (!fullname || fullname.trim().length < 2) {
        return res.status(400).json({ error: 'Full name must be at least 2 characters' });
    }

    if (!phone || !validatePhone(phone)) {
        return res.status(400).json({ error: 'Invalid phone number' });
    }

    if (!role || !['student', 'parent', 'educator'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
    }

    next();
};

const validateLogin = (req, res, next) => {
    const { email, password } = req.body;

    if (!email || !validateEmail(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
    }

    if (!password) {
        return res.status(400).json({ error: 'Password is required' });
    }

    next();
};

module.exports = {
    validateRegister,
    validateLogin,
    validateEmail,
    validatePassword,
    validatePhone
};
