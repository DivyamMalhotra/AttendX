const { z, objectId, trimmed, isoDate } = require('./common');
const { APPLICATION_STATUSES } = require('../models/Placement');

const id = { params: z.object({ id: objectId }) };
const create = {
  body: z.object({
    company: trimmed(100), title: trimmed(120), kind: z.enum(['job', 'internship']).optional(),
    location: z.string().trim().max(80).optional(), package: z.string().trim().max(60).optional(),
    description: z.string().trim().max(2000).optional(), deadline: isoDate,
    minAttendance: z.number().min(0).max(100).optional(), departmentIds: z.array(objectId).max(30).optional()
  })
};
const move = { ...id, body: z.object({ status: z.enum(APPLICATION_STATUSES), note: z.string().trim().max(300).optional() }) };
const apply = { ...id, body: z.object({ note: z.string().trim().max(500).optional() }) };

module.exports = { id, create, move, apply };
