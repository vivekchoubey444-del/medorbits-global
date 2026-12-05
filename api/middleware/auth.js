// Authentication middleware

export function requireAuth(req, res, next) {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({
            error: 'Authentication required',
        });
    }
    
    try {
        // Verify token here
        // const decoded = verifyToken(token);
        // req.user = decoded;
        next();
    } catch (error) {
        res.status(401).json({
            error: 'Invalid token',
        });
    }
}

export function optionalAuth(req, res, next) {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (token) {
        try {
            // const decoded = verifyToken(token);
            // req.user = decoded;
        } catch (error) {
            console.warn('Invalid token:', error.message);
        }
    }
    
    next();
}
