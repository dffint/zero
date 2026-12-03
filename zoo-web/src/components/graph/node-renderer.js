/**
 * Renders graph nodes onto the canvas, including base disks, colored borders,
 * emojis, labels, and selection/hover rings.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array} nodes
 * @param {Object|null} selectedNode
 * @param {Object|null} hoveredNode
 * @param {Object|null} draggedNode
 */
export function drawGraphNodes(ctx, nodes = [], selectedNode = null, hoveredNode = null, draggedNode = null) {
  for (const n of nodes) {
    const r = n.radius || 24;
    const isSelected = selectedNode && selectedNode.id === n.id;
    const isHovered = hoveredNode === n || draggedNode === n;

    // Node background disk
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#1e293b";
    ctx.fill();

    // Border halo
    ctx.lineWidth = isSelected ? 4 : (isHovered ? 3.5 : 2.5);
    ctx.strokeStyle = isSelected ? "#38bdf8" : (isHovered ? "#ffffff" : (n.color || "#38bdf8"));
    ctx.stroke();

    // Central emoji
    ctx.font = "22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n.emoji || "🐾"), n.x, n.y + 1);

    // Node name label with shadow backing
    ctx.font = isSelected ? "bold 12px system-ui, sans-serif" : "600 12px system-ui, sans-serif";
    ctx.fillStyle = isSelected ? "#38bdf8" : "#f8fafc";
    ctx.fillText(String(n.name || n.id), n.x, n.y + r + 14);
  }
}
