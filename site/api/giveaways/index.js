/* GET /api/giveaways?limit=20&offset=0: giveaways, newest first. */
const { lw, shape, handler, intParam } = require('../_lib');

module.exports = handler(async (req) => {
  const limit = intParam(req.query.limit, 'limit', { min: 1, max: 50, def: 20 });
  const offset = intParam(req.query.offset, 'offset', { def: 0 });
  const c = lw();
  const count = Number(await c.count());
  const ids = [];
  for (let id = count - 1 - offset; id >= 0 && ids.length < limit; id--) ids.push(id);
  const items = await Promise.all(ids.map(async (id) => {
    const [g, entries, drawn] = await c.giveaway(id);
    const picks = Number(drawn) ? await c.picks(id) : [];
    return shape(id, g, entries, drawn, picks);
  }));
  return { count, offset, limit, items };
}, { sMaxAge: 10 });
