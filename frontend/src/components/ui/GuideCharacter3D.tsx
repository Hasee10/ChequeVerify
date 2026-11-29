import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** Idle timing, exported for tests: breathing period and blink spacing. */
export const PIP_MOTION = { breathSeconds: 3.6, blinkMinMs: 2600, blinkMaxMs: 5600, greetSeconds: 2.4 };

/**
 * Pip, the workspace field guide. An original procedural model (no remote
 * assets, AI service or model inference): ivory shell, glossy dark visor
 * with glowing sage eyes, sage ear pods with lavender rims, a floating egg
 * body and jointed arms. `greet` changes trigger the greeting wave.
 */
export default function GuideCharacter3D({ greet = 0 }: { greet?: number }) {
  const host = useRef<HTMLSpanElement>(null);
  const greetRef = useRef<() => void>(() => {});
  useEffect(() => { greetRef.current(); }, [greet]);
  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch {
      el.dataset.fallback = "true";
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(), model = new THREE.Group();
    scene.add(model);
    const camera = new THREE.PerspectiveCamera(24, .86, .1, 50);
    camera.position.set(.8, .5, 9.4);
    camera.lookAt(0, .05, 0);
    // Soft studio light: warm key, cool sage bounce, lavender rim.
    scene.add(new THREE.HemisphereLight("#fffaf0", "#a8bfae", 1.9));
    const key = new THREE.DirectionalLight("#fff4e2", 2.6);
    key.position.set(-4, 6, 7); scene.add(key);
    const rim = new THREE.DirectionalLight("#d2c2f0", 2.2);
    rim.position.set(5, 3, -4); scene.add(rim);
    const fill = new THREE.DirectionalLight("#e3f3e9", .9);
    fill.position.set(3, -2, 5); scene.add(fill);

    const ivory = new THREE.MeshPhysicalMaterial({ color: "#f6f1e6", roughness: .32, clearcoat: 1, clearcoatRoughness: .22 });
    const sage = new THREE.MeshPhysicalMaterial({ color: "#9cc0aa", roughness: .38, clearcoat: .7, clearcoatRoughness: .3 });
    const lavender = new THREE.MeshPhysicalMaterial({ color: "#b8a3cc", roughness: .35, clearcoat: .6 });
    const joint = new THREE.MeshStandardMaterial({ color: "#3f514d", roughness: .45, metalness: .2 });
    const visorMat = new THREE.MeshPhysicalMaterial({ color: "#121918", roughness: .12, metalness: .1, clearcoat: 1, clearcoatRoughness: .05 });
    const glow = new THREE.MeshBasicMaterial({ color: "#bdf2d6" });
    const halo = new THREE.MeshBasicMaterial({ color: "#7fe0b6", transparent: true, opacity: .16, depthWrite: false });
    const chestGlow = new THREE.MeshStandardMaterial({ color: "#a8e8cb", emissive: "#5ccf9e", emissiveIntensity: .9, roughness: .25 });
    const shine = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .32, depthWrite: false });
    const materials = [ivory, sage, lavender, joint, visorMat, glow, halo, chestGlow, shine];
    const sphere = new THREE.SphereGeometry(1, 40, 28);
    const lowerShell = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5);
    const add = (mesh: THREE.Mesh, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
    const ball = (sx: number, sy: number, sz: number, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const mesh = add(new THREE.Mesh(sphere, mat), parent, x, y, z); mesh.scale.set(sx, sy, sz); return mesh;
    };
    const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) =>
      add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat), parent, x, y, z);

    // Floating egg body: ivory upper, sage lower shell, glowing chest light.
    const body = new THREE.Group(); body.position.y = -.92; model.add(body);
    ball(.74, .86, .64, ivory, body);
    const shell = add(new THREE.Mesh(lowerShell, sage), body, 0, -.06, 0); shell.scale.set(.765, .9, .665);
    ball(.15, .11, .06, chestGlow, body, 0, .3, .6);
    ball(.07, .045, .02, shine, body, -.04, .33, .655);
    // Neck.
    add(new THREE.Mesh(new THREE.CylinderGeometry(.2, .24, .22, 28), joint), model, 0, -.08, 0);

    // Head: rounded shell, sage crown, ear pods with lavender rims, visor face.
    const head = new THREE.Group(); head.position.y = .62; model.add(head);
    ball(1.12, .92, .9, ivory, head);
    const crown = ball(.42, .2, .32, sage, head, 0, .84, .08); crown.rotation.x = -.25;
    [-1, 1].forEach((side) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(.33, .33, .2, 36), sage);
      pod.rotation.z = Math.PI / 2; add(pod, head, side * 1.08, -.02, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.24, .04, 12, 36), lavender);
      ring.rotation.y = Math.PI / 2; add(ring, head, side * 1.19, -.02, 0);
    });
    // The visor sits proud of the shell (shell front is at z = .9).
    rbox(1.5, .98, .4, .28, visorMat, head, 0, -.04, .78);
    ball(.26, .05, .02, shine, head, -.42, .3, .985).rotation.z = .15;
    const face = new THREE.Group(); face.position.set(0, -.02, .985); head.add(face);
    const eyes = new THREE.Group(); face.add(eyes);
    [-.34, .34].forEach((x) => {
      rbox(.17, .3, .03, .084, glow, eyes, x, .05, .01);
      // Soft elliptical glow around each eye (no hard-edged frame).
      ball(.15, .21, .004, halo, eyes, x, .05, -.002);
    });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(.13, .028, 10, 24, Math.PI), glow);
    smile.rotation.z = Math.PI; add(smile, face, 0, -.2, .01);
    [-.56, .56].forEach((x) => rbox(.12, .035, .01, .015, glow, face, x, -.2, .01));

    // Arms: shoulder joint, ivory upper arm, sage cuff, ivory hand.
    const arm = (side: number) => {
      const shoulder = new THREE.Group(); shoulder.position.set(side * .7, -.62, 0); model.add(shoulder);
      ball(.15, .15, .15, joint, shoulder);
      const upper = ball(.15, .3, .15, ivory, shoulder, 0, -.3, 0);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .1, 24), sage); add(cuff, shoulder, 0, -.56, 0);
      ball(.15, .15, .15, ivory, shoulder, 0, -.72, 0);
      void upper;
      return shoulder;
    };
    const leftArm = arm(-1), rightArm = arm(1);
    const rest = { left: -.18, right: .18 }, wave = { lift: 2.55 };
    leftArm.rotation.z = rest.left; rightArm.rotation.z = rest.right;

    // Soft contact shadow under the floating body.
    const shadowCanvas = document.createElement("canvas"); shadowCanvas.width = shadowCanvas.height = 64;
    const ctx = shadowCanvas.getContext("2d")!, gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(46,74,58,.34)"); gradient.addColorStop(1, "rgba(46,74,58,0)");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .8), shadowMaterial);
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -2.02, 0); scene.add(shadow);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, disposed = false, visible = true, last = 0, hover = 0, hoverTarget = 0;
    let nextBlink = performance.now() + 1800, blinkStart = -1e9, greetStart = performance.now();
    const ease = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
    function pose(now: number) {
      const t = now / 1000;
      if (reduced.matches) {
        model.position.y = 0; head.rotation.set(0, 0, 0); body.scale.set(1, 1, 1);
        eyes.scale.y = 1; rightArm.rotation.z = rest.right; leftArm.rotation.z = rest.left;
        return false;
      }
      // Breathing: a slow float and a slight swell of the body.
      const breath = Math.sin((2 * Math.PI * t) / PIP_MOTION.breathSeconds);
      model.position.y = breath * .045;
      body.scale.set(1 + breath * .012, 1 - breath * .008, 1 + breath * .012);
      // Subtle head movement, leaning toward the pointer while hovered.
      hover += (hoverTarget - hover) * .12;
      head.rotation.set(Math.sin(t * .53) * .035, Math.sin(t * .41) * .11 + hover * .28, Math.sin(t * .67) * .04);
      // Natural blinking at irregular intervals.
      if (now >= nextBlink) { blinkStart = now; nextBlink = now + PIP_MOTION.blinkMinMs + Math.random() * (PIP_MOTION.blinkMaxMs - PIP_MOTION.blinkMinMs); }
      const b = (now - blinkStart) / 150;
      eyes.scale.y = b >= 0 && b < 1 ? Math.max(.08, Math.abs(1 - 2 * b)) : 1;
      // Greeting: raise the right arm, wave, lower it again.
      const g = (now - greetStart) / 1000 / PIP_MOTION.greetSeconds;
      if (g >= 0 && g < 1) {
        const lift = ease(g / .18) * (1 - ease((g - .78) / .22));
        rightArm.rotation.z = rest.right + lift * wave.lift + lift * Math.sin(g * Math.PI * 7) * .28;
        leftArm.rotation.z = rest.left - lift * .08;
      } else {
        rightArm.rotation.z = rest.right + Math.sin(t * 1.1) * .03;
        leftArm.rotation.z = rest.left - Math.sin(t * 1.1 + .6) * .03;
      }
      return true;
    }
    function render(now: number) {
      frame = 0;
      if (disposed || !visible || document.hidden) return;
      // ~30 fps is plenty for a small idle character.
      if (now - last < 32) { frame = requestAnimationFrame(render); return; }
      last = now;
      const animating = pose(now);
      renderer.render(scene, camera);
      el.dataset.ready = "true";
      if (animating) frame = requestAnimationFrame(render);
    }
    function wake() { if (!frame && !disposed && visible && !document.hidden) frame = requestAnimationFrame(render); }
    greetRef.current = () => { greetStart = performance.now(); wake(); };
    function resize() {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height; camera.updateProjectionMatrix();
      last = 0; wake();
    }
    function move(e: PointerEvent) {
      const rect = el.getBoundingClientRect();
      hoverTarget = ((e.clientX - rect.left) / rect.width - .5) * 2;
      wake();
    }
    function leave() { hoverTarget = 0; }
    function visibility() { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); }
    const ro = new ResizeObserver(resize); ro.observe(el);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake(); else { cancelAnimationFrame(frame); frame = 0; }
    });
    io.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", visibility);
    reduced.addEventListener("change", wake);
    resize();
    return () => {
      disposed = true; greetRef.current = () => {};
      cancelAnimationFrame(frame); ro.disconnect(); io.disconnect();
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", visibility); reduced.removeEventListener("change", wake);
      const geometries = new Set<THREE.BufferGeometry>();
      scene.traverse((obj) => { if (obj instanceof THREE.Mesh) geometries.add(obj.geometry); });
      geometries.forEach((g) => g.dispose());
      [...materials, shadowMaterial].forEach((m) => m.dispose());
      shadowTexture.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, []);
  return (
    <span ref={host} className="guide-model" aria-hidden="true">
      <span className="guide-model-fallback">✦</span>
    </span>
  );
}
