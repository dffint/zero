import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/addons/OrbitControls.js';

export class Graph3DScene {
  constructor(containerElement, onNodeSelect) {
    this.container = containerElement;
    this.onNodeSelect = onNodeSelect;
    this.nodes = new Map();
    this.edges = [];
    this.particles = [];
    this.layoutMode = 'constellation';
    this.isPaused = false;
    this.selectedNode = null;
    this.hoveredNode = null;

    this.init();
    this.setupLighting();
    this.createSceneContent();
    this.setupEvents();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  init() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060913, 0.007);

    const width = this.container.clientWidth || window.innerWidth || 800;
    const height = this.container.clientHeight || window.innerHeight || 600;

    this.camera = new THREE.PerspectiveCamera(
      55,
      width / height,
      0.1,
      1000
    );
    this.camera.position.set(0, 35, 75);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxDistance = 200;
    this.controls.minDistance = 15;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.6;

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2(-1000, -1000);
    this.clock = new THREE.Clock();

    // Camera tweening state
    this.cameraTargetPos = null;
    this.controlsTargetPos = null;
  }

  setupLighting() {
    const ambientLight = new THREE.AmbientLight(0x223344, 1.2);
    this.scene.add(ambientLight);

    const mainLight = new THREE.DirectionalLight(0xffffff, 2.0);
    mainLight.position.set(40, 60, 40);
    this.scene.add(mainLight);

    const blueLight = new THREE.PointLight(0x38bdf8, 3, 100);
    blueLight.position.set(-30, 20, 20);
    this.scene.add(blueLight);

    const purpleLight = new THREE.PointLight(0xa855f7, 3, 100);
    purpleLight.position.set(30, -20, -20);
    this.scene.add(purpleLight);

    // Deep space background grid / starfield
    this.createStarfield();
    this.createGridFloor();
  }

  createStarfield() {
    const starsGeo = new THREE.BufferGeometry();
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 500;
      positions[i + 1] = (Math.random() - 0.5) * 500;
      positions[i + 2] = (Math.random() - 0.5) * 500;

      const c = new THREE.Color();
      c.setHSL(0.55 + Math.random() * 0.2, 0.7, 0.8);
      colors[i] = c.r;
      colors[i + 1] = c.g;
      colors[i + 2] = c.b;
    }

    starsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starsMat = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.75
    });

    this.starfield = new THREE.Points(starsGeo, starsMat);
    this.scene.add(this.starfield);
  }

  createGridFloor() {
    const gridHelper = new THREE.GridHelper(160, 40, 0x1e293b, 0x0f172a);
    gridHelper.position.y = -30;
    this.scene.add(gridHelper);
  }

  createSceneContent() {
    // 1. Relate Core Engine (0, 0, 0)
    const coreGroup = new THREE.Group();
    coreGroup.name = 'relate-core';

    // Core geometry
    const coreGeo = new THREE.IcosahedronGeometry(6.5, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.8,
      wireframe: false
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreGroup.add(coreMesh);

    // Glowing wireframe outer cage
    const wireGeo = new THREE.IcosahedronGeometry(8.2, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      wireframe: true,
      transparent: true,
      opacity: 0.4
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    coreGroup.add(wireMesh);
    this.coreWireMesh = wireMesh;

    // Outer orbital rings
    const ringGeo = new THREE.TorusGeometry(12, 0.15, 16, 100);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.5
    });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.rotation.x = Math.PI / 3;
    coreGroup.add(ring1);
    this.coreRing1 = ring1;

    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.y = Math.PI / 4;
    ring2.rotation.z = Math.PI / 6;
    coreGroup.add(ring2);
    this.coreRing2 = ring2;

    // Sprite label for Core
    const coreLabel = this.createTextSprite('Relate Engine (v1.0.1)', '#10b981', 18);
    coreLabel.position.set(0, 10.5, 0);
    coreGroup.add(coreLabel);

    this.scene.add(coreGroup);

    this.nodes.set('relate-core', {
      id: 'relate-core',
      name: 'Relate Graph Database Core',
      type: 'core',
      color: '#10b981',
      group: coreGroup,
      mesh: coreMesh,
      basePos: new THREE.Vector3(0, 0, 0),
      data: {
        title: 'Relate Database Engine (v1.0.1)',
        description: 'Native compiled ACID Property Graph database with embedded WebAssembly & C bindings. Single unified graph substrate backing all 4 services.',
        features: ['ACID Transactions', 'OpenCypher Parser', 'Zero-daemon WASM execution', 'Binary .rl file compaction']
      }
    });

    // 2. Project Nodes
    const projectConfigs = [
      {
        id: 'zoo-gen',
        name: 'zoo-gen (Python)',
        color: 0x3b82f6,
        colorHex: '#3b82f6',
        geometry: new THREE.DodecahedronGeometry(4.8),
        posConstellation: new THREE.Vector3(32, 12, -22),
        posPipeline: new THREE.Vector3(-45, 0, 0),
        posArchetype: new THREE.Vector3(25, 20, -10),
        subtitle: 'Compiler & Projection',
        lang: 'Python 3.13 / relate-db'
      },
      {
        id: 'zoo-eval',
        name: 'zoo-eval (Go)',
        color: 0x06b6d4,
        colorHex: '#06b6d4',
        geometry: new THREE.OctahedronGeometry(4.8),
        posConstellation: new THREE.Vector3(28, -14, 22),
        posPipeline: new THREE.Vector3(-15, 0, 0),
        posArchetype: new THREE.Vector3(-25, 20, -10),
        subtitle: 'Analytical Evaluator',
        lang: 'Go 1.24+ / CLI Pipe'
      },
      {
        id: 'zoo-web',
        name: 'zoo-web (WASM)',
        color: 0xf59e0b,
        colorHex: '#f59e0b',
        geometry: new THREE.CylinderGeometry(4.2, 4.2, 5, 8),
        posConstellation: new THREE.Vector3(-30, 10, -22),
        posPipeline: new THREE.Vector3(15, 0, 0),
        posArchetype: new THREE.Vector3(25, -15, 10),
        subtitle: 'System of Record',
        lang: 'TS / Vite / WASM'
      },
      {
        id: 'dungeon',
        name: 'dungeon (WASM+WS)',
        color: 0xa855f7,
        colorHex: '#a855f7',
        geometry: new THREE.BoxGeometry(6.5, 6.5, 6.5),
        posConstellation: new THREE.Vector3(-28, -14, 24),
        posPipeline: new THREE.Vector3(45, 0, 0),
        posArchetype: new THREE.Vector3(-25, -15, 10),
        subtitle: 'Executable Macro Engine',
        lang: 'TypeScript / 3D RPG'
      }
    ];

    projectConfigs.forEach(cfg => {
      const pGroup = new THREE.Group();
      pGroup.name = cfg.id;

      const pMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.7
      });
      const pMesh = new THREE.Mesh(cfg.geometry, pMat);
      pGroup.add(pMesh);

      // Orbital halo
      const haloGeo = new THREE.TorusGeometry(6.2, 0.08, 16, 64);
      const haloMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.4
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.rotation.x = Math.PI / 2;
      pGroup.add(haloMesh);

      // Text label
      const label = this.createTextSprite(cfg.name, cfg.colorHex, 16);
      label.position.set(0, 6.8, 0);
      pGroup.add(label);

      // Subtitle tag
      const subLabel = this.createTextSprite(cfg.subtitle, '#94a3b8', 12);
      subLabel.position.set(0, -6.2, 0);
      pGroup.add(subLabel);

      pGroup.position.copy(cfg.posConstellation);
      this.scene.add(pGroup);

      this.nodes.set(cfg.id, {
        id: cfg.id,
        name: cfg.name,
        type: 'project',
        color: cfg.colorHex,
        group: pGroup,
        mesh: pMesh,
        halo: haloMesh,
        positions: {
          constellation: cfg.posConstellation,
          pipeline: cfg.posPipeline,
          archetype: cfg.posArchetype
        },
        cfg: cfg
      });
    });

    // 3. Connect Projects to Relate Core via glowing bus wires
    ['zoo-gen', 'zoo-eval', 'zoo-web', 'dungeon'].forEach(pId => {
      const pNode = this.nodes.get(pId);
      this.createBusConnection(this.nodes.get('relate-core'), pNode, 0x10b981);
    });

    // 4. Inter-Project Data Pipeline Conduits & Flow
    this.createDataConduit('zoo-gen', 'zoo-web', 'zoo-escape.rl (Compiled DB)', 0x38bdf8, 0.8);
    this.createDataConduit('zoo-gen', 'zoo-eval', 'zoo-escape.rl (Eval Target)', 0x06b6d4, 0.7);
    this.createDataConduit('zoo-eval', 'zoo-web', 'level-*.cypher (Genetic Puzzles)', 0x10b981, 0.6);
    this.createDataConduit('zoo-web', 'dungeon', 'WASM Driver + Engine Heritage', 0xa855f7, 0.5);
  }

  createBusConnection(sourceNode, targetNode, color) {
    const points = [
      sourceNode.group.position,
      targetNode.group.position
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineDashedMaterial({
      color: color,
      dashSize: 1.5,
      gapSize: 1.0,
      transparent: true,
      opacity: 0.25
    });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    this.scene.add(line);
  }

  createDataConduit(sourceId, targetId, labelText, colorHex, flowSpeed) {
    const sourceNode = this.nodes.get(sourceId);
    const targetNode = this.nodes.get(targetId);
    if (!sourceNode || !targetNode) return;

    // Create curved spline
    const p1 = sourceNode.group.position;
    const p2 = targetNode.group.position;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    // Arc upward slightly
    mid.y += 8;

    const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
    const points = curve.getPoints(50);
    const geo = new THREE.BufferGeometry().setFromPoints(points);

    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.65,
      linewidth: 2
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);

    // Floating label on the curve midpoint
    const conduitLabel = this.createTextSprite(labelText, colorHex, 11);
    conduitLabel.position.copy(mid);
    conduitLabel.position.y += 2.0;
    this.scene.add(conduitLabel);

    // Particle flow stream
    const particleCount = 12;
    const particleGeo = new THREE.SphereGeometry(0.35, 8, 8);
    const particleMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9
    });

    const conduitParticles = [];
    for (let i = 0; i < particleCount; i++) {
      const pMesh = new THREE.Mesh(particleGeo, particleMat);
      this.scene.add(pMesh);
      conduitParticles.push({
        mesh: pMesh,
        progress: i / particleCount,
        speed: flowSpeed * 0.006,
        curve: curve
      });
    }

    this.particles.push(...conduitParticles);
    this.edges.push({
      sourceId,
      targetId,
      line,
      curve,
      label: conduitLabel,
      labelText
    });
  }

  createTextSprite(text, color, fontSize = 16) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 512;
    canvas.height = 128;

    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.font = `bold ${fontSize * 3}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Glow outline
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    });

    const sprite = new THREE.Sprite(material);
    sprite.scale.set(12, 3, 1);
    return sprite;
  }

  setupEvents() {
    window.addEventListener('resize', () => {
      if (!this.container) return;
      this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    });

    const onPointerMove = (e) => {
      const rect = this.container.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.checkHover();
    };

    const onClick = (e) => {
      const rect = this.container.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.camera);
      const meshes = [];
      this.nodes.forEach(n => meshes.push(n.mesh));

      const intersects = this.raycaster.intersectObjects(meshes);
      if (intersects.length > 0) {
        const hitMesh = intersects[0].object;
        let selected = null;
        for (const [id, node] of this.nodes.entries()) {
          if (node.mesh === hitMesh) {
            selected = node;
            break;
          }
        }
        if (selected) {
          this.selectNode(selected.id);
        }
      }
    };

    this.container.addEventListener('mousemove', onPointerMove);
    this.container.addEventListener('click', onClick);
  }

  checkHover() {
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const meshes = [];
    this.nodes.forEach(n => meshes.push(n.mesh));

    const intersects = this.raycaster.intersectObjects(meshes);
    if (intersects.length > 0) {
      this.container.style.cursor = 'pointer';
      const hitMesh = intersects[0].object;
      for (const [id, node] of this.nodes.entries()) {
        if (node.mesh === hitMesh) {
          if (this.hoveredNode !== node) {
            if (this.hoveredNode && this.hoveredNode !== this.selectedNode) {
              this.setNodeHighlight(this.hoveredNode, false);
            }
            this.hoveredNode = node;
            this.setNodeHighlight(node, true);
          }
          return;
        }
      }
    } else {
      this.container.style.cursor = 'default';
      if (this.hoveredNode && this.hoveredNode !== this.selectedNode) {
        this.setNodeHighlight(this.hoveredNode, false);
      }
      this.hoveredNode = null;
    }
  }

  setNodeHighlight(node, isHighlighted) {
    if (!node || !node.mesh) return;
    const targetScale = isHighlighted ? 1.25 : 1.0;
    node.mesh.scale.set(targetScale, targetScale, targetScale);
    if (node.mesh.material.emissiveIntensity !== undefined) {
      node.mesh.material.emissiveIntensity = isHighlighted ? 0.8 : 0.35;
    }
  }

  selectNode(nodeId) {
    const node = this.nodes.get(nodeId);
    if (!node) return;

    if (this.selectedNode && this.selectedNode !== node) {
      this.setNodeHighlight(this.selectedNode, false);
    }

    this.selectedNode = node;
    this.setNodeHighlight(node, true);

    // Camera waypoint tweening to frame the selected node
    const targetNodePos = node.group.position.clone();
    const cameraOffset = new THREE.Vector3(0, 10, 28);
    this.cameraTargetPos = targetNodePos.clone().add(cameraOffset);
    this.controlsTargetPos = targetNodePos.clone();

    // Disable auto-rotate when focusing on a node
    this.controls.autoRotate = false;

    if (this.onNodeSelect) {
      this.onNodeSelect(nodeId);
    }
  }

  setLayoutMode(mode) {
    this.layoutMode = mode;
    this.nodes.forEach(node => {
      if (node.type === 'project' && node.positions && node.positions[mode]) {
        const targetPos = node.positions[mode];
        // Animate position
        this.tweenNodePosition(node, targetPos);
      }
    });

    // Update conduit curves after nodes move
    setTimeout(() => {
      this.updateConduits();
    }, 400);
  }

  tweenNodePosition(node, targetPos) {
    const startPos = node.group.position.clone();
    const startTime = performance.now();
    const duration = 600;

    const update = () => {
      const now = performance.now();
      const progress = Math.min((now - startTime) / duration, 1.0);
      const ease = 0.5 - Math.cos(progress * Math.PI) / 2;

      node.group.position.lerpVectors(startPos, targetPos, ease);
      if (progress < 1.0) {
        requestAnimationFrame(update);
      }
    };
    requestAnimationFrame(update);
  }

  updateConduits() {
    this.edges.forEach(edge => {
      const source = this.nodes.get(edge.sourceId);
      const target = this.nodes.get(edge.targetId);
      if (!source || !target) return;

      const p1 = source.group.position;
      const p2 = target.group.position;
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y += 8;

      edge.curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const points = edge.curve.getPoints(50);
      edge.line.geometry.setFromPoints(points);
      if (edge.label) {
        edge.label.position.copy(mid);
        edge.label.position.y += 2.0;
      }
    });

    this.particles.forEach(p => {
      const edge = this.edges.find(e => e.curve === p.curve);
      if (edge) {
        p.curve = edge.curve;
      }
    });
  }

  focusOverview() {
    this.cameraTargetPos = new THREE.Vector3(0, 35, 75);
    this.controlsTargetPos = new THREE.Vector3(0, 0, 0);
    this.controls.autoRotate = true;
    if (this.selectedNode) {
      this.setNodeHighlight(this.selectedNode, false);
      this.selectedNode = null;
    }
  }

  focusPipeline() {
    this.setLayoutMode('pipeline');
    this.cameraTargetPos = new THREE.Vector3(0, 20, 65);
    this.controlsTargetPos = new THREE.Vector3(0, 0, 0);
    this.controls.autoRotate = false;
  }

  animate() {
    requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();
    const time = this.clock.getElapsedTime();

    // Rotate core
    if (this.coreWireMesh) {
      this.coreWireMesh.rotation.y += 0.005;
      this.coreWireMesh.rotation.x += 0.003;
    }
    if (this.coreRing1) {
      this.coreRing1.rotation.z += 0.007;
    }
    if (this.coreRing2) {
      this.coreRing2.rotation.x -= 0.006;
    }

    // Gentle floating bob for project nodes
    this.nodes.forEach((node, id) => {
      if (node.type === 'project' && node.group) {
        const offset = id.charCodeAt(0) * 0.5;
        node.mesh.rotation.y += 0.01;
        if (node.halo) {
          node.halo.rotation.z += 0.015;
        }
      }
    });

    // Animate flow particles along conduits
    this.particles.forEach(p => {
      p.progress += p.speed;
      if (p.progress > 1.0) p.progress = 0;
      const pt = p.curve.getPoint(p.progress);
      p.mesh.position.copy(pt);
    });

    // Smooth camera tween
    if (this.cameraTargetPos) {
      this.camera.position.lerp(this.cameraTargetPos, 0.06);
      if (this.camera.position.distanceTo(this.cameraTargetPos) < 0.2) {
        this.cameraTargetPos = null;
      }
    }
    if (this.controlsTargetPos) {
      this.controls.target.lerp(this.controlsTargetPos, 0.06);
      if (this.controls.target.distanceTo(this.controlsTargetPos) < 0.2) {
        this.controlsTargetPos = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
