import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const file = resolve(process.argv[2] || 'app/public/models/f1/B03533_sample_v5.glb');
const bytes = await readFile(file);
if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF') {
  throw new Error(`Not a GLB 2.0 binary or file is truncated: ${file}`);
}
const version = bytes.readUInt32LE(4);
const declaredLength = bytes.readUInt32LE(8);
if (version !== 2) throw new Error(`Expected GLB version 2, got ${version}`);
if (declaredLength !== bytes.length) throw new Error(`GLB length header ${declaredLength} != actual ${bytes.length}`);

const imported = await import('gltf-validator');
const validator = imported.default || imported;
const report = await validator.validateBytes(new Uint8Array(bytes), {
  uri: file.split(/[\\/]/).pop(),
  externalResourceFunction: async (uri) => { throw new Error(`Unexpected external resource in self-contained GLB: ${uri}`); },
});
console.log(JSON.stringify({
  file, bytes: bytes.length, glbVersion: version,
  errors: report.issues.numErrors, warnings: report.issues.numWarnings,
  infos: report.issues.numInfos, hints: report.issues.numHints,
  messages: report.issues.messages,
}, null, 2));
if (report.issues.numErrors > 0) process.exitCode = 1;
