const STORAGE_PREFIX = "kanachi-rhythm-best:";
const PERFECT_WINDOW = 0.09;
const GOOD_WINDOW = 0.18;
const APPROACH_TIME = 1.6;
const DEMO_TRACK_NAME = "Demo Session";
const DEFAULT_AUDIO_FILE = "./audio/SUPER%20STAR.mp3";
const DEFAULT_AUDIO_FILENAME = "SUPER STAR.mp3";
const DEFAULT_AUDIO_TRACK_NAME = "SUPER STAR";
const DEFAULT_STATUS = "You can play the demo chart without audio.";
const DEFAULT_ANALYSIS_STATUS = "Load a track to analyze its waveform and beat grid.";
const HIT_LINE_PERCENT = 84;
const LANE_BY_BAND = {
  low: 1,
  mid: 0,
  high: 2
};
const DEFAULT_TRACK_PRESETS = {
  "notes-json": {
    label: "notes.json",
    mode: "base"
  },
  groove: {
    label: "Groove Lane",
    mode: "generated",
    density: 2,
    pattern: "snake"
  },
  pulse: {
    label: "Center Pulse",
    mode: "generated",
    density: 1,
    pattern: "center-heavy"
  },
  spark: {
    label: "Spark Rush",
    mode: "generated",
    density: 4,
    pattern: "stairs"
  }
};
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
  effectLayer: document.getElementById("effectLayer"),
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
  analysisStatus: document.getElementById("analysisStatus"),
  draftStatus: document.getElementById("draftStatus"),
  bpmValue: document.getElementById("bpmValue"),
  beatIntervalValue: document.getElementById("beatIntervalValue"),
  beatCountValue: document.getElementById("beatCountValue"),
  draftSeedCountValue: document.getElementById("draftSeedCountValue"),
  waveformCanvas: document.getElementById("waveformCanvas"),
  presetSelect: document.getElementById("presetSelect"),
  applyPresetButton: document.getElementById("applyPresetButton"),
  densitySelect: document.getElementById("densitySelect"),
  patternSelect: document.getElementById("patternSelect"),
  generateDraftButton: document.getElementById("generateDraftButton"),
  restoreChartButton: document.getElementById("restoreChartButton"),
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
  endTriggered: false,
  analysisRequestId: 0,
  analysis: createEmptyAnalysis(),
  baseChartNotes: [],
  baseChartLabel: "notes.json",
  activeChartLabel: "notes.json",
  draftGenerated: false,
  defaultPresetMode: false,
  activePresetKey: "notes-json"
};

const audioElement = new Audio();
audioElement.preload = "auto";

let demoAudioContext = null;
let analysisAudioContext = null;
let waveformRenderQueued = false;
let hitSoundContext = null;

document.addEventListener("DOMContentLoaded", async () => {
  bindEvents();
  await loadChart();
  await loadBundledAudio();
  updateTrackUI();
  resetSession();
  updatePresetAvailability();
  renderWaveform();
});

function bindEvents() {
  dom.startButton.addEventListener("click", startGame);
  dom.retryButton.addEventListener("click", () => {
    if (!state.active) {
      startGame();
    }
  });

  dom.audioFileInput.addEventListener("change", handleAudioSelection);
  dom.presetSelect.addEventListener("change", () => {
    if (state.defaultPresetMode) {
      applyPresetSelection();
    }
  });
  dom.applyPresetButton.addEventListener("click", applyPresetSelection);
  dom.generateDraftButton.addEventListener("click", handleDraftGeneration);
  dom.restoreChartButton.addEventListener("click", restoreBundledChart);
  window.addEventListener("resize", scheduleWaveformRender);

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

function createEmptyAnalysis(message = DEFAULT_ANALYSIS_STATUS) {
  return {
    ready: false,
    message,
    trackName: "",
    duration: 0,
    bpm: null,
    beatInterval: null,
    beatMarkers: [],
    rhythmPeaks: [],
    sections: [],
    waveformBins: [],
    draftChart: {
      metadata: {},
      beatMarkers: [],
      notes: []
    }
  };
}

async function loadChart() {
  try {
    const response = await fetch("./data/notes.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to fetch notes.json: ${response.status}`);
    }

    const noteData = await response.json();
    state.baseChartNotes = sanitizeNotes(noteData);
    state.notes = clonePlayableNotes(state.baseChartNotes);
    state.chartReady = true;
    state.baseChartLabel = "notes.json";
    state.activeChartLabel = "notes.json";
    updateDraftStatus("The loaded notes.json chart is active.");
    dom.audioStatus.textContent = DEFAULT_STATUS;
  } catch (error) {
    console.warn("notes.json could not be loaded, using fallback notes.", error);
    state.baseChartNotes = sanitizeNotes(fallbackNotes);
    state.notes = clonePlayableNotes(state.baseChartNotes);
    state.chartReady = true;
    state.baseChartLabel = "fallback chart";
    state.activeChartLabel = "fallback chart";
    updateDraftStatus("The built-in fallback chart is active.");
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
      band: note.band || "",
      accent: Boolean(note.accent),
      judged: false,
      result: ""
    }));
}

