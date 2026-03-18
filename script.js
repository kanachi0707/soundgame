const STORAGE_PREFIX = "kanachi-rhythm-best:";
const PERFECT_WINDOW = 0.09;
const GOOD_WINDOW = 0.18;
const APPROACH_TIME = 1.6;
const DEMO_TRACK_NAME = "Demo Session";
const DEFAULT_AUDIO_FILE = "./audio/SUPER%20STAR.mp3";
const DEFAULT_AUDIO_FILENAME = "SUPER STAR.mp3";
const DEFAULT_AUDIO_TRACK_NAME = "SUPER STAR";
const DEFAULT_STATUS = "You can play the demo chart without audio.";
const HIT_LINE_PERCENT = 84;
const SCORE_VALUES = {
  Perfect: 1000,
  Good: 600,
  Miss: 0
};
const ACCURACY_VALUES = {
  Perfect: 1,
  Good: 0.6,
  Miss: 0
};

const fallbackNotes = [
  { time: 1.2, lane: 0 },
  { time: 1.7, lane: 1 },
  { time: 2.1, lane: 2 },
  { time: 2.6, lane: 1 },
  { time: 3.0, lane: 0 },
  { time: 3.4, lane: 2 },
  { time: 3.9, lane: 1 },
  { time: 4.4, lane: 0 },
  { time: 4.8, lane: 2 },
  { time: 5.25, lane: 1 },
  { time: 5.7, lane: 0 },
  { time: 6.15, lane: 1 },
  { time: 6.6, lane: 2 },
  { time: 7.05, lane: 1 },
  { time: 7.5, lane: 0 },
  { time: 7.95, lane: 2 }
];

const dom = {
  trackTitle: document.getElementById("trackTitle"),
  audioStatus: document.getElementById("audioStatus"),
  gameStateLabel: document.getElementById("gameStateLabel"),
  progressFill: document.getElementById("progressFill"),
  scoreValue: document.getElementById("scoreValue"),
  comboValue: document.getElementById("comboValue"),
  accuracyValue: document.getElementById("accuracyValue"),
  bestScoreValue: document.getElementById("bestScoreValue"),
  judgementText: document.getElementById("judgementText"),
  noteLayer: document.getElementById("noteLayer"),
  startButton: document.getElementById("startButton"),
  retryButton: document.getElementById("retryButton"),
  audioFileInput: document.getElementById("audioFileInput"),
  resultPanel: document.getElementById("resultPanel"),
  resultTrackName: document.getElementById("resultTrackName"),
  resultScore: document.getElementById("resultScore"),
  resultMaxCombo: document.getElementById("resultMaxCombo"),
  resultPerfect: document.getElementById("resultPerfect"),
  resultGood: document.getElementById("resultGood"),
  resultMiss: document.getElementById("resultMiss"),
  resultAccuracy: document.getElementById("resultAccuracy"),
  resultRank: document.getElementById("resultRank"),
  lanes: Array.from(document.querySelectorAll(".lane")),
  lanePads: Array.from(document.querySelectorAll(".lane-pad"))
};

const state = {
  notes: [],
  noteElements: [],
  score: 0,
  combo: 0,
  maxCombo: 0,
  counts: { Perfect: 0, Good: 0, Miss: 0 },
  accuracyPoints: 0,
  active: false,
  chartReady: false,
  frameId: 0,
  startedAt: 0,
  duration: 0,
  trackName: DEMO_TRACK_NAME,
  bestScore: 0,
  audioUrl: "",
  audioReady: false,
  useCustomAudio: false,
  endTriggered: false
};

const audioElement = new Audio();
audioElement.preload = "auto";

let demoAudioContext = null;

document.addEventListener("DOMContentLoaded", async () => {
  bindEvents();
  await loadChart();
  await loadBundledAudio();
  updateTrackUI();
  resetSession();
});

function bindEvents() {
  dom.startButton.addEventListener("click", startGame);
  dom.retryButton.addEventListener("click", () => {
    if (!state.active) {
      startGame();
    }
  });

  dom.audioFileInput.addEventListener("change", handleAudioSelection);

  document.addEventListener("keydown", (event) => {
    if (event.repeat) {
      return;
    }

    const lane = keyToLane(event.key);
    if (lane === null) {
      return;
    }

    event.preventDefault();
    pressLane(lane);
    hitLane(lane);
  });

  document.addEventListener("keyup", (event) => {
    const lane = keyToLane(event.key);
    if (lane !== null) {
      releaseLane(lane);
    }
  });

  for (const pad of dom.lanePads) {
    const lane = Number(pad.dataset.laneInput);
    pad.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      pressLane(lane);
      hitLane(lane);
    });
    pad.addEventListener("pointerup", () => releaseLane(lane));
    pad.addEventListener("pointerleave", () => releaseLane(lane));
    pad.addEventListener("pointercancel", () => releaseLane(lane));
  }

  audioElement.addEventListener("ended", () => {
    if (allNotesJudged()) {
      finalizeGame();
    }
  });
}

