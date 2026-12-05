// Request validation middleware

export function validateRequest(schema) {
    return (req, res, next) => {
        try {
            const { body, params, query } = req;
            
            // Validate data against schema
            const data = { ...body, ...params, ...query };
            
            // Add validation logic here
            // For now, just pass through
            next();
        } catch (error) {
            res.status(400).json({
                error: 'Validation failed',
                details: error.message,
            });
        }
    };
}

export function validateBody(schema) {
    return (req, res, next) => {
        try {
            // Validate req.body against schema
            next();
        } catch (error) {
            res.status(400).json({
                error: 'Invalid request body',
                details: error.message,
            });
        }
    };
}
