<p align="center">
  <img src="assets/hero.svg" width="100%" alt="Working with SAR Data. Floods seen by Sentinel-1. Satellite Data Processing Masterclass 2026 - Workshop 3.">
</p>

<p align="center">
  <a href="https://colab.research.google.com/github/Romanian-Space-Initiative/Masterclass-2026-SAR-workshop/blob/main/notebooks/SAR_Workshop_3_exercise.ipynb"><img src="https://img.shields.io/badge/Open%20in-Colab-ffd23f?style=for-the-badge&logo=googlecolab&logoColor=ffd23f&labelColor=0c3327" alt="Open in Colab"></a>
  <a href="https://ee-simoneldavid.projects.earthengine.app/view/sar-flood-explorer"><img src="https://img.shields.io/badge/App-SAR%20Flood%20Explorer-35c3ff?style=for-the-badge&labelColor=0c3327" alt="App: SAR Flood Explorer"></a>
  <a href="#data-and-credits"><img src="https://img.shields.io/badge/Data-Sentinel--1-2b8263?style=for-the-badge&labelColor=0c3327" alt="Data: Sentinel-1"></a>
  <a href="https://dataspace.copernicus.eu"><img src="https://img.shields.io/badge/Copernicus-Data%20Space-b7e4d0?style=for-the-badge&labelColor=0c3327" alt="Copernicus Data Space"></a>
  <a href="https://code.earthengine.google.com"><img src="https://img.shields.io/badge/Earth%20Engine-Code%20Editor-2b8263?style=for-the-badge&logo=googleearthengine&logoColor=b7e4d0&labelColor=0c3327" alt="Earth Engine Code Editor"></a>
  <a href="#licence"><img src="https://img.shields.io/badge/Licence-MIT%20%7C%20CC%20BY%204.0-ffd23f?style=for-the-badge&labelColor=0c3327" alt="Licence: MIT and CC BY 4.0"></a>
</p>

**Workshop 3 of the ROSPIN Satellite Data Processing Masterclass 2026 (26 November 2026).**

Participants take Sentinel-1 radar data straight from the Copernicus Data Space Ecosystem in
Google Colab, complete the missing pieces of the processing in plain Python and map the
September 2023 flood in Thessaly, Greece (Storm Daniel). An Earth Engine app then applies the
same method anywhere on Earth.

<p align="center">
  <img src="assets/steps.svg" width="100%" alt="Three steps. 1, Understand: radar images from Sentinel-1, straight from the Copernicus Data Space Ecosystem. 2, Do it yourself: complete 7 TODOs and 1 bonus in Google Colab and map the September 2023 Thessaly flood. 3, Explore: the SAR Flood Explorer app in Earth Engine applies the same method anywhere on Earth.">
</p>

## The exercise

<p align="center">
  <img src="assets/todos.svg" width="100%" alt="The exercise notebook: 7 TODOs and 1 bonus. Each TODO checks itself and prints CORRECT or a hint. TODO 1: Which passes can we compare? TODO 2: From linear power to decibels. TODO 3: A speckle filter, in the right order. TODO 4: The two images to compare. TODO 5: The change. TODO 6: The flood rule. TODO 7: From pixels to hectares. TODO 8, bonus: Your own request.">
</p>

