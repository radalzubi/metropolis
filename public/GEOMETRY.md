# East River camera

The [interactive case](https://radalzubi.github.io/radalzubi/metropolis/index.html) and [isolated view](../lab/harbor.html) use the same renderer. Drag across the span or use arrows and + / −. Home resets. Select a lighting study, or scrub the city clock to follow it. The first view deliberately uses blue hour even at 08:00. Red lamps mark a simulated closure. The moving points are illustrative. Their density follows modeled hourly use divided by capacity. Both directions use the same pooled value. They stop at closure. The home and isolated views use a decorative preset.

## Rebuild the mesh

From the Metropolis root with Python and Shapely 2.2.0, run the following. A populated directory reruns offline. Public feeds change. The committed [mesh](../lab/harbor.js) freezes this version.

```sh
python3 -B public/geometry.py /tmp/nyc-geometry
git diff --exit-code lab/harbor.js
python3 -m http.server 8234 --bind 127.0.0.1 --directory lab
# In another terminal, using Playwright and Chromium
python3 sky_browser.py
```

[Geometry compiler](geometry.py) queries [NYC Building Footprints](https://data.cityofnewyork.us/d/5zhs-2jue) and [NYC OTI](https://services6.arcgis.com/yG5s3afENB5iO9fj/ArcGIS/rest/services/) Hydrography 8, Shoreline 21, Hydro Structure 7 and Transport Structure 25, all 2022 layers. It logs these SHA-256 values for the December 25 UTC inputs.

```
blocks 59ef623054bc3b641fab0d7da5ce4849e2ac62748aeeab976c17ffe590040dab
Hydrography_2022 35759cec1aa8443e501c88c4dbe03f94e3ede8172f465d501a0aa535809b7a4d
Shoreline_2022 a69a399625f756c0c5ae617e216cd338658030a61ca581c693521f41a54152e6
Hydro_Structure_2022 55567944ae40365afaf4c0b38a299aa12148a805fe968b23df19fbcdd8568428
Transport_Structure_2022 caf2b731eee521b34709c702124d360e6780df7b2a37c7877d39c418fe6ee398
```

Local origin 74° W, 40.705° N. Scale by 84,400 and 111,100 metres per degree, round to metres. Subtract water, keep the Manhattan polygon and triangulate it. Thin short buildings beyond the financial district. Skip 1003 placeholders and missing roof or geometry. Ground defaults to zero if absent. Convert heights and ground elevations from feet. Store 605 exterior rings with DOITT IDs, ground and roof heights, 115 terrain triangles, 42 pier polygons and the shore. Near-shore texture, windows, crowns, setbacks and distant simplification are artistic approximations. Fan triangulation of concave roofs can introduce extra surfaces. The roughly 7 m arch reveal depth is an artistic approximation for legibility.

[Renderer](../lab/skyline.js) treats One WTC (1114961) as a special case. The 429 m city roof measurement is above grade. Model eight tapered facets above a podium, a rotated crown and a separate antenna reaching an architectural height of 1,776 ft. The bridge axis follows two hand-read tower centers within OTI's deck. [NYC DOT](https://www.nyc.gov/html/dot/html/infrastructure/brooklyn-bridge.shtml) gives 1,595.5 ft between towers, 135 ft of clearance at center, five vehicle lanes and a truck ban. The deck skin sits three metres above clearance. Tower height, masonry, stays, approaches and cable curves are reconstructions. Five lanes share one pooled two-way traffic constraint. The scene is unsuitable for navigation or engineering survey.

WebGL draws the mesh into a cached still. With WebGL disabled or lost, a software triangle rasterizer shades a smaller mesh using reciprocal depth, perspective-correct texture coordinates and a per-pixel depth test. Both renderers check the visibility of the light sources against scene depth. The narrowest wires may alias at phone resolutions. Use `?flat=1` to force that path. Reflections sample the still in narrow bands and animate at up to about 20 updates per second. Water pauses offscreen, in hidden tabs or initially under reduced motion. The browser test writes frame intervals, JavaScript work and rebuild times separately. No runtime CDN, token or map service.

## Visual review and budget

Compare the relative positions of the spire, the far tower, the near shoreline and the deck in [Brooklyn Bridge at sunset1](https://commons.wikimedia.org/wiki/File:Brooklyn_Bridge_at_sunset1.jpg) and [Brooklyn Bridge and Skyline](https://commons.wikimedia.org/wiki/File:Brooklyn_Bridge_and_Skyline.jpg). These Brooklyn Bridge Park views informed a framing review only. No image or sampled texture is bundled. The camera position and lens are chosen for the experiment. The near railing and pilings are an approximate foreground study with limited parallax. Warm floor groups and cooler office bands use deterministic material rules. Reflections align to the projected centers of taller buildings, with water distortion applied after shading.

The renderer, mesh and scene CSS together have a 100 KiB uncompressed budget. The map dispatch and controls can initialize before mesh construction. Water targets a 50 ms interval, rebuilding geometry only at initialization. View, lighting and closure changes redraw the scene. Static layers stay cached between frames. The browser check records CPU work and observed intervals separately. Hardware, device pixel ratio and other workloads can dominate presentation time.

The 2022 OTI shoreline in the foreground passes approximately (688, −97) and (762, −112) metres in the local frame. The compact screen-space foreground is an illustration near this bend. The 3D buildings and bridge respond to camera motion independently. Static railings and water highlights are cached, then composited over the moving river.

### Water traffic

The passenger boat, cabin lights, wake and speed are illustrative. They run independently of road closures. Only the moving road lights respond to modeled bridge use. The small hull follows a northeast line in local metres, x = y + 440, drawn through the same camera as the skyline. The generator checks a buffered 10 m strip from (−90, −530) to (650, 210) against unsimplified water and hydro structures, extending beyond both ends of the hull path. This is a visual clearance check, with no claim about navigation or an actual ferry route. The static bridge depth at the horizon clips the passing boat. The near railing is drawn last. Motion starts paused with reduced motion enabled.
