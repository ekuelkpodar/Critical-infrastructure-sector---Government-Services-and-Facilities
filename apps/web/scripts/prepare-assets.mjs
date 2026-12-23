// Builds the state boundaries used by the choropleth from us-atlas (derived from U.S. Census Bureau
// cartographic boundary files, public domain). The pre-projected Albers USA composite is used so Alaska and
// Hawaii appear as insets; its pixel coordinates are rescaled into a small pseudo lon/lat box near the
// equator, where Web Mercator distortion is negligible. The coordinates are therefore NOT real positions.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve("us-atlas/states-albers-10m.json"), "utf8"));
const fc = feature(topo, topo.objects.states);
const conv = (c) => (typeof c[0] === "number" ? [Math.round(((c[0] - 487.5) / 50) * 1e4) / 1e4, Math.round((-(c[1] - 305) / 50) * 1e4) / 1e4] : c.map(conv));
fc.features = fc.features
  .filter((f) => Number(f.id) <= 56)
  .map((f) => ({ type: "Feature", id: Number(f.id), properties: { fips: String(f.id).padStart(2, "0"), name: f.properties.name }, geometry: { ...f.geometry, coordinates: conv(f.geometry.coordinates) } }));
mkdirSync(new URL("../public/", import.meta.url), { recursive: true });   // absent in a fresh clone: its contents are generated
writeFileSync(new URL("../public/us-states.geojson", import.meta.url), JSON.stringify(fc));
console.log(`wrote ${fc.features.length} states`);

// MapLibre GL 6 loads its worker from a URL. Serve it from our own origin so the map needs no CDN and the
// Content-Security-Policy can stay at worker-src 'self'.
const worker = new URL("../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url);
mkdirSync(new URL("../public/vendor/", import.meta.url), { recursive: true });
copyFileSync(worker, new URL("../public/vendor/maplibre-gl-worker.mjs", import.meta.url));
console.log("copied maplibre worker");
