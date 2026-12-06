const mongoose = require('mongoose');

const ref = (to, extra = {}) => ({ type: mongoose.Schema.Types.ObjectId, ref: to, ...extra });

const CATEGORIES = ['academic', 'fees', 'exams', 'library', 'it', 'other'];
const STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

/** A complaint or request raised by a student. The conversation is kept inside the ticket. */
const ticketSchema = new mongoose.Schema({
  college: ref('College', { required: true }),
  number: { type: Number, required: true },
  student: ref('StudentProfile', { required: true }),
  user: ref('User', { required: true }),
  section: ref('Section', { required: true }),
  category: { type: String, enum: CATEGORIES, required: true },
  priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
  subject: { type: String, required: true, trim: true, maxlength: 120 },
  status: { type: String, enum: STATUSES, default: 'open' },
  messages: [{
    _id: false,
    author: ref('User', { required: true }),
    fromStudent: { type: Boolean, required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    at: { type: Date, default: Date.now }
  }],
  resolvedAt: { type: Date, default: null }
}, { timestamps: true });

ticketSchema.index({ college: 1, number: 1 }, { unique: true });
ticketSchema.index({ college: 1, category: 1, status: 1, updatedAt: -1 });
ticketSchema.index({ student: 1, updatedAt: -1 });

module.exports = { Ticket: mongoose.model('Ticket', ticketSchema), TICKET_CATEGORIES: CATEGORIES, TICKET_STATUSES: STATUSES };
