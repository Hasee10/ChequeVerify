import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { reliefPixels } from "./reliefData";

// The relief stays centred and turns gently in place about its vertical axis.
export const RELIEF_PERIOD_S = 7;
export const RELIEF_MAX_YAW_DEG = 12;
/** Yaw in radians at time t: a smooth -12..+12 degree swing; nothing else moves. */
export function reliefYaw(t: number) {
  return THREE.MathUtils.degToRad(RELIEF_MAX_YAW_DEG) * Math.sin((2 * Math.PI * t) / RELIEF_PERIOD_S);
}
/** Extrusion depth in pixel units, tuned to the crop's size and aspect ratio. */
export function reliefDepth(width: number, height: number) {
  // Perceived depth scales with depth / crop size, so wide strings need more
  // pixel units; the cap keeps dense digit strings legible (no spike field).
  return Math.min(19, Math.max(4.6, .074 * Math.max(width, height)));
}

// An explanatory relief of the ORIGINAL image, never a learned activation map.
// Fixed camera, fixed centre, upright: the relief only turns about its Y axis.
export default function PixelRelief({ src, running = true }: { src: string; running?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const runningRef = useRef(running), restartRef = useRef<() => void>(() => {});
  useEffect(() => { runningRef.current = running; restartRef.current(); }, [running]);
  useEffect(() => {
    const el = host.current!;
    delete el.dataset.ready; delete el.dataset.fallback;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch { el.dataset.fallback = "true"; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .92;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // A moderate field of view: enough perspective to reveal the column walls
    // (wall exposure = depth x offset / distance) without distorting the image.
    const camera = new THREE.PerspectiveCamera(30, 2, .1, 400);
    // Warm key from the upper left, cool fill from the right, sage bounce below.
    scene.add(new THREE.HemisphereLight("#fffcf2", "#8fa58b", .95));
    const key = new THREE.DirectionalLight("#fff3df", 2.6);
    key.position.set(-5, 6, 7); scene.add(key);
    const fill = new THREE.DirectionalLight("#dcd6ea", .5);
    fill.position.set(7, -2, 4); scene.add(fill);
    const relief = new THREE.Group(); scene.add(relief);
    const boardGeometry = new RoundedBoxGeometry(1, 1, 1, 1, .02);
    const boardMaterial = new THREE.MeshStandardMaterial({ color: "#e3e1d0", roughness: .9 });
    const board = new THREE.Mesh(boardGeometry, boardMaterial); relief.add(board);
    const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .68, metalness: 0 });
    let geometry: THREE.BufferGeometry | undefined, mesh: THREE.InstancedMesh | undefined;
    // One soft drop shadow on the wall behind the platform; no shadow maps.
    const shadowCanvas = document.createElement("canvas"); shadowCanvas.width = shadowCanvas.height = 64;
    const context = shadowCanvas.getContext("2d")!;
    const gradient = context.createRadialGradient(32, 32, 6, 32, 32, 32);
    gradient.addColorStop(0, "rgba(40,62,46,.28)"); gradient.addColorStop(1, "rgba(40,62,46,0)");
    context.fillStyle = gradient; context.fillRect(0, 0, 64, 64);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeometry = new THREE.PlaneGeometry(1, 1);
    const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial); relief.add(shadow);
    let sourceWidth = 1, sourceHeight = 1, depth = 3;
    let disposed = false, visible = false, frame = 0, start = performance.now(), pausedAt: number | null = null;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const img = new Image();
    img.onload = () => {
      if (disposed) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = sourceWidth = img.naturalWidth; canvas.height = sourceHeight = img.naturalHeight;
        const source = canvas.getContext("2d", { willReadFrequently: true });
        if (!source) throw new Error("Pixel view unavailable");
        source.drawImage(img, 0, 0);
        const samples = reliefPixels(source.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        // Every source pixel stays one cell (world unit = one source pixel).
        geometry = samples.length <= 5000 ? new RoundedBoxGeometry(1, 1, 1, 1, .06) : new THREE.BoxGeometry(1, 1, 1);
        mesh = new THREE.InstancedMesh(geometry, material, samples.length);
        depth = reliefDepth(canvas.width, canvas.height);
        const cell = samples.length <= 5000 ? .9 : .97;
        const object = new THREE.Object3D(), color = new THREE.Color();
        const ivory = new THREE.Color("#f0ecdc"), sage = new THREE.Color("#8daa85"), forest = new THREE.Color("#0b3a25");
        samples.forEach(({ x, y, ink }, index) => {
          const height = .05 + ink * depth;                     // linear in ink
          object.position.set(x + .5 - canvas.width / 2, canvas.height / 2 - y - .5, height / 2);
          object.scale.set(cell, cell, height); object.updateMatrix();
          mesh!.setMatrixAt(index, object.matrix);
          mesh!.setColorAt(index, ink < .5 ? color.copy(ivory).lerp(sage, ink * 2) : color.copy(sage).lerp(forest, ink * 2 - 1));
        });
        // Thin platform fitted to the source, with a soft wall shadow behind it.
        board.scale.set(canvas.width + .8, canvas.height + .8, .45); board.position.z = -.24;
        shadow.scale.set(canvas.width * 1.18 + 3, canvas.height * 1.25 + 3, 1); shadow.position.set(.9, -1.2, -.5);
        mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage); mesh.computeBoundingSphere(); relief.add(mesh);
        el.dataset.ready = "true"; el.dataset.pixels = String(samples.length); el.dataset.depth = depth.toFixed(2);
        resize();
      } catch { el.dataset.fallback = "true"; renderer.domElement.hidden = true; }
    };
    img.onerror = () => { if (!disposed) { el.dataset.fallback = "true"; renderer.domElement.hidden = true; } };
    img.src = src;
    function render(now: number) {
      frame = 0;
      if (disposed || !visible || document.hidden || !el.dataset.ready) return;
      const moving = runningRef.current && !reduced.matches;
      if (moving && pausedAt !== null) { start += now - pausedAt; pausedAt = null; }
      if (!moving && pausedAt === null) pausedAt = now;
      const t = ((pausedAt ?? now) - start) / 1000;
      // Yaw only: position, pitch and roll stay fixed.
      relief.rotation.set(0, reduced.matches ? 0 : reliefYaw(t), 0);
      renderer.render(scene, camera);
      el.dataset.rendering = moving ? "moving" : "idle";
      if (moving) restart();
    }
    function restart() { if (!frame && visible && !disposed && !document.hidden) frame = requestAnimationFrame(render); }
    restartRef.current = restart;
    function resize() {
      const { width, height } = el.getBoundingClientRect(); if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height; camera.updateProjectionMatrix();
      // Frame the upright source with room for the turning near edge.
      const aspect = width / height, fov = THREE.MathUtils.degToRad(camera.fov);
      const fitHeight = (sourceHeight + 2) / .8, fitWidth = (sourceWidth + 2) / .74;
      const distance = Math.max(fitHeight, fitWidth / aspect) / (2 * Math.tan(fov / 2));
      // A slightly raised, centred eye line: upright image, visible top walls.
      camera.position.set(0, distance * .14, distance);
      camera.lookAt(0, 0, depth * .3);
      restart();
    }
    function visibility() { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else restart(); }
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(el);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) resize(); else { cancelAnimationFrame(frame); frame = 0; }
    }); observer.observe(el);
    document.addEventListener("visibilitychange", visibility);
    reduced.addEventListener("change", restart);
    return () => {
      disposed = true; img.onload = img.onerror = null; cancelAnimationFrame(frame); restartRef.current = () => {};
      resizeObserver.disconnect(); observer.disconnect();
      document.removeEventListener("visibilitychange", visibility); reduced.removeEventListener("change", restart);
      mesh?.dispose(); geometry?.dispose(); material.dispose(); boardGeometry.dispose(); boardMaterial.dispose();
      shadowGeometry.dispose(); shadowMaterial.dispose(); shadowTexture.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [src]);
  return <div ref={host} className="pixel-relief" role="img"
    aria-label="3D relief of the original numeric crop, upright and centred, turning gently left and right in place. One column per source pixel; column height is proportional to paper-relative ink intensity. This is not a learned feature map.">
    <img className="relief-fallback" src={src} alt="Original numeric crop; 3D view unavailable" />
  </div>;
}
