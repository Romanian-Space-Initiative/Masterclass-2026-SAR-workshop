// Working with SAR Data: Sentinel-1 flood mapping
// Earth Engine Code Editor version of the Colab notebook.
// ROSPIN Satellite Data Processing Masterclass 2026, Workshop 3, 26 November 2026.
//
// How to use: paste into https://code.earthengine.google.com, press Run,
// read the Console, then change the settings block and run again.

// ---------------------------------------------------------------- settings
var CASES = {
  thessaly: {
    name: 'Thessaly, Storm Daniel, September 2023',
    bbox: [21.80, 39.25, 22.55, 39.70],          // west, south, east, north
    before: ['2023-08-01', '2023-09-01'],
    after: ['2023-09-06', '2023-09-30']
  },
  galati: {
    name: 'Galati, Storm Boris, September 2024',
    bbox: [27.55, 45.50, 27.95, 45.85],
    before: ['2024-08-10', '2024-09-13'],
    after: ['2024-09-14', '2024-09-24']
  }
};

var CASE = CASES.thessaly;   // or CASES.galati
var AFTER_DAY = '2023-09-07'; // date of the pass to map (see the list printed in the Console)
var REL_ORBIT = 102;          // relative orbit of that pass
var POL = 'VH';               // 'VH' or 'VV'
var DROP_DB = 3;              // a pixel must have fallen by at least this many dB
var WATER_DB = -22;           // and must now be darker than this (about -22 for VH, -16 for VV)
var RADIUS_M = 50;            // speckle filter radius in metres

// Galati, first pass after the flood began: CASE = CASES.galati, AFTER_DAY = '2024-09-14', REL_ORBIT = 109

// ---------------------------------------------------------------- helpers
function box(b) { return ee.Geometry.BBox(b[0], b[1], b[2], b[3]); }

// Sentinel-1 IW scenes with both VV and VH over an area and a time window.
function getS1(aoi, start, end, relOrbit) {
  var col = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(start, end)
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'));
  if (relOrbit !== undefined && relOrbit !== null) {
    col = col.filter(ee.Filter.eq('relativeOrbitNumber_start', relOrbit));
  }
  return col;
}

// Print one line per satellite pass.
function listPasses(col, title) {
  ee.Dictionary({
    id: col.aggregate_array('system:index'),
    time: col.aggregate_array('system:time_start'),
    pass: col.aggregate_array('orbitProperties_pass'),
    rel: col.aggregate_array('relativeOrbitNumber_start')
  }).evaluate(function(d, err) {
    if (err) { print(title + ': ' + err); return; }
    var seen = {};
    var lines = [];
    for (var i = 0; i < d.id.length; i++) {
      var t = new Date(d.time[i]).toISOString();
      var key = t.slice(0, 10) + '_' + d.rel[i];
      if (seen[key]) { continue; }
      seen[key] = true;
      lines.push(t.slice(0, 10) + '  ' + t.slice(11, 16) + ' UTC  ' + d.pass[i] + '  orbit ' + d.rel[i] + '  ' + d.id[i].slice(0, 3));
    }
    lines.sort();
    print(title + ' (' + lines.length + ' passes)');
    lines.forEach(function(line) { print('   ' + line); });
  });
}

// Decibels <-> linear power. Always average in linear power.
function toLinear(db) { return ee.Image(10).pow(db.divide(10)).rename(db.bandNames()); }
function toDb(lin) { return lin.log10().multiply(10); }

// Mean (boxcar) speckle filter.
function boxcar(db, radiusM) {
  return toDb(toLinear(db).focal_mean(radiusM, 'square', 'meters')).rename(db.bandNames());
}

// 1 where backscatter fell by at least dropDb AND is now below waterDb.
function floodMask(beforeDb, afterDb, dropDb, waterDb) {
  return afterDb.subtract(beforeDb).lt(-Math.abs(dropDb)).and(afterDb.lt(waterDb)).rename('flood');
}

// Remove permanent water, steep slopes and tiny isolated patches.
function refine(flood01, bbox) {
  var seasonality = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('seasonality');
  var permanent = seasonality.gte(10).unmask(0);
  var slope = ee.Terrain.slope(ee.Image('USGS/SRTMGL1_003'));
  var kept = flood01.and(permanent.not()).and(slope.lt(5)).selfMask();
  kept = kept.updateMask(kept.connectedPixelCount().gte(8));
  return kept.unmask(0).clip(box(bbox)).rename('flood');
}

// Print the area of a 0/1 mask in hectares.
function printAreaHa(mask01, bbox, label) {
  ee.Number(mask01.multiply(ee.Image.pixelArea()).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: box(bbox), scale: 30, maxPixels: 1e10, tileScale: 4
  }).values().get(0)).divide(10000).evaluate(function(v, err) {
    print(label + ': ' + (err ? err : Math.round(v).toLocaleString('en-US') + ' ha'));
  });
}

// ---------------------------------------------------------------- run
var aoi = box(CASE.bbox);
print(CASE.name);
listPasses(getS1(aoi, CASE.after[0], CASE.after[1]), 'Passes in the AFTER window');

var beforeCol = getS1(aoi, CASE.before[0], CASE.before[1], REL_ORBIT);
var afterCol = getS1(aoi, AFTER_DAY, ee.Date(AFTER_DAY).advance(1, 'day'), REL_ORBIT);
listPasses(beforeCol, 'BEFORE passes of orbit ' + REL_ORBIT);

var beforeRaw = beforeCol.select(POL).median().clip(aoi);
var afterRaw = afterCol.select(POL).mosaic().clip(aoi);

afterRaw.mask().reduceRegion(ee.Reducer.mean(), aoi, 200).values().get(0).evaluate(function(v) {
  print('The ' + AFTER_DAY + ' pass covers ' + Math.round(100 * (v || 0)) + '% of the area');
});

var before = boxcar(beforeRaw, RADIUS_M);
var after = boxcar(afterRaw, RADIUS_M);
var change = after.subtract(before);
var floodRaw = floodMask(before, after, DROP_DB, WATER_DB);
var flood = refine(floodRaw, CASE.bbox);
var cropland = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').eq(40);

printAreaHa(floodRaw, CASE.bbox, 'Raw mask');
printAreaHa(flood, CASE.bbox, 'Refined flood mask');
printAreaHa(flood.and(cropland), CASE.bbox, 'Flooded cropland');

// ---------------------------------------------------------------- map
var vis = POL === 'VV' ? {min: -25, max: 0} : {min: -30, max: -5};
Map.centerObject(aoi, 10);
Map.addLayer(beforeRaw, vis, 'Before, raw (speckle)', false);
Map.addLayer(before, vis, 'Before ' + POL);
Map.addLayer(after, vis, 'After ' + POL + ' ' + AFTER_DAY);
Map.addLayer(change, {min: -8, max: 8, palette: ['b2182b', 'f7f7f7', '2166ac']}, 'Change in dB (red = darker now)', false);
Map.addLayer(floodRaw.selfMask(), {palette: ['ffd400']}, 'Raw mask', false);
Map.addLayer(flood.selfMask(), {palette: ['00b7ff']}, 'Flood mask');
Map.addLayer(flood.and(cropland).selfMask(), {palette: ['ff7f00']}, 'Flooded cropland', false);
