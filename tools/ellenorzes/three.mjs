// a "three" csomag megkeresése Node alatt: THREE_DIR, vagy az itt telepített node_modules/three
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
const dir = process.env.THREE_DIR || fileURLToPath(new URL('./node_modules/three', import.meta.url));
register('data:text/javascript,' + encodeURIComponent(`const B=${JSON.stringify(pathToFileURL(dir).href + '/')};export async function resolve(s,c,n){if(s==='three')return n(B+'build/three.module.js',c);if(s.startsWith('three/addons/'))return n(B+'examples/jsm/'+s.slice(13),c);return n(s,c)}`));