async function loadChart() {
  try {
    const response = await fetch("./data/notes.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to fetch notes.json: ${response.status}`);
    }

    const noteData = await response.json();
    state.notes = sanitizeNotes(noteData);
    state.chartReady = true;
    dom.audioStatus.textContent = DEFAULT_STATUS;
  } catch (error) {
    console.warn("notes.json could not be loaded, using fallback notes.", error);
    state.notes = sanitizeNotes(fallbackNotes);
    state.chartReady = true;
    dom.audioStatus.textContent = "notes.json could not be loaded, so the built-in chart is in use.";
  }

  state.duration = calculateDuration();
  buildNotes();
}

function sanitizeNotes(noteData) {
  if (!Array.isArray(noteData)) {
    return fallbackNotes.map((note) => ({ ...note, judged: false, result: "" }));
  }

  return noteData
    .filter((note) => Number.isFinite(note.time) && Number.isInteger(note.lane) && note.lane >= 0 && note.lane <= 2)
    .sort((a, b) => a.time - b.time)
    .map((note) => ({
      time: Math.max(0, Number(note.time)),
      lane: note.lane,
      judged: false,
      result: ""
    }));
}

function buildNotes() {
  dom.noteLayer.innerHTML = "";
  state.noteElements = state.notes.map((note) => {
    const element = document.createElement("div");
    element.className = "note";
    element.style.setProperty("--lane", String(note.lane));
    dom.noteLayer.appendChild(element);
    return element;
  });
}

function calculateDuration() {
  const lastNote = state.notes[state.notes.length - 1];
  const chartDuration = lastNote ? lastNote.time + 2.2 : 12;
  const audioDuration = Number.isFinite(audioElement.duration) ? audioElement.duration : 0;
  return Math.max(chartDuration, audioDuration || 0);
}

function updateTrackUI() {
  dom.trackTitle.textContent = state.trackName;
  dom.resultTrackName.textContent = state.trackName;
  state.bestScore = loadBestScore(state.trackName);
  dom.bestScoreValue.textContent = String(state.bestScore);
}

function resetSession() {
  cancelAnimationFrame(state.frameId);
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.counts = { Perfect: 0, Good: 0, Miss: 0 };
  state.accuracyPoints = 0;
  state.active = false;
  state.startedAt = 0;
  state.endTriggered = false;
  state.duration = calculateDuration();

  for (const note of state.notes) {
    note.judged = false;
    note.result = "";
  }

  state.noteElements.forEach((element) => {
    element.classList.remove("hit", "missed");
    element.style.opacity = "0";
    element.style.top = "0%";
    element.style.transform = "translateY(-50%)";
  });

  dom.scoreValue.textContent = "0";
  dom.comboValue.textContent = "0";
  dom.accuracyValue.textContent = "100.00%";
  dom.judgementText.textContent = "Tap START";
  dom.progressFill.style.width = "0%";
  dom.gameStateLabel.textContent = state.chartReady ? "READY" : "LOADING";
  dom.resultPanel.classList.add("hidden");
  dom.retryButton.disabled = false;
}

async function startGame() {
  if (!state.chartReady || state.active) {
    return;
  }

  resetSession();
  dom.startButton.disabled = true;
  dom.gameStateLabel.textContent = state.useCustomAudio ? "PLAYING" : "DEMO";

  if (state.useCustomAudio) {
    try {
      audioElement.currentTime = 0;
      await audioElement.play();
      state.startedAt = performance.now() - (audioElement.currentTime * 1000);
    } catch (error) {
      console.warn("Audio playback failed, falling back to demo mode.", error);
      setDemoSource("Audio playback failed, so demo mode started instead.");
      await scheduleDemoAudio();
      state.startedAt = performance.now();
      dom.gameStateLabel.textContent = "DEMO";
    }
  } else {
    await scheduleDemoAudio();
    state.startedAt = performance.now();
  }

  state.active = true;
  state.duration = calculateDuration();
  state.frameId = requestAnimationFrame(gameLoop);
}

