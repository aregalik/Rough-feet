const tools = {
  brush: { name: "Фреза", tip: "Обработайте зону фрезой", power: 0.055, vibration: 12 },
  rasp: { name: "Алмазный диск", tip: "Снимайте натоптыши медленно", power: 0.025, vibration: 24 },
  cream: { name: "Кюретка", tip: "Очистите обработанную поверхность", power: 0.018, vibration: 8 }
};

const toolButtons = [...document.querySelectorAll(".tool")];
const calluses = [...document.querySelectorAll(".callus")];
const table = document.querySelector(".treatment-table");
const instructionText = document.querySelector("#instruction-text");
const toolTip = document.querySelector("#tool-tip");
const progressLabel = document.querySelector("#progress-label");
const progressFill = document.querySelector("#progress-fill");
const resetButton = document.querySelector("#reset-button");
const toast = document.querySelector("#toast");

let selectedTool = "brush";
let activePointer = false;
let lastPoint = null;
let workingTarget = null;
let audioContext = null;
let toastTimer = null;

function initializeAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function playWorkSound(toolName) {
  if (!audioContext) return;

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = toolName === "cream" ? "sine" : "triangle";
  oscillator.frequency.value = toolName === "rasp" ? 90 : toolName === "cream" ? 220 : 145;
  gain.gain.setValueAtTime(0.018, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.06);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.06);
}

function vibrate(pattern) {
  if ("vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 1800);
}

function selectTool(name, withHaptic = true) {
  selectedTool = name;
  toolButtons.forEach((button) => {
    const active = button.dataset.tool === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  instructionText.textContent = tools[name].tip;
  toolTip.textContent = tools[name].name;
  if (withHaptic) {
    vibrate(10);
    initializeAudio();
  }
}

toolButtons.forEach((button) => {
  button.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
    selectTool(button.dataset.tool);
  });
});

function getCallusAtPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  return element?.closest(".callus");
}

function updateProgress() {
  const total = calluses.reduce((sum, callus) => sum + Number(callus.dataset.progress), 0);
  const average = Math.round(total / calluses.length);
  progressLabel.textContent = `${average}%`;
  progressFill.style.width = `${average}%`;

  if (average >= 100) {
    instructionText.textContent = "Уход завершён";
    toolTip.textContent = "Готово";
    showToast("Стопа обработана безупречно");
    vibrate([30, 40, 30]);
  }
}

function spawnParticles(x, y) {
  for (let i = 0; i < 3; i += 1) {
    const particle = document.createElement("span");
    particle.className = "particle";
    particle.style.left = `${x + (Math.random() * 12 - 6)}px`;
    particle.style.top = `${y + (Math.random() * 12 - 6)}px`;
    particle.style.setProperty("--dx", `${Math.random() * 32 - 16}px`);
    particle.style.setProperty("--dy", `${-12 - Math.random() * 24}px`);
    table.appendChild(particle);
    particle.addEventListener("animationend", () => particle.remove());
  }
}

function workAt(clientX, clientY) {
  const target = getCallusAtPoint(clientX, clientY);
  if (!target || target.classList.contains("cleaned")) {
    workingTarget = null;
    return;
  }

  const distance = lastPoint ? Math.hypot(clientX - lastPoint.x, clientY - lastPoint.y) : 12;
  if (distance < 2) return;
  lastPoint = { x: clientX, y: clientY };
  workingTarget = target;

  let progress = Number(target.dataset.progress);
  let amount = tools[selectedTool].power * Math.min(2.5, distance / 5);

  if (selectedTool === "brush" && progress > 72) {
    amount *= 0.45;
  }

  if (selectedTool === "cream") {
    target.classList.add("moistened");
  }

  progress = Math.min(100, progress + amount * 100);
  target.dataset.progress = String(progress);

  const opacity = 0.78 * (1 - progress / 130);
  target.style.opacity = String(Math.max(0.08, opacity));
  const scale = 1 - progress / 900;
  target.style.transform = `scale(${scale})`;

  if (progress >= 100) {
    target.classList.add("cleaned");
    target.dataset.progress = "100";
    showToast(`Готово: ${target.dataset.name}`);
    vibrate([18, 20, 18]);
  } else {
    vibrate(tools[selectedTool].vibration);
  }

  playWorkSound(selectedTool);

  if (Math.random() > 0.32) {
    spawnParticles(clientX - table.getBoundingClientRect().left, clientY - table.getBoundingClientRect().top);
  }

  updateProgress();
}

table.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  activePointer = true;
  try {
    table.setPointerCapture?.(event.pointerId);
  } catch {
    // Synthetic pointer events may not expose a native pointer to capture.
  }
  table.classList.add("is-working");
  lastPoint = { x: event.clientX, y: event.clientY };
  initializeAudio();
  workAt(event.clientX, event.clientY);
});

table.addEventListener("pointermove", (event) => {
  if (!activePointer) return;
  workAt(event.clientX, event.clientY);
});

function stopWorking(event) {
  activePointer = false;
  workingTarget = null;
  lastPoint = null;
  table.classList.remove("is-working");
  if (event?.pointerId && table.hasPointerCapture?.(event.pointerId)) {
    table.releasePointerCapture(event.pointerId);
  }
}

table.addEventListener("pointerup", stopWorking);
table.addEventListener("pointercancel", stopWorking);
table.addEventListener("pointerleave", (event) => {
  if (event.pointerType === "mouse") stopWorking(event);
});

resetButton.addEventListener("click", () => {
  calluses.forEach((callus) => {
    callus.dataset.progress = "0";
    callus.className = callus.classList.contains("small") ? "callus small" : "callus";
    callus.style.opacity = "";
    callus.style.transform = "";
  });
  progressLabel.textContent = "0%";
  progressFill.style.width = "0%";
  instructionText.textContent = tools[selectedTool].tip;
  toolTip.textContent = tools[selectedTool].name;
  showToast("Зона ухода сброшена");
  vibrate(18);
});

selectTool("brush", false);
