// Mock data and API responses

export const mockResponses = {
    success: {
        status: 200,
        data: { message: 'Success' },
    },
    notFound: {
        status: 404,
        data: { error: 'Not found' },
    },
    unauthorized: {
        status: 401,
        data: { error: 'Unauthorized' },
    },
    serverError: {
        status: 500,
        data: { error: 'Internal server error' },
    },
};
