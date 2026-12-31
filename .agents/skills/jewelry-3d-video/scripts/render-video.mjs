#!/usr/bin/env node
// render-video.mjs — Dựng video trang sức từ file CAD bằng Jewel Studio 3D.
// Điều khiển trình duyệt (Playwright) mở bản local dist/ (hoặc URL live),
// nạp file 3D, đặt timeline, xuất video và lưu về đĩa.
// Dùng: node render-video.mjs --input mau.3dm --out mau.mp4 [--preset process]
// Xem SKILL.md và references/timeline-presets.md để biết đầy đủ tùy chọn.
import {createServer} from 'node:http';
import {readFile, stat, mkdir} from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const SKILL_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const LIVE_URL = 'https://thitruongkimcuong.com/render3d/';
const STORAGE_KEY = 'jewel-studio-timeline-v11';

// ---------- Tham số ----------
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    if (['headed','demo','alpha','hud','swiftshader','mov'].includes(key)) { args[key] = true; continue; }
    args[key] = argv[++i];
  }
  return args;
}
const args = parseArgs(process.argv.slice(2));
let brief = {};
if (args.brief) brief = JSON.parse(readFileSync(args.brief, 'utf8'));
const opt = (name, fallback) => args[name] ?? brief[name] ?? fallback;

const cfg = {
  input: opt('input', null),
  demo: !!opt('demo', false),
  out: opt('out', null),
  mode: opt('mode', 'story'),               // story | selected | render360
  preset: opt('preset', 'process'),
  aspect: opt('aspect', 'portrait'),        // portrait | square | landscape
  quality: String(opt('quality', '1080')),  // 1080 | 720
  fps: String(opt('fps', '30')),            // 30 | 24
  seconds: String(opt('seconds', '8')),     // chỉ cho render360
  format: opt('format', 'auto'),            // auto | mp4 | webm
  metal: opt('metal', null),                // white | gold | rose
  gem: opt('gem', null),                    // diamond | ruby | emerald | sapphire
  bg: opt('bg', null),                      // #hex | transparent
  light: opt('light', null),                // studio | contrast | bright
  exposure: opt('exposure', null),
  gemMode: opt('gem-mode', brief.gemMode ?? null), // ray | fast
gemBrightness: opt('gem-brightness', brief.gemBrightness ?? null),
  facetContrast: opt('facet-contrast', brief.facetContrast ?? null),
  url: opt('url', null),
  dist: opt('dist', process.env.JEWEL_STUDIO_DIST || null),
  headed: !!opt('headed', false),
  swiftshader: !!opt('swiftshader', false),
  hud: !!opt('hud', false),
  alpha: !!opt('alpha', false), // tách nền WebM VP9 alpha để ghép video nền
  mov: !!opt('mov', false), // kèm --alpha: đổi sang MOV ProRes 4444 alpha cho CapCut (WebM vào CapCut mất alpha) // mặc định tắt HUD + trục XYZ trong video xuất (Thắng chốt 31/12/2026) // chỉ bật khi máy không có GPU; ép SwiftShader trên máy có GPU gây timeout/1 frame (anti test 31/12/2026)
  timeoutMin: Number(opt('timeout-min', 15)),
  frames: brief.frames || null,
};
if (!cfg.out) { console.error('Thiếu --out <file.mp4>'); process.exit(2); }
if (!cfg.input && !cfg.demo) { console.error('Thiếu --input <file.3dm|glb|gltf|obj|stl> (hoặc --demo để test mẫu)'); process.exit(2); }
if (cfg.input && !existsSync(cfg.input)) { console.error('Không thấy file input: ' + cfg.input); process.exit(2); }

// ---------- Timeline presets ----------
const LAYERS = ['metal', 'prong', 'accent', 'center', 'unknown', 'aux'];
const mask = (...roles) => Object.fromEntries(LAYERS.map(r => [r, roles.includes(r)]));
const ALL = mask('metal', 'prong', 'accent', 'center', 'unknown');
let uid = 0;
const frame = (name, mode, m, angle = 'iso', seconds = 1.6, transition = 'wipe', orbit = false, extra = {}) =>
  ({id: 'skill-' + (++uid), name, mode, mask: m, angle, seconds, transition, orbit, ...extra});

