// Validation utilities

export function validateEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
}

export function validatePhone(phone) {
    const regex = /^\d{10}$/;
    return regex.test(phone?.replace(/\D/g, ''));
}

export function validateURL(url) {
    try {
        new URL(url);
        return true;
    } catch {
        return false;
    }
}
