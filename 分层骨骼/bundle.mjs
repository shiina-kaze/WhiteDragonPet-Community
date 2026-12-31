import fs from 'node:fs';
import path from 'node:path';
import {studio,studioRequire,app,here} from './paths.mjs';
const {build}=studioRequire('esbuild');
const res=path.join(app,'Contents/Resources');
fs.mkdirSync(res,{recursive:true});
await build({entryPoints:[path.join(here,'stage.mjs')],alias:{studio},bundle:true,platform:'browser',target:'safari17',
    outfile:path.join(res,'player.js'),format:'iife',banner:{js:'try {'},
    footer:{js:'} catch (e) { if (!window.webkit?.messageHandlers?.dragon) throw e; window.webkit.messageHandlers.dragon.postMessage({error:String(e)+" "+e.stack}); }'},define:{ROOM_ART:"window.payload.art",DRAGON_RIG:"window.payload.rig",DRAGON_SKIN:"window.payload.skin"}});
fs.copyFileSync(path.join(studio,'LICENSE'),path.join(res,'LangCore-LICENSE.txt'));
fs.writeFileSync(path.join(res,'index.html'),'<!doctype html><html lang="zh"><meta charset="utf-8"><title>小白龙</title><style>*{margin:0;overflow:hidden}canvas{position:absolute;inset:0;width:100%;height:100%}</style><canvas id="stage"></canvas><canvas id="joints"></canvas><script>window.addEventListener("error",e=>window.webkit?.messageHandlers.dragon.postMessage({error:e.message+" line "+e.lineno}));</script><script src="player.js"></script></html>');
