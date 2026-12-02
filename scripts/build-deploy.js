// Writes deploy/data.js: STEP netlist, Luckwire bytecode, and a DRAW test vector
// so the browser-side DRAW encoder can prove it matches circuits/luckwire.js.
const fs = require('fs');
const { NB, SB, buildStep, buildDraw } = require('../circuits/luckwire');
const art = require('../artifacts/contracts/Luckwire.sol/Luckwire.json');
const step = buildStep();
const probeCpu = '0x00000000000000000000000000000000000000c1';
const data = {
  NB, SB,
  stepNetlist: step.encode(), stepNIn: 2 * NB + 1, stepNands: step.nandCount,
  drawProbe: { cpu: probeCpu, id: 7, hex: buildDraw(probeCpu, 7).encode() },
  luckwireBytecode: art.bytecode,
  luckwireAbi: art.abi,
};
fs.writeFileSync('deploy/data.js', 'window.DEPLOY = ' + JSON.stringify(data) + ';\n');
console.log('deploy/data.js written', (fs.statSync('deploy/data.js').size / 1024).toFixed(1), 'KB');
