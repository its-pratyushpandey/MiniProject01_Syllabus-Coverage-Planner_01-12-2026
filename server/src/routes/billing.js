import { Router } from 'express'
import { z } from 'zod'
import { authenticate, requireStudent } from '../middleware/auth.js'
import User from '../models/User.js'

const router = Router()
router.use(authenticate, requireStudent)

const plans = [
  {
    id: 'free',
    name: 'Free',
    priceMonthlyUsd: 0,
    features: [
      'Unlimited syllabi & syllabus topics',
      'Latest 5 past papers per syllabus with OCR & question extraction',
      'Evidence-based topic categorization & deterministic study planner',
      'AI study tutor, mock exams & predicted Q&A when server AI keys are configured',
    ],
  },
  {
    id: 'pro',
    name: 'Scholar Pro',
    priceMonthlyUsd: 9,
    features: [
      'Extended past paper archive & priority AI processing',
      'Full progress reports and study analytics',
      'Unlimited mock exam reviews & rescue planning',
    ],
  },
]

router.get('/plans', (_req, res) => {
  res.json({
    plans,
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
  })
})

router.post('/checkout', async (req, res) => {
  const { planId } = z.object({ planId: z.enum(['pro']) }).parse(req.body || {})
  if (!process.env.STRIPE_SECRET_KEY) {
    return res.status(503).json({
      error: 'Payment gateway is not configured. Add STRIPE_SECRET_KEY to the server environment to enable Stripe Checkout.',
    })
  }
  const user = await User.findById(req.user.id).select('email name').lean()
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' })
  const clientOrigin = process.env.CLIENT_URL || 'http://localhost:5173'
  const params = new URLSearchParams({
    mode: 'subscription',
    'success_url': `${clientOrigin}/app/profile?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    'cancel_url': `${clientOrigin}/app/profile?checkout=cancelled`,
    'customer_email': user.email,
    'metadata[userId]': req.user.id,
    'metadata[planId]': planId,
    'line_items[0][quantity]': '1',
  })
  if (process.env.STRIPE_PRO_PRICE_ID) {
    params.set('line_items[0][price]', process.env.STRIPE_PRO_PRICE_ID)
  } else {
    params.set('line_items[0][price_data][currency]', 'usd')
    params.set('line_items[0][price_data][unit_amount]', '900')
    params.set('line_items[0][price_data][recurring][interval]', 'month')
    params.set('line_items[0][price_data][product_data][name]', 'Syllabus Coverage Planner Pro')
  }
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  })
  const session = await response.json()
  if (!response.ok) {
    return res.status(502).json({ error: session.error?.message || 'Unable to start Stripe checkout session.' })
  }
  res.json({ checkoutUrl: session.url, sessionId: session.id })
})

router.post('/verify', async (req, res) => {
  const { sessionId } = z.object({ sessionId: z.string().min(5).max(200) }).parse(req.body)
  if (!process.env.STRIPE_SECRET_KEY) {
    return res.status(503).json({ error: 'Payment gateway is not configured.' })
  }
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
  })
  const session = await response.json()
  if (!response.ok) return res.status(502).json({ error: session.error?.message || 'Unable to verify Stripe session.' })
  if (session.payment_status !== 'paid' || session.metadata?.userId !== req.user.id) {
    return res.status(402).json({ error: 'Payment has not completed for this session.' })
  }
  const user = await User.findByIdAndUpdate(req.user.id, { $set: { plan: 'pro' } }, { new: true }).lean()
  res.json({ plan: user?.plan || 'pro' })
})

export default router
