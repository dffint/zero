import { formatMultiLineEdgeCypher, buildEdgeMatchQuery } from "../graph/edge-renderer.js";

export class InspectorTab extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.selectedNode = null;
    this.selectedEdge = null;
    this.nodeMap = new Map();

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          flex-direction: column;
          gap: 12px;
          color: #f1f5f9;
          font-family: system-ui, -apple-system, sans-serif;
        }
        .header-badge {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 10px;
          background: #1e293b;
          border: 1px solid #334155;
          border-radius: 8px;
        }
        .kind-title {
          font-size: 12px;
          font-weight: 700;
          color: #38bdf8;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .sub-badge {
          font-size: 11px;
          color: #94a3b8;
          font-family: ui-monospace, monospace;
        }
        .form-group {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .form-row {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .form-row.inline {
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
        }
        .form-label {
          font-size: 11px;
          color: #94a3b8;
          font-weight: 600;
        }
        .form-input, .form-select, .form-textarea {
          background: #0b1120;
          border: 1px solid #475569;
          color: #f8fafc;
          border-radius: 6px;
          padding: 6px 8px;
          font-size: 12px;
          font-family: inherit;
        }
        .form-textarea {
          min-height: 52px;
          resize: vertical;
          line-height: 1.4;
        }
        .form-input:focus, .form-select:focus, .form-textarea:focus {
          border-color: #38bdf8;
          outline: none;
        }
        .edge-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        .edge-pill {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          border-radius: 999px;
          padding: 4px 8px;
          font-family: ui-monospace, monospace;
          font-size: 10.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.12s ease;
        }
        .edge-pill:hover {
          border-color: #94a3b8;
          color: #ffffff;
        }
        .edge-pill.active {
          background: rgba(56, 189, 248, 0.2);
          border-color: #38bdf8;
          color: #38bdf8;
        }
        .toggle-btn {
          background: #1e293b;
          border: 1px solid #334155;
          color: #94a3b8;
          border-radius: 5px;
          padding: 3px 9px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.12s ease;
        }
        .toggle-btn:hover {
          color: #ffffff;
          border-color: #64748b;
        }
        .toggle-btn.active {
          background: #0284c7;
          border-color: #38bdf8;
          color: #ffffff;
        }
        .btn-action {
          background: #1e293b;
          border: 1px solid #334155;
          color: #f8fafc;
          border-radius: 6px;
          padding: 6px 12px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          transition: all 0.12s ease;
        }
        .btn-action:hover {
          border-color: #38bdf8;
          background: #334155;
        }
        .btn-action.danger {
          color: #fca5a5;
          border-color: #991b1b;
          background: rgba(153, 27, 27, 0.2);
        }
        .btn-action.danger:hover {
          border-color: #ef4444;
          background: rgba(239, 68, 68, 0.3);
        }
        .btn-action.success {
          background: #15803d;
          border-color: #22c55e;
          color: #ffffff;
        }
        .cypher-card {
          background: #020617;
          border: 1px solid #1e293b;
          border-radius: 8px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .cypher-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 10px;
          color: #94a3b8;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .cypher-snippet {
          margin: 0;
          font-family: ui-monospace, monospace;
          font-size: 11px;
          line-height: 1.45;
          color: #38bdf8;
          white-space: pre-wrap;
          word-break: break-word;
          background: rgba(15, 23, 42, 0.6);
          border: 1px solid #1e293b;
          border-radius: 6px;
          padding: 8px 10px;
        }
        .cypher-actions {
          display: flex;
          gap: 5px;
        }
        .btn-mini {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          border-radius: 5px;
          padding: 3px 7px;
          font-size: 10.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.12s ease;
        }
        .btn-mini:hover {
          border-color: #38bdf8;
          color: #ffffff;
        }
        .btn-mini.primary {
          background: #0284c7;
          border-color: #38bdf8;
          color: #ffffff;
        }
        .btn-mini.primary:hover {
          background: #0369a1;
        }
        .empty-state {
          color: #64748b;
          font-size: 12px;
          font-style: italic;
          padding: 24px 12px;
          text-align: center;
          background: rgba(15, 23, 42, 0.6);
          border: 1px dashed #334155;
          border-radius: 8px;
        }
      </style>
      <div id="content">
        <div class="empty-state">Click any node or relationship on the graph to inspect and edit its properties.</div>
      </div>
    `;

    this.contentEl = this.shadowRoot.querySelector("#content");
  }

  setSelection({ node, edge, nodeMap, allEdges }) {
    this.selectedNode = node || null;
    this.selectedEdge = edge || null;
    if (nodeMap) this.nodeMap = nodeMap;
    if (allEdges) this.allEdges = allEdges;
    this.render();
  }

  clearSelection() {
    this.selectedNode = null;
    this.selectedEdge = null;
    this.render();
  }

  render() {
    if (this.selectedNode) {
      this._renderNodeForm(this.selectedNode);
      return;
    }
    if (this.selectedEdge) {
      this._renderEdgeForm(this.selectedEdge);
      return;
    }
    this.contentEl.innerHTML = `
      <div class="empty-state">Click any node or relationship on the graph to inspect and edit its properties.</div>
    `;
  }

  _renderNodeForm(n) {
    const p = n.props || {};
    let extraFields = '';

    if (n.label === 'Animal') {
      extraFields = `
        <div class="form-row">
          <label class="form-label">Trait</label>
          <select class="form-select" data-field="trait">
            <option value="" ${!p.trait ? 'selected' : ''}>None</option>
            <option value="climber" ${p.trait === 'climber' ? 'selected' : ''}>climber (vent/bars)</option>
            <option value="aquatic" ${p.trait === 'aquatic' ? 'selected' : ''}>aquatic (pipes/water)</option>
            <option value="heavy" ${p.trait === 'heavy' ? 'selected' : ''}>heavy (break obstacles)</option>
            <option value="flyer" ${p.trait === 'flyer' ? 'selected' : ''}>flyer</option>
            <option value="tall" ${p.trait === 'tall' ? 'selected' : ''}>tall</option>
            <option value="lockpick" ${p.trait === 'lockpick' ? 'selected' : ''}>lockpick</option>
          </select>
        </div>
        <div class="form-row">
          <label class="form-label">Catchphrase / Dialogue</label>
          <textarea class="form-textarea" data-field="dialogue" placeholder="Catchphrase when selected...">${p.dialogue || ''}</textarea>
        </div>
        <div class="form-row">
          <label class="form-label">Desire Dialogue (Wants)</label>
          <textarea class="form-textarea" data-field="wantDialogue" placeholder="Dialogue when wanting trade...">${p.wantDialogue || ''}</textarea>
        </div>
      `;
    } else if (n.label === 'Item') {
      extraFields = `
        <div class="form-row">
          <label class="form-label">Unlocks Lock Type</label>
          <select class="form-select" data-field="unlocks">
            <option value="" ${!p.unlocks ? 'selected' : ''}>None (Barter Only)</option>
            <option value="pipe_valve" ${p.unlocks === 'pipe_valve' ? 'selected' : ''}>pipe_valve (Wrench)</option>
            <option value="security_gate" ${p.unlocks === 'security_gate' ? 'selected' : ''}>security_gate (Keycard)</option>
            <option value="cage_lock" ${p.unlocks === 'cage_lock' ? 'selected' : ''}>cage_lock (Brass Key)</option>
            <option value="distraction" ${p.unlocks === 'distraction' ? 'selected' : ''}>distraction (Radio)</option>
          </select>
        </div>
      `;
    } else if (n.label === 'Zone') {
      extraFields = `
        <div class="form-row">
          <label class="form-label">Biome</label>
          <input class="form-input" data-field="biome" value="${p.biome || 'plaza'}" />
        </div>
        <div class="form-row inline">
          <label class="form-label">Is Service Exit?</label>
          <input type="checkbox" data-field="isExit" ${p.isExit ? 'checked' : ''} />
        </div>
      `;
    }

    const cypherPattern = `(:${n.label || 'Node'} {name: "${n.name || ''}"})`;
    const cypherQuery = `MATCH (n:${n.label || 'Node'} {name: "${n.name || ''}"}) RETURN n;`;

    this.contentEl.innerHTML = `
      <div class="header-badge">
        <span class="kind-title">${n.emoji || '⚪'} :${n.label || 'Node'}</span>
        <span class="sub-badge">ID #${n.id}</span>
      </div>
      <div class="cypher-card">
        <div class="cypher-card-header">
          <span>Cypher Snippet</span>
          <div class="cypher-actions">
            <button class="btn-mini" id="copyCypherBtn" title="Copy Cypher pattern">📋 Copy</button>
            <button class="btn-mini primary" id="runInReplBtn" title="Run MATCH query in REPL">▶ Run in REPL</button>
          </div>
        </div>
        <pre class="cypher-snippet">${cypherPattern}</pre>
      </div>
      <div class="form-group">
        <div class="form-row inline">
          <label class="form-label">Emoji</label>
          <input class="form-input" data-field="emoji" value="${n.emoji || ''}" style="width:52px; text-align:center; font-size:16px;" />
        </div>
        <div class="form-row">
          <label class="form-label">Name</label>
          <input class="form-input" data-field="name" value="${n.name || ''}" />
        </div>
        ${extraFields}
        <div style="display:flex; gap:6px; margin-top:6px;">
          <button id="saveNodeBtn" class="btn-action success" style="flex:1;">Save Properties</button>
          <button id="deleteNodeBtn" class="btn-action danger">🗑️ Delete</button>
        </div>
      </div>
    `;

    this.contentEl.querySelector('#saveNodeBtn').addEventListener('click', () => {
      const updated = {};
      this.contentEl.querySelectorAll('[data-field]').forEach((input) => {
        const f = input.dataset.field;
        if (input.type === 'checkbox') {
          updated[f] = input.checked;
        } else {
          updated[f] = input.value.trim();
        }
      });
      this.dispatchEvent(new CustomEvent('node-update', {
        bubbles: true,
        composed: true,
        detail: { id: n.id, props: updated }
      }));
    });

    this.contentEl.querySelector('#deleteNodeBtn').addEventListener('click', () => {
      const id = n.id;
      this.selectedNode = null;
      this.render();
      this.dispatchEvent(new CustomEvent('node-delete', {
        bubbles: true,
        composed: true,
        detail: { id }
      }));
    });

    const nodeSnippetEl = this.contentEl.querySelector('.cypher-snippet');
    const updateNodeLiveSnippet = () => {
      const nameInput = this.contentEl.querySelector('[data-field="name"]');
      const name = nameInput ? nameInput.value.trim() : (n.name || '');
      const newPattern = `(:${n.label || 'Node'} {name: "${name}"})`;
      const newQuery = `MATCH (n:${n.label || 'Node'} {name: "${name}"}) RETURN n;`;
      if (nodeSnippetEl) {
        nodeSnippetEl.textContent = newPattern;
      }
      this._bindCypherActions(newPattern, newQuery);
    };

    this.contentEl.querySelectorAll('[data-field]').forEach((input) => {
      input.addEventListener('input', updateNodeLiveSnippet);
      input.addEventListener('change', updateNodeLiveSnippet);
    });

    this._bindCypherActions(cypherPattern, cypherQuery);
  }

  _bindCypherActions(pattern, query) {
    const copyBtn = this.contentEl.querySelector('#copyCypherBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(pattern);
        copyBtn.textContent = '✓ Copied';
        setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1500);
      });
    }
    const runBtn = this.contentEl.querySelector('#runInReplBtn');
    if (runBtn) {
      runBtn.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('run-in-repl', {
          bubbles: true,
          composed: true,
          detail: { cypher: query }
        }));
      });
    }
  }

  _renderEdgeForm(e) {
    const s = this.nodeMap.get(e.source);
    const t = this.nodeMap.get(e.target);
    const p = e.props || {};
    const sName = s?.name || e.source;
    const tName = t?.name || e.target;

    if (e.type !== "CONNECTS_TO") {
      const cypherPattern = formatMultiLineEdgeCypher(e, s, t);
      const cypherQuery = buildEdgeMatchQuery(e, s, t);
      let description = `Relationship between ${sName} and ${tName}.`;
      let badgeEmoji = "🔗";
      if (e.type === "CARRIES") {
        badgeEmoji = "🎒";
        description = `Inventory Carrier — specifies that ${sName} is holding ${tName} in their backpack.`;
      } else if (e.type === "IN_ZONE") {
        badgeEmoji = "🗺️";
        description = `Spatial Location — specifies that ${sName} is situated inside ${tName}.`;
      } else if (e.type === "WANTS") {
        badgeEmoji = "💭";
        description = `Craving / Desire — specifies that ${sName} seeks ${tName} before cooperating or escaping.`;
      } else if (e.type === "ALLIED_WITH") {
        badgeEmoji = "🤝";
        description = `Squad Alliance — specifies that ${sName} and ${tName} are allied teammates.`;
      }

      this.contentEl.innerHTML = `
        <div class="header-badge">
          <span class="kind-title">${badgeEmoji} :${e.type}</span>
          <span class="sub-badge">ID #${e.id}</span>
        </div>
        <div class="cypher-card">
          <div class="cypher-card-header">
            <span>Cypher Snippet</span>
            <div class="cypher-actions">
              <button class="btn-mini" id="copyCypherBtn" title="Copy Cypher pattern">📋 Copy</button>
              <button class="btn-mini primary" id="runInReplBtn" title="Run MATCH query in REPL">▶ Run in REPL</button>
            </div>
          </div>
          <pre class="cypher-snippet">${cypherPattern}</pre>
        </div>
        <div class="form-group" style="margin-top: 10px;">
          <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid #334155; border-radius: 8px; padding: 12px; font-size: 12px; line-height: 1.5; color: #cbd5e1;">
            ${description}
          </div>
          <div style="margin-top: 8px;">
            <button id="deleteEdgeBtn" class="btn-action danger" style="width: 100%;">🗑️ Delete Relationship</button>
          </div>
        </div>
      `;

      this.contentEl.querySelector('#deleteEdgeBtn').addEventListener('click', () => {
        const id = e.id;
        this.selectedEdge = null;
        this.render();
        this.dispatchEvent(new CustomEvent('edge-delete', {
          bubbles: true,
          composed: true,
          detail: { id }
        }));
      });
      this._bindCypherActions(cypherPattern, cypherQuery);
      return;
    }

    // CONNECTS_TO passage editor
    const reverseEdge = Array.isArray(this.allEdges) ? this.allEdges.find(
      (other) =>
        other.id !== e.id &&
        other.source === e.target &&
        other.target === e.source &&
        other.type === e.type
    ) : null;

    const cypherPattern = formatMultiLineEdgeCypher(e, s, t);
    const cypherQuery = buildEdgeMatchQuery(e, s, t);

    const PRESET_MAP = {
      door: { icon: '🚪', locked: false, lockType: '', trait: '', label: 'Door', desc: 'Open Passage (Any Animal)' },
      locked: { icon: '🔒', locked: true, lockType: 'security_gate', trait: '', label: 'Gate', desc: 'Security Gate (Keycard)' },
      valve: { icon: '🚰', locked: true, lockType: 'pipe_valve', trait: '', label: 'Valve', desc: 'Pipe Valve (Wrench / Heavy)' },
      cage: { icon: '🗝️', locked: true, lockType: 'cage_lock', trait: '', label: 'Cage', desc: 'Cage Lock (Brass Key)' },
      grate: { icon: '💥', locked: true, lockType: 'heavy_grate', trait: '', label: 'Grate', desc: 'Heavy Grate (Crowbar / Heavy)' },
      pipe: { icon: '🕳️', locked: false, lockType: '', trait: 'aquatic', label: 'Pipe', desc: 'Water Pipe (Aquatic only)' },
      vent: { icon: '🪜', locked: false, lockType: '', trait: 'climber', label: 'Vent', desc: 'Climbing Vent (Climber only)' },
      chute: { icon: '➡️', locked: false, lockType: '', trait: '', label: 'Chute', desc: 'One-Way Transit' }
    };

    const getActivePresetKey = (props) => {
      const locked = Boolean(props.locked);
      const lockType = props.lockType || '';
      const trait = props.trait || '';
      const icon = props.icon || '';

      if (lockType === 'security_gate' && locked) return 'locked';
      if (lockType === 'pipe_valve' && locked) return 'valve';
      if (lockType === 'cage_lock' && locked) return 'cage';
      if (lockType === 'heavy_grate' && locked) return 'grate';
      if (trait === 'aquatic') return 'pipe';
      if (trait === 'climber') return 'vent';
      if ((icon === '➡️' || icon === '➔') && !locked && !lockType && !trait) return 'chute';
      if (icon === '🚪' && !locked && !lockType && !trait) return 'door';
      if (locked) return 'locked';
      return 'door';
    };

    const currentPreset = getActivePresetKey(p);
    const presetConfig = PRESET_MAP[currentPreset] || PRESET_MAP.door;

    let reversePresetLabel = '';
    if (reverseEdge) {
      const revKey = getActivePresetKey(reverseEdge.props || {});
      const revCfg = PRESET_MAP[revKey] || PRESET_MAP.door;
      reversePresetLabel = `${revCfg.icon} ${revCfg.label}`;
    }

    this.contentEl.innerHTML = `
      <div class="header-badge">
        <span class="kind-title">🚪 :CONNECTS_TO</span>
        <span class="sub-badge">ID #${e.id}</span>
      </div>
      <div style="background: rgba(30, 41, 59, 0.7); border: 1px solid #334155; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px;">
          <span style="color: #38bdf8; font-weight: 600;">Direction: ${sName} ➔ ${tName}</span>
          ${reverseEdge ? `
            <button id="switchRouteBtn" class="btn-mini" title="Switch to return edge (${tName} ➔ ${sName})" style="background: #334155; color: #f8fafc; border: 1px solid #475569; border-radius: 4px; padding: 2px 8px; cursor: pointer;">
              🔄 Return: ${reversePresetLabel}
            </button>
          ` : ''}
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; border-top: 1px solid rgba(51, 65, 85, 0.6); padding-top: 6px;">
          <span style="font-size: 11px; color: #94a3b8; font-weight: 600;">Route Mode:</span>
          <div style="display: inline-flex; gap: 4px;">
            <button id="btnTwoWay" class="toggle-btn ${reverseEdge ? 'active' : ''}">
              ⇄ Two-Way
            </button>
            <button id="btnOneWay" class="toggle-btn ${!reverseEdge ? 'active' : ''}">
              ➔ One-Way
            </button>
          </div>
        </div>
      </div>
      <div class="cypher-card">
        <div class="cypher-card-header">
          <span>Cypher Snippet</span>
          <div class="cypher-actions">
            <button class="btn-mini" id="copyCypherBtn" title="Copy Cypher pattern">📋 Copy</button>
            <button class="btn-mini primary" id="runInReplBtn" title="Run MATCH query in REPL">▶ Run in REPL</button>
          </div>
        </div>
        <pre class="cypher-snippet">${cypherPattern}</pre>
      </div>
      <div class="form-group" style="margin-top: 4px;">
        <div class="form-row">
          <label class="form-label">Passage Presets (Click to Apply)</label>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <div style="font-size: 10px; color: #94a3b8; text-transform: uppercase; font-weight: 600;">Passages & Gates</div>
            <div class="edge-pills" style="gap: 6px;">
              <button class="edge-pill ${currentPreset === 'door' ? 'active' : ''}" data-preset="door">🚪 Door</button>
              <button class="edge-pill ${currentPreset === 'locked' ? 'active' : ''}" data-preset="locked">🔒 Gate</button>
              <button class="edge-pill ${currentPreset === 'valve' ? 'active' : ''}" data-preset="valve">🚰 Valve</button>
              <button class="edge-pill ${currentPreset === 'cage' ? 'active' : ''}" data-preset="cage">🗝️ Cage</button>
              <button class="edge-pill ${currentPreset === 'grate' ? 'active' : ''}" data-preset="grate">💥 Grate</button>
            </div>
            <div style="font-size: 10px; color: #94a3b8; text-transform: uppercase; font-weight: 600; margin-top: 2px;">Specialist & Transit</div>
            <div class="edge-pills" style="gap: 6px;">
              <button class="edge-pill ${currentPreset === 'pipe' ? 'active' : ''}" data-preset="pipe">🕳️ Pipe</button>
              <button class="edge-pill ${currentPreset === 'vent' ? 'active' : ''}" data-preset="vent">🪜 Vent</button>
              <button class="edge-pill ${currentPreset === 'chute' ? 'active' : ''}" data-preset="chute">➡️ Chute</button>
            </div>
          </div>
        </div>
        <div id="presetSummary" style="background: rgba(15, 23, 42, 0.7); border: 1px solid #1e293b; border-radius: 6px; padding: 6px 10px; font-size: 11px; color: #cbd5e1; display: flex; align-items: center; justify-content: space-between;">
          <span id="presetSummaryDesc" style="color: #38bdf8; font-weight: 500;">${presetConfig.desc}</span>
          <span id="presetSummaryTag" style="color: #94a3b8; font-family: monospace;">${p.lockType ? `lockType: ${p.lockType}` : (p.trait ? `trait: ${p.trait}` : 'unrestricted')}</span>
        </div>
        <div style="display:flex; gap:6px; margin-top:6px;">
          <button id="deleteEdgeBtn" class="btn-action danger" style="flex:1;">🗑️ Delete Edge</button>
        </div>
      </div>
    `;

    const snippetEl = this.contentEl.querySelector('.cypher-snippet');
    const pillButtons = this.contentEl.querySelectorAll('[data-preset]');
    const summaryDesc = this.contentEl.querySelector('#presetSummaryDesc');
    const summaryTag = this.contentEl.querySelector('#presetSummaryTag');

    const switchRouteBtn = this.contentEl.querySelector('#switchRouteBtn');
    if (switchRouteBtn && reverseEdge) {
      switchRouteBtn.addEventListener('click', () => {
        this.setSelection({ edge: reverseEdge, nodeMap: this.nodeMap, allEdges: this.allEdges });
        this.dispatchEvent(new CustomEvent('edge-select', {
          bubbles: true,
          composed: true,
          detail: { edge: reverseEdge, nodeMap: this.nodeMap, allEdges: this.allEdges }
        }));
      });
    }

    const btnTwoWay = this.contentEl.querySelector('#btnTwoWay');
    if (btnTwoWay) {
      btnTwoWay.addEventListener('click', () => {
        if (!reverseEdge) {
          this.dispatchEvent(new CustomEvent('edge-toggle-bidirectional', {
            bubbles: true,
            composed: true,
            detail: {
              sourceId: e.source,
              targetId: e.target,
              makeBidirectional: true,
              props: e.props
            }
          }));
        }
      });
    }

    const btnOneWay = this.contentEl.querySelector('#btnOneWay');
    if (btnOneWay) {
      btnOneWay.addEventListener('click', () => {
        if (reverseEdge) {
          this.dispatchEvent(new CustomEvent('edge-toggle-bidirectional', {
            bubbles: true,
            composed: true,
            detail: {
              sourceId: e.source,
              targetId: e.target,
              makeBidirectional: false
            }
          }));
        }
      });
    }

    pillButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const presetKey = btn.dataset.preset;
        const config = PRESET_MAP[presetKey];
        if (config) {
          const updatedProps = {
            icon: config.icon,
            locked: config.locked
          };
          if (config.lockType) updatedProps.lockType = config.lockType;
          if (config.trait) updatedProps.trait = config.trait;

          e.props = updatedProps;
          this.selectedEdge.props = updatedProps;

          pillButtons.forEach((b) => b.classList.toggle('active', b === btn));
          if (summaryDesc) summaryDesc.textContent = config.desc;
          if (summaryTag) {
            summaryTag.textContent = config.lockType ? `lockType: ${config.lockType}` : (config.trait ? `trait: ${config.trait}` : 'unrestricted');
          }

          const newPattern = formatMultiLineEdgeCypher(e, s, t);
          const newQuery = buildEdgeMatchQuery(e, s, t);
          if (snippetEl) snippetEl.textContent = newPattern;
          this._bindCypherActions(newPattern, newQuery);

          this.dispatchEvent(new CustomEvent('edge-update', {
            bubbles: true,
            composed: true,
            detail: { id: e.id, preset: presetKey, props: updatedProps }
          }));
        }
      });
    });

    const deleteBtn = this.contentEl.querySelector('#deleteEdgeBtn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        const id = e.id;
        this.selectedEdge = null;
        this.render();
        this.dispatchEvent(new CustomEvent('edge-delete', {
          bubbles: true,
          composed: true,
          detail: { id }
        }));
      });
    }

    this._bindCypherActions(cypherPattern, cypherQuery);
  }
}

customElements.define("inspector-tab", InspectorTab);