Each TODO is a code cell with blanks written `____`. Work through them in order; the steps
are under [Run the notebook](#run-the-notebook).

> [!NOTE]
> The solved notebook is shared with the participants after the workshop.

## What is in this repository

- **[`notebooks/SAR_Workshop_3_exercise.ipynb`](notebooks/SAR_Workshop_3_exercise.ipynb)**<br>
  The exercise notebook. Seven TODO cells and one bonus, with blanks written `____`. Each TODO
  checks itself and prints `CORRECT` or a hint.
- **[`gee/sar_flood_explorer_app.js`](gee/sar_flood_explorer_app.js)**<br>
  Source of the Earth Engine App "SAR Flood Explorer": swipe between before and after, two
  thresholds, click a point for its radar history.
- **[`gee/sar_flood_mapping.js`](gee/sar_flood_mapping.js)**<br>
  The same method as a plain script for the Earth Engine Code Editor. It prints the passes it
  found and the flagged area.
- **[`assets/`](assets)**<br>
  The images of this page.
- **[`LICENSE`](LICENSE)** and **[`LICENSE-CC-BY-4.0`](LICENSE-CC-BY-4.0)**<br>
  The two licences, see [Licence](#licence).

## Run the notebook

You need a Google account for Colab and a free Copernicus Data Space account
(https://dataspace.copernicus.eu). No Earth Engine account is needed.

1. Open the notebook with the **Open in Colab** badge at the top of this page. You can also,
   in Colab, choose File, Open notebook, GitHub, paste the address of this repository and pick
   `SAR_Workshop_3_exercise.ipynb`. Then File, Save a copy in Drive.
2. Run the setup cells and the login cell. It prints a link: open it and log in with your
   Copernicus account.
3. Start the download cell and go on while it runs. The notebook asks the Copernicus openEO
   service for a 30 x 30 km box at 20 m, four passes of one relative orbit, calibrated to
   sigma0 and terrain corrected. The server needs a few minutes and sends back a file of
   about 77 MB.
4. Complete the TODOs in order. A cell that still has a blank stops with
   `name '____' is not defined`.

The notebook uses the Copernicus STAC catalogue for the search, openEO for the pixels and
numpy for everything else. Each Copernicus account has a monthly amount of free openEO
credits; the request of this notebook is small.

## The app: SAR Flood Explorer

<p>
  <a href="https://ee-simoneldavid.projects.earthengine.app/view/sar-flood-explorer"><img src="https://img.shields.io/badge/Open%20the%20app-SAR%20Flood%20Explorer-35c3ff?style=for-the-badge&labelColor=0c3327" alt="Open the app: SAR Flood Explorer"></a>
</p>

https://ee-simoneldavid.projects.earthengine.app/view/sar-flood-explorer

No account is needed. Choose a place or pan the map, type the date of an event and press
"Map the flood in this view". "Restore default settings" brings everything back.

To publish your own copy, paste [`gee/sar_flood_explorer_app.js`](gee/sar_flood_explorer_app.js)
into the Earth Engine Code Editor (https://code.earthengine.google.com, this does need an
Earth Engine account) and use Apps, Manage apps.

## Method and its limits

Change detection with two thresholds, adapted from the UN-SPIDER recommended practice for SAR
flood mapping. Only passes of the same relative orbit are compared. A pixel is flagged when it
became clearly darker than before the event and is also dark after it. Speckle is reduced with
a small moving average.

The notebook uses no slope or land cover mask. The app removes slopes over 5 degrees, water
that is present 10 or more months a year and groups under 8 pixels.

> [!IMPORTANT]
> A threshold map is a first estimate. Nothing here has been validated against ground truth.

## Data and credits

Contains modified Copernicus Sentinel data (2023, 2024).

- Notebook: Sentinel-1 IW GRD from the Copernicus Data Space Ecosystem, terrain corrected on
  the server with the Copernicus DEM 30 m.
- Earth Engine scripts: `COPERNICUS/S1_GRD`, JRC Global Surface Water v1.4
  (`JRC/GSW1_4/GlobalSurfaceWater`), SRTM 30 m (`USGS/SRTMGL1_003`) and, in
  `sar_flood_mapping.js`, ESA WorldCover v200.

Made by ROSPIN, the Romanian Space Initiative: https://www.rospin.org

## Licence

Copyright (c) 2026 ROSPIN (Asociația Romanian Space Initiative) and Simonel-Olimpiu David.

| What | Licence |
|:---|:---|
| Code: the `.js` files in `gee/` and the code cells of the notebook | MIT, see [`LICENSE`](LICENSE) |
| Text and explanations (this page and the text cells of the notebook) and the images in `assets/` | CC BY 4.0, see [`LICENSE-CC-BY-4.0`](LICENSE-CC-BY-4.0) |

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="">
</p>

<p align="center">
  <img src="assets/footer.svg" width="100%" alt="Made by ROSPIN, the Romanian Space Initiative, www.rospin.org. Author and workshop lead: Simonel-Olimpiu David, simonel-david.tech. Code: MIT. Text, explanations and images: CC BY 4.0.">
</p>

<p align="center">
  <a href="https://www.rospin.org"><b>www.rospin.org</b></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://simonel-david.tech/"><b>simonel-david.tech</b></a>
</p>
