import { useEffect, useRef, useState, useCallback } from "react";
import { API_BASE_URL } from "./apiBaseUrl";
const API = API_BASE_URL;

// MapLibre GL JS will be loaded dynamically
let maplibregl = null;
let mapLoadPromise = null;

async function loadMapLibre() {
  if (maplibregl) return maplibregl;
  if (mapLoadPromise) return mapLoadPromise;

  mapLoadPromise = (async () => {
    const [{ default: ml }, _css] = await Promise.all([
      import("maplibre-gl"),
      import("maplibre-gl/dist/maplibre-gl.css"),
    ]);
    maplibregl = ml;
    return maplibregl;
  })();

  return mapLoadPromise;
}

// Custom marker elements with 3D-like styling
function createMarkerElement(vendor, isHovered) {
  const el = document.createElement("div");
  el.className = "vendor-marker-3d";
  el.style.cssText = `
    transform: translate(-50%, -50%);
    pointer-events: auto;
    cursor: pointer;
    z-index: ${isHovered ? 1000 : 100};
  `;

  const statusColor = vendor.status === "open" ? "#23a559" : "#9ca3af";
  const pulseColor = vendor.status === "open" ? "rgba(35, 165, 89, 0.4)" : "transparent";

  el.innerHTML = `
    <div class="marker-pulse" style="background: ${pulseColor};"></div>
    <div class="marker-core" style="background: ${statusColor};">
      <span class="marker-icon">${vendor.emoji}</span>
    </div>
    <div class="marker-label">${vendor.name}</div>
  `;

  return el;
}

// 3D building extrusion layer styles
const BUILDING_LAYER_ID = "3d-buildings";
const TERRAIN_LAYER_ID = "terrain";

