import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AircraftState, CameraPresetId } from '../core/types/aircraft';
import { A320ExternalRig } from './A320ExternalRig';

interface CameraPresetTransform {
  pos: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetTransform> = {
  overview: { pos: [28, 12.5, 29], target: [0, 3.2, 0] },
  'wing-flaps': { pos: [-11, 5.2, 16], target: [-1.8, 3.0, 6.2] },
  nacelle: { pos: [11.5, 3.1, 11.5], target: [2.8, 2.0, 5.75] },
  empennage: { pos: [-26, 9.5, 16], target: [-14.5, 5.2, 0] },
  planform: { pos: [0, 44, 0.1], target: [0, 3.0, 0] },
  nose: { pos: [26, 4.8, 6.5], target: [13, 3.6, 0] },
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

function createApronTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b222d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete apron expansion joints
  ctx.strokeStyle = '#252f3d';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle amber taxi centerline stripe on center tile
  ctx.fillStyle = '#b47818';
  ctx.fillRect(250, 0, 12, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 6, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(3, 6, 12, 0.28)');
  grad.addColorStop(1, 'rgba(3, 6, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ViewportEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly rig: A320ExternalRig;
  private readonly apronMesh: THREE.Mesh;
  private readonly contactShadow: THREE.Mesh;
  private readonly isSoftwareGl: boolean;
  private readonly getState: () => AircraftState;
  private readonly onTickSim: (elapsedSec: number, nowMs: number) => void;
  private readonly onContextLostCallback?: (lost: boolean) => void;

  private readonly targetCamPos = new THREE.Vector3();
  private readonly targetLookAt = new THREE.Vector3();
  private activeCameraTransition = false;
  private lastPreset: CameraPresetId | null = null;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private renderBusy = false;
  private renderDirty = false;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(options: {
    container: HTMLElement;
    getState: () => AircraftState;
    onTickSim: (elapsedSec: number, nowMs: number) => void;
    onContextLost?: (lost: boolean) => void;
  }) {
    this.container = options.container;
    this.getState = options.getState;
    this.onTickSim = options.onTickSim;
    this.onContextLostCallback = options.onContextLost;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const horizonHex = 0x0d1521;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.0042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envTarget.texture;
    this.disposables.push(envTarget);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 450);
    const initialPreset = CAMERA_PRESETS.overview;
    this.camera.position.set(...initialPreset.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialPreset.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 95;
    this.controls.maxPolarAngle = Math.PI * 0.495;

    this.controls.addEventListener('start', () => {
      this.activeCameraTransition = false;
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    // Three-point studio/outdoor contrast lighting
    const hemi = new THREE.HemisphereLight(0x9bd2ff, 0x263244, 0.85);
    this.scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sunLight.position.set(36, 48, 28);
    if (!this.isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 120;
      const d = 26;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.75);
    rimLight.position.set(-34, 18, -28);
    this.scene.add(rimLight);

    // Ground Apron Disc
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const apronTex = createApronTexture(maxAniso);
    const apronGeo = new THREE.CircleGeometry(190, 48);
    apronGeo.rotateX(-Math.PI / 2);
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: apronTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.apronMesh = new THREE.Mesh(apronGeo, apronMat);
    this.apronMesh.receiveShadow = true;
    this.scene.add(this.apronMesh);
    this.disposables.push(apronTex, apronGeo, apronMat);

    // Soft radial contact shadow under aircraft
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(40, 38);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.02;
    this.scene.add(this.contactShadow);
    this.disposables.push(shadowTex, shadowGeo, shadowMat);

    // Composite A320-214 External Rig
    this.rig = new A320ExternalRig(maxAniso);
    this.scene.add(this.rig.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('resize', this.handleResize);

    // Initial sync & kick off continuous simulation render loop
    const initState = this.getState();
    this.apronMesh.visible = initState.kinematics.onGround;
    this.contactShadow.visible = initState.kinematics.onGround;
    this.syncPresetFromState(initState, true);
    this.rig.syncFromState(initState, 0);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCallback?.(true);
  };

  private handleContextRestored = (): void => {
    this.onContextLostCallback?.(false);
    this.requestRender();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  };

  public resize(): void {
    this.handleResize();
  }

  public applyCameraPreset(preset: CameraPresetId): void {
    const cfg = CAMERA_PRESETS[preset];
    this.targetCamPos.set(...cfg.pos);
    this.targetLookAt.set(...cfg.target);
    this.activeCameraTransition = true;
    this.lastPreset = preset;
    this.requestRender();
  }

  private syncPresetFromState(state: AircraftState, immediate = false): void {
    if (state.viewOptions.cameraPreset !== this.lastPreset) {
      if (immediate) {
        const cfg = CAMERA_PRESETS[state.viewOptions.cameraPreset];
        this.camera.position.set(...cfg.pos);
        this.controls.target.set(...cfg.target);
        this.controls.update();
        this.lastPreset = state.viewOptions.cameraPreset;
      } else {
        this.applyCameraPreset(state.viewOptions.cameraPreset);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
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
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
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

    this.syncPresetFromState(state);

    if (this.activeCameraTransition) {
      const alpha = 1 - Math.exp(-6.5 * Math.max(0.016, elapsedSec));
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetLookAt, alpha);
      if (
        this.camera.position.distanceToSquared(this.targetCamPos) < 0.02 &&
        this.controls.target.distanceToSquared(this.targetLookAt) < 0.02
      ) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetLookAt);
        this.activeCameraTransition = false;
      }
    }

    this.controls.update();
    this.apronMesh.visible = state.kinematics.onGround;
    this.contactShadow.visible = state.kinematics.onGround;
    this.rig.syncFromState(state, state.clock.running ? elapsedSec * state.clock.timeScale : 0);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.controls.dispose();
    this.rig.dispose();
    for (const item of this.disposables) {
      item.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
