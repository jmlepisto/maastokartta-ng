import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapService } from "./MapService";

const MaastokarttaApp = () => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapServiceRef = useRef<MapService | null>(null);

  useEffect(() => {
    let isMounted = true;
    mapServiceRef.current = new MapService();

    fetch("static/style_75.json")
      .then((res) =>
        res.ok ? res.json() : Promise.reject("Failed to load style.json")
      )
      .then((styleJson: any) => {
        styleJson.sources.taustakartta.tiles = [
          import.meta.env.VITE_TILE_URL as string,
        ];

        styleJson.sprite = import.meta.env.VITE_SPRITE_URL as string;

        if (isMounted && mapRef.current) {
          mapServiceRef.current?.initMap(mapRef.current, styleJson);
        }
      })
      .catch((err: unknown) => {
        if (mapRef.current) {
          mapRef.current.innerText = "Error loading map style: " + String(err);
        }
        console.error("Map initialization error:", err);
      });

    return () => {
      isMounted = false;
      mapServiceRef.current?.destroy();
    };
  }, []);

  return (
    <div
      ref={mapRef}
      style={{
        width: "133.3334vw",
        height: "133.3334vh",
        scale: "0.75",
        transformOrigin: "top left",
      }}
    />
  );
};

export default MaastokarttaApp;
