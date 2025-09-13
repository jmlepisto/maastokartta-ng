# Maastokartta-ng

Next generation topographic map of Finland, utilizing a modern vector renderer.
Work very much still in progress.

Demo deployment available at [https://maastokartta-ng.fly.dev/](https://maastokartta-ng.fly.dev/).

This product contains data from the National Land Survey of Finland Topographic Database 07/2023
licensed under [CC 4.0](https://creativecommons.org/licenses/by/4.0/).

## Architecture

Vector tiles from [national land survey of Finland (NLS)](https://www.maanmittauslaitos.fi/en)
are rendered using [MapLibre GL JS](https://maplibre.org/maplibre-gl-js).

A simple, yet powerful, caching map tile proxy is implemented in the [backend/](backend/)
directory of this project using the Rust [Actix](https://actix.rs/) framework.
The [frontend/](frontend/) implementation uses a scaling trick to draw the map at a higher
detail level and thus vector tiles are fetched at a higher rate than usual.

### High detail rendering

As mentioned, the map view is scaled with a factor of 0.75. This means that a larger map
area is visible at the same map zoom level, resulting in a higher amount of visible
map detail. Text elements and map controls would also be scaled so the frontend logic
has some style overrides and other tweaks to make those appear as normal.

The implementation has some placeholders to make the render scale selectable by the user.

### Map style

Map style is adapted from the default NLS topographic map style with some important
usability upgrades for recreational outdoor use.

## Roadmap

At this point this is just a demo application (with a really nice look&feel).
To make this into a functional product for hikers and other outdoor enthusiasts,
the following upcoming features are already being designed:

- Map measurement tools
- Route planning with the possibility to save and export routes
- Route parsing from GPS recordings
- Info layer with outdoor huts, shelters, fireplaces, etc.
- Ultra high detail map export for prints

## Developing

Basic requirements:

- Rust
- npm

Get an API key to [NLS services](https://omatili.maanmittauslaitos.fi/user/new/avoimet-rajapintapalvelut)
and make it available in the `NLS_API_KEY` environment variable. The development system support an `.env`
file in the repository root.

To install, build and run:

```sh
npm install
npm run dev
```

Map should then be accessible at [http://localhost:5173/](http://localhost:5173/).

## Deploying

Feel free to use the included `Dockerfile`s. A demo deployment of this app is currently
hosted at [https://maastokartta-ng.fly.dev/](https://maastokartta-ng.fly.dev/).