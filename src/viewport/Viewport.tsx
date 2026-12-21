import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { BVHDoc } from '../core/types';
import { buildBoneSegments, frameBounds } from './skeletonScene';
import { computeJointWorld } from '../core/ops/centreFloor';

interface Props {
  doc: BVHDoc;
  frame: number;
  selectedNode: number | null;
}

export function Viewport({ doc, frame, selectedNode }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const drawRef = useRef<(() => void) | null>(null);
  const frameRef = useRef(frame);
  const selRef = useRef(selectedNode);
  frameRef.current = frame;
  selRef.current = selectedNode;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setError('No WebGL: the skeleton cannot be drawn. The tree and panels keep working.');
      return;
    }
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14161b);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);

    const grid = new THREE.GridHelper(400, 40, 0x2a2f3a, 0x20242c);
    scene.add(grid);

    const boneGeom = new THREE.BufferGeometry();
    const jointGeom = new THREE.BufferGeometry();
    const selGeom = new THREE.BufferGeometry();
    scene.add(new THREE.LineSegments(boneGeom, new THREE.LineBasicMaterial({ color: 0x5aa0ff })));
    scene.add(new THREE.Points(jointGeom, new THREE.PointsMaterial({ color: 0xdbe6ff, size: 3, sizeAttenuation: false })));
    scene.add(new THREE.Points(selGeom, new THREE.PointsMaterial({ color: 0xffb020, size: 8, sizeAttenuation: false })));

    let framed = false;
    const resize = () => {
      const w = el.clientWidth || 640;
      const h = el.clientHeight || 480;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      drawRef.current?.();
    };

    const draw = () => {
      const segs = buildBoneSegments(doc, frameRef.current);
      const pos = new Float32Array(segs.length * 6);
      const jpts = new Float32Array(segs.length * 6);
      segs.forEach((s, i) => {
        pos.set([s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2]], i * 6);
        jpts.set([s.b[0], s.b[1], s.b[2], s.a[0], s.a[1], s.a[2]], i * 6);
      });
      boneGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      jointGeom.setAttribute('position', new THREE.BufferAttribute(jpts, 3));

      const selPts = new Float32Array(3);
      const selected = selRef.current;
      if (selected !== null && doc.nodes[selected]) {
        // Ask for the joint's own world position: indexing into `segs` breaks
        // as soon as one node fails to produce a segment.
        const p = computeJointWorld(doc, frameRef.current).get(selected);
        if (p) selPts.set(p);
      }
      selGeom.setAttribute('position', new THREE.BufferAttribute(selPts, 3));

      if (!framed && segs.length) {
        const b = frameBounds(doc, frameRef.current);
        const center = new THREE.Vector3(
          (b.min[0] + b.max[0]) / 2,
          (b.min[1] + b.max[1]) / 2,
          (b.min[2] + b.max[2]) / 2
        );
        const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 1);
        camera.position.set(center.x + size * 1.2, center.y + size * 0.5, center.z + size * 2.0);
        camera.lookAt(center);
        framed = true;
      }
      renderer.render(scene, camera);
    };
    drawRef.current = draw;
    resize();
    draw();

    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let drag = false;
    let lx = 0;
    let ly = 0;
    const onDown = (e: MouseEvent) => {
      drag = true;
      lx = e.clientX;
      ly = e.clientY;
    };
    const onUp = () => {
      drag = false;
    };
    const onMove = (e: MouseEvent) => {
      if (!drag) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
      const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      const k = camera.position.distanceTo(new THREE.Vector3()) * 0.0025;
      camera.position.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
      draw();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      camera.position.addScaledVector(fwd, e.deltaY > 0 ? -6 : 6);
      draw();
    };
    renderer.domElement.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('mousemove', onMove);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      ro.disconnect();
      renderer.domElement.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('mousemove', onMove);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      drawRef.current = null;
    };
  }, [doc]);

  useEffect(() => {
    drawRef.current?.();
  }, [frame, selectedNode, doc]);

  if (error) return <div className="viewport-error">{error}</div>;
  return <div className="viewport" ref={host} />;
}
