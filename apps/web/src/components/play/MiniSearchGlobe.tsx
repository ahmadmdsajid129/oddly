"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export default function MiniSearchGlobe() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }

    const size = 224;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.z = 3.2;

    const sphereGeo = new THREE.SphereGeometry(1, 20, 16);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xeeeafe,
      transparent: true,
      opacity: 0.9,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    scene.add(sphere);

    const wireGeo = new THREE.WireframeGeometry(sphereGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x14123a,
      transparent: true,
      opacity: 0.25,
    });
    const wire = new THREE.LineSegments(wireGeo, wireMat);
    scene.add(wire);

    const ringGeo = new THREE.RingGeometry(1.12, 1.18, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6c4cf1,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.6;
    scene.add(ring);

    let rafId = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const animate = () => {
      if (!reduced) {
        sphere.rotation.y += 0.015;
        wire.rotation.y += 0.015;
        ring.rotation.z += 0.02;
      }
      renderer?.render(scene, camera);
      if (!reduced) {
        rafId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      sphereGeo.dispose();
      sphereMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="w-56 h-56 flex items-center justify-center" aria-hidden="true" />;
}

