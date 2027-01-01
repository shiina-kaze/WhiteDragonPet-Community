// Reuse the shipping stage, including its registered seated hands and sleeves.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const [source,output]=process.argv.slice(2).map(p=>path.resolve(p));
const studio=path.join(source,'vendor/langcore'),tools=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(path.join(source,'package.json'));
const {build}=require('esbuild');
fs.mkdirSync(output,{recursive:true});
await build({entryPoints:[path.join(output,'player.js')],outfile:path.join(output,'gait.js'),
  platform:'browser',format:'iife',target:'safari17',minify:true});
await build({entryPoints:[path.join(tools,'compose.mjs')],outfile:path.join(output,'compose.cjs'),
  bundle:true,platform:'node',format:'cjs',alias:{studio,pngjs:require.resolve('pngjs')},target:'node18'});
