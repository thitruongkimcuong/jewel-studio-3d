# Jewel Studio 3D

**Free in-browser jewelry CAD viewer and renderer.** Open a Rhino `.3dm`, `.glb`, `.gltf`, `.obj` or `.stl` file and turn it into presentation images and turntable videos — no install, no GPU server, everything renders locally with WebGL2.

**▶ Try it live:** https://thitruongkimcuong.com/render3d/
**Mirror (GitHub Pages):** https://thitruongkimcuong.github.io/jewel-studio-3d/

![Jewel Studio 3D workspace](demo.png)

## Why

Jewelry CAD lives in Rhino, but showing a design to a client usually means screenshots from the CAD viewport or a long offline render. Jewel Studio 3D closes that gap in the browser: load the file, pick materials, and export a clean image or video in seconds.

## Features

- **Formats:** Rhino `.3dm` (via Rhino3dm / openNURBS WASM), `.glb`, `.gltf`, `.obj`, `.stl`
- **Gemstone ray tracing:** custom GPU shader with BVH traversal over the original facets — Fresnel transmission, total internal reflection (up to 10 internal hits), wavelength-dependent dispersion for diamond, ruby, emerald and sapphire
- **Metals:** white / yellow / rose gold PBR materials with studio environment lighting and crease-angle normal smoothing that preserves original geometry
- **Timeline frames:** build a presentation sequence — pencil sketch → solid CAD → full render — with per-frame camera poses and smooth transitions
- **Export:** transparent PNG up to 3072×3072, turntable MP4/WebM (9:16, 16:9, 1:1; 720/1080p; 24/30fps) encoded with WebCodecs
- **Scene tools:** Rhino groups/layers, per-object show/hide, auto material detection from object names, CPU fallback renderer when WebGL2 is unavailable
- **Privacy:** rendering happens on your device. On the hosted demo, files you open are also stored by the site operator to improve the tool — run it locally if you need fully offline handling.

## Run locally

