// Cart Service

const Cart = require('./models');

class CartService {
    async getCart(userId) {
        return await Cart.findOne({ userId }).populate('items.collegeId');
    }

    async addToCart(userId, collegeId, quantity) {
        let cart = await Cart.findOne({ userId });
        if (!cart) {
            cart = new Cart({ userId, items: [] });
        }
        
        const existingItem = cart.items.find(i => i.collegeId.toString() === collegeId);
        if (existingItem) {
            existingItem.quantity += quantity;
        } else {
            cart.items.push({ collegeId, quantity });
        }
        
        return await cart.save();
    }

    async removeFromCart(userId, itemId) {
        const cart = await Cart.findOne({ userId });
        cart.items = cart.items.filter(i => i._id.toString() !== itemId);
        return await cart.save();
    }

    async checkout(userId) {
        const cart = await Cart.findOne({ userId }).populate('items.collegeId');
        if (!cart || cart.items.length === 0) {
            throw new Error('Cart is empty');
        }
        
        // Create order logic
        return { orderId: 'order_' + Date.now(), total: 0 };
    }
}

module.exports = new CartService();
