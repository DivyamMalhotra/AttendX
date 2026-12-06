const mongoose = require('mongoose');

const ref = (to, extra = {}) => ({ type: mongoose.Schema.Types.ObjectId, ref: to, ...extra });
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const APPLICATION_STATUSES = ['applied', 'shortlisted', 'interview', 'selected', 'rejected', 'withdrawn'];

/** A job or internship posted by the placement staff. Eligibility is checked from the student's own records. */
const openingSchema = new mongoose.Schema({
  college: ref('College', { required: true }),
  company: { type: String, required: true, trim: true, maxlength: 100 },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  kind: { type: String, enum: ['job', 'internship'], default: 'job' },
  location: { type: String, trim: true, maxlength: 80, default: '' },
  package: { type: String, trim: true, maxlength: 60, default: '' },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  deadline: { type: String, required: true, match: ISO },
  minAttendance: { type: Number, min: 0, max: 100, default: 0 },
  // Empty = open to every department.
  departments: [ref('Department')],
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
  createdBy: ref('User', { required: true })
}, { timestamps: true });
openingSchema.index({ college: 1, status: 1, deadline: 1 });

const applicationSchema = new mongoose.Schema({
  college: ref('College', { required: true }),
  opening: ref('PlacementOpening', { required: true }),
  student: ref('StudentProfile', { required: true }),
  section: ref('Section', { required: true }),
  status: { type: String, enum: APPLICATION_STATUSES, default: 'applied' },
  note: { type: String, trim: true, maxlength: 500, default: '' },
  history: [{ _id: false, status: String, at: { type: Date, default: Date.now }, by: ref('User'), note: { type: String, maxlength: 300, default: '' } }]
}, { timestamps: true });
applicationSchema.index({ opening: 1, student: 1 }, { unique: true });
applicationSchema.index({ student: 1, updatedAt: -1 });

module.exports = {
  PlacementOpening: mongoose.model('PlacementOpening', openingSchema),
  PlacementApplication: mongoose.model('PlacementApplication', applicationSchema),
  APPLICATION_STATUSES
};
