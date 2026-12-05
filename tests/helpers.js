// Test helpers and utilities

export function createMockUser(overrides = {}) {
    return {
        id: 'test-user-1',
        email: 'test@example.com',
        name: 'Test User',
        role: 'student',
        createdAt: new Date().toISOString(),
        ...overrides,
    };
}

export function createMockCollege(overrides = {}) {
    return {
        id: 'test-college-1',
        name: 'Test College',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        ...overrides,
    };
}

export function createMockApplication(overrides = {}) {
    return {
        id: 'test-app-1',
        userId: 'test-user-1',
        collegeId: 'test-college-1',
        status: 'submitted',
        createdAt: new Date().toISOString(),
        ...overrides,
    };
}
