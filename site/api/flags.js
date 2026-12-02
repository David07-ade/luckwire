/* GET /api/flags: live feature flags. Reads Vercel Edge Config when the
   project is connected to one (EDGE_CONFIG), else the bundled flags.json. */
const fs = require('fs');
const path = require('path');
const { handler } = require('./_lib');

const DEFAULTS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'flags.json'), 'utf8'));
const KNOWN = Object.keys(DEFAULTS);

module.exports = handler(async () => {
  if (process.env.EDGE_CONFIG) {
    try {
      const { getAll } = require('@vercel/edge-config');
      const all = (await getAll(KNOWN)) || {};
      const flags = { ...DEFAULTS };
      for (const k of KNOWN) if (all[k] !== undefined) flags[k] = all[k];
      return { source: 'edge-config', flags };
    } catch (e) {
      console.warn(JSON.stringify({ level: 'warn', flags: 'edge-config read failed, using defaults', message: e.message }));
    }
  }
  return { source: 'flags.json', flags: DEFAULTS };
}, { sMaxAge: 15 });
