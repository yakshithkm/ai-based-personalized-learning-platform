const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/authRoutes');
const questionRoutes = require('./routes/questionRoutes');
const attemptRoutes = require('./routes/attemptRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const examRoutes = require('./routes/examRoutes');
const aiRoutes = require('./routes/aiRoutes');
const gamificationRoutes = require('./routes/gamificationRoutes');
const referralRoutes = require('./routes/referralRoutes');
const tierRoutes = require('./routes/tierRoutes');
const flashcardRoutes = require('./routes/flashcardRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');
const { protect } = require('./middleware/authMiddleware');
const { validateObjectIdParam } = require('./middleware/validateObjectIdParam');
const { getDebugIntents } = require('./controllers/examController');

const app = express();
// Behind Render's proxy: trust exactly one hop so req.ip is the real client IP.
app.set('trust proxy', 1);

app.use(helmet());
// Auth is Bearer-token based (Authorization header, see frontend/src/api/client.js) - no
// cookies are used, so `credentials: true` is unnecessary here and, combined with a
// wildcard origin fallback, was a CORS misconfiguration (open to any origin whenever
// CLIENT_URL isn't set, which most scanners flag even though browsers reject credentialed
// wildcard responses). CLIENT_URL may be a single origin or a comma-separated list.
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    // Let the browser reuse the preflight for 10 minutes instead of sending an OPTIONS
    // request ahead of almost every API call.
    maxAge: 600,
  })
);
app.use(express.json());
app.use(morgan('dev'));

// Strips any request body/query/param keys starting with "$" or containing "." (e.g.
// { email: { $gt: "" } }) before they can reach a Mongoose query and be interpreted as
// a Mongo operator instead of a plain value - e.g. login's User.findOne({ email }) took
// `email` straight from the request body with no sanitization.
app.use(mongoSanitize());

// General throttle across the API. Exam routes are intentionally excluded - they already
// have their own purpose-built, per-session rate limiting integrated with the audit trail
// (see examSimulationService.js), which can legitimately allow more requests during heavy
// exam use than a coarse per-IP cap should. This covers everything that previously had no
// throttling at all - including login/register.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Default 300 requests / 15 min per IP. For local development set API_RATE_LIMIT_MAX=3000 in
  // .env: React StrictMode doubles every request there, so normal testing can use up the budget.
  limit: Number(process.env.API_RATE_LIMIT_MAX) > 0 ? Number(process.env.API_RATE_LIMIT_MAX) : 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/auth', apiLimiter);
app.use('/api/questions', apiLimiter);
app.use('/api/attempts', apiLimiter);
app.use('/api/analytics', apiLimiter);
app.use('/api/recommendations', apiLimiter);
app.use('/api/admin', apiLimiter);
app.use('/api/referrals', apiLimiter);
app.use('/api/tier', apiLimiter);
app.use('/api/flashcards', apiLimiter);

// AI tutor calls hit Gemini's free-tier quota per request (unlike the other
// routes above, which only hit MongoDB), so it gets its own tighter limit
// rather than sharing the general 300/15min apiLimiter - this is an extra
// guardrail on top of Gemini's own 429 responses, not a replacement for it.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many AI tutor requests. Please wait a moment and try again.' },
});
app.use('/api/ai', aiLimiter);

// Flashcard generation also calls Gemini, so it gets the same kind of extra per-IP guardrail
// (on top of the plan's daily AI quota and the general limiter above).
const flashcardGenerateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many flashcard generation requests. Please wait a moment and try again.' },
});
app.use('/api/flashcards/generate', flashcardGenerateLimiter);

// Login/register are brute-force/credential-stuffing/signup-spam targets, so they get a
// tighter limit on top of the general one.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again later.' },
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running' });
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/attempts', attemptRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/gamification', gamificationRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/tier', tierRoutes);
app.use('/api/flashcards', flashcardRoutes);

app.get(
  '/api/exam/session/:sessionId/debug-intents',
  protect,
  validateObjectIdParam('sessionId'),
  getDebugIntents
);

app.use('/api/exams', examRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
