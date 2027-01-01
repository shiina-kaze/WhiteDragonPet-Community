import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.dirname(here);
export const studio = process.env.DRAGON_STUDIO || path.join(here,'vendor/langcore');
export const studioRequire = createRequire(path.join(studio, 'package.json'));
export const canvasRequire = createRequire(process.env.DRAGON_NODE_PACKAGE ||
  path.join(here,'package.json'));
export const out = path.join(repo,'验收/桌面伙伴');
export const pkg = path.join(out,'小白龙.langcore');
export const id = 'white-dragon';
export const model = path.join(pkg,'characters',id);
export const app = path.join(out, process.platform === 'darwin' ? '桌伴工坊.build' : '桌伴工坊.app');
export const read = file=>JSON.parse(fs.readFileSync(file,'utf8'));
export const json = (file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
