import {launch} from '../track-data/headless_chrome.mjs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const b=await launch(911,911); await b.nav('file://'+here+'/launch.html'); await b.sleep(800); await b.shot(process.argv[2]||here+'/launch-2732.png'); b.close();
