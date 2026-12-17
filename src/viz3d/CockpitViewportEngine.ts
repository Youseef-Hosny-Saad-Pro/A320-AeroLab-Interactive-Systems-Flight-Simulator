import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AircraftState, CockpitCameraId } from '../core/types/aircraft';
import {
  A320CockpitRig,
  type CockpitControlId,
  type CockpitInteractiveHit,
} from './A320CockpitRig';

interface CockpitCameraTransform {
  pos: [number, number, number];
  target: [number, number, number];
}

const COCKPIT_CAMERA_PRESETS: Record<CockpitCameraId, CockpitCameraTransform> = {
  'capt-eye': { pos: [-0.44, 1.14, 0.78], target: [-0.16, 0.65, -0.72] },
  mip: { pos: [-0.24, 0.72, 0.16], target: [-0.24, 0.56, -0.62] },
  fcu: { pos: [-0.05, 0.98, 0.14], target: [0.0, 0.79, -0.52] },
  overhead: { pos: [0.0, 1.12, 0.64], target: [0.0, 1.58, -0.06] },
  pedestal: { pos: [0.0, 1.08, 0.44], target: [0.0, 0.42, 0.04] },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CockpitViewportEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly rig: A320CockpitRig;
  private readonly raycaster = new THREE.Raycaster();
  private readonly mouse = new THREE.Vector2();
  private readonly isSoftwareGl: boolean;

  private readonly getState: () => AircraftState;
  private readonly onTickSim: (elapsedSec: number, nowMs: number) => void;
  private readonly onHoverControl?: (hit: CockpitInteractiveHit | null) => void;
  private readonly onActivateControl?: (controlId: CockpitControlId) => void;
  private readonly onContextLostCallback?: (lost: boolean) => void;

  private readonly hoverHighlight: THREE.Mesh;
  private readonly hoverBox = new THREE.Box3();
  private readonly hoverSize = new THREE.Vector3();
  private readonly hoverCenter = new THREE.Vector3();

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private activeCameraTransition = false;
  private currentPreset: CockpitCameraId = 'capt-eye';
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheckMs = 0;
  private hoveredObj: THREE.Object3D | null = null;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(options: {
    container: HTMLElement;
    getState: () => AircraftState;
    onTickSim: (elapsedSec: number, nowMs: number) => void;
    onHoverControl?: (hit: CockpitInteractiveHit | null) => void;
    onActivateControl?: (controlId: CockpitControlId) => void;
    onContextLost?: (lost: boolean) => void;
  }) {
    this.container = options.container;
    this.getState = options.getState;
    this.onTickSim = options.onTickSim;
    this.onHoverControl = options.onHoverControl;
    this.onActivateControl = options.onActivateControl;
    this.onContextLostCallback = options.onContextLost;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = false;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x16253b);
    this.scene.fog = new THREE.FogExp2(0x16253b, 0.009);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envTarget.texture;
    this.disposables.push(envTarget);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.05, 220);
    const initCam = COCKPIT_CAMERA_PRESETS['capt-eye'];
    this.camera.position.set(...initCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initCam.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.24;
    this.controls.maxDistance = 1.95;
    this.controls.enablePan = false;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.activeCameraTransition = false;
    });

    // Cockpit lighting: daylight exterior key + warm dome flood fill
    const hemi = new THREE.HemisphereLight(0xbfe0ff, 0x263244, 0.95);
    this.scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.8);
    sunLight.position.set(-4, 6, -12);
    this.scene.add(sunLight);

    const domeLight = new THREE.PointLight(0xffe7c2, 1.25, 4.5, 1.4);
    domeLight.position.set(0, 1.42, 0.25);
    this.scene.add(domeLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.rig = new A320CockpitRig(maxAniso);
    this.scene.add(this.rig.root);

    // Subtle non-invasive cyan highlight cage for hovered 3D cockpit controls
    const hlGeo = new THREE.BoxGeometry(1, 1, 1);
    const hlMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    this.hoverHighlight = new THREE.Mesh(hlGeo, hlMat);
    this.hoverHighlight.visible = false;
    this.hoverHighlight.renderOrder = 20;
    this.scene.add(this.hoverHighlight);
    this.disposables.push(hlGeo, hlMat);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('resize', this.handleResize);

    this.rig.syncFromState(this.getState(), performance.now());
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  public setCameraPreset(preset: CockpitCameraId): void {
    this.currentPreset = preset;
    const cfg = COCKPIT_CAMERA_PRESETS[preset];
    this.targetCamPos.set(...cfg.pos);
    this.targetLookAt.set(...cfg.target);
    this.activeCameraTransition = true;
  }

  public getCameraPreset(): CockpitCameraId {
    return this.currentPreset;
  }

  public resize(): void {
    this.handleResize();
  }

  private updateMouse(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private pickInteractable(): CockpitInteractiveHit | null {
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.rig.interactables, false);
    if (hits.length === 0) return null;
    const obj = hits[0].object;
    const controlId = obj.userData.controlId as CockpitControlId | undefined;
    const label = obj.userData.controlLabel as string | undefined;
    if (!controlId || !label) return null;
    this.hoveredObj = obj;
    return { controlId, label };
  }

  private syncHoverHighlight(): void {
    if (!this.hoveredObj) {
      this.hoverHighlight.visible = false;
      return;
    }
    this.hoverBox.setFromObject(this.hoveredObj);
    this.hoverBox.getSize(this.hoverSize);
    this.hoverBox.getCenter(this.hoverCenter);
    this.hoverHighlight.position.copy(this.hoverCenter);
    this.hoverHighlight.scale.set(
      Math.max(0.02, this.hoverSize.x + 0.01),
      Math.max(0.02, this.hoverSize.y + 0.01),
      Math.max(0.02, this.hoverSize.z + 0.01),
    );
    this.hoverHighlight.visible = true;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverCheckMs < 60) return;
    this.lastHoverCheckMs = now;
    this.updateMouse(e);
    const hit = this.pickInteractable();
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    if (!hit) this.hoveredObj = null;
    this.syncHoverHighlight();
    this.onHoverControl?.(hit);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return; // Dragged camera orbit, not a click
    this.updateMouse(e);
    const hit = this.pickInteractable();
    if (hit) {
      this.onActivateControl?.(hit.controlId);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCallback?.(true);
  };

  private handleContextRestored = (): void => {
    this.onContextLostCallback?.(false);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 85);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const nowMs = performance.now();
    const elapsedSec = Math.min(0.1, Math.max(0, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;

    this.onTickSim(elapsedSec, nowMs);
    const state = this.getState();

    if (this.activeCameraTransition) {
      const alpha = this.isSoftwareGl
        ? 0.6
        : 1 - Math.exp(-8.5 * Math.max(0.016, elapsedSec));
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetLookAt, alpha);
      if (
        this.camera.position.distanceToSquared(this.targetCamPos) < 0.0015 &&
        this.controls.target.distanceToSquared(this.targetLookAt) < 0.0015
      ) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetLookAt);
        this.activeCameraTransition = false;
      }
    }

    this.controls.update();
    this.rig.syncFromState(state, nowMs);
    if (this.hoveredObj) {
      this.syncHoverHighlight();
    }
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.controls.dispose();
    this.rig.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