const PRESETS = {
  // Quá trình chế tác: phác thảo -> CAD -> render (mặc định, 8s)
  process: () => [
    frame('Phác thảo vàng', 'sketch', mask('metal')),
    frame('3D vàng', 'cad', mask('metal', 'prong')),
    frame('3D đủ xoàn', 'cad', {...ALL}),
    frame('Render vàng', 'render', mask('metal', 'prong')),
    frame('Render đầy đủ', 'render', {...ALL}),
  ],
  // Bán hàng nhanh: sản phẩm render ngay từ đầu, xoay chậm, 6s
  luxury: () => [
    frame('Render 3/4', 'render', {...ALL}, 'iso', 2, 'fade', true),
    frame('Render trước', 'render', {...ALL}, 'front', 2, 'fade', true),
    frame('Render trên', 'render', {...ALL}, 'top', 2, 'fade', true),
  ],
  // So sánh CAD <-> render, quét qua lại (giáo dục/uy tín), 6.4s
  compare: () => [
    frame('CAD đặc', 'cad', {...ALL}, 'iso', 1.6, 'wipe'),
    frame('Render thật', 'render', {...ALL}, 'iso', 1.6, 'wipe'),
    frame('CAD góc trước', 'cad', {...ALL}, 'front', 1.6, 'wipe'),
    frame('Render góc trước', 'render', {...ALL}, 'front', 1.6, 'wipe'),
  ],
  // Cận đá chủ: khoe viên chủ và facet, 6s
  closeup: () => [
    frame('Đá chủ từ trên', 'render', {...ALL}, 'top', 2, 'fade', true),
    frame('Đá chủ 3/4', 'render', {...ALL}, 'iso', 2, 'fade', true),
    frame('Toàn cảnh trước', 'render', {...ALL}, 'front', 2, 'fade', false),
  ],
  // Ghép đá từng viên: ổ trống -> đá tấm rơi vào lần lượt -> đá chủ -> ngắm, ~10s
  assemble: () => [
    frame('3D vàng đặc', 'cad', mask('metal'), 'front-right', 1.2, 'wipe'),
    frame('Ổ đá trống', 'render', mask('metal', 'prong'), 'front-right', 1.2, 'cut'),
    frame('Ghép đá tấm', 'render', {...ALL, center: false}, 'front-right', 6, 'fade', false,
      {assemble: 'accent', assembleOrder: 'around'}),
    frame('Đặt đá chủ', 'render', {...ALL}, 'front-right', 2.5, 'fade', false,
      {assemble: 'center', assembleOrder: 'around', linkPrevious: true}),
    frame('Render đầy đủ', 'render', {...ALL}, 'iso', 1.6, 'fade', false),
  ],
  // Lưới CAD kỹ thuật: cho khách thích xem cấu trúc, 6.4s
  wire: () => [
    frame('Lưới vàng', 'wire', mask('metal')),
    frame('Lưới thêm đá', 'wire', {...ALL}),
    frame('CAD đặc', 'cad', {...ALL}),
    frame('Render đầy đủ', 'render', {...ALL}),
  ],
};
const frames = cfg.frames || (PRESETS[cfg.preset] ? PRESETS[cfg.preset]() : null);
if (cfg.mode === 'story' && !frames) {
  console.error('Preset không rõ: ' + cfg.preset + ' (có: ' + Object.keys(PRESETS).join(', ') + ')');
  process.exit(2);
}

// ---------- Máy chủ tĩnh cho dist/ ----------
const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml'};
function findDist() {
  if (cfg.dist) return cfg.dist;
  // Bố cục repo: <repo>/.agents/skills/jewelry-3d-video/scripts/ -> <repo>/dist
  const repoDist = path.resolve(SKILL_DIR, '..', '..', '..', 'dist');
  if (existsSync(path.join(repoDist, 'index.html'))) return repoDist;
  const cwdDist = path.resolve(process.cwd(), 'dist');
  if (existsSync(path.join(cwdDist, 'index.html'))) return cwdDist;
  return null;
}
async function serveDist(dist) {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const file = path.join(dist, rel);
      if (!file.startsWith(dist)) { res.writeHead(403).end(); return; }
      const data = await readFile(file);
      res.writeHead(200, {'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store'});
      res.end(data);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {server, url: `http://127.0.0.1:${server.address().port}/`};
}

