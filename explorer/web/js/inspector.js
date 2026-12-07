import { METAMODEL } from './data.js';

export class InspectorDrawer {
  constructor(containerElement, onClose) {
    this.container = containerElement;
    this.onClose = onClose;
    this.activeTab = 'overview';
    this.currentNodeId = null;
  }

  show(nodeId) {
    this.currentNodeId = nodeId;
    this.render();
    this.container.classList.add('open');
  }

  hide() {
    this.container.classList.remove('open');
    if (this.onClose) this.onClose();
  }

  render() {
    if (!this.currentNodeId) return;

    if (this.currentNodeId === 'relate-core') {
      this.renderCore();
      return;
    }

    const project = METAMODEL.projects.find(p => p.name === this.currentNodeId);
    if (!project) return;

    const contractsProduced = METAMODEL.interProjectContracts.filter(c => c.producer === project.name);
    const contractsConsumed = METAMODEL.interProjectContracts.filter(c => c.consumer === project.name);

    const totalQueries = project.queryMetrics.totalCallSites || 1;
    const mutPercent = Math.round(((project.queryMetrics.mutationCount || 0) / totalQueries) * 100);
    const inspPercent = Math.round(((project.queryMetrics.inspectionCount || 0) / totalQueries) * 100);
    const ddlPercent = Math.round(((project.queryMetrics.ddlCount || 0) / totalQueries) * 100);

    this.container.innerHTML = `
      <div class="drawer-header" style="border-left: 4px solid ${project.color};">
        <div class="drawer-title-row">
          <div class="title-meta">
            <span class="runtime-badge" style="background: ${project.color}22; color: ${project.color}; border: 1px solid ${project.color}55;">
              ${project.primaryLanguage}
            </span>
            <span class="archetype-badge">${project.architecturalArchetype.primary}</span>
          </div>
          <button class="drawer-close-btn" id="drawerCloseBtn" title="Close Panel">&times;</button>
        </div>
        <h2 class="drawer-project-name" style="color: ${project.color};">${project.name}</h2>
        <div class="drawer-runtime-sub">${project.runtime}</div>
      </div>

      <div class="drawer-tabs">
        <button class="tab-btn ${this.activeTab === 'overview' ? 'active' : ''}" data-tab="overview">Overview</button>
        <button class="tab-btn ${this.activeTab === 'queries' ? 'active' : ''}" data-tab="queries">Cypher Queries (${project.queryMetrics.totalCallSites})</button>
        <button class="tab-btn ${this.activeTab === 'contracts' ? 'active' : ''}" data-tab="contracts">Contracts (${contractsProduced.length + contractsConsumed.length})</button>
        <button class="tab-btn ${this.activeTab === 'schema' ? 'active' : ''}" data-tab="schema">Domain Schema</button>
      </div>

      <div class="drawer-body">
        ${this.activeTab === 'overview' ? this.renderOverviewTab(project) : ''}
        ${this.activeTab === 'queries' ? this.renderQueriesTab(project, mutPercent, inspPercent, ddlPercent) : ''}
        ${this.activeTab === 'contracts' ? this.renderContractsTab(project, contractsProduced, contractsConsumed) : ''}
        ${this.activeTab === 'schema' ? this.renderSchemaTab(project) : ''}
      </div>
    `;

    // Bind event listeners
    this.container.querySelector('#drawerCloseBtn').addEventListener('click', () => this.hide());
    this.container.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.activeTab = e.target.dataset.tab;
        this.render();
      });
    });
  }

  renderOverviewTab(project) {
    return `
      <div class="drawer-section">
        <div class="section-label">Architectural Role & Purpose</div>
        <p class="section-desc">${project.architecturalArchetype.summary}</p>
      </div>

      <div class="drawer-section">
        <div class="section-label">Relate Graph Client Integration</div>
        <div class="spec-grid">
          <div class="spec-item">
            <span class="spec-key">Library</span>
            <span class="spec-val font-mono">${project.graphClient.library}</span>
          </div>
          <div class="spec-item">
            <span class="spec-key">Engine Version</span>
            <span class="spec-val">${project.graphClient.engine}</span>
          </div>
          <div class="spec-item">
            <span class="spec-key">Init Location</span>
            <span class="spec-val font-mono text-cyan">${project.graphClient.initLocation}</span>
          </div>
          <div class="spec-item">
            <span class="spec-key">Transport Mechanism</span>
            <span class="spec-val">${project.graphClient.transport}</span>
          </div>
          <div class="spec-item full-width">
            <span class="spec-key">Connection Lifecycle</span>
            <span class="spec-val">${project.graphClient.lifecycle}</span>
          </div>
        </div>
      </div>

      <div class="drawer-section">
        <div class="section-label">Archetypes</div>
        <div class="archetype-cards">
          <div class="archetype-card primary">
            <div class="arch-badge">Primary Archetype</div>
            <div class="arch-title">${project.architecturalArchetype.primary}</div>
          </div>
          <div class="archetype-card secondary">
            <div class="arch-badge">Secondary Archetype</div>
            <div class="arch-title">${project.architecturalArchetype.secondary}</div>
          </div>
        </div>
      </div>
    `;
  }

  renderQueriesTab(project, mutPercent, inspPercent, ddlPercent) {
    return `
      <div class="drawer-section">
        <div class="section-label">Query Surface Distribution</div>
        <div class="metric-meter-container">
          <div class="meter-bar">
            <div class="meter-fill mut" style="width: ${mutPercent}%;" title="Mutations (${project.queryMetrics.mutationCount})"></div>
            <div class="meter-fill insp" style="width: ${inspPercent}%;" title="Inspections (${project.queryMetrics.inspectionCount})"></div>
            ${ddlPercent > 0 ? `<div class="meter-fill ddl" style="width: ${ddlPercent}%;" title="DDL (${project.queryMetrics.ddlCount})"></div>` : ''}
          </div>
          <div class="meter-legend">
            <span class="legend-item"><span class="legend-dot mut"></span> Mutations: <b>${project.queryMetrics.mutationCount}</b> (${mutPercent}%)</span>
            <span class="legend-item"><span class="legend-dot insp"></span> Inspections: <b>${project.queryMetrics.inspectionCount}</b> (${inspPercent}%)</span>
            ${ddlPercent > 0 ? `<span class="legend-item"><span class="legend-dot ddl"></span> DDL: <b>${project.queryMetrics.ddlCount}</b></span>` : ''}
            <span class="legend-item"><span class="legend-dot ext"></span> .cypher Files: <b>${project.queryMetrics.externalCypherFiles}</b></span>
          </div>
        </div>
      </div>

      <div class="drawer-section">
        <div class="section-label">Representative Cypher Patterns</div>
        ${(project.keySnippets || []).map(snippet => `
          <div class="code-card">
            <div class="code-title">${snippet.name}</div>
            <pre class="code-block font-mono"><code>${this.escapeHtml(snippet.cypher)}</code></pre>
          </div>
        `).join('')}
      </div>
    `;
  }

  renderContractsTab(project, contractsProduced, contractsConsumed) {
    return `
      <div class="drawer-section">
        <div class="section-label">Produced Artifacts & Downstream Feed</div>
        ${contractsProduced.length === 0 ? '<div class="empty-state">No downstream contracts produced</div>' : ''}
        ${contractsProduced.map(c => `
          <div class="contract-card produced">
            <div class="contract-header">
              <span class="contract-arrow">PRODUCES FOR &rarr;</span>
              <span class="contract-target font-bold">${c.consumer}</span>
              <span class="contract-badge health-ok">${c.contractHealth}</span>
            </div>
            <div class="contract-body">
              <div class="contract-meta-row">
                <span class="meta-label">Artifact:</span>
                <span class="meta-value font-mono text-cyan">${c.artifact}</span>
              </div>
              <div class="contract-meta-row">
                <span class="meta-label">Delivery Mechanism:</span>
                <span class="meta-value">${c.mechanism}</span>
              </div>
              <p class="contract-desc">${c.details || ''}</p>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="drawer-section">
        <div class="section-label">Consumed Artifacts & Dependencies</div>
        ${contractsConsumed.length === 0 ? '<div class="empty-state">No upstream contracts consumed</div>' : ''}
        ${contractsConsumed.map(c => `
          <div class="contract-card consumed">
            <div class="contract-header">
              <span class="contract-arrow">&larr; CONSUMES FROM</span>
              <span class="contract-target font-bold">${c.producer}</span>
              <span class="contract-badge health-ok">${c.contractHealth}</span>
            </div>
            <div class="contract-body">
              <div class="contract-meta-row">
                <span class="meta-label">Artifact:</span>
                <span class="meta-value font-mono text-cyan">${c.artifact}</span>
              </div>
              <div class="contract-meta-row">
                <span class="meta-label">Delivery Mechanism:</span>
                <span class="meta-value">${c.mechanism}</span>
              </div>
              <p class="contract-desc">${c.details || ''}</p>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  renderSchemaTab(project) {
    return `
      <div class="drawer-section">
        <div class="section-label">Node Labels In Domain</div>
        <div class="tag-cloud">
          ${(project.domainScope.labels || []).map(label => `
            <span class="schema-tag label-tag font-mono">:${label}</span>
          `).join('')}
        </div>
      </div>

      <div class="drawer-section">
        <div class="section-label">Relationship Types In Domain</div>
        <div class="tag-cloud">
          ${(project.domainScope.relationships || []).map(rel => `
            <span class="schema-tag rel-tag font-mono">-[:${rel}]-&gt;</span>
          `).join('')}
        </div>
      </div>
    `;
  }

  renderCore() {
    this.container.innerHTML = `
      <div class="drawer-header" style="border-left: 4px solid #10b981;">
        <div class="drawer-title-row">
          <div class="title-meta">
            <span class="runtime-badge" style="background: #10b98122; color: #10b981; border: 1px solid #10b98155;">
              Native Core
            </span>
            <span class="archetype-badge">ACID Property Graph</span>
          </div>
          <button class="drawer-close-btn" id="drawerCloseBtn" title="Close Panel">&times;</button>
        </div>
        <h2 class="drawer-project-name" style="color: #10b981;">Relate Database Core</h2>
        <div class="drawer-runtime-sub">Engine v1.0.1 / Multi-Platform Substrate</div>
      </div>

      <div class="drawer-body">
        <div class="drawer-section">
          <div class="section-label">Architecture Core Summary</div>
          <p class="section-desc">Relate provides the unified underlying property graph engine and Cypher execution environment across all monorepo services. Through compile-time C-bindings, embedded WebAssembly, and native CLI pipelines, services share zero server infrastructure while achieving 100% schema consistency.</p>
        </div>

        <div class="drawer-section">
          <div class="section-label">Persistent Collective Memory File</div>
          <div class="spec-grid">
            <div class="spec-item full-width">
              <span class="spec-key">Swarm Memory Database</span>
              <span class="spec-val font-mono text-cyan">explorer/memory/collective/collective_swarm.rl</span>
            </div>
            <div class="spec-item full-width">
              <span class="spec-key">Declarative Seeding Script</span>
              <span class="spec-val font-mono text-cyan">explorer/memory/collective/seed.cypher</span>
            </div>
          </div>
        </div>

        <div class="drawer-section">
          <div class="section-label">Verified Architectural Breakthroughs</div>
          ${METAMODEL.architecturalInnovations.map(inv => `
            <div class="innovation-card">
              <div class="inv-badge">${inv.badge}</div>
              <div class="inv-title">${inv.title}</div>
              <p class="inv-desc">${inv.description}</p>
              <div class="inv-impact"><b>Impact:</b> ${inv.impact}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    this.container.querySelector('#drawerCloseBtn').addEventListener('click', () => this.hide());
  }

  escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
