const { z, objectId, trimmed, isoDate } = require('./common');

const id = { params: z.object({ id: objectId }) };
const create = { body: z.object({ title: trimmed(120), sectionId: objectId, closesOn: isoDate }) };
const submit = {
  params: z.object({ id: objectId, subjectId: objectId }),
  body: z.object({ ratings: z.array(z.number().int().min(1).max(5)).length(4, 'Answer all four questions'), comment: z.string().trim().max(500).optional() })
};

module.exports = { id, create, submit };
