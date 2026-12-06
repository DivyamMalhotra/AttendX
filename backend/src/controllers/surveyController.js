const surveys = require('../services/surveyService');
const asyncHandler = require('../utils/asyncHandler');

exports.list = asyncHandler(async (req, res) => res.json({ data: await surveys.list(req) }));
exports.sections = asyncHandler(async (req, res) => res.json({ data: await surveys.sections(req) }));
exports.create = asyncHandler(async (req, res) => {
  const round = await surveys.create({ req, input: req.body });
  res.status(201).json({ data: { id: String(round._id) } });
});
exports.close = asyncHandler(async (req, res) => res.json({ data: await surveys.close({ req, id: req.params.id }) }));
exports.summary = asyncHandler(async (req, res) => res.json({ data: await surveys.summary({ req, id: req.params.id }) }));

exports.openForStudent = asyncHandler(async (req, res) => res.json({ data: await surveys.openFor({ college: req.college, profile: req.student }) }));
exports.submit = asyncHandler(async (req, res) =>
  res.status(201).json({ data: await surveys.submit({ college: req.college, profile: req.student, roundId: req.params.id, subjectId: req.params.subjectId, ...req.body }) }));
