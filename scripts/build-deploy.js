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

// Web copy for hosting: ethers from a pinned CDN, data gzip+base64 (decompressed in the browser).
const zlib = require('zlib');
fs.mkdirSync('deploy/web', { recursive: true });
const slim = { ...data, luckwireAbi: ['constructor(address circuits_, uint256 drawCircuitId_, address feeRecipient_, uint16 feeBps_)'] };
const gz = zlib.gzipSync(JSON.stringify(slim), { level: 9 }).toString('base64');
fs.writeFileSync('deploy/web/data.js', `window.DEPLOY_READY=(async()=>{const b=Uint8Array.from(atob("${gz}"),c=>c.charCodeAt(0));const t=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();return JSON.parse(t)})();\n`);
fs.writeFileSync('deploy/web/index.html', fs.readFileSync('deploy/index.html', 'utf8').replace('<script src="ethers.umd.min.js"></script>', '<script src="https://cdn.jsdelivr.net/npm/ethers@6.17.0/dist/ethers.umd.min.js" integrity="sha384-lApM4ELRuFNT7NgNqnXB2zFWgSDdhVvmnOHov2DPJz/2zuNpZImXBeklFr18ilvi" crossorigin="anonymous"></script>'));
console.log('web data.js', fs.statSync('deploy/web/data.js').size, 'bytes');
