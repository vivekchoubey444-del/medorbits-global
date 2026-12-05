// Formatting utilities

export function formatDate(date, format = 'YYYY-MM-DD') {
    if (!date) return '';
    const d = new Date(date);
    return d.toISOString().split('T')[0];
}

export function formatCurrency(amount, currency = 'INR') {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency,
    }).format(amount);
}

export function formatPhone(phone) {
    return phone?.replace(/\D/g, '')?.slice(-10) || '';
}
