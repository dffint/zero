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

  setSelection({ node, edge, nodeMap }) {
    this.selectedNode = node || null;
    this.selectedEdge = edge || null;
    if (nodeMap) this.nodeMap = nodeMap;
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

    this.contentEl.innerHTML = `
      <div class="header-badge">
        <span class="kind-title">${n.label || 'Node'}</span>
        <span class="sub-badge">ID #${n.id}</span>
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
  }

  _renderEdgeForm(e) {
    const s = this.nodeMap.get(e.source);
    const t = this.nodeMap.get(e.target);
    const p = e.props || {};

    this.contentEl.innerHTML = `
      <div class="header-badge">
        <span class="kind-title">:${e.type}</span>
        <span class="sub-badge">${s?.name || e.source} ➔ ${t?.name || e.target}</span>
      </div>
      <div class="form-group">
        <div class="form-row inline">
          <label class="form-label">Locked?</label>
          <input type="checkbox" id="edgeLockedInput" ${p.locked ? 'checked' : ''} />
        </div>
        <div class="form-row">
          <label class="form-label">Lock Mechanism (lockType)</label>
          <select class="form-select" id="edgeLockTypeInput">
            <option value="" ${!p.lockType ? 'selected' : ''}>None (Unlocked / Trait)</option>
            <option value="pipe_valve" ${p.lockType === 'pipe_valve' ? 'selected' : ''}>pipe_valve (Wrench)</option>
            <option value="security_gate" ${p.lockType === 'security_gate' ? 'selected' : ''}>security_gate (Keycard)</option>
            <option value="cage_lock" ${p.lockType === 'cage_lock' ? 'selected' : ''}>cage_lock (Brass Key)</option>
          </select>
        </div>
        <div class="form-row">
          <label class="form-label">Required Animal Trait</label>
          <select class="form-select" id="edgeTraitInput">
            <option value="" ${!p.trait ? 'selected' : ''}>None (Any Animal)</option>
            <option value="climber" ${p.trait === 'climber' ? 'selected' : ''}>climber (vent/bars)</option>
            <option value="aquatic" ${p.trait === 'aquatic' ? 'selected' : ''}>aquatic (pipes/water)</option>
            <option value="heavy" ${p.trait === 'heavy' ? 'selected' : ''}>heavy (break obstacles)</option>
            <option value="flyer" ${p.trait === 'flyer' ? 'selected' : ''}>flyer</option>
          </select>
        </div>
        <div class="form-row inline">
          <label class="form-label">Icon / Emoji</label>
          <input class="form-input" id="edgeIconInput" value="${p.icon || '➡️'}" style="width:52px; text-align:center;" />
        </div>
        <div class="form-row">
          <label class="form-label">Quick Presets</label>
          <div class="edge-pills">
            <button class="edge-pill" data-preset="door">🚪 Door</button>
            <button class="edge-pill" data-preset="locked">🔒 Gate</button>
            <button class="edge-pill" data-preset="valve">🚰 Valve</button>
            <button class="edge-pill" data-preset="cage">🗝️ Cage</button>
            <button class="edge-pill" data-preset="pipe">🕳️ Pipe</button>
            <button class="edge-pill" data-preset="vent">🪜 Vent</button>
          </div>
        </div>
        <div style="display:flex; gap:6px; margin-top:6px;">
          <button id="saveEdgeBtn" class="btn-action success" style="flex:1;">Save Edge</button>
          <button id="deleteEdgeBtn" class="btn-action danger">🗑️ Delete</button>
        </div>
      </div>
    `;

    this.contentEl.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatchEvent(new CustomEvent('edge-update', {
          bubbles: true,
          composed: true,
          detail: { id: e.id, preset: btn.dataset.preset }
        }));
      });
    });

    this.contentEl.querySelector('#saveEdgeBtn').addEventListener('click', () => {
      const locked = this.contentEl.querySelector('#edgeLockedInput').checked;
      const lockType = this.contentEl.querySelector('#edgeLockTypeInput').value;
      const trait = this.contentEl.querySelector('#edgeTraitInput').value;
      const icon = this.contentEl.querySelector('#edgeIconInput').value.trim() || '➡️';

      const updatedProps = { locked, icon };
      if (lockType) updatedProps.lockType = lockType;
      if (trait) updatedProps.trait = trait;

      this.dispatchEvent(new CustomEvent('edge-update', {
        bubbles: true,
        composed: true,
        detail: { id: e.id, props: updatedProps }
      }));
    });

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
  }
}

customElements.define("inspector-tab", InspectorTab);
