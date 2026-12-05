/**
 * Enquiry Handler Routes
 * Handle enquiry form submissions
 */

const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Personal details live under storage/, which is never served statically.
const enquiryDir = process.env.MEDORBITS_ENQUIRY_DIR || path.join(__dirname, '..', 'storage', 'enquiries');
const enquiryStore = path.join(enquiryDir, 'enquiries.jsonl');

/**
 * POST /api/enquiry
 * Submit an enquiry form
 */
router.post('/enquiry', async (req, res) => {
  try {
    const { name, email, phone, course, interest, message } = req.body;

    // Validate required fields
    if (!name || !email || !phone || !course) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Missing required fields: name, email, phone, course'
        }
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid email format'
        }
      });
    }

    // Validate phone format
    const phoneRegex = /^[0-9]{10,}$/;
    if (!phoneRegex.test(phone.replace(/\D/g, ''))) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid phone number'
        }
      });
    }

    const entry = {
      id: `ENQ-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: String(name).trim().slice(0, 100),
      email: String(email).trim().slice(0, 254),
      phone: String(phone).trim().slice(0, 30),
      course: String(course || interest || '').trim().slice(0, 100),
      interest: String(interest || '').trim().slice(0, 100),
      message: String(message || '').trim().slice(0, 2000),
      submittedAt: new Date().toISOString()
    };

    // One JSON object per line: appends never rewrite earlier enquiries.
    fs.mkdirSync(enquiryDir, { recursive: true, mode: 0o700 });
    fs.appendFileSync(enquiryStore, JSON.stringify(entry) + '\n', { mode: 0o600 });

    return res.status(201).json({
      success: true,
      data: {
        message: 'Enquiry submitted successfully',
        enquiryId: entry.id,
        timestamp: entry.submittedAt
      }
    });
  } catch (error) {
    console.error('Enquiry submission error:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Error processing enquiry. Please try again later.'
      }
    });
  }
});

/**
 * GET /api/enquiries
 * List all enquiries (admin only)
 */
router.get('/enquiries', async (req, res) => {
  try {
    // Mock data for demonstration
    const enquiries = [
      {
        _id: 'ENQ-001',
        name: 'John Doe',
        email: 'john@example.com',
        phone: '1234567890',
        course: 'Medical Basics',
        status: 'pending',
        submittedAt: new Date(),
        message: 'I want to learn about anatomy'
      },
      {
        _id: 'ENQ-002',
        name: 'Jane Smith',
        email: 'jane@example.com',
        phone: '0987654321',
        course: 'Pharmacology',
        status: 'responded',
        submittedAt: new Date(),
        message: 'Interested in drug interactions course'
      }
    ];

    return res.json({
      success: true,
      data: enquiries,
      pagination: {
        total: enquiries.length,
        page: 1,
        limit: 10,
        pages: 1
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Error fetching enquiries'
      }
    });
  }
});

/**
 * GET /api/enquiry-stats
 * Get enquiry statistics
 */
router.get('/enquiry-stats', async (req, res) => {
  try {
    return res.json({
      success: true,
      data: {
        totalEnquiries: 42,
        todayEnquiries: 5,
        byStatus: [
          { _id: 'pending', count: 20 },
          { _id: 'responded', count: 15 },
          { _id: 'converted', count: 7 }
        ],
        byCourse: [
          { _id: 'Medical Basics', count: 15 },
          { _id: 'Pharmacology', count: 12 },
          { _id: 'Surgery', count: 10 },
          { _id: 'Pathology', count: 5 }
        ],
        timestamp: new Date()
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Error fetching statistics'
      }
    });
  }
});

module.exports = router;