async function scheduleDemoAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    return;
  }

  demoAudioContext = demoAudioContext || new AudioContextClass();
  if (demoAudioContext.state === "suspended") {
    await demoAudioContext.resume();
  }

  const startAt = demoAudioContext.currentTime + 0.04;
  const laneFrequencies = [220.0, 293.66, 392.0];

  // Demo mode still feels playable without bundling an actual audio file.
  state.notes.forEach((note) => {
    const oscillator = demoAudioContext.createOscillator();
    const gainNode = demoAudioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = laneFrequencies[note.lane];
    gainNode.gain.setValueAtTime(0.0001, startAt + note.time);
    gainNode.gain.exponentialRampToValueAtTime(0.08, startAt + note.time + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + note.time + 0.16);
    oscillator.connect(gainNode).connect(demoAudioContext.destination);
    oscillator.start(startAt + note.time);
    oscillator.stop(startAt + note.time + 0.18);
  });
}

function gameLoop() {
  if (!state.active) {
    return;
  }

  const currentTime = getCurrentTime();

  state.notes.forEach((note, index) => {
    const element = state.noteElements[index];
    if (note.judged) {
      return;
    }

    const delta = note.time - currentTime;
    if (delta < -GOOD_WINDOW) {
      registerJudgement(note, element, "Miss");
      return;
    }

    if (delta > APPROACH_TIME) {
      element.style.opacity = "0";
      return;
    }

    // Notes travel toward the hit line over a fixed approach window.
    const progress = 1 - (delta / APPROACH_TIME);
    const stageProgress = Math.min(Math.max(progress, 0), 1);
    const topPercent = stageProgress * HIT_LINE_PERCENT;
    element.style.opacity = "1";
    element.style.top = `${topPercent}%`;
    element.style.transform = "translateY(-50%)";
  });

  const progressPercent = state.duration > 0 ? Math.min((currentTime / state.duration) * 100, 100) : 0;
  dom.progressFill.style.width = `${progressPercent}%`;

  if (currentTime >= state.duration && allNotesJudged()) {
    finalizeGame();
    return;
  }

  state.frameId = requestAnimationFrame(gameLoop);
}

function hitLane(lane) {
  if (!state.active) {
    return;
  }

  const currentTime = getCurrentTime();
  let bestNote = null;
  let bestElement = null;
  let bestDiff = Number.POSITIVE_INFINITY;

  state.notes.forEach((note, index) => {
    if (note.judged || note.lane !== lane) {
      return;
    }

    const diff = Math.abs(currentTime - note.time);
    if (diff <= GOOD_WINDOW && diff < bestDiff) {
      bestDiff = diff;
      bestNote = note;
      bestElement = state.noteElements[index];
    }
  });

  if (!bestNote || !bestElement) {
    return;
  }

  const result = bestDiff <= PERFECT_WINDOW ? "Perfect" : "Good";
  registerJudgement(bestNote, bestElement, result);
}

function registerJudgement(note, element, result) {
  if (note.judged) {
    return;
  }

  note.judged = true;
  note.result = result;
  element.classList.add(result === "Miss" ? "missed" : "hit");
  element.style.opacity = "0";

  state.counts[result] += 1;
  state.score += SCORE_VALUES[result];
  state.accuracyPoints += ACCURACY_VALUES[result];

  if (result === "Miss") {
    state.combo = 0;
  } else {
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
  }

  dom.scoreValue.textContent = String(state.score);
  dom.comboValue.textContent = String(state.combo);
  dom.accuracyValue.textContent = `${calculateAccuracy().toFixed(2)}%`;
  dom.judgementText.textContent = result;
}

function finalizeGame() {
  if (!state.active || state.endTriggered) {
    return;
  }

  state.endTriggered = true;
  state.active = false;
  cancelAnimationFrame(state.frameId);
  dom.startButton.disabled = false;
  dom.gameStateLabel.textContent = "RESULT";
  dom.progressFill.style.width = "100%";

  if (!audioElement.paused) {
    audioElement.pause();
  }

  const accuracy = calculateAccuracy();
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveBestScore(state.trackName, state.bestScore);
  }

  dom.bestScoreValue.textContent = String(state.bestScore);
  dom.resultScore.textContent = String(state.score);
  dom.resultMaxCombo.textContent = String(state.maxCombo);
  dom.resultPerfect.textContent = String(state.counts.Perfect);
  dom.resultGood.textContent = String(state.counts.Good);
  dom.resultMiss.textContent = String(state.counts.Miss);
  dom.resultAccuracy.textContent = `${accuracy.toFixed(2)}%`;
  dom.resultRank.textContent = calculateRank(accuracy, state.counts.Miss);
  dom.resultPanel.classList.remove("hidden");
}

