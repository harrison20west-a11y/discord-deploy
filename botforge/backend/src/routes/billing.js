const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { db } = require('../lib/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const TIER_PRICES = {
  hobby:    process.env.STRIPE_PRICE_HOBBY    || 'price_hobby',
  pro:      process.env.STRIPE_PRICE_PRO      || 'price_pro',
  business: process.env.STRIPE_PRICE_BUSINESS || 'price_business',
};

// GET /api/billing/plans
router.get('/plans', (req, res) => {
  res.json([
    {
      id: 'free', name: 'Free', price: 0,
      features: ['1 bot', '256MB RAM', '500MB storage', 'Community support', '99% uptime SLA'],
    },
    {
      id: 'hobby', name: 'Hobby', price: 500, // cents
      features: ['3 bots', '512MB RAM each', '2GB storage', 'Email support', '99.5% uptime SLA', 'Custom domains'],
    },
    {
      id: 'pro', name: 'Pro', price: 1500,
      features: ['10 bots', '1GB RAM each', '10GB storage', 'Priority support', '99.9% uptime SLA', 'Webhooks', 'GitHub deploy'],
      popular: true,
    },
    {
      id: 'business', name: 'Business', price: 4900,
      features: ['50 bots', '4GB RAM each', '50GB storage', 'Dedicated support', '99.99% uptime SLA', 'Custom runtimes', 'SLA contract'],
    },
  ]);
});

// POST /api/billing/checkout — create Stripe checkout session
router.post('/checkout', requireAuth, async (req, res) => {
  const { tier } = req.body;
  if (!TIER_PRICES[tier]) return res.status(400).json({ error: 'Invalid tier' });

  // Get or create Stripe customer
  let sub = (await db.query('SELECT * FROM subscriptions WHERE user_id=$1', [req.user.id])).rows[0];
  let customerId = sub?.stripe_customer_id;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: req.user.email,
      metadata: { userId: req.user.id, username: req.user.username },
    });
    customerId = customer.id;
    await db.query(
      'UPDATE subscriptions SET stripe_customer_id=$1 WHERE user_id=$2',
      [customerId, req.user.id]
    );
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: TIER_PRICES[tier], quantity: 1 }],
    success_url: `${process.env.FRONTEND_URL}/dashboard/billing?success=true`,
    cancel_url: `${process.env.FRONTEND_URL}/dashboard/billing?cancelled=true`,
    metadata: { userId: req.user.id, tier },
    subscription_data: { metadata: { userId: req.user.id, tier } },
  });

  res.json({ url: session.url });
});

// POST /api/billing/portal — Stripe customer portal
router.post('/portal', requireAuth, async (req, res) => {
  const sub = (await db.query('SELECT stripe_customer_id FROM subscriptions WHERE user_id=$1', [req.user.id])).rows[0];
  if (!sub?.stripe_customer_id) return res.status(400).json({ error: 'No billing account found' });

  const session = await stripe.billingPortal.sessions.create({
    customer: sub.stripe_customer_id,
    return_url: `${process.env.FRONTEND_URL}/dashboard/billing`,
  });
  res.json({ url: session.url });
});

// GET /api/billing/invoices
router.get('/invoices', requireAuth, async (req, res) => {
  const result = await db.query(
    'SELECT * FROM invoices WHERE user_id=$1 ORDER BY created_at DESC LIMIT 24',
    [req.user.id]
  );
  res.json(result.rows);
});

// GET /api/billing/subscription
router.get('/subscription', requireAuth, async (req, res) => {
  const result = await db.query('SELECT * FROM subscriptions WHERE user_id=$1', [req.user.id]);
  res.json(result.rows[0] || { tier: 'free', status: 'active' });
});

module.exports = router;
