import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { animateSurvivorRig, createSurvivorModel, type SurvivorRig } from '../game/models';
import { getCharacterConfig } from '../shared/characters';

interface CharacterPreview3DProps {
  characterId: string;
  skinId?: string;
  flashlightId?: string;
  powerVfxId?: string;
  previewMode?: 'idle' | 'power' | 'emote';
  emoteId?: string;
  className?: string;
}

export const CharacterPreview3D: React.FC<CharacterPreview3DProps> = ({
  characterId,
  skinId,
  flashlightId,
  powerVfxId,
  previewMode = 'idle',
  emoteId,
  className = 'w-full h-72',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef(previewMode);
  const emoteRef = useRef(emoteId);
  modeRef.current = previewMode;
  emoteRef.current = emoteId;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(200, container.clientWidth || 300);
    const height = Math.max(200, container.clientHeight || 280);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });

    // Detect software WebGL (SwiftShader/llvmpipe) to throttle frames cleanly
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareWebGL = /swiftshader|llvmpipe|software/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 1.38, 3.65);
    camera.lookAt(0, 0.98, 0);

    // Moody atmospheric showcase lighting
    const hemi = new THREE.HemisphereLight(0xb8c7e0, 0x161922, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe9c7, 1.8);
    keyLight.position.set(2.8, 4.2, 3.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6da8e8, 1.05);
    rimLight.position.set(-2.6, 2.5, -2.8);
    scene.add(rimLight);

    // Pedestal base
    const pedestalGeo = new THREE.CylinderGeometry(0.76, 0.88, 0.14, 24);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x141822,
      roughness: 0.55,
      metalness: 0.45,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.07;
    scene.add(pedestal);

    const ringGeo = new THREE.RingGeometry(0.72, 0.78, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd4a559,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    scene.add(ring);

    const charCfg = getCharacterConfig(characterId);
    const rig: SurvivorRig = createSurvivorModel(charCfg.name, charCfg.color, null, {
      modelStyle: charCfg.modelStyle,
      skinId,
      flashlightId,
      powerVfxId,
      defaultPowerHex: charCfg.powerVfxHex,
      showNameplate: false,
    });
    scene.add(rig.root);

    let yaw = 0.35;
    let dragging = false;
    let lastX = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (!dragging) {
        yaw += dt * 0.42;
      }
      rig.root.rotation.y = yaw;

      const curMode = modeRef.current;
      const previewBurstCycle = elapsed % 1.5;
      animateSurvivorRig(rig, dt, 'idle', true, {
        elapsed,
        powerActive: curMode === 'power',
        powerKind: charCfg.powerKind,
        powerAnimTimer: curMode === 'power' ? Math.max(0.15, 1.1 - previewBurstCycle * 0.75) : 0,
        activeEmote: curMode === 'emote' ? emoteRef.current || 'emote_wave' : null,
      });

      renderer.render(scene, camera);

      if (isSoftwareWebGL) {
        frameId = window.setTimeout(tick, 110);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
    };
  }, [characterId, skinId, flashlightId, powerVfxId]);

  return (
    <div
      ref={containerRef}
      title="Drag horizontally to rotate 3D preview"
      className={`relative select-none cursor-grab active:cursor-grabbing ${className}`}
    />
  );
};