export default function MapView({
  position,
  vendors = [],
  onVendorSelect,
  className = "",
  style = {},
}) {
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(new Map());
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [selectedVendorId, setSelectedVendorId] = useState(null);
  const animationFrameRef = useRef(null);
  const [viewState, setViewState] = useState({
    pitch: 45,
    bearing: 0,
    zoom: 15.5,
  });

  // Initialize map
  useEffect(() => {
    if (!position || mapLoaded) return;

    let cancelled = false;

    loadMapLibre()
      .then((ml) => {
        if (cancelled || !mapContainer.current) return;

        // MapLibre access token (using free tier or open map tiles)
        // Using OSM-based tiles from Stadia Maps (free tier)
        const map = new ml.Map({
          container: mapContainer.current,
          style: {
            version: 8,
            sources: {
              "osm": {
                type: "raster",
                tiles: [
                  "https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key=free",
                ],
                tileSize: 256,
                attribution: "&copy; Stadia Maps, &copy; OpenStreetMap contributors",
                maxzoom: 20,
              },
              "maptiler": {
                type: "vector",
                url: "https://api.maptiler.com/maps/basic-v2/style.json?key=free",
              },
            },
            layers: [
              {
                id: "background",
                type: "background",
                paint: { "background-color": "#faf8f3" },
              },
              {
                id: "osm-layer",
                type: "raster",
                source: "osm",
                minzoom: 0,
                maxzoom: 20,
              },
            ],
          },
          center: [position.longitude, position.latitude],
          zoom: viewState.zoom,
          pitch: viewState.pitch,
          bearing: viewState.bearing,
          antialias: true,
          preserveDrawingBuffer: false,
          attributionControl: false,
        });

        mapRef.current = map;

        map.addControl(new ml.NavigationControl({ showCompass: true }), "top-right");

        map.on("load", () => {
          if (cancelled) return;
          setMapLoaded(true);
          setMapError(null);

          // Add 3D terrain (using MapTiler DEM)
          try {
            map.addSource("terrain", {
              type: "raster-dem",
              url: "maptiler://maptiler/terrain-rgb",
              tileSize: 256,
              maxzoom: 14,
            });
            map.setTerrain({ source: "terrain", exaggeration: 1.2 });
          } catch (e) {
            console.warn("Terrain not available:", e);
          }

          // Add 3D buildings layer
          try {
            map.addLayer({
              id: BUILDING_LAYER_ID,
              source: "maptiler",
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 14,
              paint: {
                "fill-extrusion-color": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  14, "#e8e2d8",
                  18, "#dccab8",
                ],
                "fill-extrusion-height": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  14, ["*", ["get", "height"], 0.5],
                  18, ["get", "height"],
                ],
                "fill-extrusion-base": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  14, 0,
                  18, ["get", "min_height"],
                ],
                "fill-extrusion-opacity": 0.9,
              },
            });
          } catch (e) {
            console.warn("3D buildings not available:", e);
          }

          // Add vendor markers
          updateMarkers(map, vendors);

          // Start subtle bearing animation for 3D effect
          startBearingAnimation(map);
        });

        map.on("error", (e) => {
          if (cancelled) return;
          console.error("Map error:", e);
          setMapError("Map failed to load");
        });

        // Handle map interactions
        map.on("click", (e) => {
          const features = map.queryRenderedFeatures(e.point, {
            layers: ["vendor-markers"],
          });
          if (features.length) {
            const vendorId = features[0].properties.vendorId;
            setSelectedVendorId(vendorId);
            onVendorSelect?.(vendors.find(v => v.id === vendorId));
          } else {
            setSelectedVendorId(null);
          }
        });

        // Update view state on camera change
        map.on("moveend", () => {
          setViewState({
            pitch: map.getPitch(),
            bearing: map.getBearing(),
            zoom: map.getZoom(),
          });
        });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load MapLibre:", err);
        setMapError("Failed to load map library");
      });

    return () => {
      cancelled = true;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapLoaded(false);
    };
  }, [position, mapLoaded]);

  // Update vendors when they change
  useEffect(() => {
    if (mapRef.current && mapLoaded) {
      updateMarkers(mapRef.current, vendors);
    }
  }, [vendors, mapLoaded]);

  // Update markers on map
  function updateMarkers(map, vendors) {
    if (!maplibregl) return;

    const existingIds = new Set(markersRef.current.keys());
    const newIds = new Set(vendors.map(v => v.id));

    // Remove old markers
    for (const id of existingIds) {
      if (!newIds.has(id)) {
        const marker = markersRef.current.get(id);
        if (marker) marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Add/update markers
    for (const vendor of vendors) {
      if (vendor.latitude == null || vendor.longitude == null) continue;

      let marker = markersRef.current.get(vendor.id);
      const isSelected = vendor.id === selectedVendorId;
      const isOpen = vendor.status === "open";

      if (marker) {
        marker.setLngLat([vendor.longitude, vendor.latitude]);
        // Update marker element for selection state
        marker.getElement().classList.toggle("selected", isSelected);
        marker.getElement().classList.toggle("open", isOpen);
      } else {
        const el = createMarkerElement(vendor, isSelected);
        marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
          .setLngLat([vendor.longitude, vendor.latitude])
          .addTo(map);
        markersRef.current.set(vendor.id, marker);
      }
    }
  }

  // Subtle bearing rotation for 3D effect
  function startBearingAnimation(map) {
    if (!map || map.getPitch() < 20) return;

    let startTime = Date.now();
    const duration = 60000; // 60 seconds for full rotation
    const amplitude = 8; // degrees

    function animate() {
      if (!mapRef.current || mapRef.current !== map) return;

      const elapsed = Date.now() - startTime;
      const progress = (elapsed % duration) / duration;
      const bearing = Math.sin(progress * Math.PI * 2) * amplitude;

      map.easeTo({
        bearing: viewState.bearing + bearing,
        duration: 1000,
        easing: (t) => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t, // ease in-out
      });

      animationFrameRef.current = requestAnimationFrame(animate);
    }

    animate();
  }

  // Fly to vendor
  const flyToVendor = useCallback((vendor) => {
    if (!mapRef.current || !vendor.latitude || !vendor.longitude) return;
    mapRef.current.flyTo({
      center: [vendor.longitude, vendor.latitude],
      zoom: 17,
      pitch: 60,
      bearing: viewState.bearing,
      duration: 1500,
      essential: true,
    });
    setSelectedVendorId(vendor.id);
  }, [viewState.bearing]);

  // Reset view
  const resetView = useCallback(() => {
    if (!mapRef.current || !position) return;
    mapRef.current.flyTo({
      center: [position.longitude, position.latitude],
      zoom: 15.5,
      pitch: 45,
      bearing: 0,
      duration: 1500,
    });
    setSelectedVendorId(null);
  }, [position]);

  if (mapError) {
    return (
      <div className="map-view map-error" style={style}>
        <div className="map-error-content">
          <span className="error-icon">🗺️</span>
          <h3>Map unavailable</h3>
          <p>{mapError}</p>
          <button onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`map-view ${className}`} style={style}>
      <div ref={mapContainer} className="map-container" />

      {!mapLoaded && (
        <div className="map-loading">
          <div className="map-spinner" />
          <p>Loading 3D map…</p>
        </div>
      )}

      {mapLoaded && (
        <>
          <div className="map-controls">
            <button
              className="map-control-btn"
              onClick={resetView}
              aria-label="Reset view"
              title="Reset view"
            >
              ↻
            </button>
            <button
              className="map-control-btn"
              onClick={() => mapRef.current?.easeTo({ pitch: 0, duration: 800 })}
              aria-label="2D view"
              title="2D view"
            >
              2D
            </button>
            <button
              className="map-control-btn"
              onClick={() => mapRef.current?.easeTo({ pitch: 60, duration: 800 })}
              aria-label="3D view"
              title="3D view"
            >
              3D
            </button>
          </div>

          <div className="map-legend">
            <span className="legend-item open">
              <span className="legend-dot" />
              Open now
            </span>
            <span className="legend-item closed">
              <span className="legend-dot" />
              Closed
            </span>
            <span className="legend-item live">
              <span className="legend-pulse" />
              Live location
            </span>
          </div>
        </>
      )}

      <style jsx>{`
        .map-view {
          position: relative;
          width: 100%;
          height: 100%;
          min-height: 500px;
          border-radius: 16px;
          overflow: hidden;
          background: #f5f0e8;
        }
        .map-container {
          width: 100%;
          height: 100%;
        }
        .map-loading {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #fdf8f0, #f5efe3);
          z-index: 10;
          gap: 12px;
        }
        .map-spinner {
          width: 40px;
          height: 40px;
          border: 3px solid #e8dcc8;
          border-top-color: #d08a5f;
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .map-error {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .map-error-content {
          text-align: center;
          padding: 32px;
          color: #6b5b4a;
        }
        .error-icon { font-size: 48px; display: block; margin-bottom: 12px; }
        .map-error-content h3 { margin: 0 0 8px; font-size: 18px; }
        .map-error-content p { margin: 0 0 16px; font-size: 14px; }
        .map-error-content button {
          padding: 10px 20px;
          background: #d08a5f;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 600;
        }
        .map-controls {
          position: absolute;
          top: 12px;
          right: 12px;
          z-index: 100;
          display: flex;
          gap: 8px;
          flex-direction: column;
        }
        .map-control-btn {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          border: none;
          background: rgba(255, 250, 243, 0.95);
          backdrop-filter: blur(8px);
          box-shadow: 0 4px 16px rgba(77, 56, 32, 0.12);
          cursor: pointer;
          font-size: 16px;
          font-weight: 700;
          color: #5a4a3a;
          transition: all 0.2s ease;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .map-control-btn:hover {
          background: white;
          transform: scale(1.05);
          box-shadow: 0 6px 20px rgba(77, 56, 32, 0.18);
        }
        .map-legend {
          position: absolute;
          bottom: 12px;
          left: 12px;
          z-index: 100;
          display: flex;
          gap: 16px;
          flex-wrap: wrap;
          background: rgba(255, 250, 243, 0.95);
          backdrop-filter: blur(8px);
          padding: 10px 14px;
          border-radius: 10px;
          box-shadow: 0 4px 16px rgba(77, 56, 32, 0.1);
          font-size: 12px;
          color: #5a4a3a;
        }
        .legend-item {
          display: flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
        }
        .legend-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
        }
        .legend-item.open .legend-dot { background: #23a559; box-shadow: 0 0 0 2px rgba(35, 165, 89, 0.2); }
        .legend-item.closed .legend-dot { background: #9ca3af; }
        .legend-pulse {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: rgba(35, 165, 89, 0.3);
          animation: pulse-ring 2s ease-out infinite;
        }
        @keyframes pulse-ring {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(2.5); opacity: 0; }
        }

        /* 3D Marker Styles */
        .vendor-marker-3d {
          position: relative;
          width: 56px;
          height: 56px;
        }
        .marker-pulse {
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          animation: marker-pulse 2s ease-out infinite;
          pointer-events: none;
        }
        @keyframes marker-pulse {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(2); opacity: 0; }
        }
        .marker-core {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow:
            0 6px 20px rgba(0,0,0,0.2),
            0 0 0 3px rgba(255,255,255,0.9),
            inset 0 -2px 4px rgba(0,0,0,0.1);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
          z-index: 2;
        }
        .marker-core:hover {
          transform: scale(1.15);
          box-shadow:
            0 10px 28px rgba(0,0,0,0.25),
            0 0 0 4px rgba(255,255,255,0.95),
            inset 0 -2px 4px rgba(0,0,0,0.1);
        }
        .vendor-marker-3d.selected .marker-core {
          transform: scale(1.2);
          box-shadow:
            0 12px 32px rgba(0,0,0,0.3),
            0 0 0 4px #d08a5f,
            inset 0 -2px 4px rgba(0,0,0,0.1);
        }
        .marker-icon {
          font-size: 22px;
          filter: drop-shadow(0 2px 4px rgba(0,0,0,0.2));
        }
        .marker-label {
          position: absolute;
          bottom: -28px;
          left: 50%;
          transform: translateX(-50%);
          white-space: nowrap;
          padding: 3px 8px;
          background: rgba(30, 25, 20, 0.9);
          color: #fffaf3;
          font-size: 11px;
          font-weight: 600;
          border-radius: 6px;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.2s ease, transform 0.2s ease;
          transform: translateX(-50%) translateY(4px);
        }
        .vendor-marker-3d:hover .marker-label,
        .vendor-marker-3d.selected .marker-label {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }
      `}</style>
    </div>
  );
}