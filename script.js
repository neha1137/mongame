/* ===========================
   Monastery Treasure Hunt (Web)
   Author: You + ChatGPT :)
=========================== */

/** Game data (Sikkim examples) */


const CLUES = [
  {
    id: 1,
    title: "Whispers of the Wheel",
    text:
      "Among the wheels that spin, silent prayers begin. Count them thrice, then face the gate — whose golden gaze guards your fate?",
    answer: "prayer wheel", // acceptable: "prayerwheel"
    hint: "Think of spinning cylinders with mantras.",
    placeLabel: "Rumtek Monastery, Sikkim",
    coords: { lat: 27.1618, lng: 88.6166 }, // Rumtek
  },
  {
    id: 2,
    title: "Guardian at the Gate",
    text:
      "By the entrance stands a sentinel bold, mane of sun and heart of gold. Name this guardian.",
    answer: "lion",
    hint: "Stone statues flanking many monastery gates.",
    placeLabel: "Enchey Monastery, Gangtok",
    coords: { lat: 27.3410, lng: 88.6150 }, // approx Enchey
  },
  {
    id: 3,
    title: "The Hidden Record",
    text:
      "Within the old walls where wisdom sleeps, a coiled tale the scribe still keeps. What relic do you seek?",
    answer: "scroll",
    hint: "A rolled manuscript or scripture.",
    placeLabel: "Pemayangtse Monastery",
    coords: { lat: 27.3016, lng: 88.2451 }, // Pemayangtse
  },
];

const STORAGE_KEY = "monastery-hunt-progress-v1";

/** State */
let state = {
  index: 0,           // current clue index
  points: 0,          // score
  radius: 300,        // meters
  checkedIn: false,   // per-clue GPS success
  map: null,
  mapMarker: null,
  mapCircle: null
};

/* ===========================
   DOM refs
=========================== */
const screens = {
  home: document.getElementById("home"),
  story: document.getElementById("story"),
  clue: document.getElementById("clue"),
  map: document.getElementById("map"),
  victory: document.getElementById("victory"),
  leaderboard: document.getElementById("leaderboard"),
  settings: document.getElementById("settings"),
};

const btnStart = document.getElementById("btnStart");
const btnResume = document.getElementById("btnResume");
const btnBegin = document.getElementById("btnBegin");
const submitAnswer = document.getElementById("submitAnswer");
const toMap = document.getElementById("toMap");
const btnCheckIn = document.getElementById("btnCheckIn");
const btnNextClue = document.getElementById("btnNextClue");
const btnPlayAgain = document.getElementById("btnPlayAgain");

const clueNumber = document.getElementById("clueNumber");
const clueTotal = document.getElementById("clueTotal");
const clueTitle = document.getElementById("clueTitle");
const clueText = document.getElementById("clueText");
const hintText = document.getElementById("hintText");
const answerInput = document.getElementById("answerInput");
const pointsEl = document.getElementById("points");
const mapPlace = document.getElementById("mapPlace");
const radiusMeters = document.getElementById("radiusMeters");
const checkinStatus = document.getElementById("checkinStatus");
const finalPoints = document.getElementById("finalPoints");
const scoresList = document.getElementById("scoresList");
const navButtons = document.querySelectorAll(".nav-btn");
const radiusInput = document.getElementById("radiusInput");
const saveSettings = document.getElementById("saveSettings");

/* ===========================
   Helpers
=========================== */
function showScreen(id) {
  Object.values(screens).forEach(s => s.classList.remove("active"));
  screens[id]?.classList.add("active");
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    index: state.index,
    points: state.points,
    radius: state.radius
  }));
}

function loadProgress() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    state.index = Math.min(Math.max(0, data.index ?? 0), CLUES.length - 1);
    state.points = data.points ?? 0;
    state.radius = data.radius ?? 300;
    return true;
  } catch {
    return false;
  }
}

function clearProgress() {
  localStorage.removeItem(STORAGE_KEY);
}

function normAnswer(s) {
  return s.toLowerCase().replace(/\s+/g, "");
}

function toastStatus(msg, type = "ok") {
  checkinStatus.textContent = msg;
  checkinStatus.className = `status ${type}`;
}

function updateLeaderboard(finalScore) {
  const key = "monastery-hunt-scores";
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  list.push({ score: finalScore, ts: Date.now() });
  list.sort((a,b) => b.score - a.score);
  localStorage.setItem(key, JSON.stringify(list.slice(0, 10)));
}

function renderLeaderboard() {
  const key = "monastery-hunt-scores";
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  scoresList.innerHTML = "";
  list.forEach((entry, i) => {
    const li = document.createElement("li");
    const when = new Date(entry.ts).toLocaleString();
    li.textContent = `${i+1}. ${entry.score} ⭐ — ${when}`;
    scoresList.appendChild(li);
  });
}

