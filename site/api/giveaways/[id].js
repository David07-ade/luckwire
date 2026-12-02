/* GET /api/giveaways/{id}: one giveaway with its picks. */
const { shape, handler, intParam, readGiveaway } = require('../_lib');

module.exports = handler(async (req) => {
  const id = intParam(req.query.id, 'id');
  const { g, entries, drawn, picks } = await readGiveaway(id);
  return shape(id, g, entries, drawn, picks);
}, { sMaxAge: 5 });
