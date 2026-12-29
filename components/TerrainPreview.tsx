"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

function elevation(x: number, z: number) {
  const peak = Math.exp(-((x - 0.18) ** 2 / 0.18 + (z + 0.08) ** 2 / 0.2));
  const westRidge =
    0.42 * Math.exp(-((x + 0.72) ** 2 / 0.55 + (z + 0.12) ** 2 / 0.45));
  const eastRidge =
    0.34 * Math.exp(-((x - 0.78) ** 2 / 0.5 + (z - 0.28) ** 2 / 0.35));
  const southRidge =
    0.22 * Math.exp(-((x + 0.05) ** 2 / 0.7 + (z - 0.78) ** 2 / 0.25));
  return Math.max(
    0.02,
    (peak + westRidge + eastRidge + southRidge) * 1.16 +
      0.025 * Math.sin(x * 16) * Math.cos(z * 13),
  );
}

function terrainColor(height: number) {
  const color = new THREE.Color();
  if (height > 0.76) return color.setHSL(0.1, 0.16, 0.88);
  if (height > 0.54) return color.setHSL(0.12, 0.18, 0.54);
  if (height > 0.28) return color.setHSL(0.28, 0.22, 0.29);
  return color.setHSL(0.38, 0.24, 0.17);
}

export default function TerrainPreview() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(2.6, 1.9, 3.1);
    camera.lookAt(0, 0.35, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.3;
    controls.maxDistance = 5.5;
    controls.minPolarAngle = 0.48;
    controls.maxPolarAngle = 1.35;
    controls.target.set(0, 0.35, 0);

    scene.add(new THREE.HemisphereLight("#d9f3f4", "#16242a", 2.2));
    const sun = new THREE.DirectionalLight("#fff4dc", 3.4);
    sun.position.set(-3, 5, 2);
    scene.add(sun);

    const geometry = new THREE.PlaneGeometry(3.8, 3.2, 72, 64);
    const positions = geometry.attributes.position;
    const colors: number[] = [];
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getY(i);
      const h = elevation(x, z);
      positions.setZ(i, h);
      const color = terrainColor(h);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.rotateX(-Math.PI / 2);
    geometry.computeVertexNormals();

    const terrain = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        flatShading: true,
      }),
    );
    terrain.position.y = -0.05;
    scene.add(terrain);

    const wire = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color: "#89d9dc",
        wireframe: true,
        transparent: true,
        opacity: 0.12,
      }),
    );
    wire.position.y = -0.043;
    scene.add(wire);

    const grid = new THREE.GridHelper(4.8, 24, "#65b9c0", "#24434d");
    grid.position.y = -0.1;
    const gridMaterials = Array.isArray(grid.material)
      ? grid.material
      : [grid.material];
    gridMaterials.forEach((material) => {
      material.transparent = true;
      material.opacity = 0.24;
    });
    scene.add(grid);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.05, 0.12, 64),
      new THREE.MeshStandardMaterial({ color: "#142127", roughness: 1 }),
    );
    base.position.y = -0.18;
    scene.add(base);

    const resize = () => {
      const width = host.clientWidth || 1;
      const height = host.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let frame = 0;
    const render = () => {
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      geometry.dispose();
      terrain.material.dispose();
      wire.material.dispose();
      base.geometry.dispose();
      base.material.dispose();
      grid.geometry.dispose();
      gridMaterials.forEach((material) => material.dispose());
      renderer.dispose();
      if (host.contains(renderer.domElement))
        host.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="terrain-preview"
      aria-label="Local 3D terrain mesh preview"
    >
      <div className="terrain-fallback" aria-hidden="true">
        <div className="terrain-grid" />
        <div className="terrain-mountain">
          <i className="terrain-snow" />
          <i className="terrain-ridge" />
        </div>
        <div className="terrain-base" />
      </div>
    </div>
  );
}
