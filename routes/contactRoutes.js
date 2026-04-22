const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');
const Contact = require('../models/Contact');

// Rate Limiter for Contact Form (Prevent Spam)
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window
  max: 5, // limit each IP to 5 submissions per hour
  message: {
    success: false,
    message: 'Too many inquiries from this IP, please try again after an hour.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Configure NodeMailer Transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: process.env.EMAIL_SECURE === 'true',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Verify transporter connection
transporter.verify((error, success) => {
  if (error) {
    console.error('SMTP Connection Error:', error);
  } else {
    console.log('SMTP Server is ready to send notifications');
  }
});

/**
 * @route   POST /api/contact
 * @desc    Submit a new contact inquiry
 * @access  Public
 */
router.post('/', contactLimiter, async (req, res) => {
  try {
    const { name, phone, email, message } = req.body;

    // --- Validation ---
    if (!name || !phone || !message) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: name, phone, and message.'
      });
    }

    // Basic email validation if provided
    if (email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.'
        });
      }
    }

    // --- Save to Database ---
    const newContact = new Contact({ name, phone, email, message });
    await newContact.save();

    // --- Internal Notification Email (To Vimire Team) ---
    const adminMailOptions = {
      from: `"Vimire Website" <${process.env.EMAIL_USER}>`,
      to: process.env.NOTIFICATION_RECIPIENT,
      subject: `New Inquiry: ${name}`,
      html: `
        <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: auto; border: 1px solid #ddd; padding: 20px; border-radius: 10px;">
          <h2 style="color: #007bff; border-bottom: 2px solid #007bff; padding-bottom: 10px;">New Website Inquiry</h2>
          <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
            <tr><td style="padding: 10px; font-weight: bold; width: 30%;">Name:</td><td>${name}</td></tr>
            <tr><td style="padding: 10px; font-weight: bold;">Phone:</td><td>${phone}</td></tr>
            <tr><td style="padding: 10px; font-weight: bold;">Email:</td><td>${email || 'Not provided'}</td></tr>
          </table>
          <div style="margin-top: 20px; padding: 15px; background-color: #f9f9f9; border-left: 4px solid #007bff; border-radius: 4px;">
            <p style="font-weight: bold;">Message:</p>
            <p style="white-space: pre-wrap;">${message}</p>
          </div>
        </div>
      `,
    };

    transporter.sendMail(adminMailOptions).catch(err => console.error('Admin Notification Failed:', err));

    // --- Auto-Responder Email (To the Customer) ---
    if (email) {
      const customerMailOptions = {
        from: `"Vimire Team" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Thank you for reaching out to Vimire',
        html: `
          <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: auto; padding: 20px; background-color: #ffffff;">
            <h2 style="color: #007bff;">Hello ${name},</h2>
            <p>Thank you for contacting Vimire. We have received your inquiry and our team will get back to you as soon as possible.</p>
            <p>For your records, here is the message you sent:</p>
            <blockquote style="padding: 10px 15px; margin: 0 0 20px; border-left: 5px solid #eee; background-color: #fcfcfc;">
              ${message}
            </blockquote>
            <hr style="border: 0; border-top: 1px solid #eee;" />
            <p style="font-size: 14px; color: #555;">Warm Regards,<br><strong>Vimire Marketing Team</strong></p>
          </div>
        `,
      };
      transporter.sendMail(customerMailOptions).catch(err => console.error('Auto-responder Failed:', err));
    }

    res.status(201).json({
      success: true,
      message: 'Inquiry submitted successfully! We will contact you soon.'
    });

  } catch (err) {
    console.error('SERVER ERROR:', err);
    res.status(500).json({ success: false, message: 'Something went wrong on our end.' });
  }
});

module.exports = router;