function calculateAccuracy() {
  const judgedCount = state.counts.Perfect + state.counts.Good + state.counts.Miss;
  if (judgedCount === 0) {
    return 100;
  }

  return (state.accuracyPoints / judgedCount) * 100;
}

function calculateRank(accuracy, misses) {
  if (accuracy >= 98 && misses === 0) {
    return "SS";
  }
  if (accuracy >= 93) {
    return "S";
  }
  if (accuracy >= 85) {
    return "A";
  }
  if (accuracy >= 72) {
    return "B";
  }
  if (accuracy >= 60) {
    return "C";
  }
  return "D";
}

function allNotesJudged() {
  return state.notes.every((note) => note.judged);
}

function getCurrentTime() {
  if (state.useCustomAudio && !audioElement.paused) {
    return audioElement.currentTime;
  }

  if (!state.startedAt) {
    return 0;
  }

  return (performance.now() - state.startedAt) / 1000;
}

async function handleAudioSelection(event) {
  const [file] = event.target.files || [];
  if (!file) {
    await loadBundledAudio();
    updateTrackUI();
    return;
  }

  const loaded = await loadSelectedAudio(file);
  if (!loaded) {
    await loadBundledAudio();
    updateTrackUI();
  }
}

async function loadBundledAudio() {
  clearObjectAudioUrl();
  state.useCustomAudio = true;
  state.audioReady = false;
  state.trackName = DEFAULT_AUDIO_TRACK_NAME;
  audioElement.src = DEFAULT_AUDIO_FILE;
  audioElement.load();
  updateTrackUI();
  dom.audioStatus.textContent = `Loading default track: ${DEFAULT_AUDIO_FILENAME}`;

  const loaded = await waitForAudioLoad();
  if (!loaded) {
    setDemoSource(DEFAULT_STATUS);
    return false;
  }

  state.audioReady = true;
  state.duration = calculateDuration();
  dom.audioStatus.textContent = `Default track: ${DEFAULT_AUDIO_TRACK_NAME}`;
  return true;
}

async function loadSelectedAudio(file) {
  clearObjectAudioUrl();
  state.audioUrl = URL.createObjectURL(file);
  state.useCustomAudio = true;
  state.audioReady = false;
  state.trackName = file.name.replace(/\.[^.]+$/, "") || DEMO_TRACK_NAME;
  audioElement.src = state.audioUrl;
  audioElement.load();
  updateTrackUI();
  dom.audioStatus.textContent = `Loading: ${file.name}`;

  const loaded = await waitForAudioLoad();
  if (!loaded) {
    clearObjectAudioUrl();
    return false;
  }

  state.audioReady = true;
  state.duration = calculateDuration();
  dom.audioStatus.textContent = `Selected: ${file.name}`;
  return true;
}

function waitForAudioLoad() {
  return new Promise((resolve) => {
    const handleLoaded = () => {
      cleanup();
      resolve(true);
    };
    const handleError = () => {
      cleanup();
      resolve(false);
    };
    const cleanup = () => {
      audioElement.removeEventListener("loadedmetadata", handleLoaded);
      audioElement.removeEventListener("error", handleError);
    };

    audioElement.addEventListener("loadedmetadata", handleLoaded);
    audioElement.addEventListener("error", handleError);
  });
}

function setDemoSource(message) {
  clearObjectAudioUrl();
  state.useCustomAudio = false;
  state.audioReady = false;
  state.trackName = DEMO_TRACK_NAME;
  audioElement.removeAttribute("src");
  audioElement.load();
  updateTrackUI();
  dom.audioStatus.textContent = message;
}

function clearObjectAudioUrl() {
  if (state.audioUrl) {
    URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = "";
  }
}

function loadBestScore(trackName) {
  try {
    const saved = window.localStorage.getItem(`${STORAGE_PREFIX}${trackName}`);
    return saved ? Number(saved) || 0 : 0;
  } catch (error) {
    console.warn("Best score could not be loaded.", error);
    return 0;
  }
}

function saveBestScore(trackName, score) {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${trackName}`, String(score));
  } catch (error) {
    console.warn("Best score could not be saved.", error);
  }
}

function keyToLane(key) {
  const normalized = key.toLowerCase();
  if (normalized === "a") {
    return 0;
  }
  if (normalized === "s") {
    return 1;
  }
  if (normalized === "d") {
    return 2;
  }
  return null;
}

function pressLane(lane) {
  dom.lanes[lane].classList.add("active");
  dom.lanePads[lane].classList.add("active");
}

function releaseLane(lane) {
  dom.lanes[lane].classList.remove("active");
  dom.lanePads[lane].classList.remove("active");
}
