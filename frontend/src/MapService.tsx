import maplibregl, {
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  GeolocateControl,
} from "maplibre-gl";

import "maplibre-gl/dist/maplibre-gl.css";

const MAPLIBRE_UI_SCALE_CSS = `
  .maplibregl-ctrl, .maplibregl-ctrl-group, .maplibregl-ctrl button, .maplibregl-ctrl-icon {
    font-size: 1.333334em !important;
  }
  .maplibregl-ctrl button {
    min-width: 40px;
    min-height: 40px;
  }
  .maplibregl-ctrl-group {
    margin: 15px 0 0 0 !important;
  }
  .maplibregl-ctrl-top-right {
    margin-right: 15px !important;
    margin-top: 15px !important;
  }
  .maplibregl-ctrl-top-right > .maplibregl-ctrl-group,
  .maplibregl-ctrl-top-left > .maplibregl-ctrl-group,
  .maplibregl-ctrl-bottom-right > .maplibregl-ctrl-group,
  .maplibregl-ctrl-bottom-left > .maplibregl-ctrl-group {
    margin-top: 15px !important;
  }
  .maplibregl-ctrl-top-right > .maplibregl-ctrl-group:first-child,
  .maplibregl-ctrl-top-left > .maplibregl-ctrl-group:first-child,
  .maplibregl-ctrl-bottom-right > .maplibregl-ctrl-group:first-child,
  .maplibregl-ctrl-bottom-left > .maplibregl-ctrl-group:first-child {
    margin-top: 0 !important;
  }
  .maplibregl-ctrl svg, .maplibregl-ctrl .maplibregl-ctrl-icon {
    transform: scale(1.333334);
    transform-origin: center center;
  }
`;

interface Layer {
  id: string;
  [key: string]: any;
}

interface Style {
  layers: Layer[];
  [key: string]: any;
}

class MapStyle {
  private style: Style = { layers: [] };

  public initStyle(style: any) {
    this.style = style as Style;
  }

  public setTilesSource(source: string) {
    if (!this.style?.sources) {
      this.style!.sources = {};
    }

    if (!this.style.sources.taustakartta) {
      this.style.sources.taustakartta = { tiles: [] };
    }

    this.style.sources.taustakartta.tiles = [source];
  }

  public setSpriteSheet(sprite: string) {
    if (!this.style) return;
    this.style.sprite = sprite;
  }

  public setBackgroundColor(color: string) {
    if (!this.style?.layers) return;

    const bgLayer = this.style.layers.find(
      (layer) => layer.id === "background"
    );
    if (bgLayer) {
      bgLayer.paint["background-color"] = color;
    }
  }

  public getStyle(): Style | undefined {
    return this.style;
  }
}

export class MapService {
  private style?: MapStyle;
  private map?: MapLibreMap;

  /**
   * Rotate the map bearing to the next multiple of 90 degrees
   */
  private getNextBearing(bearing: number): number {
    return (Math.ceil((bearing + 1) / 90) * 90) % 360;
  }

  /**
   * Save current map state (lat, lng, zoom) to hash URL and localStorage
   */
  private saveMapState(): void {
    if (!this.map) return;

    const center = this.map.getCenter();
    const zoom = this.map.getZoom();

    const newHash = `#${center.lat.toFixed(5)}/${center.lng.toFixed(5)}/${zoom.toFixed(2)}`;

    history.replaceState(null, "", newHash);

    localStorage.setItem(
      "lastMapState",
      JSON.stringify({ lat: center.lat, lng: center.lng, zoom })
    );
  }

  /**
   * Determine initial map view from URL hash, localStorage, or fallback defaults
   */
  private getInitialView(): { center: [number, number]; zoom: number } {
    const hash = window.location.hash;
    const pathMatch = hash.match(/^#([0-9.-]+)\/([0-9.-]+)\/([0-9.]+)$/);
    if (pathMatch) {
      const lat = parseFloat(pathMatch[1]);
      const lng = parseFloat(pathMatch[2]);
      const zoom = parseFloat(pathMatch[3]);
      if (!isNaN(lat) && !isNaN(lng) && !isNaN(zoom)) {
        return { center: [lng, lat], zoom };
      }
    }

    // Fall back to last saved state in localStorage
    const lastState = localStorage.getItem("lastMapState");
    if (lastState) {
      try {
        const state = JSON.parse(lastState);
        return { center: [state.lng, state.lat], zoom: state.zoom };
      } catch {
        // ignore parsing errors
      }
    }

    // Default fallback
    return { center: [23.8586, 61.4491], zoom: 14 };
  }

  /**
   * Initialize the map with style JSON and add controls
   */
  public initMap(container: HTMLDivElement, styleJson: any): void {
    const initialView = this.getInitialView();

    // Inject CSS to scale up MapLibre controls.
    if (!document.getElementById("maplibre-ui-scale-style")) {
      const style = document.createElement("style");
      style.id = "maplibre-ui-scale-style";
      style.innerHTML = MAPLIBRE_UI_SCALE_CSS;
      document.head.appendChild(style);
    }

    this.style = new MapStyle();
    this.style.initStyle(styleJson);

    this.map = new maplibregl.Map({
      container,
      style: this.style.getStyle() as any,
      center: initialView.center,
      zoom: initialView.zoom,
      pitch: 0,
      bearing: 0,
      minZoom: 4,
      dragPan: {
        maxSpeed: 3500,
      },
    });

    // --- controls ---
    const nav = new NavigationControl({ showCompass: true, showZoom: true });
    this.map.addControl(nav, "top-right");

    this.map.addControl(
      new GeolocateControl({
        positionOptions: {
          enableHighAccuracy: true,
        },
        trackUserLocation: true,
      })
    );

    this.map.addControl(
      new ScaleControl({
        maxWidth: 250,
        unit: "metric",
      })
    );
    // ---

    // --- actions ---
    this.map.once("load", () => this.saveMapState());

    this.map.on("moveend", () => this.saveMapState());

    this.map.once("load", () => {
      const compass = (nav as any)._compass as HTMLElement | undefined;
      if (compass) {
        compass.onclick = (e: MouseEvent) => {
          e.preventDefault();
          if (!this.map) return;
          const currentBearing = this.map.getBearing();
          const nextBearing = this.getNextBearing(currentBearing);
          this.map.rotateTo(nextBearing, { duration: 500 });
        };
      }
    });
  }
  // ---

  public getMap(): MapLibreMap | undefined {
    return this.map;
  }

  /**
   * Destroy the map and cleanup
   */
  public destroy(): void {
    if (this.map) {
      this.map.remove();
      this.map = undefined;
    }
  }
}
