import { useEffect, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ease, openingPose, openingProgress, RIBBON_LIGHT, RIBBON_LOOK, type OpeningSceneState } from "./openingMotion";
import { createRibbonGeometry, ribbonAnimationActive, updateRibbonGeometry } from "./ribbonGeometry";

import { createBrandLayers } from "../../brand/geometry";
export { createBrandGeometry } from "../../brand/geometry";

performance.mark("cv-opening:scene-module");

export default function OpeningBrandScene({ state, wake }: {
  state: MutableRefObject<OpeningSceneState>;
  wake: MutableRefObject<() => void>;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!, stage = el.closest<HTMLElement>(".depth-stage")!;
    performance.mark("cv-opening:scene-effect");
    // Creating a WebGL context while the GPU is still rasterising the first
    // frames blocks the main thread (measured 0.2-1 s on modest GPUs). The 2D
    // ribbons are already moving, so wait for a short run of smooth frames
    // (bounded) before starting WebGL.
    let stop: (() => void) | undefined, cancelled = false, smooth = 0, last = 0, raf = 0;
    const waitStart = performance.now();
    const settle = (now: number) => {
      if (cancelled) return;
      smooth = last && now - last < 26 ? smooth + 1 : 0; last = now;
      if (smooth >= 5 || now - waitStart > 1400) stop = start(el, stage, state, wake);
      else raf = requestAnimationFrame(settle);
    };
    raf = requestAnimationFrame(settle);
    return () => { cancelled = true; cancelAnimationFrame(raf); stop?.(); };
  }, [state, wake]);
  return <div ref={host} className="opening-brand-scene" aria-hidden="true" />;
}

