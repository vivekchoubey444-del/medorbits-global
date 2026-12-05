// Wishlist Service

const Wishlist = require('./models');

class WishlistService {
    async getWishlist(userId) {
        return await Wishlist.findOne({ userId }).populate('colleges');
    }

    async addToWishlist(userId, collegeId) {
        let wishlist = await Wishlist.findOne({ userId });
        if (!wishlist) {
            wishlist = new Wishlist({ userId, colleges: [] });
        }
        
        if (!wishlist.colleges.includes(collegeId)) {
            wishlist.colleges.push(collegeId);
        }
        
        return await wishlist.save();
    }

    async removeFromWishlist(userId, collegeId) {
        const wishlist = await Wishlist.findOne({ userId });
        wishlist.colleges = wishlist.colleges.filter(c => c.toString() !== collegeId);
        return await wishlist.save();
    }
}

module.exports = new WishlistService();
