// Application constants

export const API_BASE_URL = process.env.REACT_APP_API_URL || '/api';
export const API_TIMEOUT = 30000;

export const HTTP_STATUS = {
    OK: 200,
    CREATED: 201,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    SERVER_ERROR: 500,
};

export const USER_ROLES = ['student', 'counselor', 'admin', 'guest'];
export const APPLICATION_STATUS = ['draft', 'submitted', 'accepted', 'rejected', 'waitlisted'];
export const COLLEGE_TYPES = ['government', 'private', 'deemed', 'engineering', 'medical'];
