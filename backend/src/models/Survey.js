const mongoose = require('mongoose');

const ref = (to, extra = {}) => ({ type: mongoose.Schema.Types.ObjectId, ref: to, ...extra });
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The fixed questions every feedback round asks, each answered 1 (poor) to 5 (excellent). */
const QUESTIONS = Object.freeze([
  'The teacher explains concepts clearly',
  'The course content is useful and well organised',
  'Classes start on time and use the time well',
  'The teacher is approachable and helps when asked'
]);

/** One feedback round for one section: every subject of that section is rated until the closing date. */
const roundSchema = new mongoose.Schema({
  college: ref('College', { required: true }),
  title: { type: String, required: true, trim: true, maxlength: 120 },
  section: ref('Section', { required: true }),
  closesOn: { type: String, required: true, match: ISO },
  closedAt: { type: Date, default: null },
  createdBy: ref('User', { required: true })
}, { timestamps: true });
roundSchema.index({ college: 1, section: 1, createdAt: -1 });

/** The answer itself. It has NO student field, so it cannot be traced back to who wrote it. */
const responseSchema = new mongoose.Schema({
  college: ref('College', { required: true }),
  round: ref('SurveyRound', { required: true }),
  subject: ref('Subject', { required: true }),
  teacher: ref('User', { default: null }),
  ratings: { type: [{ type: Number, min: 1, max: 5 }], validate: v => v.length === QUESTIONS.length },
  comment: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: false });   // no time stamp either: a time could be matched to a receipt
responseSchema.index({ round: 1, subject: 1 });

/** Remembers only THAT a student has answered (so they cannot answer twice), never what they answered. */
const receiptSchema = new mongoose.Schema({
  round: ref('SurveyRound', { required: true }),
  subject: ref('Subject', { required: true }),
  student: ref('StudentProfile', { required: true })
}, { timestamps: false });
receiptSchema.index({ round: 1, subject: 1, student: 1 }, { unique: true });

module.exports = {
  SurveyRound: mongoose.model('SurveyRound', roundSchema),
  SurveyResponse: mongoose.model('SurveyResponse', responseSchema),
  SurveyReceipt: mongoose.model('SurveyReceipt', receiptSchema),
  SURVEY_QUESTIONS: QUESTIONS
};
