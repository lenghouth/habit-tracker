// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const STORAGE_KEY = "habitTracker.habits";

function loadHabits() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveHabits(habits) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
}

// ---------------------------------------------------------------------------
// Date helpers (always local time — never UTC/toISOString)
// ---------------------------------------------------------------------------

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayKey() {
  return formatDateKey(new Date());
}

function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(key, delta) {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + delta);
  return formatDateKey(date);
}

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `h_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

// ---------------------------------------------------------------------------
// Domain logic
// ---------------------------------------------------------------------------

function createHabit(name) {
  return {
    id: generateId(),
    name,
    createdAt: getTodayKey(),
    completions: [],
  };
}

function toggleToday(habits, habitId) {
  const todayKey = getTodayKey();
  const habit = habits.find((h) => h.id === habitId);
  if (!habit) return habits;

  if (habit.completions.includes(todayKey)) {
    habit.completions = habit.completions.filter((d) => d !== todayKey);
  } else {
    habit.completions.push(todayKey);
  }
  return habits;
}

function deleteHabit(habits, habitId) {
  return habits.filter((h) => h.id !== habitId);
}

function calculateStreak(completions) {
  const done = new Set(completions);
  const todayKey = getTodayKey();

  let cursor = done.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let streak = 0;

  while (done.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return streak;
}

function calculateLongestStreak(completions) {
  if (completions.length === 0) return 0;

  const sorted = [...completions].sort();
  let longest = 1;
  let current = 1;

  for (let i = 1; i < sorted.length; i++) {
    const prev = parseDateKey(sorted[i - 1]);
    const curr = parseDateKey(sorted[i]);
    const diffDays = Math.round((curr - prev) / 86400000);

    if (diffDays === 1) {
      current += 1;
    } else if (diffDays > 1) {
      current = 1;
    }
    longest = Math.max(longest, current);
  }

  return longest;
}

function getDashboardStats(habits) {
  const todayKey = getTodayKey();
  const totalHabits = habits.length;
  const completedToday = habits.filter((h) =>
    h.completions.includes(todayKey)
  ).length;

  let bestStreakHabit = null;
  let bestStreakDays = 0;

  for (const habit of habits) {
    const streak = calculateStreak(habit.completions);
    if (streak > bestStreakDays) {
      bestStreakDays = streak;
      bestStreakHabit = habit.name;
    }
  }

  return { totalHabits, completedToday, bestStreakHabit, bestStreakDays };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const dom = {
  form: document.getElementById("add-habit-form"),
  nameInput: document.getElementById("habit-name-input"),
  errorText: document.getElementById("add-habit-error"),
  statTotal: document.getElementById("stat-total"),
  statCompletedToday: document.getElementById("stat-completed-today"),
  statBestStreak: document.getElementById("stat-best-streak"),
  list: document.getElementById("habit-list"),
  emptyState: document.getElementById("empty-state"),
};

function renderDashboard(habits) {
  const stats = getDashboardStats(habits);
  dom.statTotal.textContent = stats.totalHabits;
  dom.statCompletedToday.textContent = `${stats.completedToday} / ${stats.totalHabits}`;
  dom.statBestStreak.textContent =
    stats.bestStreakDays > 0
      ? `${stats.bestStreakDays}d — ${stats.bestStreakHabit}`
      : "—";
}

function renderHabitList(habits) {
  dom.list.innerHTML = "";
  dom.emptyState.hidden = habits.length > 0;

  const todayKey = getTodayKey();

  for (const habit of habits) {
    const isDone = habit.completions.includes(todayKey);
    const streak = calculateStreak(habit.completions);

    const li = document.createElement("li");
    li.className = `habit-card${isDone ? " done" : ""}`;
    li.dataset.habitId = habit.id;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "today-checkbox";
    checkbox.checked = isDone;
    checkbox.setAttribute("aria-label", `Mark ${habit.name} done today`);

    const name = document.createElement("span");
    name.className = "habit-name";
    name.textContent = habit.name;

    const streakText = document.createElement("span");
    streakText.className = "habit-streak";
    streakText.textContent = streak > 0 ? `🔥 ${streak} day streak` : "No streak yet";

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.textContent = "×";
    deleteBtn.setAttribute("aria-label", `Delete ${habit.name}`);

    li.append(checkbox, name, streakText, deleteBtn);
    dom.list.appendChild(li);
  }
}

function renderAll(habits) {
  renderDashboard(habits);
  renderHabitList(habits);
}

// ---------------------------------------------------------------------------
// Init & event handlers
// ---------------------------------------------------------------------------

let habits = loadHabits();
renderAll(habits);

dom.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = dom.nameInput.value.trim();

  if (!name) {
    dom.errorText.textContent = "Habit name can't be empty.";
    dom.errorText.hidden = false;
    return;
  }

  dom.errorText.hidden = true;
  habits.push(createHabit(name));
  saveHabits(habits);
  renderAll(habits);

  dom.nameInput.value = "";
  dom.nameInput.focus();
});

dom.list.addEventListener("click", (event) => {
  const card = event.target.closest(".habit-card");
  if (!card) return;
  const habitId = card.dataset.habitId;

  if (event.target.classList.contains("today-checkbox")) {
    habits = toggleToday(habits, habitId);
    saveHabits(habits);
    renderAll(habits);
  } else if (event.target.classList.contains("delete-btn")) {
    habits = deleteHabit(habits, habitId);
    saveHabits(habits);
    renderAll(habits);
  }
});