// ---------- Playwright ----------
let chromium;
try {
  ({chromium} = await import('playwright'));
} catch {
  console.error('Chưa có Playwright. Cài một lần: npm i -D playwright && npx playwright install chromium');
  process.exit(3);
}
async function launch() {
  const base = {headless: !cfg.headed, args: cfg.swiftshader ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []};
  for (const channel of ['chrome', 'msedge', undefined]) {
    try { return await chromium.launch(channel ? {...base, channel} : base); }
    catch { /* thử kênh tiếp theo */ }
  }
  throw new Error('Không mở được trình duyệt nào (chrome/msedge/chromium). Chạy: npx playwright install chromium');
}

const warnings = [];
let server = null, pageUrl = cfg.url;
if (!pageUrl) {
  const dist = findDist();
  if (dist) {
    ({server, url: pageUrl} = await serveDist(dist));
  } else {
    // P0 (Codex audit 31/12/2026): không tự gửi CAD lên bản live lưu file.
    throw new Error('Không tìm thấy dist/ local. Skill chỉ chạy local để CAD không rời máy; muốn dùng bản live (lưu lại file 3D trên máy chủ) thì chỉ định rõ --url ' + LIVE_URL);
  }
}

const browser = await launch();
try {
  const context = await browser.newContext({acceptDownloads: true, viewport: {width: 1440, height: 900}});
  const page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') warnings.push('console: ' + m.text().slice(0, 200)); });
  page.on('crash', () => console.error('[render] Trang trình duyệt bị crash (thường do hết RAM/GPU với mesh nặng). Thử --quality 720, --gem-mode fast, rút ngắn timeline, hoặc chạy máy có GPU thật.'));
  if (frames) {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value),
      [STORAGE_KEY, JSON.stringify(frames)]);
  }
  await page.goto(pageUrl, {waitUntil: 'domcontentloaded', timeout: 60000});
  // Chờ engine khởi tạo xong (mô hình mẫu nạp sẵn)
  await page.waitForFunction(() => {
    const s = document.getElementById('stats')?.textContent || '';
    return s.includes('tam giác');
  }, null, {timeout: 60000});

  if (cfg.input) {
    const base = path.basename(cfg.input);
    await page.setInputFiles('#file', cfg.input);
    await page.waitForFunction(name => {
      const fn = document.getElementById('file-name')?.textContent || '';
      const err = document.getElementById('err')?.textContent || '';
      return fn.includes(name.replace(/\.[^.]+$/, '')) || err.length > 0;
    }, base, {timeout: 180000});
    const err = await page.textContent('#err');
    if (err && err.trim()) throw new Error('Engine báo lỗi khi mở file: ' + err.trim());
    // Chờ nạp xong hẳn: nút mở file bật lại, loading ẩn
    await page.waitForFunction(() =>
      document.getElementById('loading')?.hidden && !document.getElementById('upload')?.disabled,
      null, {timeout: 180000});
  }

  const modelInfo = {
    fileName: (await page.textContent('#file-name'))?.trim(),
    stats: (await page.textContent('#stats'))?.trim(),
    materials: (await page.textContent('#material-summary'))?.trim(),
    weights: await page.evaluate(() => window.__jewelWeights || null),
  };
  const notice0 = (await page.textContent('#notice'))?.trim();
  if (notice0 && /kiểm tra|thiếu|cảnh báo/i.test(notice0)) warnings.push(notice0);

  // Đổi vật liệu theo nhóm: chọn các dòng có nhãn vật liệu khớp rồi bấm swatch.
  async function applyMaterial(kind, value) {
    const metalLabels = ['Vàng trắng', 'Vàng vàng', 'Vàng hồng', 'Kim loại gốc'];
    const gemLabels = ['Kim cương', 'Ruby', 'Emerald', 'Sapphire'];
    const wanted = kind === 'metal' ? metalLabels : gemLabels;
    const picked = await page.evaluate((labels) => {
      let n = 0;
      document.querySelectorAll('#objects .object').forEach(row => {
        const tag = row.querySelector('.material-tag')?.textContent || '';
        const parts = tag.split('/').map(s => s.trim());
        // Chỉ chọn dòng thuần một loại (không lẫn kim loại + đá) để không đổi nhầm.
        if (parts.length && parts.every(p => labels.includes(p))) {
          const box = row.querySelector('input[type=checkbox]');
          if (box && !box.checked) { box.click(); n++; }
        }
      });
      return n;
    }, wanted);
    if (!picked) { warnings.push(`Không tìm thấy nhóm ${kind} thuần để đổi sang ${value}; giữ vật liệu gốc.`); return; }
    await page.click(`[data-mat="${value}"]`);
    await page.click('#clear');
  }
  if (cfg.metal) await applyMaterial('metal', cfg.metal);
  if (cfg.gem) await applyMaterial('gem', cfg.gem);

  if (cfg.bg) {
    if (cfg.bg === 'transparent') await page.click('[data-bg="transparent"]');
    else await page.evaluate(c => {
      const input = document.getElementById('bgcolor');
      input.value = c; input.dispatchEvent(new Event('input', {bubbles: true}));
    }, cfg.bg);
  }
  if (cfg.light) await page.selectOption('#light', cfg.light);
  if (cfg.gemMode) await page.selectOption('#gem-mode', cfg.gemMode);
  if (cfg.alpha) await page.evaluate(() => { const el = document.getElementById('video-alpha'); if (el && !el.checked) { el.checked = true; el.dispatchEvent(new Event('change')); } });
  if (!cfg.hud) {
    // Checkbox nằm trong khối hidden nên page.uncheck chờ timeout; gán trực tiếp.
    await page.evaluate(() => {
      for (const id of ['stage-hud', 'stage-gizmo']) {
        const el = document.getElementById(id);
        if (el && el.checked) { el.checked = false; el.dispatchEvent(new Event('change')); }
      }
    });
  }
  const setRange = async (id, v) => {
    if (v == null) return;
    await page.evaluate(([i, val]) => {
      const el = document.getElementById(i);
      el.value = val; el.dispatchEvent(new Event('input', {bubbles: true}));
    }, [id, String(v)]);
  };
  await setRange('exposure', cfg.exposure);
  await setRange('gem-brightness', cfg.gemBrightness);
  await setRange('facet-contrast', cfg.facetContrast);

  await page.selectOption('#video-mode', cfg.mode);
  await page.selectOption('#video-aspect', cfg.aspect);
  await page.selectOption('#video-quality', cfg.quality);
  await page.selectOption('#video-fps', cfg.fps);
  await page.selectOption('#video-format', cfg.format);
  if (cfg.mode === 'render360') await page.selectOption('#video-seconds', cfg.seconds);
  const spec = (await page.textContent('#video-spec'))?.trim();

  await mkdir(path.dirname(path.resolve(cfg.out)), {recursive: true});
  const downloadPromise = page.waitForEvent('download', {timeout: cfg.timeoutMin * 60000});
  await page.click('#export-video');
  const download = await downloadPromise;
  const suggested = download.suggestedFilename();
  // Giữ đuôi file thật của engine (mp4/webm) nếu --out ghi khác
  let outPath = cfg.out;
  const realExt = path.extname(suggested);
  if (realExt && path.extname(outPath).toLowerCase() !== realExt.toLowerCase()) {
    outPath = outPath.replace(/\.[^.]+$/, '') + realExt;
    warnings.push(`Định dạng thật là ${realExt}, đã lưu thành ${path.basename(outPath)}`);
  }
  await download.saveAs(outPath);
  if (cfg.mov && cfg.alpha) {
    const { execFileSync } = await import('node:child_process');
    const movPath = outPath.replace(/\.[^.]+$/, '') + '.mov';
    execFileSync('ffmpeg', ['-y', '-c:v', 'libvpx-vp9', '-i', outPath, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', movPath], { stdio: 'inherit' });
    warnings.push('Đã đổi sang MOV ProRes 4444 alpha cho CapCut: ' + path.basename(movPath));
    outPath = movPath;
  }
  const size = (await stat(outPath)).size;
  const notice = (await page.textContent('#notice'))?.trim();

  console.log(JSON.stringify({
    ok: true, out: path.resolve(outPath), bytes: size, spec,
    mode: cfg.mode, preset: cfg.mode === 'story' ? cfg.preset : null,
    aspect: cfg.aspect, quality: cfg.quality, fps: cfg.fps,
    model: modelInfo, notice, warnings,
  }, null, 2));
} finally {
  await browser.close().catch(() => {});
  if (server) server.close();
}
