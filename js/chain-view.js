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

  // Her kategorideki vazifeleri kendi kutucuğunun yönünden dışa doğru bağla
  ["kalp", "akil", "ruh"].forEach((cat) => {
    const coreEl = document.getElementById(`node-core-${cat}`);
    const rootTasks = allTasks.filter((t) => t.category === cat && !t.parentId);

    rootTasks.forEach((task) => {
      const taskEl = document.getElementById(`node-task-${task.id}`);
      const color = task.completed ? "#34d399" : "rgba(148, 163, 184, 0.5)";
      connectCenters(svg, canvasRect, coreEl, taskEl, color, false);

      const subtasks = allTasks.filter((t) => t.parentId === task.id);
      subtasks.forEach((sub) => {
        const subEl = document.getElementById(`node-task-${sub.id}`);
        const subColor = sub.completed ? "#34d399" : "rgba(56, 189, 248, 0.5)";
        connectCenters(svg, canvasRect, taskEl, subEl, subColor, true);
      });
    });
  });
}

function connectCenters(svg, baseRect, elA, elB, color, isDashed = false) {
  if (!elA || !elB) return;
  const rA = elA.getBoundingClientRect();
  const rB = elB.getBoundingClientRect();

  const x1 = rA.left + rA.width / 2 - baseRect.left;
  const y1 = rA.top + rA.height / 2 - baseRect.top;
  const x2 = rB.left + rB.width / 2 - baseRect.left;
  const y2 = rB.top + rB.height / 2 - baseRect.top;

  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", x1);
  line.setAttribute("y1", y1);
  line.setAttribute("x2", x2);
  line.setAttribute("y2", y2);
  line.setAttribute("stroke", color);
  line.setAttribute("stroke-width", "2");
  if (isDashed) line.setAttribute("stroke-dasharray", "5 4");
  svg.appendChild(line);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}