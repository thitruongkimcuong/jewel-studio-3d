#!/usr/bin/env node
// Ver3: AI dựng B-roll khớp câu thoại. Đọc brief segments, render từng segment
// bằng render-video.mjs, ghi manifest.json để AI ghép dưới đúng câu thoại.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const key = argv[i].slice(2);
  args[key] = ['headed', 'swiftshader'].includes(key) ? true : argv[++i];
}
if (!args.input || !args.brief) {
  console.error('Dùng: node render-broll.mjs --input <file.3dm> --brief <voiceover-brief.json> --out-dir <thư mục>');
  process.exit(2);
}
const brief = JSON.parse(await readFile(args.brief, 'utf8'));
const segments = brief.segments || [];
if (!segments.length) { console.error('Brief không có segments.'); process.exit(2); }
const outDir = path.resolve(args['out-dir'] || 'broll-out');
await mkdir(outDir, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = [];
for (const [i, seg] of segments.entries()) {
  const segBrief = {
    mode: 'story', aspect: brief.aspect || 'portrait',
    quality: brief.quality || '1080', fps: brief.fps || '30',
    frames: seg.frames,
  };
  const briefPath = path.join(outDir, `seg-${String(i + 1).padStart(2, '0')}.brief.json`);
  await writeFile(briefPath, JSON.stringify(segBrief, null, 2));
  const out = path.join(outDir, `seg-${String(i + 1).padStart(2, '0')}.mp4`);
  const cmd = [path.join(here, 'render-video.mjs'),
    '--input', args.input, '--out', out, '--brief', briefPath];
  if (args.metal) cmd.push('--metal', args.metal);
  if (args.gem) cmd.push('--gem', args.gem);
  if (args.swiftshader) cmd.push('--swiftshader');
  console.log(`[broll] segment ${i + 1}/${segments.length}: ${seg.line || ''}`);
  execFileSync(process.execPath, cmd, { stdio: 'inherit' });
  manifest.push({ index: i + 1, line: seg.line || '', seconds: seg.seconds ?? null, file: path.basename(out) });
}
await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ ok: true, outDir, segments: manifest }, null, 2));
