const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { db } = require('../lib/db');
const { logger } = require('../lib/logger');

const router = express.Router();

// Raw body required for signature verification
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    logger.warn({ msg: 'Stripe webhook signature failed', err: err.message });
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  const data = event.data.object;

  switch (event.type) {
    case 'checkout.session.completed': {
      const { userId, tier } = data.metadata || {};
      if (!userId || !tier) break;

      await db.query(
        `UPDATE subscriptions SET
           tier=$1, status='active',
           stripe_subscription_id=$2,
           current_period_start=NOW(),
           current_period_end=NOW() + INTERVAL '1 month'
         WHERE user_id=$3`,
        [tier, data.subscription, userId]
      );
      await db.query('UPDATE users SET tier=$1 WHERE id=$2', [tier, userId]);
      logger.info({ msg: 'Subscription activated', userId, tier });
      break;
    }

    case 'invoice.payment_succeeded': {
      const customerId = data.customer;
      const sub = (await db.query(
        'SELECT * FROM subscriptions WHERE stripe_customer_id=$1', [customerId]
      )).rows[0];
      if (!sub) break;

      await db.query(
        `INSERT INTO invoices (user_id, stripe_invoice_id, amount_cents, status, invoice_url, period_start, period_end)
         VALUES ($1,$2,$3,'paid',$4,$5,$6)
         ON CONFLICT (stripe_invoice_id) DO UPDATE SET status='paid'`,
        [sub.user_id, data.id, data.amount_paid,
         data.hosted_invoice_url,
         new Date(data.period_start * 1000),
         new Date(data.period_end * 1000)]
      );
      break;
    }

    case 'invoice.payment_failed': {
      const customerId = data.customer;
      const sub = (await db.query(
        'SELECT * FROM subscriptions WHERE stripe_customer_id=$1', [customerId]
      )).rows[0];
      if (sub) {
        await db.query('UPDATE subscriptions SET status=$1 WHERE user_id=$2',
          ['past_due', sub.user_id]);
      }
      break;
    }

    case 'customer.subscription.deleted': {
      const customerId = data.customer;
      const sub = (await db.query(
        'SELECT * FROM subscriptions WHERE stripe_customer_id=$1', [customerId]
      )).rows[0];
      if (sub) {
        await db.query(
          `UPDATE subscriptions SET tier='free', status='cancelled', stripe_subscription_id=NULL
           WHERE user_id=$1`, [sub.user_id]
        );
        await db.query("UPDATE users SET tier='free' WHERE id=$1", [sub.user_id]);
      }
      break;
    }

    case 'customer.subscription.updated': {
      const customerId = data.customer;
      const sub = (await db.query(
        'SELECT * FROM subscriptions WHERE stripe_customer_id=$1', [customerId]
      )).rows[0];
      if (sub) {
        await db.query(
          `UPDATE subscriptions SET
             status=$1,
             current_period_end=$2,
             cancel_at_period_end=$3
           WHERE user_id=$4`,
          [data.status,
           new Date(data.current_period_end * 1000),
           data.cancel_at_period_end,
           sub.user_id]
        );
      }
      break;
    }
  }

  res.json({ received: true });
});

module.exports = router;
