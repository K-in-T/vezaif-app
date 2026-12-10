export function renderChainView(allTasks, onSelectTask) {
  ["kalp", "akil", "ruh"].forEach((cat) => {
    const branchEl = document.getElementById(`branch-${cat}`);
    if (!branchEl) return;

    const rootTasks = allTasks.filter((t) => t.category === cat && !t.parentId);
    branchEl.innerHTML = "";

    rootTasks.forEach((rootTask) => {
      const groupEl = document.createElement("div");
      groupEl.className = "task-node-group";

      const rootNode = createTaskBox(rootTask, false, onSelectTask);
      groupEl.appendChild(rootNode);

      const subtasks = allTasks.filter((t) => t.parentId === rootTask.id);
      if (subtasks.length > 0) {
        const subRow = document.createElement("div");
        subRow.className = "subtasks-row";

        subtasks.forEach((sub) => {
          const subNode = createTaskBox(sub, true, onSelectTask);
          subRow.appendChild(subNode);
        });

        groupEl.appendChild(subRow);
      }

      branchEl.appendChild(groupEl);
    });
  });

  requestAnimationFrame(() => drawChainConnections(allTasks));
}

function createTaskBox(task, isSubtask, onSelectTask) {
  const div = document.createElement("div");
  div.id = `node-task-${task.id}`;
  div.className = `chain-node task-box ${isSubtask ? "subtask-box" : ""} ${task.completed ? "completed" : ""}`;
  div.innerHTML = `
    <div class="task-box-title">${escapeHtml(task.title)}</div>
    <div class="task-box-meta">
      <span>${task.completed ? "Tamamlandı" : "Aktif"}</span>
      <span class="xp-tag">${task.xp} XP</span>
    </div>
  `;
  div.addEventListener("click", () => onSelectTask(task));
  return div;
}

export function drawChainConnections(allTasks) {
  const canvas = document.getElementById("chain-canvas");
  const svg = document.getElementById("chain-svg");
  if (!canvas || !svg) return;

  const canvasRect = canvas.getBoundingClientRect();
  svg.setAttribute("width", canvasRect.width);
  svg.setAttribute("height", canvasRect.height);
  svg.innerHTML = "";

  // Her kategorideki ana vazifeleri ve dallanan alt vazifeleri kavisli SVG dallarla bağla
  ["kalp", "akil", "ruh"].forEach((cat) => {
    const coreEl = document.getElementById(`node-core-${cat}`);
    const rootTasks = allTasks.filter((t) => t.category === cat && !t.parentId);

    rootTasks.forEach((task) => {
      const taskEl = document.getElementById(`node-task-${task.id}`);
      const color = task.completed ? "#34d399" : "rgba(148, 163, 184, 0.55)";
      drawBranchCurve(svg, canvasRect, coreEl, taskEl, color, false, 2.2);

      // Alt vazifeler: Ana vazifenin alt merkezinden çıkıp her birine ayrı dal uzanır
      const subtasks = allTasks.filter((t) => t.parentId === task.id);
      subtasks.forEach((sub) => {
        const subEl = document.getElementById(`node-task-${sub.id}`);
        const subColor = sub.completed ? "#34d399" : "rgba(56, 189, 248, 0.65)";
        drawSubBranch(svg, canvasRect, taskEl, subEl, subColor);
      });
    });
  });
}

// Ana çekirdekten ana vazifeye kavisli dal
function drawBranchCurve(svg, baseRect, elA, elB, color, isDashed = false, strokeWidth = 2) {
  if (!elA || !elB) return;
  const rA = elA.getBoundingClientRect();
  const rB = elB.getBoundingClientRect();

  const x1 = rA.left + rA.width / 2 - baseRect.left;
  const y1 = rA.top + rA.height / 2 - baseRect.top;
  const x2 = rB.left + rB.width / 2 - baseRect.left;
  const y2 = rB.top + rB.height / 2 - baseRect.top;

  const cx1 = x1 + (x2 - x1) * 0.5;
  const cy1 = y1;
  const cx2 = x1 + (x2 - x1) * 0.5;
  const cy2 = y2;

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", color);
  path.setAttribute("stroke-width", strokeWidth);
  path.setAttribute("stroke-linecap", "round");
  if (isDashed) path.setAttribute("stroke-dasharray", "5 4");
  svg.appendChild(path);
}

// Ana vazifenin alt kenarından her bir alt vazifenin üst kenarına organik ağaç dalı
function drawSubBranch(svg, baseRect, parentEl, childEl, color) {
  if (!parentEl || !childEl) return;
  const rP = parentEl.getBoundingClientRect();
  const rC = childEl.getBoundingClientRect();

  const x1 = rP.left + rP.width / 2 - baseRect.left;
  const y1 = rP.bottom - baseRect.top;
  const x2 = rC.left + rC.width / 2 - baseRect.left;
  const y2 = rC.top - baseRect.top;

  const midY = y1 + (y2 - y1) * 0.55;

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", color);
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  svg.appendChild(path);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}