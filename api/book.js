import { randomUUID } from 'node:crypto';
import { posthog } from '../lib/posthog.js';

const RATE_LIMIT = new Map();
const MAX_PER_HOUR = 5;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^[\d\s\-\(\)\+\.]{7,20}$/.test(phone);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limiting by IP
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const windowStart = now - 60 * 60 * 1000;
  const hits = (RATE_LIMIT.get(ip) || []).filter(t => t > windowStart);
  if (hits.length >= MAX_PER_HOUR) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  }
  hits.push(now);
  RATE_LIMIT.set(ip, hits);

  const { service, price, date, time, name, phone, email, location, notes } = req.body;

  // Server-side validation
  if (!service || !date || !time || !name || !phone || !email) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }
  if (!isValidPhone(phone)) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }

  // Sanitize all user input before embedding in HTML
  const s = {
    service:  escapeHtml(service).slice(0, 200),
    price:    escapeHtml(price || '').slice(0, 50),
    date:     escapeHtml(date).slice(0, 20),
    time:     escapeHtml(time).slice(0, 20),
    name:     escapeHtml(name).slice(0, 100),
    phone:    escapeHtml(phone).slice(0, 30),
    email:    escapeHtml(email).slice(0, 200),
    location: escapeHtml(location || '').slice(0, 300),
    notes:    escapeHtml(notes || '').slice(0, 1000),
  };

  const d = new Date(s.date + 'T12:00:00');
  const dateFormatted = isNaN(d) ? s.date : d.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  const ownerHtml = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
      <div style="background:#d7263d;padding:1.5rem;border-radius:12px 12px 0 0;">
        <h2 style="color:#fff;margin:0;">New Booking Request</h2>
      </div>
      <div style="background:#f9f9f9;padding:1.5rem;border-radius:0 0 12px 12px;border:1px solid #eee;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:0.6rem;color:#666;width:140px;">Service</td><td style="padding:0.6rem;font-weight:700;">${s.service}</td></tr>
          <tr style="background:#fff;"><td style="padding:0.6rem;color:#666;">Price</td><td style="padding:0.6rem;font-weight:700;color:#d7263d;">${s.price}</td></tr>
          <tr><td style="padding:0.6rem;color:#666;">Date</td><td style="padding:0.6rem;font-weight:700;">${dateFormatted}</td></tr>
          <tr style="background:#fff;"><td style="padding:0.6rem;color:#666;">Time</td><td style="padding:0.6rem;font-weight:700;">${s.time}</td></tr>
          <tr><td style="padding:0.6rem;color:#666;">Location</td><td style="padding:0.6rem;">${s.location || 'Not specified'}</td></tr>
          <tr style="background:#fff;"><td style="padding:0.6rem;color:#666;">Name</td><td style="padding:0.6rem;">${s.name}</td></tr>
          <tr><td style="padding:0.6rem;color:#666;">Phone</td><td style="padding:0.6rem;">${s.phone}</td></tr>
          <tr style="background:#fff;"><td style="padding:0.6rem;color:#666;">Email</td><td style="padding:0.6rem;">${s.email}</td></tr>
          ${s.notes ? `<tr><td style="padding:0.6rem;color:#666;vertical-align:top;">Notes</td><td style="padding:0.6rem;">${s.notes}</td></tr>` : ''}
        </table>
        <div style="margin-top:1.5rem;padding:1rem;background:#fff3cd;border-radius:8px;border-left:4px solid #f2c14e;">
          <strong>Reply or call ${s.phone} to confirm.</strong>
        </div>
      </div>
    </div>
  `;

  const customerHtml = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
      <div style="background:#111;padding:1.5rem;border-radius:12px 12px 0 0;text-align:center;">
        <h2 style="color:#f2c14e;margin:0;">City Boy Petz</h2>
        <p style="color:#aaa;margin:0.5rem 0 0;">Booking Request Received!</p>
      </div>
      <div style="background:#f9f9f9;padding:1.5rem;border-radius:0 0 12px 12px;border:1px solid #eee;">
        <p>Hey <strong>${s.name}</strong>, we got your request!</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:0.6rem;color:#666;width:120px;">Service</td><td style="padding:0.6rem;font-weight:700;">${s.service}</td></tr>
          <tr style="background:#fff;"><td style="padding:0.6rem;color:#666;">Date</td><td style="padding:0.6rem;">${dateFormatted}</td></tr>
          <tr><td style="padding:0.6rem;color:#666;">Time</td><td style="padding:0.6rem;">${s.time}</td></tr>
        </table>
        <p style="margin-top:1.5rem;">We'll reach out within <strong>24 hours</strong> to confirm. Need us sooner?</p>
        <p>Call <a href="tel:6787602296">(678) 760-2296</a> or email <a href="mailto:cityboypetzllc@gmail.com">cityboypetzllc@gmail.com</a></p>
        <p style="margin-top:1.5rem;color:#888;font-size:0.9rem;">— City Boy Petz Team</p>
      </div>
    </div>
  `;

  try {
    const sendEmail = async (to, subject, html, replyTo) => {
      const body = { from: 'City Boy Petz <bookings@cityboypetz.com>', to, subject, html };
      if (replyTo) body.reply_to = replyTo;
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`
        },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw new Error(await r.text());
    };

    await sendEmail(
      'cityboypetzllc@gmail.com',
      `New Booking: ${s.service} — ${dateFormatted} at ${s.time}`,
      ownerHtml,
      email
    );

    await sendEmail(
      email,
      'Your Booking Request — City Boy Petz',
      customerHtml
    );

    // No accounts on this site: personless event with a per-request id and no PII properties
    posthog?.capture({
      distinctId: randomUUID(),
      event: 'booking_request_submitted',
      properties: {
        service: s.service,
        price: s.price,
        requested_date: s.date,
        requested_time: s.time,
        has_location: Boolean(s.location),
        has_notes: Boolean(s.notes),
        $process_person_profile: false,
      },
    });
    posthog?.logger.info('booking request emails sent', {
      service: s.service,
      has_location: Boolean(s.location),
      has_notes: Boolean(s.notes),
    });
    await posthog?.flush().catch(() => {});

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Resend error:', err);
    posthog?.captureException(err, { distinctId: randomUUID() });
    // Error text can echo recipient details, so log only the error type
    posthog?.logger.error('booking request email failed', { error_type: err?.name || 'Error' });
    await posthog?.flush().catch(() => {});
    return res.status(500).json({ error: 'Failed to send email' });
  }
}