function clonePlayableNotes(noteData) {
  return noteData.map((note) => ({
    time: note.time,
    lane: note.lane,
    band: note.band || "",
    accent: Boolean(note.accent),
    judged: false,
    result: ""
  }));
}

function buildNotes() {
  dom.noteLayer.innerHTML = "";
  state.noteElements = state.notes.map((note) => {
    const element = document.createElement("div");
    element.className = "note";
    if (note.band) {
      element.classList.add(`band-${note.band}`);
    }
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
  if (!audioElement.paused) {
    audioElement.pause();
  }
  audioElement.currentTime = 0;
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

  dom.effectLayer.innerHTML = "";

  dom.scoreValue.textContent = "0";
  dom.comboValue.textContent = "0";
  dom.accuracyValue.textContent = "100.00%";
  dom.judgementText.textContent = "Tap START";
  dom.progressFill.style.width = "0%";
  dom.gameStateLabel.textContent = state.chartReady ? "READY" : "LOADING";
  dom.resultPanel.classList.add("hidden");
  dom.startButton.disabled = false;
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
      state.useCustomAudio = false;
      dom.audioStatus.textContent = "Audio playback failed, so demo mode started instead.";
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
  spawnHitEffect(note.lane, result);
  if (result !== "Miss") {
    playHitSound(result, note.lane, note.band);
  }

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

function handleDraftGeneration() {
  if (!state.analysis.ready) {
    updateDraftStatus("Run audio analysis first, then generate a draft chart.");
    return;
  }

  const density = Number(dom.densitySelect.value) || 2;
  const pattern = dom.patternSelect.value || "snake";
  applyGeneratedDraft(density, pattern, `Draft ${pattern} ${density}x`);
}

function restoreBundledChart() {
  if (state.baseChartNotes.length === 0) {
    updateDraftStatus("There is no original chart to restore yet.");
    return;
  }

  state.activePresetKey = "notes-json";
  if (state.defaultPresetMode) {
    dom.presetSelect.value = "notes-json";
  }

  applyPlayableChart(
    clonePlayableNotes(state.baseChartNotes),
    state.baseChartLabel,
    state.baseChartLabel === "fallback chart"
      ? "Fallback chart restored."
      : "notes.json chart restored."
  );
  state.draftGenerated = false;
}

function applyPresetSelection() {
  if (!state.defaultPresetMode) {
    updateDraftStatus("Preset charts are only available for the bundled SUPER STAR track.");
    return;
  }

  const preset = DEFAULT_TRACK_PRESETS[dom.presetSelect.value];
  if (!preset) {
    updateDraftStatus("This preset is not available.");
    return;
  }

  state.activePresetKey = dom.presetSelect.value;
  if (preset.mode === "base") {
    restoreBundledChart();
    return;
  }

  if (!state.analysis.ready) {
    updateDraftStatus("SUPER STAR is still being analyzed. Please wait a moment, then try the preset again.");
    return;
  }

  dom.densitySelect.value = String(preset.density);
  dom.patternSelect.value = preset.pattern;
  applyGeneratedDraft(
    preset.density,
    preset.pattern,
    preset.label,
    `Preset ${preset.label} loaded. Press START to test it.`
  );
}

function applyGeneratedDraft(density, pattern, label, message = "") {
  const generatedNotes = generateDraftNotes(state.analysis, density, pattern);

  if (generatedNotes.length === 0) {
    updateDraftStatus("No draft notes could be generated from the current beat markers.");
    return;
  }

  state.analysis.draftChart.notes = generatedNotes.map((note, index) => ({
    id: index,
    time: note.time,
    lane: note.lane,
    band: note.band || "",
    source: "generated-draft"
  }));
  state.analysis.draftChart.metadata.density = density;
  state.analysis.draftChart.metadata.pattern = pattern;
  state.analysis.draftChart.metadata.noteCount = generatedNotes.length;
  updateAnalysisUI();

  applyPlayableChart(
    generatedNotes,
    label,
    message || `Draft chart loaded with ${generatedNotes.length} notes. Press START to test it.`
  );
  state.draftGenerated = true;
  window.kanachiDraftChart = cloneDraftChart(state.analysis.draftChart);
}

async function loadBundledAudio() {
  clearObjectAudioUrl();
  state.useCustomAudio = true;
  state.audioReady = false;
  state.trackName = DEFAULT_AUDIO_TRACK_NAME;
  state.defaultPresetMode = true;
  state.activePresetKey = "notes-json";
  dom.presetSelect.value = "notes-json";
  audioElement.src = DEFAULT_AUDIO_FILE;
  audioElement.load();
  updateTrackUI();
  updatePresetAvailability();
  dom.audioStatus.textContent = `Loading default track: ${DEFAULT_AUDIO_FILENAME}`;

  const requestId = ++state.analysisRequestId;
  const analysisPromise = analyzeAudioSource(
    () => fetchArrayBuffer(DEFAULT_AUDIO_FILE),
    DEFAULT_AUDIO_TRACK_NAME,
    requestId
  );
  const loaded = await waitForAudioLoad();
  const analysisReady = await analysisPromise;

  if (!loaded) {
    setDemoSource(DEFAULT_STATUS);
    return false;
  }

  state.audioReady = true;
  state.duration = calculateDuration();
  dom.audioStatus.textContent = `Default track: ${DEFAULT_AUDIO_TRACK_NAME}`;

  if (!analysisReady && requestId === state.analysisRequestId) {
    setAnalysisUnavailable(`Waveform analysis is unavailable for ${DEFAULT_AUDIO_TRACK_NAME}.`);
  }

  return true;
}

async function loadSelectedAudio(file) {
  clearObjectAudioUrl();
  state.audioUrl = URL.createObjectURL(file);
  state.useCustomAudio = true;
  state.audioReady = false;
  state.trackName = file.name.replace(/\.[^.]+$/, "") || DEMO_TRACK_NAME;
  state.defaultPresetMode = false;
  state.activePresetKey = "notes-json";
  audioElement.src = state.audioUrl;
  audioElement.load();
  updateTrackUI();
  updatePresetAvailability();
  dom.audioStatus.textContent = `Loading: ${file.name}`;

  const requestId = ++state.analysisRequestId;
  const analysisPromise = analyzeAudioSource(
    () => file.arrayBuffer(),
    state.trackName,
    requestId
  );
  const loaded = await waitForAudioLoad();
  const analysisReady = await analysisPromise;

  if (!loaded) {
    clearObjectAudioUrl();
    return false;
  }

  state.audioReady = true;
  state.duration = calculateDuration();
  dom.audioStatus.textContent = `Selected: ${file.name}`;

  if (!analysisReady && requestId === state.analysisRequestId) {
    setAnalysisUnavailable(`Waveform analysis is unavailable for ${file.name}.`);
  }

  return true;
}

async function analyzeAudioSource(sourceLoader, trackName, requestId) {
  if (requestId === state.analysisRequestId) {
    setAnalysisPending(`Analyzing ${trackName} with decodeAudioData...`);
  }

  try {
    const arrayBuffer = await sourceLoader();
    if (requestId !== state.analysisRequestId) {
      return false;
    }

    const audioBuffer = await decodeAudioBuffer(arrayBuffer);
    if (requestId !== state.analysisRequestId) {
      return false;
    }

    const analysis = buildAudioAnalysis(audioBuffer, trackName);
    if (requestId !== state.analysisRequestId) {
      return false;
    }

    state.analysis = analysis;
    updateAnalysisUI();
    scheduleWaveformRender();
    window.kanachiDraftChart = cloneDraftChart(analysis.draftChart);
    return true;
  } catch (error) {
    console.warn("Audio analysis failed.", error);
    if (requestId === state.analysisRequestId) {
      setAnalysisUnavailable(`Waveform analysis is unavailable for ${trackName}.`);
    }
    return false;
  }
}

async function decodeAudioBuffer(arrayBuffer) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    throw new Error("Web Audio API is unavailable in this browser.");
  }

  analysisAudioContext = analysisAudioContext || new AudioContextClass();
  return analysisAudioContext.decodeAudioData(arrayBuffer.slice(0));
}

async function fetchArrayBuffer(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Failed to fetch audio: ${response.status}`);
  }
  return response.arrayBuffer();
}

function buildAudioAnalysis(audioBuffer, trackName) {
  const monoSamples = mixToMono(audioBuffer);
  const waveformBins = extractWaveformBins(monoSamples, 640);
  const onset = buildOnsetEnvelope(monoSamples, audioBuffer.sampleRate);
  const bandEnvelopes = buildBandEnvelopes(monoSamples, audioBuffer.sampleRate);
  const bpmResult = estimateBpm(onset, audioBuffer.duration);
  const rhythmPeaks = buildRhythmPeaks(onset, bandEnvelopes);
  const sections = buildEnergySections(onset, audioBuffer.duration);
  const beatMarkers = buildBeatMarkers(audioBuffer.duration, bpmResult.firstBeat, bpmResult.beatInterval);
  const draftChart = buildDraftChart(trackName, audioBuffer.duration, bpmResult, beatMarkers, rhythmPeaks, sections);

  return {
    ready: true,
    message: `Waveform and beat draft ready for ${trackName}.`,
    trackName,
    duration: audioBuffer.duration,
    bpm: bpmResult.bpm,
    beatInterval: bpmResult.beatInterval,
    beatMarkers,
    rhythmPeaks,
    sections,
    waveformBins,
    draftChart
  };
}

function mixToMono(audioBuffer) {
  const { length, numberOfChannels } = audioBuffer;
  const mono = new Float32Array(length);

  for (let channelIndex = 0; channelIndex < numberOfChannels; channelIndex += 1) {
    const channelData = audioBuffer.getChannelData(channelIndex);
    for (let sampleIndex = 0; sampleIndex < length; sampleIndex += 1) {
      mono[sampleIndex] += channelData[sampleIndex] / numberOfChannels;
    }
  }

  return mono;
}

function extractWaveformBins(samples, targetBins) {
  const binCount = Math.max(64, Math.min(targetBins, samples.length));
  const samplesPerBin = Math.max(1, Math.floor(samples.length / binCount));
  const bins = [];

  for (let binIndex = 0; binIndex < binCount; binIndex += 1) {
    const start = binIndex * samplesPerBin;
    const end = Math.min(samples.length, start + samplesPerBin);
    let peak = 0;

    for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) {
      peak = Math.max(peak, Math.abs(samples[sampleIndex]));
    }

    bins.push(peak);
  }

  return bins;
}

function buildOnsetEnvelope(samples, sampleRate) {
  const windowSize = 1024;
  const hopSize = 512;
  const envelope = [];
  let previousEnergy = 0;

  for (let start = 0; start + windowSize < samples.length; start += hopSize) {
    let energy = 0;
    for (let sampleIndex = start; sampleIndex < start + windowSize; sampleIndex += 1) {
      const value = samples[sampleIndex];
      energy += value * value;
    }

    energy /= windowSize;
    envelope.push(Math.max(0, energy - previousEnergy));
    previousEnergy = energy;
  }

  return {
    values: smoothEnvelope(envelope, 4),
    hopSize,
    sampleRate
  };
}

function buildBandEnvelopes(samples, sampleRate) {
  const lowPass = new Float32Array(samples.length);
  const highPass = new Float32Array(samples.length);
  const lowAlpha = getFilterAlpha(180, sampleRate);
  const highAlpha = getFilterAlpha(1400, sampleRate);
  let previousLow = 0;
  let previousHighBase = 0;

  for (let index = 0; index < samples.length; index += 1) {
    previousLow += lowAlpha * (samples[index] - previousLow);
    previousHighBase += highAlpha * (samples[index] - previousHighBase);
    lowPass[index] = previousLow;
    highPass[index] = samples[index] - previousHighBase;
  }

  const midBand = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    midBand[index] = samples[index] - lowPass[index] - highPass[index];
  }

  return {
    low: buildOnsetEnvelope(lowPass, sampleRate),
    mid: buildOnsetEnvelope(midBand, sampleRate),
    high: buildOnsetEnvelope(highPass, sampleRate)
  };
}

function getFilterAlpha(cutoff, sampleRate) {
  const dt = 1 / sampleRate;
  const rc = 1 / (2 * Math.PI * cutoff);
  return dt / (rc + dt);
}

function smoothEnvelope(values, radius) {
  return values.map((_, index) => {
    let total = 0;
    let count = 0;

    for (let offset = -radius; offset <= radius; offset += 1) {
      const cursor = index + offset;
      if (cursor < 0 || cursor >= values.length) {
        continue;
      }
      total += values[cursor];
      count += 1;
    }

    return count === 0 ? 0 : total / count;
  });
}

function buildRhythmPeaks(onset, bandEnvelopes) {
  const basePeaks = findEnvelopePeaks(onset, 0.72, 0.07);
  const lowPeaks = findEnvelopePeaks(bandEnvelopes.low, 0.84, 0.08);
  const midPeaks = findEnvelopePeaks(bandEnvelopes.mid, 0.9, 0.06);
  const highPeaks = findEnvelopePeaks(bandEnvelopes.high, 1.0, 0.05);
  const allPeaks = [];

  for (const peak of basePeaks) {
    const lowStrength = getPeakStrengthAtTime(lowPeaks, peak.time, 0.08);
    const midStrength = getPeakStrengthAtTime(midPeaks, peak.time, 0.07);
    const highStrength = getPeakStrengthAtTime(highPeaks, peak.time, 0.06);
    const dominantBand = chooseDominantBand(lowStrength, midStrength, highStrength);
    const secondaryBand = chooseSecondaryBand(lowStrength, midStrength, highStrength, dominantBand);

    allPeaks.push({
      time: peak.time,
      strength: peak.strength,
      lowStrength,
      midStrength,
      highStrength,
      dominantBand,
      secondaryBand
    });
  }

  return allPeaks;
}

function getPeakStrengthAtTime(peaks, time, tolerance) {
  let best = 0;
  for (const peak of peaks) {
    const difference = Math.abs(peak.time - time);
    if (difference <= tolerance) {
      best = Math.max(best, peak.strength * (1 - (difference / tolerance)));
    }
  }
  return best;
}

function chooseDominantBand(lowStrength, midStrength, highStrength) {
  if (lowStrength >= midStrength && lowStrength >= highStrength) {
    return "low";
  }
  if (highStrength >= lowStrength && highStrength >= midStrength) {
    return "high";
  }
  return "mid";
}

function chooseSecondaryBand(lowStrength, midStrength, highStrength, dominantBand) {
  const rankedBands = [
    { band: "low", strength: lowStrength },
    { band: "mid", strength: midStrength },
    { band: "high", strength: highStrength }
  ]
    .filter((entry) => entry.band !== dominantBand)
    .sort((left, right) => right.strength - left.strength);

  return rankedBands[0] ? rankedBands[0].band : dominantBand;
}

function buildEnergySections(onset, duration) {
  const sectionDuration = 4;
  const sections = [];
  const totalSections = Math.max(1, Math.ceil(duration / sectionDuration));
  const valuesPerSection = Math.max(1, Math.floor(onset.values.length / totalSections));
  const sectionScores = [];

  for (let sectionIndex = 0; sectionIndex < totalSections; sectionIndex += 1) {
    const startIndex = sectionIndex * valuesPerSection;
    const endIndex = Math.min(onset.values.length, startIndex + valuesPerSection);
    let sum = 0;

    for (let valueIndex = startIndex; valueIndex < endIndex; valueIndex += 1) {
      sum += onset.values[valueIndex] || 0;
    }

    const average = endIndex > startIndex ? sum / (endIndex - startIndex) : 0;
    sectionScores.push(average);
  }

  const maxScore = Math.max(...sectionScores, 0.00001);

  for (let sectionIndex = 0; sectionIndex < totalSections; sectionIndex += 1) {
    const normalized = sectionScores[sectionIndex] / maxScore;
    sections.push({
      index: sectionIndex,
      start: Number((sectionIndex * sectionDuration).toFixed(3)),
      end: Number(Math.min(duration, (sectionIndex + 1) * sectionDuration).toFixed(3)),
      energy: normalized,
      label: normalized > 0.72 ? "peak" : normalized > 0.46 ? "drive" : "calm"
    });
  }

  return sections;
}

function estimateBpm(onset, duration) {
  const peaks = findEnvelopePeaks(onset);
  if (peaks.length < 2) {
    return {
      bpm: 120,
      beatInterval: 0.5,
      firstBeat: 0
    };
  }

  const histogram = new Map();

  for (let index = 0; index < peaks.length; index += 1) {
    for (let offset = 1; offset <= 8 && index + offset < peaks.length; offset += 1) {
      const interval = peaks[index + offset].time - peaks[index].time;
      if (interval < 0.25 || interval > 2) {
        continue;
      }

      let bpm = 60 / interval;
      while (bpm < 80) {
        bpm *= 2;
      }
      while (bpm > 180) {
        bpm /= 2;
      }

      const rounded = Math.round(bpm);
      const weight = peaks[index].strength + peaks[index + offset].strength;
      histogram.set(rounded, (histogram.get(rounded) || 0) + weight);
    }
  }

  let bestBpm = 120;
  let bestScore = -Infinity;

  for (const [bpm, score] of histogram.entries()) {
    if (score > bestScore) {
      bestBpm = bpm;
      bestScore = score;
    }
  }

  const beatInterval = 60 / bestBpm;
  const firstBeat = chooseBeatAnchor(peaks, beatInterval, duration);

  return {
    bpm: bestBpm,
    beatInterval,
    firstBeat
  };
}

function findEnvelopePeaks(onset, thresholdScale = 0.8, minimumPeakDistance = 0.08) {
  const { values, hopSize, sampleRate } = onset;
  if (values.length === 0) {
    return [];
  }

  const average = values.reduce((total, value) => total + value, 0) / values.length;
  const variance = values.reduce((total, value) => total + ((value - average) ** 2), 0) / values.length;
  const threshold = average + (Math.sqrt(variance) * thresholdScale);
  const peaks = [];

  for (let index = 1; index < values.length - 1; index += 1) {
    const current = values[index];
    if (current < threshold || current < values[index - 1] || current < values[index + 1]) {
      continue;
    }

    const time = (index * hopSize) / sampleRate;
    const previousPeak = peaks[peaks.length - 1];
    if (previousPeak && (time - previousPeak.time) < minimumPeakDistance) {
      if (current > previousPeak.strength) {
        peaks[peaks.length - 1] = { time, strength: current };
      }
      continue;
    }

    peaks.push({ time, strength: current });
  }

  return peaks;
}

function chooseBeatAnchor(peaks, beatInterval, duration) {
  if (peaks.length === 0) {
    return 0;
  }

  const tolerance = Math.min(0.12, beatInterval * 0.2);
  const candidateCount = Math.min(12, peaks.length);
  let bestAnchor = peaks[0].time % beatInterval;
  let bestScore = -Infinity;

  for (let index = 0; index < candidateCount; index += 1) {
    const anchor = peaks[index].time % beatInterval;
    let score = 0;

    for (const peak of peaks) {
      const nearestBeatIndex = Math.round((peak.time - anchor) / beatInterval);
      const beatTime = anchor + (nearestBeatIndex * beatInterval);
      if (beatTime < -tolerance || beatTime > duration + tolerance) {
        continue;
      }

      const diff = Math.abs(peak.time - beatTime);
      if (diff <= tolerance) {
        score += peak.strength * (1 - (diff / tolerance));
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestAnchor = anchor;
    }
  }

  return Math.max(0, bestAnchor);
}

function buildBeatMarkers(duration, firstBeat, beatInterval) {
  const markers = [];
  if (!Number.isFinite(beatInterval) || beatInterval <= 0) {
    return markers;
  }

  let start = firstBeat;
  while (start - beatInterval >= 0) {
    start -= beatInterval;
  }

  for (let time = start; time <= duration; time += beatInterval) {
    if (time < 0) {
      continue;
    }
    markers.push(Number(time.toFixed(3)));
  }

  return markers;
}

function buildDraftChart(trackName, duration, bpmResult, beatMarkers, rhythmPeaks, sections) {
  return {
    metadata: {
      trackName,
      duration: Number(duration.toFixed(3)),
      bpm: Number(bpmResult.bpm.toFixed(2)),
      beatInterval: Number(bpmResult.beatInterval.toFixed(4)),
      generatedAt: new Date().toISOString(),
      source: "analysis-draft",
      editable: true,
      rhythmPeakCount: rhythmPeaks.length,
      sectionCount: sections.length
    },
    beatMarkers: beatMarkers.map((time, index) => ({
      id: index,
      time,
      lane: index % 3,
      enabled: false,
      kind: "beat-guide"
    })),
    rhythmPeaks: rhythmPeaks.map((peak, index) => ({
      id: index,
      time: Number(peak.time.toFixed(3)),
      strength: Number(peak.strength.toFixed(5)),
      band: peak.dominantBand,
      secondaryBand: peak.secondaryBand
    })),
    sections,
    notes: []
  };
}

function generateDraftNotes(analysis, density, pattern) {
  const subdivisions = Math.max(1, density);
  const beatInterval = analysis.beatInterval || 0.5;
  const subdivisionInterval = beatInterval / subdivisions;
  const startTime = analysis.beatMarkers[0] || 0;
  const totalSteps = Math.floor((analysis.duration - startTime) / subdivisionInterval);
  const notes = [];
  let previousLane = 1;

  for (let step = 0; step <= totalSteps; step += 1) {
    const time = Number((startTime + (step * subdivisionInterval)).toFixed(3));
    if (time < 0.15 || time > analysis.duration - 0.12) {
      continue;
    }

    const nearestPeak = findNearestRhythmPeak(analysis.rhythmPeaks, time, Math.min(0.11, subdivisionInterval * 0.9));
    const section = getSectionAtTime(analysis.sections, time);
    const shouldPlace = shouldPlaceDraftNote(step, subdivisions, nearestPeak, section);
    if (!shouldPlace) {
      continue;
    }

    const resolvedLane = chooseDraftLane(step, pattern, nearestPeak, previousLane, section);
    previousLane = resolvedLane;
    const primaryBand = nearestPeak ? nearestPeak.dominantBand : inferBandFromLane(resolvedLane);

    notes.push({
      time,
      lane: resolvedLane,
      band: primaryBand,
      accent: Boolean(section && section.label === "peak")
    });

    const companionBand = chooseCompanionBand(nearestPeak, section, resolvedLane);
    if (companionBand) {
      notes.push({
        time,
        lane: LANE_BY_BAND[companionBand],
        band: companionBand,
        accent: true
      });
    }
  }

  return collapseDenseNotes(notes);
}

function shouldPlaceDraftNote(step, subdivisions, nearestPeak, section) {
  const sectionEnergy = section ? section.energy : 0.5;
  const isStrongBeat = step % subdivisions === 0;
  const peakStrength = nearestPeak ? nearestPeak.strength : 0;
  const bandBonus = nearestPeak
    ? nearestPeak.lowStrength + (nearestPeak.midStrength * 0.75) + (nearestPeak.highStrength * 0.55)
    : 0;
  const score = peakStrength + bandBonus;
  const energyThreshold = sectionEnergy > 0.72 ? 0.0015 : sectionEnergy > 0.45 ? 0.0022 : 0.0031;

  if (isStrongBeat && (score >= energyThreshold * 0.55 || sectionEnergy > 0.5)) {
    return true;
  }

  if (subdivisions >= 4) {
    return score >= energyThreshold * 0.8;
  }

  if (subdivisions === 2) {
    return score >= energyThreshold || (sectionEnergy > 0.76 && step % 2 === 1);
  }

  return score >= energyThreshold * 0.9;
}

function chooseDraftLane(step, pattern, nearestPeak, previousLane, section) {
  const dominantBand = nearestPeak ? nearestPeak.dominantBand : "mid";
  const bandLane = mapBandToLane(dominantBand);

  if (pattern === "center-heavy") {
    const centerHeavy = [1, 0, 1, 2];
    return resolveLane(centerHeavy[step % centerHeavy.length], bandLane, dominantBand, previousLane, section);
  }

  if (pattern === "stairs") {
    const stairPattern = [0, 1, 2, 2, 1, 0];
    return resolveLane(stairPattern[step % stairPattern.length], bandLane, dominantBand, previousLane, section);
  }

  const snakePattern = [0, 1, 2, 1];
  return resolveLane(snakePattern[step % snakePattern.length], bandLane, dominantBand, previousLane, section);
}

function mapBandToLane(band) {
  return LANE_BY_BAND[band] ?? LANE_BY_BAND.mid;
}

function resolveLane(patternLane, bandLane, dominantBand, previousLane, section) {
  let lane = dominantBand === "low" ? 1 : bandLane;

  if (dominantBand === "mid" && section && section.label === "calm") {
    lane = patternLane === 2 ? 0 : patternLane;
  }

  if (dominantBand === "high" && section && section.label !== "peak" && patternLane === 0) {
    lane = 2;
  }

  if (dominantBand === "mid" && section && section.label === "peak" && patternLane === 2) {
    lane = 0;
  }

  if (lane === previousLane) {
    lane = rotateLaneForVariation(lane, dominantBand, section);
  }

  return lane;
}

function rotateLaneForVariation(lane, dominantBand, section) {
  if (dominantBand === "low") {
    return section && section.label === "peak" ? 0 : 2;
  }
  if (dominantBand === "high") {
    return lane === 2 ? 1 : 2;
  }
  return lane === 0 ? 1 : 0;
}

function chooseCompanionBand(nearestPeak, section, primaryLane) {
  if (!nearestPeak || !section || section.label === "calm") {
    return "";
  }

  const companionCandidates = [
    { band: "low", strength: nearestPeak.lowStrength },
    { band: "mid", strength: nearestPeak.midStrength },
    { band: "high", strength: nearestPeak.highStrength }
  ]
    .filter((entry) => entry.band !== nearestPeak.dominantBand)
    .sort((left, right) => right.strength - left.strength);

  const best = companionCandidates[0];
  if (!best) {
    return "";
  }

  const threshold = section.label === "peak" ? 0.0028 : 0.0042;
  const candidateLane = mapBandToLane(best.band);
  if (best.strength < threshold || candidateLane === primaryLane) {
    return "";
  }

  return best.band;
}

function inferBandFromLane(lane) {
  if (lane === 1) {
    return "low";
  }
  if (lane === 2) {
    return "high";
  }
  return "mid";
}

function findNearestRhythmPeak(peaks, time, tolerance) {
  let bestPeak = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const peak of peaks) {
    const distance = Math.abs(peak.time - time);
    if (distance <= tolerance && distance < bestDistance) {
      bestPeak = peak;
      bestDistance = distance;
    }
  }

  return bestPeak;
}

function getSectionAtTime(sections, time) {
  for (const section of sections) {
    if (time >= section.start && time < section.end) {
      return section;
    }
  }
  return sections[sections.length - 1] || null;
}

function collapseDenseNotes(notes) {
  const collapsed = [];
  const occupied = new Set();

  for (const note of notes) {
    const key = `${note.time.toFixed(3)}:${note.lane}`;
    if (occupied.has(key)) {
      continue;
    }
    collapsed.push(note);
    occupied.add(key);
  }

  return collapsed;
}

function applyPlayableChart(noteEntries, label, message) {
  state.notes = sanitizeNotes(noteEntries);
  state.activeChartLabel = label;
  buildNotes();
  resetSession();
  updateDraftStatus(message);
}

function cloneDraftChart(draftChart) {
  return JSON.parse(JSON.stringify(draftChart));
}

function setAnalysisPending(message) {
  state.analysis = createEmptyAnalysis(message);
  updateAnalysisUI();
  scheduleWaveformRender();
}

function setAnalysisUnavailable(message) {
  state.analysis = createEmptyAnalysis(message);
  updateAnalysisUI();
  scheduleWaveformRender();
}

function updateAnalysisUI() {
  const analysis = state.analysis;
  dom.analysisStatus.textContent = analysis.message;
  dom.bpmValue.textContent = analysis.ready && analysis.bpm ? analysis.bpm.toFixed(1) : "--";
  dom.beatIntervalValue.textContent = analysis.ready && analysis.beatInterval ? `${analysis.beatInterval.toFixed(3)}s` : "--";
  dom.beatCountValue.textContent = analysis.ready ? String(analysis.beatMarkers.length) : "--";
  dom.draftSeedCountValue.textContent = analysis.ready
    ? String(analysis.draftChart.notes.length || analysis.draftChart.beatMarkers.length)
    : "--";
}

function updateDraftStatus(message) {
  dom.draftStatus.textContent = message;
}

function updatePresetAvailability() {
  const enabled = state.defaultPresetMode;
  dom.presetSelect.disabled = !enabled;
  dom.applyPresetButton.disabled = !enabled;
}

function spawnHitEffect(lane, result) {
  const burst = document.createElement("div");
  burst.className = `hit-burst result-${result.toLowerCase()}`;
  burst.style.setProperty("--lane", String(lane));
  dom.effectLayer.appendChild(burst);
  burst.addEventListener("animationend", () => {
    burst.remove();
  }, { once: true });
}

async function playHitSound(result, lane, band) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    return;
  }

  hitSoundContext = hitSoundContext || new AudioContextClass();
  if (hitSoundContext.state === "suspended") {
    try {
      await hitSoundContext.resume();
    } catch (error) {
      return;
    }
  }

  const now = hitSoundContext.currentTime;
  const oscillator = hitSoundContext.createOscillator();
  const gainNode = hitSoundContext.createGain();
  const filterNode = hitSoundContext.createBiquadFilter();

  const baseFrequencyByBand = {
    low: [180, 220, 260],
    mid: [360, 410, 460],
    high: [620, 700, 780]
  };
  const selectedBand = band || inferBandFromLane(lane);
  const frequencies = baseFrequencyByBand[selectedBand] || baseFrequencyByBand.mid;

  oscillator.type = result === "Perfect" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(frequencies[lane], now);
  filterNode.type = selectedBand === "low" ? "lowpass" : selectedBand === "high" ? "highpass" : "bandpass";
  filterNode.frequency.setValueAtTime(selectedBand === "low" ? 620 : selectedBand === "high" ? 1500 : 980, now);

  const peakGain = result === "Perfect" ? 0.075 : 0.05;
  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(peakGain, now + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

  oscillator.connect(filterNode).connect(gainNode).connect(hitSoundContext.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.12);
}

function scheduleWaveformRender() {
  if (waveformRenderQueued) {
    return;
  }

  waveformRenderQueued = true;
  requestAnimationFrame(() => {
    waveformRenderQueued = false;
    renderWaveform();
  });
}

function renderWaveform() {
  const canvas = dom.waveformCanvas;
  const context = canvas.getContext("2d");
  const devicePixelRatio = window.devicePixelRatio || 1;
  const width = Math.max(320, Math.floor(canvas.clientWidth * devicePixelRatio));
  const height = Math.max(180, Math.floor(canvas.clientHeight * devicePixelRatio));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  context.clearRect(0, 0, width, height);

  const background = context.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, "rgba(7, 16, 34, 0.98)");
  background.addColorStop(1, "rgba(3, 8, 20, 1)");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "rgba(255, 255, 255, 0.06)";
  context.lineWidth = 1 * devicePixelRatio;
  context.beginPath();
  context.moveTo(0, height / 2);
  context.lineTo(width, height / 2);
  context.stroke();

  if (!state.analysis.ready || state.analysis.waveformBins.length === 0) {
    context.fillStyle = "rgba(159, 184, 211, 0.92)";
    context.font = `${14 * devicePixelRatio}px Trebuchet MS`;
    context.textAlign = "center";
    context.fillText("Waveform preview appears here after decodeAudioData analysis.", width / 2, height / 2);
    return;
  }

  const { waveformBins, beatMarkers, duration } = state.analysis;
  const centerY = height / 2;
  const amplitudeHeight = height * 0.38;
  const stepX = width / waveformBins.length;

  context.strokeStyle = "rgba(255, 79, 216, 0.3)";
  context.lineWidth = 1 * devicePixelRatio;
  beatMarkers.forEach((time, index) => {
    const x = (time / duration) * width;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.strokeStyle = index === 0 ? "rgba(255, 79, 216, 0.75)" : "rgba(255, 79, 216, 0.24)";
    context.stroke();
  });

  context.fillStyle = "rgba(115, 241, 255, 0.92)";
  waveformBins.forEach((value, index) => {
    const x = index * stepX;
    const barHeight = Math.max(2 * devicePixelRatio, value * amplitudeHeight);
    context.fillRect(x, centerY - barHeight, Math.max(1, stepX - 1), barHeight * 2);
  });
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
  state.defaultPresetMode = false;
  state.activePresetKey = "notes-json";
  dom.presetSelect.value = "notes-json";
  audioElement.removeAttribute("src");
  audioElement.load();
  updateTrackUI();
  updatePresetAvailability();
  dom.audioStatus.textContent = message;
  setAnalysisUnavailable(DEFAULT_ANALYSIS_STATUS);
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
