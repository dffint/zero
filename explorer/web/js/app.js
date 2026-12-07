import { Graph3DScene } from './graph3d.js';
import { DirectorController } from './director.js';
import { InspectorDrawer } from './inspector.js';
import { CypherREPL } from './repl.js';
import { METAMODEL } from './data.js';

class ExplorerApp {
  constructor() {
    this.canvasContainer = document.getElementById('canvas-container');
    this.inspectorContainer = document.getElementById('inspectorDrawer');
    this.replModal = document.getElementById('replModal');
    this.slideCard = document.getElementById('slideCard');

    this.isPlaying = false;
    this.playInterval = null;

    this.init();
  }

  init() {
    // 1. Initialize Inspector first so it's ready for callbacks
    this.inspector = new InspectorDrawer(this.inspectorContainer, () => {
      if (this.scene && this.scene.selectedNode) {
        this.scene.setNodeHighlight(this.scene.selectedNode, false);
        this.scene.selectedNode = null;
      }
    });

    // 2. Initialize 3D Scene with resilient fallback
    try {
      this.scene = new Graph3DScene(this.canvasContainer, (nodeId) => {
        this.inspector.show(nodeId);
      });
    } catch (e) {
      console.warn("3D WebGL initialization encountered an issue, running in resilient UI mode:", e);
      this.scene = {
        focusOverview: () => {},
        focusPipeline: () => {},
        setLayoutMode: () => {},
        selectNode: (id) => { this.inspector.show(id); },
        setNodeHighlight: () => {},
        selectedNode: null
      };
    }

    // 3. Initialize REPL
    try {
      const replEl = document.getElementById('replContainer');
      if (replEl) {
        this.repl = new CypherREPL(replEl);
      }
    } catch (e) {
      console.warn("REPL initialization warning:", e);
    }

    // 4. Initialize Director
    this.director = new DirectorController(this.scene, (slide, index, total) => {
      this.updateSlideUI(slide, index, total);
    });

    this.setupUIBindings();
    this.setupKeyboardShortcuts();

    // Trigger initial slide
    this.director.goToSlide(0);
  }

  updateSlideUI(slide, index, total) {
    document.getElementById('slideCategory').textContent = slide.category;
    document.getElementById('slideStepBadge').textContent = `Slide ${index + 1} of ${total}`;
    document.getElementById('slideTitle').textContent = slide.title;
    document.getElementById('slideSummary').textContent = slide.summary;

    const bulletsList = document.getElementById('slideBullets');
    bulletsList.innerHTML = slide.bullets.map(b => {
      // Basic markdown bold replacement
      const formatted = b.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
      return `<li>${formatted}</li>`;
    }).join('');

    // Update Bottom HUD
    document.getElementById('hudCounter').textContent = `${index + 1} / ${total}`;
    document.getElementById('prevBtn').disabled = index === 0;
    document.getElementById('nextBtn').disabled = index === total - 1;

    // Update slide dots
    const dotsContainer = document.getElementById('slideDotsContainer');
    dotsContainer.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('div');
      dot.className = `slide-dot ${i === index ? 'active' : ''}`;
      dot.title = `Go to slide ${i + 1}`;
      dot.addEventListener('click', () => this.director.goToSlide(i));
      dotsContainer.appendChild(dot);
    }
  }

  setupUIBindings() {
    // Stepper buttons
    document.getElementById('prevBtn').addEventListener('click', () => this.director.prev());
    document.getElementById('nextBtn').addEventListener('click', () => this.director.next());

    // Play/Pause button
    const playBtn = document.getElementById('playBtn');
    playBtn.addEventListener('click', () => {
      this.toggleAutoPlay();
    });

    // Layout mode toggles
    document.querySelectorAll('.layout-toggle-group .toggle-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.layout-toggle-group .toggle-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        const mode = e.target.dataset.mode;
        this.scene.setLayoutMode(mode);
      });
    });

    // REPL Modal Toggle
    const replToggleBtn = document.getElementById('toggleReplBtn');
    replToggleBtn.addEventListener('click', () => {
      this.replModal.classList.toggle('open');
      replToggleBtn.classList.toggle('active');
    });

    // Quick node selector buttons
    document.querySelectorAll('.node-chip-btn').forEach(chip => {
      chip.addEventListener('click', (e) => {
        const nodeId = chip.dataset.node;
        this.scene.selectNode(nodeId);
      });
    });

    // Reset Overview button
    document.getElementById('resetViewBtn').addEventListener('click', () => {
      this.scene.focusOverview();
      this.inspector.hide();
    });
  }

  toggleAutoPlay() {
    this.isPlaying = !this.isPlaying;
    const playBtn = document.getElementById('playBtn');

    if (this.isPlaying) {
      playBtn.textContent = '⏸';
      playBtn.title = 'Pause presentation (Auto-advance on)';
      this.playInterval = setInterval(() => {
        if (this.director.currentSlideIndex < this.director.slides.length - 1) {
          this.director.next();
        } else {
          this.director.goToSlide(0);
        }
      }, 7000);
    } else {
      playBtn.textContent = '▶';
      playBtn.title = 'Auto-advance presentation';
      clearInterval(this.playInterval);
      this.playInterval = null;
    }
  }

  setupKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // Don't intercept if typing in an editor
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        return;
      }

      switch (e.key) {
        case 'ArrowRight':
        case ' ':
        case 'n':
          e.preventDefault();
          this.director.next();
          break;
        case 'ArrowLeft':
        case 'p':
          e.preventDefault();
          this.director.prev();
          break;
        case 'c':
        case 'C':
          this.replModal.classList.toggle('open');
          document.getElementById('toggleReplBtn').classList.toggle('active');
          break;
        case 'Escape':
          this.inspector.hide();
          this.replModal.classList.remove('open');
          document.getElementById('toggleReplBtn').classList.remove('active');
          break;
        case '1':
          this.scene.setLayoutMode('constellation');
          this.setActiveLayoutBtn('constellation');
          break;
        case '2':
          this.scene.setLayoutMode('pipeline');
          this.setActiveLayoutBtn('pipeline');
          break;
        case '3':
          this.scene.setLayoutMode('archetype');
          this.setActiveLayoutBtn('archetype');
          break;
      }
    });
  }

  setActiveLayoutBtn(mode) {
    document.querySelectorAll('.layout-toggle-group .toggle-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
  }
}

function bootstrap() {
  if (window.app) return;
  try {
    console.log("Initializing Relate Architecture Explorer App...");
    window.app = new ExplorerApp();
  } catch (err) {
    console.error("Critical error bootstrapping ExplorerApp:", err);
  }
}

// Resilient execution: Run immediately if already loaded or on event
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
