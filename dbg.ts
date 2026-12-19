import { planSvg } from '/downloads/ks2/src/render2d/planSvg';
import { uRoom } from '/downloads/ks2/src/core/room';
import { createProject } from '/downloads/ks2/src/model/project';
import { replaceRoom } from '/downloads/ks2/src/model/commands';

let p = createProject({ name: 'U', width: 4200, length: 3000 });
p = replaceRoom(uRoom(4200, 3000, 1200, 1000))(p);
const svg = planSvg(p, { fontScale: 2.4 });
const rows = [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g)];
for (const r of rows) console.log(JSON.stringify({ text: r[4], x: Number(r[1]), y: Number(r[2]), fs: Number(r[3]) }));
