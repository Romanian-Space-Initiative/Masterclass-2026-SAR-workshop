// =====================================================================
// ROSPIN Satellite Data Processing Masterclass 2026 - Workshop 3
// SAR Flood Explorer - an Earth Engine App on Sentinel-1 GRD
//
// What it does
//   1. You choose a place and the date of an event.
//   2. The app finds the first Sentinel-1 pass on or after that date at
//      the map centre, then builds a "before" image from earlier passes
//      on the SAME relative orbit (same viewing geometry).
//   3. Left map = before, right map = after. Drag the divider to swipe.
//   4. A pixel is flagged as flood when it got darker by more than
//      "Drop" dB AND is darker than "Water" dB after the event.
//   5. Click the map to plot the backscatter history of that spot.
//
// Data: Copernicus Sentinel-1 GRD (COPERNICUS/S1_GRD), JRC Global
// Surface Water v1.4, SRTM 30 m. Method adapted from the UN-SPIDER
// recommended practice for SAR flood mapping.
// =====================================================================

// ---------- 1. Settings you can change ----------
var PLACES = {
  'Thessaly, Greece (Storm Daniel, 2023)': {lon: 22.15, lat: 39.48, zoom: 10, event: '2023-09-07'},
  'Galati, Romania (Storm Boris, 2024)': {lon: 27.75, lat: 45.68, zoom: 11, event: '2024-09-14'}
};
var DEFAULT_PLACE = 'Thessaly, Greece (Storm Daniel, 2023)';
var WATER_DEFAULT = {VH: 22, VV: 15};              // dB below zero (the slider cannot go negative)
var GREY = {VH: {min: -28, max: -8}, VV: {min: -22, max: -2}};
var SEARCH_DAYS = 13;       // how far after the event date to look for a pass
var MAX_SLOPE_DEG = 5;      // floods do not sit on steep slopes
var MIN_PIXELS = 8;         // drop isolated specks
var PERMANENT_MONTHS = 10;  // water present 10+ months a year is not a flood
var FLOOD_COLOUR = '#00b7ff';