function haversineMeters(a, b){
  const R = 6371000; // m
  const dLat = (b.lat - a.lat) * Math.PI/180;
  const dLng = (b.lng - a.lng) * Math.PI/180;
  const lat1 = a.lat * Math.PI/180;
  const lat2 = b.lat * Math.PI/180;
  const x = Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/* ===========================
   Game flow
=========================== */
function startNewGame() {
  state.index = 0;
  state.points = 0;
  state.checkedIn = false;
  saveProgress();
  clueTotal.textContent = CLUES.length;
  showScreen("story");
}

function resumeGame() {
  const ok = loadProgress();
  clueTotal.textContent = CLUES.length;
  if (!ok) return startNewGame();
  renderClue();
  showScreen("clue");
}

function renderClue() {
  const c = CLUES[state.index];
  clueNumber.textContent = c.id;
  clueTitle.textContent = c.title;
  clueText.textContent = c.text;
  hintText.textContent = c.hint;
  pointsEl.textContent = state.points;
  answerInput.value = "";
  state.checkedIn = false;
  saveProgress();
}

function goToMap() {
  const c = CLUES[state.index];
  mapPlace.textContent = c.placeLabel;
  radiusMeters.textContent = state.radius;
  showScreen("map");
  setTimeout(initMapOnce, 0);
  focusMapOnCurrent();
  toastStatus("Navigate to the marker and use GPS check-in.", "warn");
}

function initMapOnce() {
  if (state.map) return;
  state.map = L.map("mapView");
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(state.map);
}

function focusMapOnCurrent() {
  const c = CLUES[state.index];
  if (!state.map) return;
  if (state.mapMarker) state.map.removeLayer(state.mapMarker);
  if (state.mapCircle) state.map.removeLayer(state.mapCircle);

  state.mapMarker = L.marker([c.coords.lat, c.coords.lng]).addTo(state.map);
  state.mapCircle = L.circle([c.coords.lat, c.coords.lng], {
    radius: state.radius
  }).addTo(state.map);

  state.map.setView([c.coords.lat, c.coords.lng], 14);
}

async function checkIn() {
  if (!navigator.geolocation) {
    toastStatus("Geolocation not supported by your browser.", "err");
    return;
  }
  toastStatus("Checking your location…", "warn");

  navigator.geolocation.getCurrentPosition(
    pos => {
      const user = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const target = CLUES[state.index].coords;
      const d = haversineMeters(user, target);
      const within = d <= state.radius;

      if (within) {
        state.checkedIn = true;
        state.points += 50; // GPS bonus
        pointsEl.textContent = state.points;
        toastStatus(`✅ Check-in success! Distance ~ ${d.toFixed(0)} m`, "ok");
        saveProgress();
      } else {
        toastStatus(`You are ${d.toFixed(0)} m away. Move closer to the marker.`, "warn");
      }
    },
    err => {
      toastStatus(`Location error: ${err.message}`, "err");
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

function submitAnswerHandler() {
  const c = CLUES[state.index];
  const user = normAnswer(answerInput.value.trim());
  const correct = normAnswer(c.answer);
  if (!user) return;

  if (user === correct) {
    // Base points + optional GPS check-in bonus already added
    state.points += 100;
    pointsEl.textContent = state.points;
    saveProgress();
    // After correct answer → go to map (encourage physical/virtual visit)
    goToMap();
  } else {
    toastStatus("❌ Not quite. Try again or use the hint.", "err");
    alert("Wrong answer!"); // <-- Add this line
  }
}

function nextClueOrVictory() {
  if (!state.checkedIn) {
    // Allow proceed but warn; you can enforce check-in by returning early.
    toastStatus("Proceeding without GPS check-in. (Enable GPS for bonus!)", "warn");
  }
  if (state.index + 1 < CLUES.length) {
    state.index += 1;
    state.checkedIn = false;
    saveProgress();
    renderClue();
    showScreen("clue");
  } else {
    // Game end
    finalPoints.textContent = state.points;
    updateLeaderboard(state.points);
    renderLeaderboard();
    clearProgress();
    showScreen("victory");
  }
}

/* ===========================
   Events
=========================== */
btnStart.addEventListener("click", startNewGame);
btnResume.addEventListener("click", resumeGame);
btnBegin.addEventListener("click", () => { renderClue(); showScreen("clue"); });

submitAnswer.addEventListener("click", submitAnswerHandler);
answerInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") submitAnswerHandler();
});

toMap.addEventListener("click", goToMap);
btnCheckIn.addEventListener("click", checkIn);
btnNextClue.addEventListener("click", nextClueOrVictory);

btnPlayAgain.addEventListener("click", () => {
  startNewGame();
  renderLeaderboard();
  showScreen("story");
});

navButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    const id = btn.dataset.goto;
    if (id === "leaderboard") renderLeaderboard();
    showScreen(id);
  });
});

saveSettings.addEventListener("click", () => {
  const val = parseInt(radiusInput.value, 10);
  state.radius = isNaN(val) ? 300 : Math.max(50, val);
  radiusMeters.textContent = state.radius;
  focusMapOnCurrent();
  saveProgress();
  alert("Settings saved.");
});

/* ===========================
   Boot
=========================== */
(function init(){
  clueTotal.textContent = CLUES.length;
  loadProgress();
  pointsEl.textContent = state.points;
  radiusInput.value = state.radius;
  renderLeaderboard();
})();