```bash
git clone https://github.com/thitruongkimcuong/jewel-studio-3d.git
cd jewel-studio-3d/dist
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works. A WebGL2-capable browser is recommended for the gemstone ray shader.

## Tech

- [Three.js](https://threejs.org/) r180 (MIT)
- [Rhino3dm](https://github.com/mcneel/rhino3dm) 8.17.0 (Rhino / openNURBS) for `.3dm` import — reads existing render meshes, no NURBS tessellation
- Custom GLSL gem shader + BVH, WebCodecs video export, mp4/webm muxers

## License

Source is shared for learning and evaluation. Third-party libraries keep their own licenses (Three.js MIT; Rhino3dm per McNeel terms — see `dist/vendor/*/LICENSE`).

## Development history

Private browser-local prototype. Uses Three.js r180 (MIT) and Rhino3dm 8.17.0 (Rhino/openNURBS). The included viewer is an original CAD preview interface, not a clone of any proprietary renderer.
- Three.js physical materials, reflection environment, exposure, orbit controls, transparent PNG.
- CPU fallback is approximate and supports up to 250k triangles; browser WebGL2 is required for material transmission/refraction. No server GPU, path tracing or full photorealistic diamond simulation.
- Rhino 3DM importer reads existing render meshes; no NURBS tessellation. STL and OBJ are assumed Z-up. GLB preserves Y-up; GLTF must be self-contained. Imported geometry must be checked against original. No CAD upload to a backend. Model files and settings are not stored.
- Test fixtures in qa/ are synthetic, not customer designs.

## Prototype 02
- Rhino native groups first, then normalized object names, with distinct layer/name/individual views. Supports hidden layers, per-row show/hide, scene-only deletion and undo. Geometry and original CAD are never edited. Group membership can overlap.
- Diamond GPU shader traverses a BVH built from original mesh facets with Fresnel transmission, total internal reflection (up to 10 internal hits) and wavelength-dependent IOR; procedural HDR studio illumination. Requires closed, properly oriented gemstone mesh and WebGL2, approximate local object-space ray tracing, not full scene/offline path tracing. Fast mode preserves the prior physical material and CPU fallback is only preview.
- Verified using synthetic Rhino file (6 mesh objects, 1 initially hidden layer, 1 group, 2 similarly named objects), tested group material, show/hide, deletion, undo, and visible bounds. Native GLES 3.2 Mesa software shader compile/link/render passed with generated BVH textures, actual diamond test geometry, GL error 0; browser cloud lacks WebGL2 so browser GPU and the user's actual CAD still need testing.

## Prototype 03
- Local video turntable rendering; 9:16, 16:9 and 1:1; 720/1080p; 3–15 sec; 24/30fps; H.264 MP4 prioritized, VP9/VP8 WebM fallback. WebCodecs encodes one timestamped frame per rotation step; MediaRecorder is real-time fallback. No audio, no CAD upload, transparent background temporarily white; visibility/material/lighting respected. Progress and cancel restore original scene. Tested Chrome CPU preview: 720×1280 H.264 MP4 3.000 sec, 72 frames/24fps, and 720×720 VP9 WebM 72 frames/24fps; cancel returned normal workspace. Browser GPU and phone performance still unverified.

## Prototype 04 (Muse QA follow-up)
- Auto material from unambiguous object/layer/group/material names; compact closed nearly-convex faceted mesh heuristic only as estimate; uncertain generic CAD defaults to white metal with warning, authored GLB PBR kept when suitable. Backdrop is not auto-deleted. No automatic splitting of mixed STL.
- Angle-weighted crease normals for inferred/selected metal, defaults 55°, controls 20–80°. Weld only for normal calculation; original coordinates and triangles preserved. Mesh above 500k triangles retains source normals (label). Gemstone facets are unchanged.
- Ruby, emerald, sapphire join diamond BVH ray shader. Beer-Lambert absorption along internal segments with adjustable saturation/density, neutral Fresnel surface; white background studio bounce updated. Real optical model approximation, not spectroscopic calibration.
- Missing or partial Rhino render mesh warnings; instruct Shaded/Rendered save-copy without Save Small/Save Geometry Only or export GLB/OBJ. No NURBS tessellation. On failed import prior scene is retained and labelled. Blocks/nested instances not verified.
- Desktop fixed-height viewport, independent sidebar scroll, fit using projected bounds, highlight selected exact mesh edges instead of world AABB. Phone GPU and outline rendering still require Muse review.
- Verified local browser CPU synthetic OBJ 3,168 triangles auto MetalBand/RubyGem, material label Ruby/emerald, selected crease controls, whole viewport, missing 3DM (unmeshed Brep), partial 3DM (1/2 mesh, exact one missing warning). PNG 3072x3072 RGBA and 720x1280 H264 3s 24fps 72 frames regression pass. Native Mesa GLES compiled and rendered 4 gem shader materials with no GL error. Node tests confirmed coordinate/triangle preservation and cube sharp normals. Browser GPU metal appearance, mobile, real 3DM/GLB/STL and RMJ parity not established.

## Prototype 05 (V5, Muse QA)
- Metal: scale-aware neighbor-cell weld for angle-weighted crease normals (source vertices unchanged); smooth software renderer uses perspective-correct per-pixel normals, depth buffer and sub-LSB ordered dither rather than flat per-triangle paint. WebGL PBR materials dither, studio PMREM 512 desktop / 256 mobile, optional 1024 high-quality export; 2x tile supersampling with overlap for ray/opaque scene, full-frame fallback for screen-space transmission. CPU is not a ray tracer.
- QA same synthetic 3072 rose-gold ring, same geometry/camera, V4 CPU vs V5 CPU: interior mask, 242,459 horizontal/vertical adjacent pairs, luminance jump >4/255 went from 5.563% to 0.116% (~48x reduction); p99 15.99 to 2.93. No blur. Real CAD and browser GPU quality/SS require Muse validation.
- Packed Float32 BVH positions support GLB interleaved accessors; closed oriented mesh validation, open mesh fallback physical with reason; source tint preserved for matching GLB colors, original PBR metal counted. Name Diamond_Emerald is diamond (emerald cut), not automatic green emerald.
- STL splits disconnected edge-connected components with positional IDs (not modified positions), up to 600k triangles and 1500 components; estimates material, joined geometry not guessed split.
- Rhino recursive block instantiation applies exact composed matrices, definition-only meshes never rendered at origin; retains layers of parent insertion/member, overlap counts, independent visibility. Synthetic two-level fixture exact anchors (10,22,0),(22,0,0), marker offsets correct; parent hide one, member hide both, restore semantics pass. Source rows and references/defs, annotation/missing status, raw tri/quad/face and triangle-equivalent, unique decoded vs expanded vs visible tris, hidden auxiliary, anonymized import report. TextDot fixture omitted correctly; User Layer auxiliary hidden by default, not GPU drawn, no normal smoothing/BVH; excluded from default frame. Optional selection outline off, thin if enabled. Hidden auxiliaries still decoded in memory for reversible show/hide.
- V5 OBJ/GLB/STL/3DM QA local CPU, correct named material/class, split face conservation, exact nested coordinates, PNG 3072 and MP4 720x1280/24fps/3s/72 frames, native BVH shader compile/render and topology tests; actual customer 3DM/3072 GPU has not been verified here.

## Prototype 07 · Timeline CAD
- Four stages from the same source mesh and camera: metal wire; stone/prong wire addition; solid CAD green/red/yellow; original V6 renderer. Preview play/pause/scrub, semantic stage layer checkboxes, optional perspective HUD and projected XYZ orientation indicator. Gizmo is display only, not a geometry editing tool.
- Wire view draws sampled real mesh edges, not regenerated Rhino NURBS isocurves; high density is reduced for performance. A prong must be a named/separate mesh to classify independently. No fabricated geometry or actual fabrication sequence is inferred.
- Command shows the selected visible stone or largest shown stone plus approximate maximum local bounding-box extent, taking account of instance scaling before display normalization. Rhino model units are read from the source, glTF uses metres, STL/OBJ/demo remain unknown units. BBox is not a grading report diameter.
- Story and individual phase video exports reuse the existing browser encoder, with real frame composition and smooth crossfades. No server rendering; 9:16, 1:1, 16:9, 720/1080p, 24/30fps. Normal 360° output and still image exports remain available. Layer toggles in stage mode do not alter the stored source visibility.

## Prototype 08 · Video export recovery
- MP4 prefers software H.264 encoding then default hardware selection; never flushes the encoder mid-stream. Bounded queue wait/final flush, cancel polling, exact encoded frame count, WebM/MediaRecorder fallback in Auto, CPU-backed frame staging.
- Windows screenshot shown at 9/192 frames (5%); old code began flushing at queue >8. The fix addresses that plausible deadlock; real Windows confirmation remains necessary.

## Prototype 09 · Pencil sketch on real geometry
- Default stage 01/02 is graphite on paper, not mesh triangles. Hidden surfaces are suppressed with a depth buffer; silhouettes, genuine occlusion boundaries and gemstone facet normals drive the contour. Smooth normal shading and deterministic grain/hatching; the original geometry and final render engine are unchanged. The user can switch back to the CAD wire mode.
- Sketch uses a bounded CPU raster (900 px long edge for responsive previews/video, upscaled afterward), no model upload or generative image service. Very heavy meshes above 1M visible triangles get an explicit warning. Export stage timeline uses the same style. Verified local CPU browser with actual 3NNU-0258: front and 3/4, stage1/2, old-wire switch, H264 720x1280 8s 24fps 192 frames. Windows GPU QA pending.

## Prototype 10 · Pairwise wipe and diamond table contrast
- Manual stage pair 01↔02, 02↔03, 03↔04: both full-camera passes composited at an integer pixel column; mouse/touch/keyboard, exact endpoints. Video timeline defaults to 3 moving left/right wipes, with old crossfade selectable. Each phase shares the same camera and material role masks.
- Ray-traced gemstones use angular separated overhead softboxes, center reflection card, a small glint strip, camera-direction-dependent studio occlusion and RGB-preserving highlight shoulder. User can adjust gemstone brightness and facet contrast on Ray; settings shared by preview, stage 04 and exports. GPU ray settings are disabled on CPU fallback.
- Reproduced blown-out top on actual built-in round brilliant geometry in native Mesa GLES with identical camera, white environment bounce, ACES and shader/BVH. Center 100px disk all channels >=245 fell from 89.57% to 0.00%; luma standard deviation 5.70→43.92, P10/P50/P90 239/250/250→111/172/222. Front view and ruby/emerald/sapphire meter-scale shader compiled/rendered without GL error. Native test is not real Windows WebGL UI validation.
- Rear metal wire is muted orange rather than cyan. Gizmo stage 01 uses visible model center/selected metal, stage 04 selected or largest stone. Perspective and Command restored in stage 04 when HUD on; pencil stage can hide gizmo for clean paper.

## Prototype 11 · Free edit timeline
- Initial five frames: sketch metal, solid CAD metal+prongs, solid CAD full, render metal+prongs, render full. Up to 30 frames, independent clip name, mode (pencil/wire/CAD/render), metal/prong/main/accent/unknown/aux masks, angle preset or saved custom pose (direction/relative target and zoom), duration 0.5–30 seconds, outgoing wipe/fade/cut and optional 22.5° slow camera orbit. Drag grips or move buttons, add, duplicate, delete, reset confirm. Play and seek over exact cumulative duration. Compare adjacent frames by manual same-camera divider. At transition the camera direction and target interpolate, retaining the same projection for both sides.
- The timeline and per-file manual stone assignments live in browser localStorage; no CAD bytes or geometry are persisted or sent server-side. Global render materials and lighting are shared by render frames. Explicit frame auxiliary inclusion is temporary, deleted geometry and global-hidden product parts stay excluded. Main/melee inferred conservatively from names and relative bounding-box dimensions, similar-size stones marked Unsorted; group selection can override and reset. Real file 3NNU-0258 auto classified 1 main + 2 accent; manual override and Auto restored.
- Timeline MP4 duration uses sum of clip durations (max export 120 seconds); single frame and normal 360 exports retained, ratios 9:16/1:1/16:9. Independent frame PNG uses its own camera/mask and selected PNG size; pencil raster is capped 900px long edge and upscaled, while regular existing Studio HD photo remains unchanged. User can disable HUD/Gizmo.
- Browser QA with 3NNU-0258: actual five stages visible; separately tested 6th frame duplication/name/2.2s/top/cut, drag 4→2, add/remove, reload saved timeline, reset five, layer masks and main/melee override, custom camera save/restoration, pair endpoints, PNG frame 1080x1080, timeline MP4 720x1280 H264 24fps/8.000s/192 frames (two transitions varied and final orbit). CPU preview; real GPU/WebGL and mobile touch QA pending. Unit timeline tests in qa/check-v11-timeline.mjs.
- Follow-up QA: clicking Play while frame five selected starts at 0.0; playback ended at 8.0 s with Play paused. Selected-frame exports at 720×720 and 1280×720, 24 fps, 38 frames (1.583s, nearest frame to 1.6s) passed.

## Prototype 12 — camera continuity
- Per-frame **Góc đầu nối frame trước** and bulk **Nối góc toàn timeline**. First clip always uses its own saved preset/custom angle. The bulk checkbox is mixed when only some later frames link; an individual frame can override. Linking does not erase the clip's independent saved angle.
- All camera paths (clip selection, seek, play, adjacent compare, current-frame PNG, selected-only MP4 and full timeline MP4) evaluate the same ordered chain at the output aspect ratio. Each linked start inherits the exact previous endpoint direction, target, distance and fit radius, even after preceding rotation or reorder. The wipe/fade uses a shared camera moving from that endpoint; no extra camera blend. Independent clips preserve existing camera transition interpolation. Orbit is 22.5° per 1.6s (constant angular speed), so changing the predecessor duration changes its endpoint if orbit is enabled; no orbit means no angle change. The absolute fit distance can differ across output aspect ratios, but the join is exact within each aspect ratio.
- Existing V11 timeline and manual stone settings are retained browser-locally. Turn linking off to restore the stored original angle. Saved custom angles remain normalized to model bounds. No changes to V11 CAD import, materials, gem shaders, or render engine.
- QA: `node qa/check-v12-camera.mjs` 80 exact continuity checks across portrait/square/landscape/desktop including wipe/fade/cut, reorder, duration and saved pose. Actual 3DM private browser CPU preview: 2 clips (CAD 2.4s → Render 2.6s), shared 9:16 MP4 720×1280 H.264 24fps 120 frames 5.000s, selected-only MP4 62 frames, selected PNG 1080² RGBA. Checked per-frame/global toggles, mixed state, original preset retained, seek, playback end and reload. Actual GPU and mobile remain to QA.

## Prototype 13 — prevent live-view camera drift
- V12 mathematical endpoint was already continuous in a controlled 1.6s same-CAD test, but free OrbitControls auto-rotation/damping could keep changing the actual paused/scrubbed view independently of timeline time. Clicking another clip then restores its computed angle, producing a visible jump. Exact cause on Muse's machine is not independently known.
- V13 makes the timeline camera authoritative on every drawn locked preview (selection, seek, playback, pause, endpoint). Studio-only 360° spin is disabled in timeline; per-frame slow orbit remains unchanged. No residual damping is applied to timeline playback/seek. For independent clip start, deliberate drag/zoom still unlocks a temporary inspection and can save a custom angle; linked clip start remains locked. Manual compare keeps a shared camera and can be inspected. Export uses shared evaluator as before, with orbit based on elapsed seconds and exact predecessor duration.
- New **Cuối frame** button shows the precise endpoint without switching clips; timeline clock now shows milliseconds and camera readout shows actual azimuth/elevation, with position/target/distance/quaternion in its tooltip. This makes visual QA independent from rounded time. Versioned module imports prevent mixed cached V12/V13 camera code.
- On actual private 3NNU-0258, CAD-to-CAD with identical masks to isolate view: Bên with slow orbit (90°) → exact end/start 112.5° at 1.6s, 125.15625° at 2.5s, 146.25° at 4s. Position/target/distance/quaternion max absolute difference=0 in all three browser checks. At slider 499→500 (1.5968→1.6000s on 3.2s timeline) 112.455°→112.5° across cut/wipe/fade. Disable link restores independent 0°; play to end remains 112.5° with second orbit off. Actual MP4 720×1280 24fps 77 frames (3.208333s, nearest frame to 3.2s). Browser CPU, GPU/mobile still independent QA. `node qa/check-v13-boundary.mjs` adds 216 checks.