// ---------- 2. Data ----------
var S1 = ee.ImageCollection('COPERNICUS/S1_GRD')
  .filter(ee.Filter.eq('instrumentMode', 'IW'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
  .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VH'));
var GSW = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('seasonality');
var SLOPE = ee.Terrain.slope(ee.Image('USGS/SRTMGL1_003'));

// ---------- 3. SAR helpers ----------
// Averaging must happen in linear power, never in dB.
function toLinear(db) { return ee.Image(10).pow(db.divide(10)); }
function toDb(lin) { return lin.log10().multiply(10); }
function smooth(db, radius) {
  if (radius <= 0) { return db; }
  var lin = toLinear(db).focalMean({radius: radius, kernelType: 'circle', units: 'meters'});
  return toDb(lin).rename(db.bandNames());
}

// ---------- 4. Layout: control panel + two linked maps with a swipe ----------
var START = PLACES[DEFAULT_PLACE];
var leftMap = ui.Map({lon: START.lon, lat: START.lat, zoom: START.zoom});
var rightMap = ui.Map({lon: START.lon, lat: START.lat, zoom: START.zoom});
ui.Map.Linker([leftMap, rightMap]);
leftMap.setControlVisibility({all: false, layerList: true, scaleControl: true});
rightMap.setControlVisibility({all: false, layerList: true, zoomControl: true});
leftMap.style().set('cursor', 'crosshair');
rightMap.style().set('cursor', 'crosshair');
var tag = {fontWeight: 'bold', fontSize: '13px', padding: '4px 8px', backgroundColor: 'rgba(255,255,255,0.85)'};
var leftTag = ui.Label('BEFORE', tag);
var rightTag = ui.Label('AFTER', tag);
leftTag.style().set('position', 'bottom-left');
rightTag.style().set('position', 'bottom-right');
leftMap.add(leftTag);
rightMap.add(rightTag);
var split = ui.SplitPanel({firstPanel: leftMap, secondPanel: rightMap, orientation: 'horizontal', wipe: true});
split.style().set('stretch', 'both');

var small = {fontSize: '12px', color: '#555', margin: '2px 8px'};
var head = {fontWeight: 'bold', fontSize: '13px', margin: '10px 8px 2px 8px'};
var placeSelect = ui.Select({items: Object.keys(PLACES), style: {stretch: 'horizontal'}});
var dateBox = ui.Textbox({placeholder: 'YYYY-MM-DD', style: {stretch: 'horizontal'}});
var daysSlider = ui.Slider({min: 12, max: 72, value: 36, step: 12, style: {stretch: 'horizontal'}});
var polSelect = ui.Select({items: ['VH', 'VV'], value: 'VH', style: {stretch: 'horizontal'}});
var dropSlider = ui.Slider({min: 1, max: 8, value: 3, step: 0.5, style: {stretch: 'horizontal'}});
var waterSlider = ui.Slider({min: 8, max: 30, value: WATER_DEFAULT.VH, step: 0.5, style: {stretch: 'horizontal'}});
var radiusSlider = ui.Slider({min: 0, max: 100, value: 50, step: 10, style: {stretch: 'horizontal'}});
var refineBox = ui.Checkbox({label: 'Clean up: remove steep slopes, permanent water and specks', value: true, style: {fontSize: '12px'}});
var runButton = ui.Button({label: 'Map the flood in this view', style: {stretch: 'horizontal'}});
var resetButton = ui.Button({label: 'Restore default settings', style: {stretch: 'horizontal'}});
var status = ui.Label('', {fontSize: '12px', margin: '6px 8px', whiteSpace: 'pre-wrap'});
var areaLabel = ui.Label('', {fontWeight: 'bold', fontSize: '14px', margin: '2px 8px', color: '#0077aa'});
var chartPanel = ui.Panel([ui.Label('Click anywhere on the map to see how the radar signal of that spot changed over time.', small)]);
var legend = ui.Panel([
  ui.Label('', {backgroundColor: FLOOD_COLOUR, padding: '8px', margin: '4px 6px 4px 8px'}),
  ui.Label('Flagged as flood', {fontSize: '12px', margin: '4px 0'})
], ui.Panel.Layout.flow('horizontal'));

var panel = ui.Panel({
  widgets: [
    ui.Label('SAR Flood Explorer', {fontWeight: 'bold', fontSize: '20px', margin: '8px 8px 2px 8px'}),
    ui.Label('Sentinel-1 radar before and after an event. Drag the divider on the map to swipe. ROSPIN Satellite Data Processing Masterclass 2026, Workshop 3.', small),
    ui.Label('1. Place', head), placeSelect,
    ui.Label('Or pan and zoom anywhere, type a date and press the button.', small),
    ui.Label('2. Event date (first pass on or after it is used)', head), dateBox,
    ui.Label('3. Days of history for the "before" image', head), daysSlider,
    ui.Label('4. Polarisation', head), polSelect,
    ui.Label('5. Drop: how many dB darker than before', head), dropSlider,
    ui.Label('6. Water: after the event darker than MINUS this many dB', head), waterSlider,
    ui.Label('7. Speckle filter radius in metres (0 = off)', head), radiusSlider,
    refineBox, runButton, resetButton, status, areaLabel, legend, chartPanel,
    ui.Label('Contains modified Copernicus Sentinel data. A threshold map is a first estimate, not a validated flood product.', small)
  ],
  style: {width: '350px', padding: '4px'}
});
ui.root.widgets().reset([panel, split]);

// ---------- 5. The analysis ----------
var runId = 0;       // lets us ignore answers that arrive after a newer request
var current = null;  // what the click handler needs
var silent = false;  // true while the code itself changes widget values

function update(point) {
  var eventText = dateBox.getValue() || '';
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(eventText)) {
    status.setValue('Type the event date as YYYY-MM-DD.');
    return;
  }
  var myRun = ++runId;
  status.setValue('Looking for a Sentinel-1 pass...');
  areaLabel.setValue('');
  var centre = point || leftMap.getCenter();
  var eventDate = ee.Date(eventText);
  var post = S1.filterBounds(centre)
    .filterDate(eventDate, eventDate.advance(SEARCH_DAYS, 'day'))
    .sort('system:time_start').limit(1);
  var columns = ['system:time_start', 'relativeOrbitNumber_start', 'orbitProperties_pass', 'platform_number'];
  post.reduceColumns(ee.Reducer.toList(4), columns).get('list').evaluate(function (list, error) {
    if (myRun !== runId) { return; }
    if (error || !list || list.length === 0) {
      status.setValue('No Sentinel-1 IW pass at the map centre within ' + SEARCH_DAYS + ' days after ' + eventText + '.');
      return;
    }
    draw(myRun, centre, list[0][0], list[0][1], list[0][2], list[0][3]);
  });
}

function draw(myRun, centre, timeMs, orbit, pass, platform) {
  var pol = polSelect.getValue();
  var drop = dropSlider.getValue();
  var water = -waterSlider.getValue();
  var radius = radiusSlider.getValue();
  var days = daysSlider.getValue();
  var iso = new Date(timeMs).toISOString();
  var day0 = ee.Date(iso.slice(0, 10));

  // Same relative orbit and direction = same viewing geometry, so a
  // change in brightness is a change on the ground, not in the angle.
  var track = S1.filter(ee.Filter.eq('relativeOrbitNumber_start', orbit))
    .filter(ee.Filter.eq('orbitProperties_pass', pass)).select(['VV', 'VH']);
  var beforeCol = track.filterDate(day0.advance(-days, 'day'), day0.advance(-1, 'day'));
  var before = smooth(beforeCol.median(), radius);
  var after = smooth(track.filterDate(day0, day0.advance(1, 'day')).mosaic(), radius);

  var change = after.select(pol).subtract(before.select(pol));
  var flood = change.lt(-drop).and(after.select(pol).lt(water)).selfMask();
  if (refineBox.getValue()) {
    flood = flood.updateMask(SLOPE.lt(MAX_SLOPE_DEG)).updateMask(GSW.unmask(0).lt(PERMANENT_MONTHS));
    flood = flood.updateMask(flood.connectedPixelCount(MIN_PIXELS + 1, true).gte(MIN_PIXELS));
  }

  var grey = GREY[pol];
  var falseColour = after.addBands(after.select('VV').subtract(after.select('VH')).rename('diff'));
  leftMap.layers().reset([
    ui.Map.Layer(before.select(pol), grey, 'Before: ' + pol + ' median'),
    ui.Map.Layer(flood, {palette: [FLOOD_COLOUR]}, 'Flood outline on the before image', false)
  ]);
  rightMap.layers().reset([
    ui.Map.Layer(after.select(pol), grey, 'After: ' + pol),
    ui.Map.Layer(falseColour, {bands: ['VV', 'VH', 'diff'], min: [-20, -27, 2], max: [-2, -9, 14]}, 'After: false colour (VV, VH, VV-VH)', false),
    ui.Map.Layer(change, {min: -8, max: 8, palette: ['#d7191c', '#ffffff', '#2c7bb6']}, 'Change in dB (red = darker)', false),
    ui.Map.Layer(flood, {palette: [FLOOD_COLOUR]}, 'Flood')
  ]);
  leftTag.setValue('BEFORE: median of the ' + days + ' days before');
  rightTag.setValue('AFTER: ' + iso.slice(0, 10));
  current = {track: track, day0: day0, orbit: orbit};

  var passText = 'After pass: ' + iso.slice(0, 10) + ' ' + iso.slice(11, 16) + ' UTC, Sentinel-1' + platform +
    ', ' + String(pass).toLowerCase() + ', relative orbit ' + orbit;
  status.setValue(passText + '. Counting...');
  beforeCol.filterBounds(centre).aggregate_array('system:time_start').evaluate(function (times, error) {
    if (myRun !== runId) { return; }
    var n = error || !times ? 0 : times.map(function (t) { return new Date(t).toISOString().slice(0, 10); })
      .filter(function (d, i, all) { return all.indexOf(d) === i; }).length;
    var warn = n === 0 ? ' No earlier pass on this orbit: add more days of history.' : '';
    status.setValue(passText + '.  Before passes on the same orbit: ' + n + '.' + warn);
  });

  // Flooded area inside the current map view (30 m pixels, coarser if the view is very large).
  var bounds = leftMap.getBounds(true);
  var region = bounds ? ee.Geometry(bounds) : centre.buffer(30000).bounds();
  var hectares = flood.multiply(ee.Image.pixelArea()).divide(10000).rename('ha').reduceRegion({
    reducer: ee.Reducer.sum(), geometry: region, scale: 30, maxPixels: 1e9, bestEffort: true, tileScale: 4
  }).get('ha');
  areaLabel.setValue('Measuring the flagged area...');
  hectares.evaluate(function (ha, error) {
    if (myRun !== runId) { return; }
    areaLabel.setValue(error || ha === null || ha === undefined ? 'Area: not available (' + String(error || 'no data').slice(0, 90) + '). Press the button again.' :
      'Flagged in this view: about ' + Math.round(ha).toLocaleString('en-US') + ' ha (' + (ha / 100).toFixed(1) + ' km2)');
  });
}

// ---------- 6. Click: backscatter history of one spot ----------
function onClick(coords) {
  if (!current) { return; }
  var point = ee.Geometry.Point([coords.lon, coords.lat]);
  var series = current.track.filterBounds(point)
    .filterDate(current.day0.advance(-120, 'day'), current.day0.advance(60, 'day'));
  var chart = ui.Chart.image.series({imageCollection: series, region: point.buffer(60), reducer: ee.Reducer.mean(), scale: 10})
    .setOptions({
      title: 'Backscatter at ' + coords.lat.toFixed(4) + ' N, ' + coords.lon.toFixed(4) + ' E (orbit ' + current.orbit + ')',
      vAxis: {title: 'dB'}, hAxis: {title: ''}, pointSize: 4, lineWidth: 1, legend: {position: 'top'},
      series: {0: {color: '#d62728'}, 1: {color: '#1f77b4'}}
    });
  chartPanel.widgets().reset([chart, ui.Label('Water acts like a mirror for the radar: when a field floods, both lines drop.', small)]);
  [leftMap, rightMap].forEach(function (m) {
    var layers = m.layers();
    for (var i = layers.length() - 1; i >= 0; i--) {
      if (layers.get(i).getName() === 'Clicked point') { layers.remove(layers.get(i)); }
    }
    layers.add(ui.Map.Layer(point, {color: 'yellow'}, 'Clicked point'));
  });
}
leftMap.onClick(onClick);
rightMap.onClick(onClick);

// ---------- 7. Wiring ----------
function changed() { if (!silent) { update(); } }
function goTo(p) {
  leftMap.setCenter(p.lon, p.lat, p.zoom);
  rightMap.setCenter(p.lon, p.lat, p.zoom);
}
function showPlace(name) {
  var p = PLACES[name];
  silent = true;
  dateBox.setValue(p.event);
  silent = false;
  goTo(p);
  status.setValue('Moving the map...');
  // Linked maps can ignore a move made while they are still loading, so
  // move twice, then give the map a moment so "this view" is the new view.
  ui.util.setTimeout(function () {
    goTo(p);
    ui.util.setTimeout(function () { update(ee.Geometry.Point([p.lon, p.lat])); }, 1500);
  }, 1000);
}
placeSelect.onChange(function (name) { showPlace(name); });
polSelect.onChange(function (pol) {
  if (silent) { return; }
  silent = true;
  waterSlider.setValue(WATER_DEFAULT[pol]);
  silent = false;
  update();
});
dateBox.onChange(changed);
daysSlider.onChange(changed);
dropSlider.onChange(changed);
waterSlider.onChange(changed);
radiusSlider.onChange(changed);
refineBox.onChange(changed);
runButton.onClick(function () { update(); });

// Back to the settings the app starts with.
var DEFAULTS = {days: 36, pol: 'VH', drop: 3, radius: 50, refine: true};
resetButton.onClick(function () {
  silent = true;
  daysSlider.setValue(DEFAULTS.days);
  polSelect.setValue(DEFAULTS.pol);
  dropSlider.setValue(DEFAULTS.drop);
  waterSlider.setValue(WATER_DEFAULT[DEFAULTS.pol]);
  radiusSlider.setValue(DEFAULTS.radius);
  refineBox.setValue(DEFAULTS.refine);
  silent = false;
  if (placeSelect.getValue() === DEFAULT_PLACE) { showPlace(DEFAULT_PLACE); } else { placeSelect.setValue(DEFAULT_PLACE); }
});

placeSelect.setValue(DEFAULT_PLACE);
