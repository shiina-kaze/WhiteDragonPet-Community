// Bundle the same stage as the host, without loading furniture or host capture UI.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const [source,output]=process.argv.slice(2).map(p=>path.resolve(p));
const studio=path.join(source,'vendor/langcore'),tools=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(path.join(source,'package.json'));
const {build}=require('esbuild');
fs.mkdirSync(output,{recursive:true});
await build({entryPoints:[path.join(source,'stage.mjs')],outfile:path.join(output,'gait.js'),bundle:true,
  platform:'browser',format:'iife',target:'safari17',alias:{studio},minify:true,
  define:{DRAGON_RIG:'window.payload.rig',DRAGON_SKIN:'window.payload.skin',SEATED_ART:'window.payload.seated'},
  plugins:[{name:'locomotion',setup(build){
    build.onLoad({filter:/\/room\.mjs$/},()=>({contents:'export class Room {data={};async load(){} position(){} draw(){}}'}));
    build.onLoad({filter:/\/capture\.mjs$/},()=>({contents:'export function capture(){}'}));
  }}]});
for(const tool of ['compose','hem'])await build({entryPoints:[path.join(tools,tool+'.mjs')],outfile:path.join(output,tool+'.cjs'),
  bundle:true,platform:'node',format:'cjs',alias:{studio,runner:source,pngjs:require.resolve('pngjs')},target:'node18'});
