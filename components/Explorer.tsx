"use client";

import dynamic from "next/dynamic";
import { routes, routeMetrics } from "@/data/routes";
import { useExplorerStore } from "@/data/explorer-store";

const MountainScene = dynamic(() => import("@/components/MountainScene"), {
  ssr: false,
});

export default function Explorer() {
  const {
    activeRoute,
    progress,
    layers,
    setActiveRoute,
    setProgress,
    setLayer,
  } = useExplorerStore();
  const route = routes[activeRoute];
  const metrics = routeMetrics(progress, route);
  const activeCamp = route.camps.reduce(
    (current, camp) => (camp.progress <= progress ? camp : current),
    route.camps[0],
  );

  return (
    <main className="explorer-shell">
      <header className="app-header">
        <div className="app-identity">
          <span className="identity-mark">⌁</span>
          <strong>KILI-NAV 3D</strong>
          <span className="identity-divider" />
          <button className="route-picker">
            ⛰ &nbsp;{route.name} ({route.days} Days)⌄
          </button>
        </div>
        <div className="live-badge">
          <span /> LIVE 3D VIEWPORT
        </div>
        <div className="header-actions">
          <span className="collaborators">
            Collaboratives: <i>●</i>
            <i>●</i>
            <b>+4</b>
          </span>
          <button className="build-badge">◉ &nbsp; Sirily23 / 24H Build</button>
        </div>
      </header>

      <section className="workspace">
        <aside className="control-panel left-panel">
          <div className="panel-heading">
            <span>Route Stage</span>
            <button>×</button>
          </div>
          <div className="day-stepper">
            {Array.from({ length: route.days }, (_, index) => (
              <button
                key={index}
                className={
                  index <= Math.floor(progress * route.days) ? "active" : ""
                }
              >
                <i />
                Day {index + 1}
              </button>
            ))}
          </div>
          <div className="panel-rule" />
          <div className="panel-heading">
            <span>Acclimatization</span>
          </div>
          <div className="acclim-row">
            <span>Acclimatization Slope</span>
            <b>-26%</b>
          </div>
          <div className="acclim-bar">
            <i />
            <b />
          </div>
          <div className="acclim-row">
            <span>Normals route slope</span>
            <b>-35%</b>
          </div>
          <div className="acclim-bar muted">
            <i />
          </div>
          <div className="metric-pair">
            <div>
              <span>Altitude Gain</span>
              <strong>+4,150m</strong>
            </div>
            <div>
              <span>Altitude Gain</span>
              <strong>+4,150m</strong>
            </div>
          </div>
          <div className="panel-rule" />
          <div className="panel-heading">
            <span>Quick Links</span>
          </div>
          <ControlToggle
            label="Contours"
            checked={layers.contours}
            onChange={(value) => setLayer("contours", value)}
          />
          <ControlToggle
            label="Terrain Mesh"
            checked={layers.climate}
            onChange={(value) => setLayer("climate", value)}
          />
          <ControlToggle
            label="Weather Layer"
            checked={layers.satellite}
            onChange={(value) => setLayer("satellite", value)}
          />
          <ControlToggle
            label="Camp Info"
            checked={layers.camps}
            onChange={(value) => setLayer("camps", value)}
          />
        </aside>

        <section className="model-stage">
          <MountainScene
            progress={progress}
            activeRoute={activeRoute}
            layers={layers}
          />
          <div className="map-label peak-label">
            <strong>Uhuru Peak</strong>
            <span>5,895 m</span>
          </div>
          <div className="map-label shira-label">
            <strong>
              {activeRoute === "machame" ? "Shira Camp" : "Shira 2 Camp"}
            </strong>
            <span>{activeRoute === "machame" ? "3,750 m" : "3,840 m"}</span>
          </div>
          <div className="map-label barafu-label">
            <strong>Barafu Camp</strong>
            <span>4,673 m</span>
          </div>
          <div className="map-label gate-label">
            <strong>{route.camps[0].name}</strong>
            <span>{route.camps[0].elevation.toLocaleString()} m</span>
          </div>
          <div className="map-label barranco-label">
            <strong>{activeCamp.name}</strong>
            <span>{activeCamp.elevation.toLocaleString()} m</span>
          </div>
          <div className="map-label karanga-label">
            <strong>
              {route.camps[Math.min(3, route.camps.length - 1)].name}
            </strong>
            <span>
              {route.camps[
                Math.min(3, route.camps.length - 1)
              ].elevation.toLocaleString()}{" "}
              m
            </span>
          </div>
        </section>

        <aside className="control-panel right-panel">
          <div className="panel-heading">
            <span>Waypoint detail</span>
            <button>×</button>
          </div>
          <h2>
            {activeCamp.name} -<br />
            <strong>
              {activeCamp.name === "Uhuru Peak"
                ? "Final Summit Stage"
                : "Route Stage"}
            </strong>
          </h2>
          <div className="detail-rule" />
          <div className="detail-grid">
            <span>
              Current Weather<b>☼ &nbsp; -5°C</b>
            </span>
            <span>
              Difficulty<b className="warning">♨ &nbsp; Strenuous</b>
            </span>
          </div>
          <div className="panel-heading sub">
            <span>Current Location</span>
          </div>
          <button className="detail-button">Waypoint detail</button>
          <span className="field-label">Description</span>
          <button className="detail-select">{route.name} (VI-Ripo)⌄</button>
          <div className="camera-card">
            <div className="panel-heading">
              <span>3D Camera</span>
            </div>
            <button>◈ &nbsp; Orbit</button>
            <button>⌘ &nbsp; Pan</button>
            <button>
              ▣ &nbsp; Fly-through <small>Zoom 100%</small>
            </button>
            <div className="gps">
              <span>GIS Coordinates</span>
              <b>3°04′33″S &nbsp; 37°21′12″E</b>
            </div>
          </div>
        </aside>
      </section>

      <section className="bottom-dock">
        <div className="chart-heading">
          <strong>Elevation Profile</strong>
          <span className="slope-pill">⌁ &nbsp; Current Route Slope (3h)</span>
        </div>
        <div
          className="profile-chart"
          style={{ "--progress": `${progress * 100}%` } as React.CSSProperties}
        >
          <div className="chart-area">
            <div className="chart-fill" />
            <div className="chart-line" />
            <div className="chart-marker" />
            <input
              aria-label="Scrub route progress"
              type="range"
              min="0"
              max="1"
              step="0.001"
              value={progress}
              onChange={(event) => setProgress(Number(event.target.value))}
            />
          </div>
          <div className="chart-axis">
            <span>1,000 m</span>
            <span>2,000 m</span>
            <span>4,000 m</span>
            <span>5,895 m</span>
          </div>
          <div className="chart-camps">
            <span>Day 1</span>
            <span>Day 2</span>
            <span>Day 3</span>
            <span>Day 4</span>
            <span>Day 5</span>
            <span>Day 6</span>
            <span>Day 7</span>
            <span>Day 8</span>
          </div>
          <div className="chart-summary">
            <strong>{route.distanceKm}.4 km</strong>
            <span>Total Distance</span>
            <span>
              Elevation Gain: +{route.elevationGain.toLocaleString()}m
            </span>
            <span>Estimated Trekking Time: 2h 3min</span>
          </div>
        </div>
      </section>
      <div className="map-tools">
        <button>＋</button>
        <button>−</button>
        <span className="compass">N</span>
        <span>Scale 1:50,000</span>
      </div>
    </main>
  );
}

function PanelTitle({ index, title }: { index: string; title: string }) {
  return (
    <div className="panel-title">
      <strong>{index} /</strong>
      <span>{title}</span>
    </div>
  );
}
function RouteToggle({
  name,
  meta,
  stats,
  color,
  active,
  onClick,
}: {
  name: string;
  meta: string;
  stats: string;
  color: "orange" | "blue";
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`route-card${active ? " selected" : ""}`}
      onClick={onClick}
      aria-pressed={active}
    >
      <span className={`route-swatch ${color}`} />
      <span className="route-card-copy">
        <strong>
          {name} <em>({meta})</em>
        </strong>
        <small>{stats}</small>
      </span>
      <span className="switch" />
    </button>
  );
}
function ControlToggle({
  label,
  checked,
  onChange,
  radio = false,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  radio?: boolean;
}) {
  return (
    <label className="control-toggle">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <i className={radio ? "radio" : ""} />
    </label>
  );
}
