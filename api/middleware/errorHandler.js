// Global error handler middleware

export function errorHandler(err, req, res, next) {
    console.error('Error:', {
        message: err.message,
        stack: err.stack,
        url: req.originalUrl,
        method: req.method,
    });

    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal server error';

    res.status(statusCode).json({
        error: {
            message,
            statusCode,
            timestamp: new Date().toISOString(),
            path: req.originalUrl,
        },
    });
}

export function notFoundHandler(req, res) {
    res.status(404).json({
        error: {
            message: 'Route not found',
            statusCode: 404,
            path: req.originalUrl,
        },
    });
}