const ribbonVertex = `varying vec3 vNormal; varying vec2 vUv;
  void main(){ vNormal = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
// Same lighting as shadeRibbon() in the 2D first paint, evaluated per pixel.
// Output stays in display space so both renderers show identical colours.
const ribbonFragment = `uniform vec3 uColor, uKey; uniform float uAmbient, uDiffuse, uSheen, uPower, uRim;
  varying vec3 vNormal; varying vec2 vUv;
  void main(){
    vec3 n = normalize(vNormal); if (n.z < 0.) n = -n;
    vec3 l = normalize(uKey); vec3 h = normalize(l + vec3(0., 0., 1.));
    float light = uAmbient + .06 * n.y + uDiffuse * max(dot(n, l), 0.);
    float spec = uSheen * pow(max(dot(n, h), 0.), uPower) + uRim * (1. - n.z);
    float edge = abs(vUv.y - .5) * 2.; float aa = max(fwidth(edge), .002);
    float selvage = smoothstep(.9 - aa, .98 + aa, edge);
    gl_FragColor = vec4(min(vec3(1.), uColor * light * mix(1., .93, selvage) + spec), 1.);
  }`;

function start(el: HTMLDivElement, stage: HTMLElement, state: MutableRefObject<OpeningSceneState>,
  wake: MutableRefObject<() => void>): (() => void) | undefined {
    const initializationStart = performance.now();
    performance.mark("cv-opening:scene-start");
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      performance.mark("cv-opening:renderer");
    } catch {
      stage.dataset.brandScene = "fallback";
      return;
    }
    const dpr = Math.min(devicePixelRatio, innerWidth < 600 ? 1.35 : 1.6);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-8, 8, 5, -5, 0.1, 100);
    camera.position.z = 30;
    scene.add(new THREE.HemisphereLight("#fff9ef", "#a695b4", 0.9));
    const key = new THREE.DirectionalLight("#fff8e8", 2.3);
    key.position.set(-4, 6, 9); scene.add(key);
    const rim = new THREE.DirectionalLight("#d9c5fa", 1.4);
    rim.position.set(5, 0, 2); scene.add(rim);

    const ribbons = new THREE.Group();
    scene.add(ribbons);
    const geometries: THREE.BufferGeometry[] = [], materials: THREE.Material[] = [];
    // Two satin bands driven by the shared model; opaque, so they occlude
    // correctly in depth and fully cover the 2D layer during the hand-over.
    const strips = RIBBON_LOOK.map((look) => {
      const geo = createRibbonGeometry();
      const material = new THREE.ShaderMaterial({
        vertexShader: ribbonVertex, fragmentShader: ribbonFragment, side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Vector3(...look.color) }, uKey: { value: new THREE.Vector3(...RIBBON_LIGHT.key) },
          uAmbient: { value: RIBBON_LIGHT.ambient }, uDiffuse: { value: RIBBON_LIGHT.diffuse },
          uSheen: { value: RIBBON_LIGHT.sheen }, uPower: { value: RIBBON_LIGHT.sheenPower }, uRim: { value: RIBBON_LIGHT.rim },
        },
      });
      const mesh = new THREE.Mesh(geo, material);
      // Visible from the start so compileAsync prepares its program up front.
      mesh.frustumCulled = false;
      ribbons.add(mesh);
      return mesh;
    });
    let ribbonsReleased = false;
    // Once both tails have left the stage the bands are never drawn again.
    function releaseRibbons() {
      if (ribbonsReleased) return;
      ribbonsReleased = true; scene.remove(ribbons);
      strips.forEach(mesh => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); });
    }

    performance.mark("cv-opening:ribbons-built");
    const emblem = new THREE.Group(); scene.add(emblem);
    const brandLayers = createBrandLayers();
    const brandGeo = mergeGeometries(brandLayers.map(layer => layer.geometry)); geometries.push(brandGeo);
    const reveal = { value: 0 };
    const solid = new THREE.Group(); emblem.add(solid);
    const brandMaterials: THREE.MeshPhongMaterial[] = [];
    for (const layer of brandLayers) {
      geometries.push(layer.geometry);
      const material = new THREE.MeshPhongMaterial({
        color: layer.color, shininess: 28, specular: new THREE.Color("#809785"),
        transparent: true,
      });
      material.onBeforeCompile = shader => {
        shader.uniforms.uReveal = reveal;
        shader.fragmentShader = "uniform float uReveal;\n" + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          float grain = fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
          if(grain > uReveal) discard;`);
      };
      material.userData.sheetOpacity = layer.id.endsWith("sheet") ? .94 : 1;
      brandMaterials.push(material); materials.push(material);
      const sheet = new THREE.Mesh(layer.geometry, material);
      sheet.name = layer.id; solid.add(sheet);
    }
    // Sample only the approved emblem's surfaces, including the scanning brackets.
    const samplingMaterial = new THREE.MeshBasicMaterial();
    const samplingMesh = new THREE.Mesh(brandGeo, samplingMaterial);
    let seed = 41;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const count = innerWidth < 600 ? 3800 : 6800;
    const positions = new Float32Array(count * 3), scatter = new Float32Array(count * 3), seeds = new Float32Array(count);
    // Three r182 supports this method; the matching @types declaration omits it.
    const sampler = new MeshSurfaceSampler(samplingMesh) as MeshSurfaceSampler & {
      setRandomGenerator(fn: () => number): MeshSurfaceSampler;
    };
    sampler.setRandomGenerator(random).build();
    const point = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      sampler.sample(point); point.toArray(positions, i * 3);
      scatter.set([point.x * 1.25 + (random() - .5) * .22,
        point.y * 1.25 + (random() - .5) * .22,
        point.z + (random() - .5) * .6], i * 3);
      seeds[i] = random();
    }
    performance.mark("cv-opening:particles-sampled");
    const particleGeo = new THREE.BufferGeometry(); geometries.push(particleGeo);
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
    particleGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    const uniforms = {
      uAssembly: { value: 0 }, uOpacity: { value: 0 }, uDpr: { value: dpr },
      uTime: { value: 0 }, uPointer: { value: new THREE.Vector2() },
      uInteraction: { value: 0 }, uPointScale: { value: 1 },
    };
    const particlesMaterial = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 aScatter; attribute float aSeed;
        uniform float uAssembly,uDpr,uTime,uInteraction,uPointScale;
        uniform vec2 uPointer; varying float vSeed,vDepth;
        void main(){
          vec3 p=mix(aScatter,position,uAssembly);
          float loose=1.-uAssembly;
          p.xy+=vec2(sin(aSeed*30.+uTime*.35),cos(aSeed*28.+uTime*.3))*.025*loose;
          vec2 d=p.xy-uPointer; float near=exp(-dot(d,d)*18.);
          p.xy+=d*near*uInteraction*.23;
          p.z+=near*uInteraction*.08;
          vec4 mv=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=(1.7+aSeed*1.9)*uDpr*uPointScale;
          vSeed=aSeed;vDepth=clamp((position.z+.08)*5.,0.,1.);
        }`,
      fragmentShader: `uniform float uOpacity; varying float vSeed,vDepth;
        void main(){
          vec2 p=gl_PointCoord-.5; float r=length(p);
          float alpha=(1.-smoothstep(.34,.5,r))*uOpacity;
          if(alpha<.01)discard;
          vec3 ink=mix(vec3(.055,.13,.095),vec3(.24,.13,.31),vSeed*.7);
          ink=mix(ink,vec3(.34,.43,.30),vDepth*.24);
          float shine=exp(-length(p-vec2(-.15,.18))*11.);
          gl_FragColor=vec4(ink+shine*.11,alpha);
          #include <colorspace_fragment>
        }`,
    });
    materials.push(particlesMaterial);
    const particles = new THREE.Points(particleGeo, particlesMaterial);
    particles.frustumCulled = false; emblem.add(particles);

    // Soft physical grounding without an expensive shadow-map pass.
    const shadowCanvas = document.createElement("canvas"); shadowCanvas.width = shadowCanvas.height = 128;
    const context = shadowCanvas.getContext("2d")!;
    const gradient = context.createRadialGradient(64, 64, 3, 64, 64, 63);
    gradient.addColorStop(0, "rgba(92,76,109,.22)"); gradient.addColorStop(1, "rgba(92,76,109,0)");
    context.fillStyle = gradient; context.fillRect(0, 0, 128, 128);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeo = new THREE.PlaneGeometry(7, 1.15); geometries.push(shadowGeo);
    const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
    materials.push(shadowMaterial);
    const shadow = new THREE.Mesh(shadowGeo, shadowMaterial); shadow.position.set(0, -2.65, -4); scene.add(shadow);

    let frame = 0, disposed = false, width = 1, height = 1, activeUntil = performance.now() + 1800;
    const frameGaps: number[] = [], cpuTimes: number[] = [], deformationTimes: number[] = [];
    let shadersReady = false, shaderWarmupMs = 0;
    let lastMeasuredFrame = 0, reported = false;
    const longTasks: number[] = [];
    const longTaskObserver = import.meta.env.DEV && typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes.includes("longtask")
      ? new PerformanceObserver(list => list.getEntries().forEach(entry => { if(entry.startTime >= initializationStart) longTasks.push(entry.duration); })) : null;
    longTaskObserver?.observe({type: "longtask", buffered: true});
    const initializationMs = performance.now() - initializationStart;
    const pointer = new THREE.Vector2(), pointerTarget = new THREE.Vector2();
    let hovering = false;
    function resize() {
      width = el.clientWidth; height = el.clientHeight;
      renderer.setSize(width, height);
      camera.left = -5 * width / height; camera.right = 5 * width / height;
      camera.updateProjectionMatrix(); restart();
    }
    function render(now: number) {
      frame = 0;
      if (disposed || document.hidden || !shadersReady) return;
      const cpuStart = performance.now();
      const s = state.current, pose = openingPose(s.phase, s.reduced), { dissolve } = openingProgress(s.phase, 1);
      const reduced = s.reduced;
      // The same clock as the 2D first paint: identical shapes on hand-over.
      const motionTime = Math.max(0, (now - s.origin) / 1000);
      const animateRibbons = !ribbonsReleased && ribbonAnimationActive(motionTime, reduced, document.hidden);
      pointer.lerp(pointerTarget, 0.12);
      const drift = reduced ? 0 : Math.sin(now * 0.00045) * 0.035;
      const release = reduced ? 1 : 1 - pose.ribbons;
      if (animateRibbons) strips.forEach((mesh, i) => {
        mesh.visible = updateRibbonGeometry(mesh.geometry, i, motionTime, width / height);
      });
      else releaseRibbons();
      if(import.meta.env.DEV && animateRibbons) deformationTimes.push(performance.now() - cpuStart);
      const large = width < 600 ? Math.min(3.5, width / height * 6.8) : 4;
      const siteBlend = ease(dissolve);
      const ax = THREE.MathUtils.lerp(s.anchor.x, s.siteAnchor.x, siteBlend);
      const ay = THREE.MathUtils.lerp(s.anchor.y, s.siteAnchor.y, siteBlend);
      const ah = THREE.MathUtils.lerp(s.anchor.height, s.siteAnchor.height, siteBlend);
      const dockX = (ax / width - 0.5) * (10 * width / height);
      const dockY = (0.5 - ay / height) * 10;
      emblem.position.set(dockX * pose.dock, dockY * pose.dock + drift * (1 - pose.dock), 0);
      // The SVG and mesh share the same 100-unit canvas, including clear space.
      const emergeSize = large * THREE.MathUtils.lerp(.67, 1, release);
      const scale = THREE.MathUtils.lerp(emergeSize, ah / height * 10, pose.dock);
      emblem.scale.setScalar(scale);
      emblem.rotation.set(0.12 * (1 - pose.dock) + (reduced ? 0 : pointer.y * .018 * (1 - pose.dock)),
        -0.32 * (1 - pose.dock) + (reduced ? 0 : pointer.x * .035 * (1 - pose.dock)),
        -0.025 * (1 - pose.dock));
      const markOpacity = pose.dock > 0.999 ? s.logoOpacity : 1;
      reveal.value = reduced ? 1 : pose.solid;
      brandMaterials.forEach(material => { material.opacity = markOpacity * material.userData.sheetOpacity; });
      solid.visible = reveal.value > 0.001;
      particles.visible = !reduced && pose.solid < 1 && s.phase < 0.3;
      uniforms.uAssembly.value = pose.assembly;
      uniforms.uOpacity.value = ease(s.phase / 0.065) * (1 - ease((pose.solid - 0.2) / 0.8));
      uniforms.uTime.value = reduced ? 0 : now * 0.001;
      uniforms.uPointScale.value = Math.min(1, width / 800 + 0.3);
      uniforms.uPointer.value.copy(pointer).multiplyScalar(0.7);
      uniforms.uInteraction.value = hovering && !reduced && pose.assembly > .95 ? 1 : 0;
      shadowMaterial.opacity = (1 - pose.dock) * ease(s.phase / .1);
      shadow.visible = pose.dock < 1;
      renderer.render(scene, camera);
      if (import.meta.env.DEV && !reported) {
        if (lastMeasuredFrame) frameGaps.push(now - lastMeasuredFrame);
        lastMeasuredFrame = now; cpuTimes.push(performance.now() - cpuStart);
        if(s.phase >= .375) {
          const percentile = (values: number[], p: number) => { const sorted = [...values].sort((a,b)=>a-b); return +(sorted[Math.floor((sorted.length-1)*p)] ?? 0).toFixed(2); };
          el.dataset.performance = JSON.stringify({initializationMs: +initializationMs.toFixed(2), shaderWarmupMs: +shaderWarmupMs.toFixed(2), p95DeformMs: percentile(deformationTimes,.95), frames: cpuTimes.length,
            medianFrameMs: percentile(frameGaps,.5), p95FrameMs: percentile(frameGaps,.95), p95CpuMs: percentile(cpuTimes,.95),
            longTasks: longTasks.length, maxLongTaskMs: Math.max(0,...longTasks)});
          reported = true; longTaskObserver?.disconnect();
        }
      }
      if (stage.dataset.brandScene !== "ready") performance.mark("cv-opening:first-render");
      stage.dataset.brandScene = "ready";
      el.dataset.phase = s.phase < .15 ? "ribbons" : s.phase < .225 ? "particles" : s.phase < .29 ? "solid" : s.phase < .375 ? "docking" : "gallery";
      if (!reduced && s.phase < .375 && (animateRibbons || now < activeUntil || hovering))
        frame = requestAnimationFrame(render);
    }
    function restart() {
      if (!disposed && !document.hidden && !frame) frame = requestAnimationFrame(render);
    }
    function move(event: PointerEvent) {
      if (state.current.phase >= 0.375 || state.current.reduced) return;
      pointerTarget.set(event.clientX / width * 2 - 1, 1 - event.clientY / height * 2);
      hovering = true; activeUntil = performance.now() + 300; restart();
    }
    function leave() { hovering = false; pointerTarget.set(0, 0); activeUntil = performance.now() + 700; restart(); }
    function visibility() {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; lastMeasuredFrame = 0; } else restart();
    }
    wake.current = restart;
    const observer = new ResizeObserver(resize); observer.observe(el);
    stage.addEventListener("pointermove", move, { passive: true });
    stage.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", visibility);
    // Compile once while the animated poster is visible. Later particle/solid
    // reveals reuse these programs instead of compiling mid-choreography.
    let shaderCompilation: Promise<void> | undefined;
    // StrictMode disposes its first effect synchronously. Waiting one microtask
    // avoids compiling programs which that cleanup has already released.
    queueMicrotask(() => {
      if(disposed) return;
      const shaderStart = performance.now();
      shaderCompilation = renderer.compileAsync(scene,camera).then(() => {
        if(disposed) return;
        shadersReady = true; shaderWarmupMs = performance.now() - shaderStart; performance.mark("cv-opening:compiled"); restart();
      }).catch(error => { if(!disposed) { stage.dataset.brandScene = "fallback"; console.error("Opening shader preparation failed", error); } });
    });
    resize();
    return () => {
      longTaskObserver?.disconnect();
      disposed = true; cancelAnimationFrame(frame); observer.disconnect(); wake.current = () => {};
      stage.removeEventListener("pointermove", move); stage.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", visibility);
      const releaseGraphics = () => {
        releaseRibbons(); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
        samplingMaterial.dispose(); shadowTexture.dispose(); renderer.dispose();
      };
      renderer.domElement.remove();
      // Three's parallel compile polls its live program objects. Keep those
      // valid until compilation settles, even during replay/unmount.
      if(shaderCompilation) void shaderCompilation.finally(releaseGraphics);
      else releaseGraphics();
      delete stage.dataset.brandScene;
    };
}
