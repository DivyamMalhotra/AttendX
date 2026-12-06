const desk = require('../services/helpdeskService');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, pageMeta } = require('../utils/pagination');

/* ---- the student's own tickets ---- */
exports.mine = asyncHandler(async (req, res) => res.json({ data: await desk.mine(req.student) }));
exports.open = asyncHandler(async (req, res) => res.status(201).json({ data: await desk.open({ college: req.college, user: req.user, profile: req.student, input: req.body }) }));
exports.detail = asyncHandler(async (req, res) => res.json({ data: await desk.detailOf(await desk.ownTicket(req.student, req.params.id)) }));
exports.reply = asyncHandler(async (req, res) =>
  res.json({ data: await desk.reply({ ticket: await desk.ownTicket(req.student, req.params.id), author: req.user, fromStudent: true, body: req.body.body }) }));
exports.close = asyncHandler(async (req, res) => res.json({ data: await desk.closeOwn({ ticket: await desk.ownTicket(req.student, req.params.id) }) }));

/* ---- staff ---- */
exports.inbox = asyncHandler(async (req, res) => {
  const page = parsePagination(req.validatedQuery);
  const { total, rows, counts } = await desk.inbox({ req, ...req.validatedQuery, skip: page.skip, limit: page.limit });
  res.json({ data: rows, meta: { ...pageMeta(total, page), counts } });
});
exports.waiting = asyncHandler(async (req, res) => res.json({ data: { waiting: await desk.waiting(req) } }));
exports.staffDetail = asyncHandler(async (req, res) => res.json({ data: await desk.staffDetail(req, req.params.id) }));
exports.staffReply = asyncHandler(async (req, res) =>
  res.json({ data: await desk.reply({ ticket: await desk.staffTicket(req, req.params.id), author: req.user, fromStudent: false, body: req.body.body }) }));
exports.setStatus = asyncHandler(async (req, res) =>
  res.json({ data: await desk.setStatus({ req, ticket: await desk.staffTicket(req, req.params.id), status: req.body.status }) }));
