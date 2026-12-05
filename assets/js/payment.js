// Payment and subscription functionality

document.addEventListener('DOMContentLoaded', () => {
    initPaymentTabs();
    loadSubscriptions();
    loadPaymentHistory();
});

// Tab switching
function switchTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active class from all buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab and mark button active
    const tab = document.getElementById(tabName);
    if (tab) {
        tab.classList.add('active');
    }
    
    const btn = event.target;
    if (btn) {
        btn.classList.add('active');
    }
}

// Initialize payment tabs
function initPaymentTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach((tab, index) => {
        if (index === 0) {
            tab.classList.add('active');
            const tabId = tab.getAttribute('data-tab');
            const tabContent = document.getElementById(tabId);
            if (tabContent) {
                tabContent.classList.add('active');
            }
        }
    });
}

// Load subscriptions
async function loadSubscriptions() {
    try {
        const data = await apiCall('/subscriptions');
        displaySubscriptions(data.subscriptions || []);
    } catch (error) {
        console.error('Failed to load subscriptions:', error);
    }
}

// Display available subscription plans
function displaySubscriptions(subscriptions) {
    const container = document.getElementById('subscriptionsGrid');
    if (!container) return;
    
    container.innerHTML = subscriptions.map(plan => `
        <div class="plan-card ${plan.featured ? 'featured' : ''}">
            <div class="plan-name">${plan.name}</div>
            <div class="plan-price">
                ${formatCurrency(plan.price)}
                <span>/month</span>
            </div>
            <ul class="plan-features">
                ${plan.features.map(f => `<li>✓ ${f}</li>`).join('')}
            </ul>
            <button class="btn" onclick="subscribePlan('${plan.id}')">
                ${plan.current ? 'Current Plan' : 'Subscribe'}
            </button>
        </div>
    `).join('');
}

// Subscribe to a plan
async function subscribePlan(planId) {
    try {
        const result = await apiCall('/subscriptions/subscribe', 'POST', { planId });
        window.location.href = result.paymentUrl;
    } catch (error) {
        console.error('Subscription error:', error);
        showNotification('Error', 'Failed to process subscription', 'error');
    }
}

// Load payment history
async function loadPaymentHistory() {
    try {
        const data = await apiCall('/payments/history');
        displayPaymentHistory(data.transactions || []);
    } catch (error) {
        console.error('Failed to load payment history:', error);
    }
}

// Display payment history
function displayPaymentHistory(transactions) {
    const container = document.getElementById('paymentHistory');
    if (!container) return;
    
    container.innerHTML = transactions.map(txn => `
        <div class="transaction ${txn.status.toLowerCase()}">
            <div>
                <h4>${txn.description}</h4>
                <small>${formatDate(txn.date)}</small>
            </div>
            <div>
                <div>${formatCurrency(txn.amount)}</div>
                <span class="status">${txn.status}</span>
            </div>
        </div>
    `).join('');
}

// Initiate payment
async function initiatePayment(amount, description) {
    try {
        const response = await apiCall('/payments/initiate', 'POST', {
            amount,
            description
        });
        
        // Load Razorpay script
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => {
            const options = {
                key: response.key,
                amount: response.amount,
                currency: 'INR',
                order_id: response.orderId,
                handler: (response) => handlePaymentSuccess(response),
                prefill: response.prefill
            };
            new Razorpay(options).open();
        };
        document.body.appendChild(script);
    } catch (error) {
        console.error('Payment initiation error:', error);
        showNotification('Error', 'Failed to initiate payment', 'error');
    }
}

// Handle payment success
async function handlePaymentSuccess(response) {
    try {
        await apiCall('/payments/verify', 'POST', response);
        showNotification('Success', 'Payment completed successfully', 'success');
        loadPaymentHistory();
    } catch (error) {
        console.error('Payment verification error:', error);
        showNotification('Error', 'Payment verification failed', 'error');
    }
}
