// Rate Limiter Module

class RateLimiter {
    constructor() {
        this.requests = new Map();
        this.maxRequests = 100;
        this.windowMs = 15 * 60 * 1000; // 15 minutes
    }

    // Middleware for rate limiting
    middleware() {
        return (req, res, next) => {
            const key = req.ip;
            const now = Date.now();

            if (!this.requests.has(key)) {
                this.requests.set(key, []);
            }

            const userRequests = this.requests.get(key);
            const recentRequests = userRequests.filter(
                time => now - time < this.windowMs
            );

            if (recentRequests.length >= this.maxRequests) {
                return res.status(429).json({ 
                    error: 'Too many requests, please try again later' 
                });
            }

            recentRequests.push(now);
            this.requests.set(key, recentRequests);

            res.set('X-RateLimit-Limit', this.maxRequests);
            res.set('X-RateLimit-Remaining', this.maxRequests - recentRequests.length);
            
            next();
        };
    }

    // Custom limit for endpoint
    limit(maxRequests, windowMs) {
        return (req, res, next) => {
            const key = `${req.ip}:${req.path}`;
            const now = Date.now();

            if (!this.requests.has(key)) {
                this.requests.set(key, []);
            }

            const requests = this.requests.get(key);
            const recent = requests.filter(time => now - time < windowMs);

            if (recent.length >= maxRequests) {
                return res.status(429).json({ error: 'Rate limit exceeded' });
            }

            recent.push(now);
            this.requests.set(key, recent);
            next();
        };
    }

    // Cleanup old requests periodically
    cleanup() {
        setInterval(() => {
            const now = Date.now();
            for (let [key, times] of this.requests.entries()) {
                const recent = times.filter(time => now - time < this.windowMs);
                if (recent.length === 0) {
                    this.requests.delete(key);
                } else {
                    this.requests.set(key, recent);
                }
            }
        }, this.windowMs);
    }
}

module.exports = new RateLimiter();
