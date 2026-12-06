const placement = require('../services/placementService');
const asyncHandler = require('../utils/asyncHandler');

exports.list = asyncHandler(async (req, res) => res.json({ data: await placement.listForStaff(req) }));
exports.departments = asyncHandler(async (req, res) => res.json({ data: await placement.departments(req) }));
exports.create = asyncHandler(async (req, res) => res.status(201).json({ data: { id: String((await placement.create({ req, input: req.body }))._id) } }));
exports.close = asyncHandler(async (req, res) => res.json({ data: await placement.setOpen({ req, id: req.params.id, open: false }) }));
exports.reopen = asyncHandler(async (req, res) => res.json({ data: await placement.setOpen({ req, id: req.params.id, open: true }) }));
exports.applicants = asyncHandler(async (req, res) => res.json({ data: await placement.applicants({ req, id: req.params.id }) }));
exports.move = asyncHandler(async (req, res) => res.json({ data: await placement.moveApplication({ req, id: req.params.id, ...req.body }) }));

exports.openings = asyncHandler(async (req, res) => res.json({ data: await placement.openingsFor({ college: req.college, profile: req.student }) }));
exports.apply = asyncHandler(async (req, res) => res.status(201).json({ data: await placement.apply({ college: req.college, profile: req.student, id: req.params.id, note: req.body.note }) }));
exports.mine = asyncHandler(async (req, res) => res.json({ data: await placement.myApplications({ profile: req.student }) }));
exports.withdraw = asyncHandler(async (req, res) => res.json({ data: await placement.withdraw({ profile: req.student, id: req.params.id }) }));
