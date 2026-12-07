import { METAMODEL } from './data.js';

export class CypherREPL {
  constructor(containerElement) {
    this.container = containerElement;
    this.prebuiltQueries = [
      {
        name: "List all 4 Monorepo Projects & Runtimes",
        cypher: "MATCH (p:Project)\nRETURN p.name AS project, p.language AS runtime, p.primaryArchetype AS archetype",
        run: () => {
          return METAMODEL.projects.map(p => ({
            project: p.name,
            runtime: p.primaryLanguage,
            archetype: p.architecturalArchetype.primary
          }));
        }
      },
      {
        name: "Trace Inter-Project Artifact Dataflows (PRODUCES_FOR)",
        cypher: "MATCH (p1:Project)-[r:PRODUCES_FOR]->(p2:Project)\nRETURN p1.name AS producer, p2.name AS consumer, r.artifact AS artifact, r.mechanism AS delivery",
        run: () => {
          return METAMODEL.interProjectContracts.map(c => ({
            producer: c.producer,
            consumer: c.consumer,
            artifact: c.artifact,
            delivery: c.mechanism
          }));
        }
      },
      {
        name: "Cypher Query Surface Area & Metrics",
        cypher: "MATCH (p:Project)\nRETURN p.name AS project, p.mutations AS mutations, p.inspections AS inspections, p.total AS totalSites",
        run: () => {
          return METAMODEL.projects.map(p => ({
            project: p.name,
            mutations: p.queryMetrics.mutationCount,
            inspections: p.queryMetrics.inspectionCount,
            totalSites: p.queryMetrics.totalCallSites
          }));
        }
      },
      {
        name: "Inspect Contract Schema Health Consensus",
        cypher: "MATCH (c:Contract)\nRETURN c.producer AS producer, c.consumer AS consumer, c.health AS status, size(c.sharedLabels) AS sharedLabels",
        run: () => {
          return METAMODEL.interProjectContracts.map(c => ({
            producer: c.producer,
            consumer: c.consumer,
            status: c.contractHealth,
            sharedLabels: c.sharedLabels.join(', ')
          }));
        }
      },
      {
        name: "Show Architectural Breakthrough Innovations",
        cypher: "MATCH (i:Innovation)\nRETURN i.title AS innovation, i.badge AS category",
        run: () => {
          return METAMODEL.architecturalInnovations.map(inv => ({
            innovation: inv.title,
            category: inv.badge
          }));
        }
      }
    ];

    this.render();
  }

  render() {
    this.container.innerHTML = `
      <div class="repl-wrapper">
        <div class="repl-header">
          <div class="repl-title">
            <span class="terminal-icon">&gt;_</span>
            <span>Architectural Cypher Query Console</span>
          </div>
          <div class="repl-badge font-mono">relate v1.0.1 engine</div>
        </div>

        <div class="repl-controls">
          <label class="query-select-label">Preset Cypher Query:</label>
          <select id="queryPresetSelect" class="query-select font-mono">
            ${this.prebuiltQueries.map((q, idx) => `
              <option value="${idx}">${q.name}</option>
            `).join('')}
          </select>
          <button id="runQueryBtn" class="run-query-btn">Execute Query &rarr;</button>
        </div>

        <div class="repl-editor-box">
          <textarea id="cypherEditor" class="cypher-editor font-mono" rows="3"></textarea>
        </div>

        <div class="cli-hint-box font-mono">
          <span class="cli-hint-label">CLI Equivalent:</span>
          <code id="cliEquivalentText">relate --database explorer/memory/collective/collective_swarm.rl query "..."</code>
        </div>

        <div class="repl-results-container">
          <div class="results-header">
            <span id="resultsCount">Results (Ready)</span>
            <span id="executionTime" class="exec-time font-mono">0.42 ms</span>
          </div>
          <div id="resultsTableContainer" class="results-table-container">
            <div class="results-placeholder">Click 'Execute Query' to evaluate against collective memory...</div>
          </div>
        </div>
      </div>
    `;

    const select = this.container.querySelector('#queryPresetSelect');
    const editor = this.container.querySelector('#cypherEditor');
    const runBtn = this.container.querySelector('#runQueryBtn');

    editor.value = this.prebuiltQueries[0].cypher;
    this.updateCliHint(editor.value);

    select.addEventListener('change', (e) => {
      const idx = parseInt(e.target.value, 10);
      editor.value = this.prebuiltQueries[idx].cypher;
      this.updateCliHint(editor.value);
      this.execute(idx);
    });

    runBtn.addEventListener('click', () => {
      const idx = parseInt(select.value, 10);
      this.execute(idx);
    });

    // Execute first query initially
    setTimeout(() => this.execute(0), 100);
  }

  updateCliHint(queryText) {
    const singleLine = queryText.replace(/\n/g, ' ').replace(/\s+/g, ' ');
    const cliEl = this.container.querySelector('#cliEquivalentText');
    if (cliEl) {
      cliEl.textContent = `relate --database explorer/memory/collective/collective_swarm.rl query "${singleLine}"`;
    }
  }

  execute(presetIndex) {
    const preset = this.prebuiltQueries[presetIndex];
    if (!preset) return;

    const t0 = performance.now();
    const rows = preset.run();
    const t1 = performance.now();
    const elapsed = (t1 - t0).toFixed(2);

    const countEl = this.container.querySelector('#resultsCount');
    const timeEl = this.container.querySelector('#executionTime');
    const tableContainer = this.container.querySelector('#resultsTableContainer');

    if (countEl) countEl.textContent = `${rows.length} rows returned`;
    if (timeEl) timeEl.textContent = `${elapsed} ms (in-memory)`;

    if (rows.length === 0) {
      tableContainer.innerHTML = '<div class="results-placeholder">No records returned</div>';
      return;
    }

    const cols = Object.keys(rows[0]);
    let tableHtml = `
      <table class="cypher-table font-mono">
        <thead>
          <tr>
            ${cols.map(c => `<th>${c}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              ${cols.map(c => `<td>${this.formatCell(r[c])}</td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    tableContainer.innerHTML = tableHtml;
  }

  formatCell(val) {
    if (typeof val === 'number') {
      return `<span class="val-number">${val}</span>`;
    }
    return String(val);
  }
}
