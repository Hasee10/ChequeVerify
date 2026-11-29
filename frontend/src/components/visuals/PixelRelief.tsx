import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { reliefPixels } from "./reliefData";

// An explanatory relief of the ORIGINAL image, never a learned activation map.
export default function PixelRelief({ src }: { src: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    delete el.dataset.ready; delete el.dataset.fallback;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch { el.dataset.fallback = "true"; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .9;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-5.5, 5.5, 3.3, -3.3, .1, 100);
    // Three-quarter view: the top, front and right walls of each column show.
    camera.position.set(2.7, -7.7, 8.3);
    camera.lookAt(0, .2, .25);
    // Sage ground bounce keeps shaded walls green, never black.
    scene.add(new THREE.HemisphereLight("#fffcf2", "#93a690", 1.05));
    const key = new THREE.DirectionalLight("#fff4e2", 2.5);
    key.position.set(-4.5, -5, 7.5); scene.add(key);
    const fill = new THREE.DirectionalLight("#dcd6ea", .55);
    fill.position.set(7, 1, 3); scene.add(fill);
    const group = new THREE.Group(); group.rotation.z = -.035; scene.add(group);
    const boardGeometry = new RoundedBoxGeometry(1, 1, .05, 1, .016);
    const boardMaterial = new THREE.MeshStandardMaterial({color: "#e4e3d2", roughness: .9});
    const board = new THREE.Mesh(boardGeometry, boardMaterial); board.position.z = -.03;
    group.add(board);
    const material = new THREE.MeshStandardMaterial({color: "#ffffff", roughness: .72, metalness: 0});
    let geometry: THREE.BufferGeometry | undefined, mesh: THREE.InstancedMesh | undefined;
    // A single soft contact wash; no extra render passes or shadow maps.
    const shadowCanvas = document.createElement("canvas"); shadowCanvas.width = shadowCanvas.height = 64;
    const context = shadowCanvas.getContext("2d")!;
    const gradient = context.createRadialGradient(32, 32, 10, 32, 32, 32);
    gradient.addColorStop(0, "rgba(48,72,52,.16)"); gradient.addColorStop(1, "rgba(48,72,52,0)");
    context.fillStyle = gradient; context.fillRect(0, 0, 64, 64);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeometry = new THREE.PlaneGeometry(1, 1);
    const shadowMaterial = new THREE.MeshBasicMaterial({map: shadowTexture, transparent: true, depthWrite: false});
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial); shadow.position.z = -.09; group.add(shadow);
    let disposed = false, visible = false, frame = 0, drag = false, lastX = 0, lastY = 0;
    let targetX = 0, targetZ = -.035, velocityX = 0, velocityZ = 0, lastMove = 0, previousFrame = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const img = new Image();
    img.onload = () => {
      if (disposed) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const source = canvas.getContext("2d", {willReadFrequently: true});
        if (!source) throw new Error("Pixel view unavailable");
        source.drawImage(img, 0, 0);
        const samples = reliefPixels(source.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        // Every source pixel stays one cell. Bevel only coarse scans, where its
        // silhouette is visible; dense scans reuse a 12-triangle box instead.
        geometry = samples.length <= 5000 ? new RoundedBoxGeometry(1, 1, 1, 1, .025) : new THREE.BoxGeometry(1, 1, 1);
        mesh = new THREE.InstancedMesh(geometry, material, samples.length);
        const unit = Math.min(9.2 / canvas.width, 4.6 / canvas.height);
        const paperWidth = canvas.width * unit, paperHeight = canvas.height * unit;
        board.scale.set(paperWidth + .14, paperHeight + .14, 1);
        shadow.scale.set(paperWidth + 1.1, paperHeight + 1, 1);
        // Small seams separate cells where a cell spans several screen pixels.
        const cell = unit * (samples.length <= 5000 ? .93 : .998);
        const object = new THREE.Object3D(), color = new THREE.Color();
        const ivory = new THREE.Color("#efecdc"), sage = new THREE.Color("#8eaa86"), forest = new THREE.Color("#0c3a26");
        samples.forEach(({x, y, ink}, index) => {
          // Height stays linear in ink; colour runs ivory → sage → forest.
          const height = .004 + ink * .62;
          object.position.set((x + .5 - canvas.width / 2) * unit, (canvas.height / 2 - y - .5) * unit, height / 2);
          object.scale.set(cell, cell, height); object.updateMatrix();
          mesh!.setMatrixAt(index, object.matrix);
          mesh!.setColorAt(index, ink < .5 ? color.copy(ivory).lerp(sage, ink * 2) : color.copy(sage).lerp(forest, ink * 2 - 1));
        });
        mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage); mesh.computeBoundingSphere(); group.add(mesh);
        el.dataset.ready = "true"; el.dataset.pixels = String(samples.length);
        restart();
      } catch { el.dataset.fallback = "true"; renderer.domElement.hidden = true; }
    };
    img.onerror = () => { if (!disposed) { el.dataset.fallback = "true"; renderer.domElement.hidden = true; } };
    img.src = src;
    const clamp = () => { targetX = THREE.MathUtils.clamp(targetX, -.38, .38); targetZ = THREE.MathUtils.clamp(targetZ, -.7, .7); };
    function render(now: number) {
      frame = 0;
      if (disposed || !visible || document.hidden) return;
      const dt = Math.min((now - previousFrame) / 16.67 || 1, 2); previousFrame = now;
      if (!drag && !reduced.matches) {
        targetX += velocityX * dt; targetZ += velocityZ * dt; clamp();
        velocityX *= Math.pow(.78, dt); velocityZ *= Math.pow(.78, dt);
      }
      const blend = reduced.matches ? 1 : 1 - Math.pow(.78, dt);
      group.rotation.x += (targetX - group.rotation.x) * blend;
      group.rotation.z += (targetZ - group.rotation.z) * blend;
      renderer.render(scene, camera);
      const moving = Math.abs(targetX - group.rotation.x) + Math.abs(targetZ - group.rotation.z) + Math.abs(velocityX) + Math.abs(velocityZ) > .0006;
      el.dataset.rendering = moving ? "moving" : "idle";
      if (moving) restart();
    }
    function restart() { if (!frame && visible && !disposed && !document.hidden) frame = requestAnimationFrame(render); }
    function resize() {
      const {width, height} = el.getBoundingClientRect(); if (!width || !height) return;
      renderer.setSize(width, height);
      const halfWidth = Math.max(5.6, 2.55 * width / height);
      camera.left = -halfWidth; camera.right = halfWidth;
      camera.top = halfWidth * height / width; camera.bottom = -camera.top;
      camera.updateProjectionMatrix(); restart();
    }
    function down(e: PointerEvent) {
      drag = true; velocityX = velocityZ = 0; lastX = e.clientX; lastY = e.clientY;
      el.setPointerCapture(e.pointerId); el.focus({preventScroll: true});
    }
    function move(e: PointerEvent) {
      if (!drag) return;
      const dx = (e.clientX - lastX) * .004, dy = (e.clientY - lastY) * .004;
      targetZ += dx; targetX += dy; clamp();
      velocityZ = THREE.MathUtils.clamp(dx * .3, -.012, .012);
      velocityX = THREE.MathUtils.clamp(dy * .3, -.009, .009);
      lastX = e.clientX; lastY = e.clientY; lastMove = performance.now(); restart();
    }
    function up() { drag = false; if (performance.now() - lastMove > 80) velocityX = velocityZ = 0; restart(); }
    function keyboard(e: KeyboardEvent) {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(e.key)) return;
      e.preventDefault(); velocityX = velocityZ = 0;
      if (e.key === "Home") { targetX = 0; targetZ = -.035; }
      else {
        targetZ += e.key === "ArrowLeft" ? -.12 : e.key === "ArrowRight" ? .12 : 0;
        targetX += e.key === "ArrowUp" ? -.1 : e.key === "ArrowDown" ? .1 : 0; clamp();
      }
      restart();
    }
    function visibility() { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else { previousFrame = 0; restart(); } }
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(el);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) { previousFrame = 0; resize(); } else { cancelAnimationFrame(frame); frame = 0; }
    }); observer.observe(el);
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("keydown", keyboard);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true; img.onload = img.onerror = null; cancelAnimationFrame(frame);
      resizeObserver.disconnect(); observer.disconnect();
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("keydown", keyboard);
      document.removeEventListener("visibilitychange", visibility);
      mesh?.dispose(); geometry?.dispose(); material.dispose(); boardGeometry.dispose(); boardMaterial.dispose();
      shadowGeometry.dispose(); shadowMaterial.dispose(); shadowTexture.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, [src]);
  return <div ref={host} className="pixel-relief" role="img" tabIndex={0}
    aria-label="3D relief of the original numeric crop. One cell per source pixel; height is proportional to paper-relative ink intensity. Drag or use arrow keys to inspect; Home resets the view. This is not a learned feature map.">
    <img className="relief-fallback" src={src} alt="Original numeric crop; 3D view unavailable" />
  </div>;
}
