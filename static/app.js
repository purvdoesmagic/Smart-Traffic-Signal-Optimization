const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const trendCanvas = document.getElementById("trend-chart");
const graphCanvas = document.getElementById("graph-canvas");
const graphCtx = graphCanvas ? graphCanvas.getContext("2d") : null;
const graphTooltip = document.getElementById("graph-tooltip");

// System state variables
let state = {};
let layoutMode = "single"; // "single" or "corridor"
let visualizedAlgo = "optimized"; // "optimized" or "naive"
let simSpeedFactor = 1.0;
let chartTick = 0;
let sceneWidth = 0;
let sceneHeight = 0;
let sceneDpr = 1;
let graphDpr = 1;
let hoveredNode = null;
let lastFrameTs = 0;
let drewIdleScene = false;
let trendChart = null;
let visualCars = [];

const roads = ["North", "South", "East", "West"];
const history = { queue: [], throughput: [] };
const MAX_HISTORY = 30;

const BACKEND_CAR_SPEED = 1.7;
const BACKEND_TICK_SECONDS = 0.033;
const CLIENT_TICK_MS = BACKEND_TICK_SECONDS * 1000;
const CLIENT_SPEED_PER_SEC = BACKEND_CAR_SPEED / BACKEND_TICK_SECONDS;
const EXIT_PROGRESS = 170;
const PASS_PROGRESS = 85;

const CLIENT_MIN_DENSITY = 1;
const CLIENT_MAX_DENSITY = 9;

const CLIENT_COLORS = ["#00f5ff", "#00ff88", "#ffbd2e", "#ff3b69", "#d633ff"];
const CLIENT_CONFLICTS = [["North", "East"], ["North", "West"], ["South", "East"], ["South", "West"]];

const CLIENT_SPAWN_CONFIG = {
    normal: { interval: 17, minBurst: 1, maxBurst: 2, prefill: 2, queueCap: 4 },
    balanced: { interval: 14, minBurst: 1, maxBurst: 2, prefill: 3, queueCap: 5 },
    random: { interval: 12, minBurst: 1, maxBurst: 3, prefill: 3, queueCap: 5 },
    heavy: { interval: 11, minBurst: 2, maxBurst: 3, prefill: 4, queueCap: 9 },
};

const CLIENT_SCENARIOS = {
    peak_hour: {
        label: "Peak Hour",
        mode: "heavy",
        density: { North: 9, South: 8, East: 7, West: 8 },
        description: "Office commute surge with heavy directional inflow.",
    },
    school_exit: {
        label: "School Exit",
        mode: "balanced",
        density: { North: 6, South: 7, East: 5, West: 5 },
        description: "Short burst around campus roads with moderate balance.",
    },
    event_dispersal: {
        label: "Event Dispersal",
        mode: "heavy",
        density: { North: 3, South: 3, East: 3, West: 3 },
        description: "Post-event outflow spikes on one randomly selected road.",
    },
};

// PWA Service Worker Registration
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("/sw.js").catch((err) => {
            console.log("PWA Service Worker registration failed:", err);
        });
    });
}

// ----------------------------------------------------
// Real-time Audio Synthesizer (Web Audio API)
// ----------------------------------------------------
const audio = {
    ctx: null,
    muted: localStorage.getItem("traffic_muted") === "true",
    init() {
        if (this.ctx) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.log("Web Audio API not supported");
        }
    },
    playClick() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(850, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1250, this.ctx.currentTime + 0.08);

        gain.gain.setValueAtTime(0.06, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.12);
    },
    playWhoosh() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;

        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(65, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(130, this.ctx.currentTime + 0.15);
        osc.frequency.exponentialRampToValueAtTime(65, this.ctx.currentTime + 0.35);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(180, this.ctx.currentTime);

        gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.1, this.ctx.currentTime + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.38);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + 0.4);
    },
    toggleMute() {
        this.muted = !this.muted;
        localStorage.setItem("traffic_muted", this.muted);
        this.updateUI();
        this.playClick();
    },
    updateUI() {
        const soundOn = document.querySelector(".sound-on");
        const soundOff = document.querySelector(".sound-off");
        if (soundOn && soundOff) {
            soundOn.style.display = this.muted ? "none" : "block";
            soundOff.style.display = this.muted ? "block" : "none";
        }
    }
};

// ----------------------------------------------------
// Dark / Light Theme Controller
// ----------------------------------------------------
const theme = {
    current: localStorage.getItem("traffic_theme") || "dark",
    init() {
        this.apply();
        document.getElementById("theme-toggle")?.addEventListener("click", () => this.toggle());
    },
    apply() {
        const darkIcon = document.querySelector(".dark-icon");
        const lightIcon = document.querySelector(".light-icon");
        if (this.current === "light") {
            document.body.classList.add("light-theme");
            if (darkIcon) darkIcon.style.display = "none";
            if (lightIcon) lightIcon.style.display = "block";
        } else {
            document.body.classList.remove("light-theme");
            if (darkIcon) darkIcon.style.display = "block";
            if (lightIcon) lightIcon.style.display = "none";
        }
    },
    toggle() {
        this.current = this.current === "light" ? "dark" : "light";
        localStorage.setItem("traffic_theme", this.current);
        this.apply();
        audio.playClick();
    }
};

// Helper utilities
function clamp(val, low, high) { return Math.max(low, Math.min(high, val)); }
function randomInt(low, high) { return Math.floor(Math.random() * (high - low + 1)) + low; }
function nowSec() { return Date.now() / 1000; }

function pickWeighted(candidates, weights) {
    const total = weights.reduce((sum, w) => sum + w, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < candidates.length; i += 1) {
        roll -= weights[i];
        if (roll <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
}

// ----------------------------------------------------
// Local Traffic Simulation Engine Instance Builder
// ----------------------------------------------------
function createClientSimulation(algoType) {
    const sim = {
        roads: ["North", "South", "East", "West"],
        conflicts: CLIENT_CONFLICTS.map((p) => [...p]),
        // Phases differ by algorithm
        phases: algoType === "optimized"
            ? { 0: ["North", "South"], 1: ["East", "West"], 2: [] } // Phase 2 = Pedestrian crossing
            : { 0: ["North"], 1: ["East"], 2: ["South"], 3: ["West"], 4: [] }, // Phase 4 = Pedestrian
        phaseKeys: algoType === "optimized" ? [0, 1, 2] : [0, 1, 2, 3, 4],
        cars: [],
        carsPassed: 0,
        mode: "normal",
        density: {},
        currentPhaseIndex: 0,
        lastSwitchSec: nowSec(),
        running: false,
        carIdCounter: 0,
        startTimeSec: null,
        pausedRemainingSec: null,
        priorityRoad: null,
        priorityMessage: "No priority active",
        activeScenario: null,
        scenarioFocusRoad: null,
        totalWaitTime: 0,
        waitSamples: 0,
        tickAccumulatorMs: 0,
    };

    function makeDensity(mode) {
        const d = {};
        sim.roads.forEach(r => {
            if (mode === "heavy") d[r] = randomInt(6, CLIENT_MAX_DENSITY);
            else if (mode === "random") d[r] = randomInt(CLIENT_MIN_DENSITY, CLIENT_MAX_DENSITY);
            else if (mode === "balanced") d[r] = 5;
            else d[r] = randomInt(2, 5);
        });
        return d;
    }

    function driftDensity() {
        if (sim.activeScenario === "event_dispersal" && sim.scenarioFocusRoad) {
            const updated = {};
            sim.roads.forEach((road) => {
                updated[road] = clamp(sim.density[road] + randomInt(-1, 1), 2, 4);
            });
            updated[sim.scenarioFocusRoad] = clamp(sim.density[sim.scenarioFocusRoad] + randomInt(0, 1), 7, CLIENT_MAX_DENSITY);
            return updated;
        }
        if (sim.mode === "balanced") return { ...sim.density };
        if (sim.mode === "random") return makeDensity("random");
        const [low, high] = sim.mode === "heavy" ? [6, CLIENT_MAX_DENSITY] : [CLIENT_MIN_DENSITY, 5];
        const updated = {};
        sim.roads.forEach((road) => {
            updated[road] = clamp(sim.density[road] + randomInt(-1, 1), low, high);
        });
        return updated;
    }

    function waitingCount(road) {
        return sim.cars.filter((car) => car.road === road && !car.passed && car.progress <= 0).length;
    }

    function queueCapForRoad(road) {
        const baseCap = CLIENT_SPAWN_CONFIG[sim.mode].queueCap;
        if (sim.activeScenario === "event_dispersal" && sim.scenarioFocusRoad) {
            if (road === sim.scenarioFocusRoad) return baseCap;
            return Math.max(3, baseCap - 4);
        }
        return baseCap;
    }

    function phaseDuration() {
        const phase = sim.phaseKeys[sim.currentPhaseIndex];
        const activeRoads = sim.phases[phase];
        if (activeRoads.length === 0) return 5; // Pedestrian crossing lasts fixed 5 seconds
        return 3 + Math.max(...activeRoads.map((road) => sim.density[road]));
    }

    function stepTick() {
        if (!sim.running) return;

        let phase = sim.phaseKeys[sim.currentPhaseIndex];
        let activeRoads = sim.phases[phase];
        const duration = phaseDuration();

        if (nowSec() - sim.lastSwitchSec > duration) {
            const clearingCars = sim.cars.some((car) => car.progress > 0 && car.progress < PASS_PROGRESS);
            if (clearingCars) {
                sim.priorityMessage = "Intersection clearance active";
            } else {
                sim.currentPhaseIndex = (sim.currentPhaseIndex + 1) % sim.phaseKeys.length;
                sim.lastSwitchSec = nowSec();
                sim.priorityRoad = null;
                sim.priorityMessage = "No priority active";
                sim.density = driftDensity();
                phase = sim.phaseKeys[sim.currentPhaseIndex];
                activeRoads = sim.phases[phase];
                if (visualizedAlgo === algoType) {
                    audio.playClick();
                }
            }
        }

        const now = nowSec();
        sim.cars.forEach((car) => {
            const pathClear = activeRoads.includes(car.road) || car.progress > 0;
            if (pathClear) {
                if (car.progress <= 0 && !car.wait_recorded) {
                    sim.totalWaitTime += now - car.waiting_since;
                    sim.waitSamples += 1;
                    car.wait_recorded = true;
                }
                car.progress += BACKEND_CAR_SPEED;
            }
            if (!car.passed && car.progress >= PASS_PROGRESS) {
                sim.carsPassed += 1;
                car.passed = true;
                if (visualizedAlgo === algoType && Math.random() < 0.35) {
                    audio.playWhoosh();
                }
            }
        });

        sim.cars = sim.cars.filter((car) => car.progress < EXIT_PROGRESS);
    }

    return {
        algoType,
        reset(mode = sim.mode) {
            sim.mode = mode;
            sim.cars = [];
            sim.carsPassed = 0;
            sim.density = makeDensity(sim.mode);
            sim.currentPhaseIndex = 0;
            sim.lastSwitchSec = nowSec();
            sim.running = false;
            sim.carIdCounter = 0;
            sim.startTimeSec = null;
            sim.pausedRemainingSec = null;
            sim.priorityRoad = null;
            sim.priorityMessage = "No priority active";
            sim.activeScenario = null;
            sim.scenarioFocusRoad = null;
            sim.totalWaitTime = 0;
            sim.waitSamples = 0;
            sim.tickAccumulatorMs = 0;
        },
        start() {
            if (sim.running) return;
            sim.running = true;
            const now = nowSec();
            if (sim.pausedRemainingSec != null) {
                sim.lastSwitchSec = now - Math.max(0, phaseDuration() - sim.pausedRemainingSec);
                sim.pausedRemainingSec = null;
            } else {
                sim.lastSwitchSec = now;
            }
            if (sim.startTimeSec == null) sim.startTimeSec = sim.lastSwitchSec;
        },
        stop() {
            if (sim.running) {
                sim.pausedRemainingSec = Math.max(0, phaseDuration() - (nowSec() - sim.lastSwitchSec));
            }
            sim.running = false;
        },
        setMode(mode) {
            sim.mode = mode;
            sim.density = makeDensity(mode);
            sim.priorityRoad = null;
            sim.priorityMessage = `${CLIENT_MODES[mode] || mode} mode active`;
            sim.activeScenario = null;
            sim.scenarioFocusRoad = null;
            sim.lastSwitchSec = nowSec();
            sim.pausedRemainingSec = null;
        },
        setDensity(road, value) {
            if (sim.roads.includes(road)) {
                sim.density[road] = clamp(value, CLIENT_MIN_DENSITY, CLIENT_MAX_DENSITY);
            }
        },
        prioritize(road) {
            if (!sim.roads.includes(road)) return;
            const index = sim.phaseKeys.findIndex((key) => sim.phases[key].includes(road));
            if (index >= 0) {
                sim.currentPhaseIndex = index;
                sim.lastSwitchSec = nowSec();
                sim.pausedRemainingSec = null;
                sim.priorityRoad = road;
                sim.priorityMessage = `${road} priority active`;
            }
        },
        applyScenario(scenarioKey) {
            const scenario = CLIENT_SCENARIOS[scenarioKey];
            if (!scenario) return;
            sim.mode = scenario.mode;
            sim.density = Object.fromEntries(
                sim.roads.map((road) => [road, clamp(scenario.density[road], CLIENT_MIN_DENSITY, CLIENT_MAX_DENSITY)])
            );
            sim.scenarioFocusRoad = null;
            if (scenarioKey === "event_dispersal") {
                sim.scenarioFocusRoad = sim.roads[randomInt(0, sim.roads.length - 1)];
                sim.density[sim.scenarioFocusRoad] = clamp(
                    sim.density[sim.scenarioFocusRoad] + 5,
                    CLIENT_MIN_DENSITY,
                    CLIENT_MAX_DENSITY
                );
            }
            sim.priorityRoad = null;
            sim.priorityMessage = `Scenario active: ${scenario.label}`;
            sim.activeScenario = scenarioKey;
            sim.lastSwitchSec = nowSec();
            sim.pausedRemainingSec = null;
        },
        chooseSpawnRoad() {
            const candidates = sim.roads.filter((road) => waitingCount(road) < queueCapForRoad(road));
            if (!candidates.length) return null;
            const weights = candidates.map((road) => {
                let w = Math.max(1, sim.density[road]);
                if (sim.activeScenario === "event_dispersal" && sim.scenarioFocusRoad === road) w *= 3.0;
                return w;
            });
            return pickWeighted(candidates, weights);
        },
        spawnCar(road) {
            if (!road) return;
            sim.cars.push({
                id: sim.carIdCounter++,
                road,
                progress: 0,
                passed: false,
                color: CLIENT_COLORS[randomInt(0, CLIENT_COLORS.length - 1)],
                waiting_since: nowSec(),
                wait_recorded: false,
            });
        },
        step(dtSeconds) {
            sim.tickAccumulatorMs += dtSeconds * 1000;
            while (sim.tickAccumulatorMs >= CLIENT_TICK_MS) {
                stepTick();
                sim.tickAccumulatorMs -= CLIENT_TICK_MS;
            }
        },
        isRunning() { return sim.running; },
        getMode() { return sim.mode; },
        lastSwitchSec() { return sim.lastSwitchSec; },
        state() {
            const phase = sim.phaseKeys[sim.currentPhaseIndex];
            const activeRoads = [...sim.phases[phase]];
            const inactiveRoads = sim.roads.filter((road) => !activeRoads.includes(road));
            const duration = phaseDuration();
            const remaining = sim.running
                ? Math.max(0, duration - (nowSec() - sim.lastSwitchSec))
                : sim.pausedRemainingSec != null ? sim.pausedRemainingSec : duration;

            let score = 20;
            let rating = "Poor";
            if (sim.carsPassed > 50) { score = 95; rating = "Excellent"; }
            else if (sim.carsPassed > 32) { score = 80; rating = "Very Good"; }
            else if (sim.carsPassed > 18) { score = 65; rating = "Good"; }
            else if (sim.carsPassed > 8) { score = 45; rating = "Moderate"; }

            const queueLength = sim.cars.filter((car) => !car.passed && car.progress <= 0).length;
            const queues = Object.fromEntries(sim.roads.map(r => [r, sim.cars.filter(c => c.road === r && !c.passed && c.progress <= 0).length]));
            const elapsed = sim.startTimeSec ? Math.max(0, nowSec() - sim.startTimeSec) : 0;
            const flow = elapsed > 0 ? (sim.carsPassed / elapsed) * 60 : 0;
            const avgWait = sim.waitSamples ? sim.totalWaitTime / sim.waitSamples : 0;

            return {
                cars: sim.cars.map(c => ({ id: c.id, road: c.road, progress: c.progress, passed: c.passed, color: c.color })),
                cars_passed: sim.carsPassed,
                queue_length: queueLength,
                queue_by_road: queues,
                current_phase: phase,
                active_roads: activeRoads,
                inactive_roads: inactiveRoads,
                remaining_time: Math.floor(remaining),
                phase_duration: duration,
                density: { ...sim.density },
                conflicts: sim.conflicts.map(e => [...e]),
                phase_groups: Object.fromEntries(sim.phaseKeys.map(k => [String(k), [...sim.phases[k]]])),
                phase_explanation: activeRoads.length === 0
                    ? "Pedestrian Crossing: all roads are RED, allowing safe foot traffic across crosswalks."
                    : `${activeRoads.join(" + ")} are green because they share one phase. ${inactiveRoads.join(" + ")} are red to prevent collisions.`,
                priority_road: sim.priorityRoad,
                priority_message: sim.priorityMessage,
                mode: sim.mode,
                mode_label: CLIENT_MODES[sim.mode] || sim.mode,
                mode_intensity: CLIENT_MODE_INTENSITY[sim.mode] || "Medium",
                active_scenario: sim.activeScenario,
                scenario_description: sim.activeScenario
                    ? `${CLIENT_SCENARIOS[sim.activeScenario]?.description || ""}${sim.scenarioFocusRoad ? ` Current focus: ${sim.scenarioFocusRoad}.` : ""}`
                    : "Pick a preset to simulate a real-world traffic pattern.",
                running: sim.running,
                efficiency: rating,
                efficiency_score: score,
                elapsed_time: Number(elapsed.toFixed(1)),
                throughput: Number(flow.toFixed(1)),
                average_wait: Number(avgWait.toFixed(1)),
            };
        }
    };
}

const CLIENT_MODES = {
    normal: "Normal Traffic",
    heavy: "Heavy Traffic",
    random: "Random Traffic",
    balanced: "Balanced Traffic",
};
const CLIENT_MODE_INTENSITY = {
    normal: "Medium",
    heavy: "High",
    random: "Variable",
    balanced: "Medium",
};

// Instantiate optimized and naive engines
const clientSimOptimized = createClientSimulation("optimized");
const clientSimNaive = createClientSimulation("naive");

clientSimOptimized.reset("normal");
clientSimNaive.reset("normal");

// Keep track of spawn ticks globally to ensure identical spawns
let globalSpawnTimer = 0;

// ----------------------------------------------------
// UI and Canvas Dimensions Setup
// ----------------------------------------------------
function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.max(320, Math.floor(rect.width));
    const nextHeight = Math.max(420, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    if (nextWidth !== sceneWidth || nextHeight !== sceneHeight || dpr !== sceneDpr) {
        sceneWidth = nextWidth;
        sceneHeight = nextHeight;
        sceneDpr = dpr;
        canvas.width = Math.floor(sceneWidth * sceneDpr);
        canvas.height = Math.floor(sceneHeight * sceneDpr);
        ctx.setTransform(sceneDpr, 0, 0, sceneDpr, 0, 0);
    }
}

function resizeGraphCanvas() {
    if (!graphCanvas || !graphCtx) return;
    const wrap = graphCanvas.parentElement;
    if (!wrap) return;
    const nextWidth = Math.max(220, Math.floor(wrap.clientWidth));
    const nextHeight = Math.max(120, Math.floor(wrap.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    if (graphCanvas.width !== Math.floor(nextWidth * dpr) || graphCanvas.height !== Math.floor(nextHeight * dpr) || dpr !== graphDpr) {
        graphDpr = dpr;
        graphCanvas.width = Math.floor(nextWidth * graphDpr);
        graphCanvas.height = Math.floor(nextHeight * graphDpr);
        graphCtx.setTransform(graphDpr, 0, 0, graphDpr, 0, 0);
    }
}

function getNodeLayout(width, height) {
    const cx = width / 2;
    const cy = height / 2;
    const dx = Math.min(100, Math.max(70, width * 0.28));
    const dy = Math.min(65, Math.max(50, height * 0.28));
    return {
        North: { x: cx, y: cy - dy, short: "N", full: "North Road" },
        South: { x: cx, y: cy + dy, short: "S", full: "South Road" },
        East: { x: cx + dx, y: cy, short: "E", full: "East Road" },
        West: { x: cx - dx, y: cy, short: "W", full: "West Road" },
    };
}

// ----------------------------------------------------
// Conflict Graph Rendering
// ----------------------------------------------------
function drawGraphModel() {
    if (!graphCanvas || !graphCtx) return;
    resizeGraphCanvas();
    const width = graphCanvas.width / graphDpr;
    const height = graphCanvas.height / graphDpr;
    graphCtx.clearRect(0, 0, width, height);

    const nodes = getNodeLayout(width, height);
    const activeRoads = state.active_roads || [];
    const conflicts = state.conflicts || [];

    conflicts.forEach((edge) => {
        const a = nodes[edge[0]];
        const b = nodes[edge[1]];
        if (!a || !b) return;
        const isEitherActive = activeRoads.includes(edge[0]) || activeRoads.includes(edge[1]);

        graphCtx.lineWidth = isEitherActive ? 2.5 : 1.5;
        graphCtx.strokeStyle = isEitherActive ? "rgba(255, 59, 105, 0.45)" : "rgba(78, 97, 133, 0.25)";

        graphCtx.beginPath();
        graphCtx.moveTo(a.x, a.y);
        graphCtx.lineTo(b.x, b.y);
        graphCtx.stroke();

        if (isEitherActive && state.running) {
            const t = (nowSec() * 0.8) % 1.0;
            const pulseX = a.x + (b.x - a.x) * t;
            const pulseY = a.y + (b.y - a.y) * t;

            graphCtx.fillStyle = "#ff3b69";
            graphCtx.shadowColor = "#ff3b69";
            graphCtx.shadowBlur = 8;
            graphCtx.beginPath();
            graphCtx.arc(pulseX, pulseY, 3.5, 0, Math.PI * 2);
            graphCtx.fill();
            graphCtx.shadowColor = "transparent";
            graphCtx.shadowBlur = 0;
        }
    });

    Object.entries(nodes).forEach(([road, node]) => {
        const active = activeRoads.includes(road);
        const hovered = hoveredNode === road;
        const radius = hovered ? 21 : 18;

        graphCtx.shadowColor = active ? "#00ff88" : "#ff3b69";
        graphCtx.shadowBlur = hovered ? 15 : 6;

        const grad = graphCtx.createRadialGradient(node.x, node.y, 2, node.x, node.y, radius);
        if (active) {
            grad.addColorStop(0, "#00ff88");
            grad.addColorStop(1, "#00a650");
        } else {
            grad.addColorStop(0, "#ff3b69");
            grad.addColorStop(1, "#c81e46");
        }

        graphCtx.fillStyle = grad;
        graphCtx.beginPath();
        graphCtx.arc(node.x, node.y, radius, 0, Math.PI * 2);
        graphCtx.fill();

        graphCtx.shadowBlur = 0;
        graphCtx.strokeStyle = hovered ? "#ffffff" : "rgba(255, 255, 255, 0.4)";
        graphCtx.lineWidth = hovered ? 3 : 2;
        graphCtx.stroke();

        graphCtx.fillStyle = "#ffffff";
        graphCtx.font = "bold 14px 'Orbitron', monospace";
        graphCtx.textAlign = "center";
        graphCtx.textBaseline = "middle";
        graphCtx.fillText(node.short, node.x, node.y + 0.5);
    });
}

// ----------------------------------------------------
// Chart.js Setup
// ----------------------------------------------------
function initTrendChart() {
    const ctxTrend = trendCanvas.getContext("2d");
    const queueGradient = ctxTrend.createLinearGradient(0, 0, 0, 150);
    queueGradient.addColorStop(0, "rgba(255, 189, 46, 0.25)");
    queueGradient.addColorStop(1, "rgba(255, 189, 46, 0.0)");

    const flowGradient = ctxTrend.createLinearGradient(0, 0, 0, 150);
    flowGradient.addColorStop(0, "rgba(0, 245, 255, 0.25)");
    flowGradient.addColorStop(1, "rgba(0, 245, 255, 0.0)");

    trendChart = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: Array.from({length: MAX_HISTORY}, () => ""),
            datasets: [
                {
                    label: 'Queue Length',
                    data: [],
                    borderColor: '#ffbd2e',
                    borderWidth: 2,
                    backgroundColor: queueGradient,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                },
                {
                    label: 'Throughput',
                    data: [],
                    borderColor: '#00f5ff',
                    borderWidth: 2,
                    backgroundColor: flowGradient,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: {
                legend: {
                    labels: { color: '#8a9fc4', font: { family: 'Plus Jakarta Sans', size: 10, weight: '600' } }
                }
            },
            scales: {
                x: { grid: { display: false }, ticks: { display: false } },
                y: { grid: { color: 'rgba(255, 255, 255, 0.03)' }, ticks: { color: '#8a9fc4', font: { family: 'Orbitron', size: 9 } } }
            }
        }
    });
}

function updateTrendChart() {
    if (!trendChart) return;
    trendChart.data.labels = Array.from({length: history.queue.length}, () => "");
    trendChart.data.datasets[0].data = [...history.queue];
    trendChart.data.datasets[1].data = [...history.throughput];
    trendChart.update('none');
}

// ----------------------------------------------------
// HTML5 Canvas Junction Graphics Renderers
// ----------------------------------------------------
function drawCrosswalk(x1, y1, x2, y2, isVertical) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 2.5;
    const w = 5;
    const g = 7;
    ctx.beginPath();
    if (isVertical) {
        for (let x = x1 + 3; x < x2 - 3; x += w + g) {
            ctx.moveTo(x, y1); ctx.lineTo(x, y2);
        }
    } else {
        for (let y = y1 + 3; y < y2 - 3; y += w + g) {
            ctx.moveTo(x1, y); ctx.lineTo(x2, y);
        }
    }
    ctx.stroke();
}

function drawArrow(x, y, rot, type) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (type === "straight" || type === "all") {
        ctx.moveTo(0, 10); ctx.lineTo(0, -10);
        ctx.moveTo(-4, -5); ctx.lineTo(0, -10); ctx.lineTo(4, -5);
    }
    if (type === "left") {
        ctx.moveTo(4, 4); ctx.lineTo(-4, 4); ctx.lineTo(-4, -4);
        ctx.moveTo(-7, -1); ctx.lineTo(-4, -4); ctx.lineTo(-1, -1);
    }
    if (type === "right") {
        ctx.moveTo(-4, 4); ctx.lineTo(4, 4); ctx.lineTo(4, -4);
        ctx.moveTo(1, -1); ctx.lineTo(4, -4); ctx.lineTo(7, -1);
    }
    ctx.stroke();
    ctx.restore();
}

function drawCar(x, y, color, vertical, isWaiting, road) {
    const w = vertical ? 16 : 28;
    const h = vertical ? 28 : 16;
    const left = x - w / 2;
    const top = y - h / 2;

    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 230, 0.04)";
    ctx.beginPath();
    if (road === "North") {
        ctx.moveTo(x - 5, y + 10); ctx.lineTo(x - 22, y + 50); ctx.lineTo(x + 22, y + 50); ctx.lineTo(x + 5, y + 10);
    } else if (road === "South") {
        ctx.moveTo(x - 5, y - 10); ctx.lineTo(x - 22, y - 50); ctx.lineTo(x + 22, y - 50); ctx.lineTo(x + 5, y - 10);
    } else if (road === "East") {
        ctx.moveTo(x - 10, y - 5); ctx.lineTo(x - 50, y - 22); ctx.lineTo(x - 50, y + 22); ctx.lineTo(x - 10, y + 5);
    } else if (road === "West") {
        ctx.moveTo(x + 10, y - 5); ctx.lineTo(x + 50, y - 22); ctx.lineTo(x + 50, y + 22); ctx.lineTo(x + 10, y + 5);
    }
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, 4);
    ctx.fill();

    ctx.fillStyle = "rgba(10, 15, 30, 0.85)";
    if (vertical) {
        ctx.fillRect(left + 2, (road === "North") ? top + 15 : top + 5, w - 4, 7);
    } else {
        ctx.fillRect((road === "East") ? left + 5 : left + 15, top + 2, 7, h - 4);
    }

    ctx.fillStyle = "#fffae0";
    if (vertical) {
        const ly = (road === "North") ? top + h - 2 : top + 1;
        ctx.fillRect(left + 2, ly, 3, 1.5);
        ctx.fillRect(left + w - 5, ly, 3, 1.5);
    } else {
        const lx = (road === "East") ? left + 1 : left + w - 2.5;
        ctx.fillRect(lx, top + 2, 1.5, 3);
        ctx.fillRect(lx, top + h - 5, 1.5, 3);
    }

    ctx.fillStyle = isWaiting ? "#ff3b69" : "#600d1a";
    if (isWaiting) {
        ctx.save();
        ctx.shadowColor = "#ff3b69";
        ctx.shadowBlur = 6;
    }
    if (vertical) {
        const by = (road === "North") ? top + 1 : top + h - 2.5;
        ctx.fillRect(left + 2, by, 3, 1.5);
        ctx.fillRect(left + w - 5, by, 3, 1.5);
    } else {
        const bx = (road === "East") ? left + w - 2.5 : left + 1;
        ctx.fillRect(bx, top + 2, 1.5, 3);
        ctx.fillRect(bx, top + h - 5, 1.5, 3);
    }
    if (isWaiting) ctx.restore();
}

function drawPhysicalSignal(x, y, road, active) {
    ctx.fillStyle = "#0c1020";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    const w = 12;
    const h = 26;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 3);
    ctx.fill();
    ctx.stroke();

    const ry = y - 6;
    const gy = y + 6;

    // Red lamp
    ctx.fillStyle = !active ? "#ff3b69" : "#550b1d";
    if (!active) { ctx.shadowColor = "#ff3b69"; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.arc(x, ry, 4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    // Green lamp
    ctx.fillStyle = active ? "#00ff88" : "#00552b";
    if (active) { ctx.shadowColor = "#00ff88"; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.arc(x, gy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "bold 9px 'Orbitron', monospace";
    ctx.textAlign = "center";
    ctx.fillText(road[0], x, y - h/2 - 6);
}

function drawPedestrians(crosswalk) {
    // crosswalk: {x1, y1, x2, y2, dir: "V" | "H"}
    const timeSec = nowSec();
    const walkT = (timeSec * 0.42) % 1;
    const reverseT = 1 - walkT;

    drawWalkSign(crosswalk.x1, crosswalk.y1, crosswalk.x2, crosswalk.y2);

    if (crosswalk.dir === "V") {
        const midY = (crosswalk.y1 + crosswalk.y2) / 2;
        const xA = crosswalk.x1 + (crosswalk.x2 - crosswalk.x1) * walkT;
        const xB = crosswalk.x1 + (crosswalk.x2 - crosswalk.x1) * reverseT;
        drawPedestrianFigure(xA, midY - 2, timeSec, 1);
        drawPedestrianFigure(xB, midY + 8, timeSec + 0.4, -1);
    } else {
        const midX = (crosswalk.x1 + crosswalk.x2) / 2;
        const yA = crosswalk.y1 + (crosswalk.y2 - crosswalk.y1) * walkT;
        const yB = crosswalk.y1 + (crosswalk.y2 - crosswalk.y1) * reverseT;
        drawPedestrianFigure(midX - 4, yA, timeSec, 1);
        drawPedestrianFigure(midX + 8, yB, timeSec + 0.4, -1);
    }
}

function drawWalkSign(x1, y1, x2, y2) {
    const sx = Math.min(x1, x2) - 18;
    const sy = Math.min(y1, y2) - 18;
    ctx.save();
    ctx.fillStyle = "rgba(6, 12, 22, 0.9)";
    ctx.strokeStyle = "#00ff88";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx, sy, 34, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#00ff88";
    ctx.font = "bold 7px 'Orbitron', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WALK", sx + 17, sy + 7);
    ctx.restore();
}

function drawPedestrianFigure(x, y, timeSec, direction) {
    const step = Math.sin(timeSec * 9) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffbd2e";
    ctx.fillStyle = "#ffbd2e";
    ctx.shadowColor = "#ffbd2e";
    ctx.shadowBlur = 7;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(0, -8, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 6);
    ctx.moveTo(0, 0);
    ctx.lineTo(direction * (5 + step), -2);
    ctx.moveTo(0, 1);
    ctx.lineTo(direction * (-5 + step), 3);
    ctx.moveTo(0, 6);
    ctx.lineTo(direction * (5 - step), 12);
    ctx.moveTo(0, 6);
    ctx.lineTo(direction * (-5 - step), 12);
    ctx.stroke();
    ctx.restore();
}

// ----------------------------------------------------
// Main Canvas Scene Renderer
// ----------------------------------------------------
function draw() {
    const w = sceneWidth || (canvas.width / sceneDpr);
    const h = sceneHeight || (canvas.height / sceneDpr);
    const cx = w / 2;
    const cy = h / 2;
    const isLightTheme = document.body.classList.contains("light-theme");
    const sceneOuter = isLightTheme ? "#dbe7f3" : "#03050c";
    const sceneInner = isLightTheme ? "#eef6fb" : "#081022";
    const asphalt = isLightTheme ? "#c7d2df" : "#121422";
    const curb = isLightTheme ? "#64748b" : "#384766";
    const lane = isLightTheme ? "#b45309" : "#ffbd2e";

    ctx.clearRect(0, 0, w, h);

    // Grass
    const grass = ctx.createRadialGradient(cx, cy, 60, cx, cy, Math.max(w, h));
    grass.addColorStop(0, sceneInner);
    grass.addColorStop(1, sceneOuter);
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, w, h);

    const activeRoads = state.active_roads || [];
    const isPedPhase = activeRoads.length === 0;

    if (layoutMode === "single") {
        // --- 1. Single Junction Mode ---
        // Asphalt
        ctx.fillStyle = asphalt;
        ctx.fillRect(cx - 50, 0, 100, h);
        ctx.fillRect(0, cy - 40, w, 80);

        // Curbs
        ctx.strokeStyle = curb;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, cy - 40); ctx.lineTo(cx - 50, cy - 40); ctx.lineTo(cx - 50, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w, cy - 40); ctx.lineTo(cx + 50, cy - 40); ctx.lineTo(cx + 50, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, cy + 40); ctx.lineTo(cx - 50, cy + 40); ctx.lineTo(cx - 50, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w, cy + 40); ctx.lineTo(cx + 50, cy + 40); ctx.lineTo(cx + 50, h); ctx.stroke();

        // Yellow dividers
        ctx.strokeStyle = lane;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, cy - 40); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy + 40); ctx.lineTo(cx, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(cx - 50, cy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 50, cy); ctx.lineTo(w, cy); ctx.stroke();

        // Crosswalks
        drawCrosswalk(cx - 50, cy - 54, cx + 50, cy - 46, true);
        drawCrosswalk(cx - 50, cy + 46, cx + 50, cy + 54, true);
        drawCrosswalk(cx - 64, cy - 40, cx - 56, cy + 40, false);
        drawCrosswalk(cx + 56, cy - 40, cx + 64, cy + 40, false);

        // Stop Lines
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillRect(cx - 50, cy - 58, 50, 3);
        ctx.fillRect(cx, cy + 55, 50, 3);
        ctx.fillRect(cx - 68, cy, 3, 40);
        ctx.fillRect(cx + 65, cy - 40, 3, 40);

        // Signals
        drawPhysicalSignal(cx - 62, cy - 62, "North", activeRoads.includes("North"));
        drawPhysicalSignal(cx + 62, cy + 62, "South", activeRoads.includes("South"));
        drawPhysicalSignal(cx - 76, cy + 54, "West", activeRoads.includes("West"));
        drawPhysicalSignal(cx + 76, cy - 54, "East", activeRoads.includes("East"));

        // Pedestrian walk simulation
        if (isPedPhase) {
            drawPedestrians({x1: cx - 50, y1: cy - 54, x2: cx + 50, y2: cy - 46, dir: "V"});
            drawPedestrians({x1: cx - 50, y1: cy + 46, x2: cx + 50, y2: cy + 54, dir: "V"});
            drawPedestrians({x1: cx - 64, y1: cy - 40, x2: cx - 56, y2: cy + 40, dir: "H"});
            drawPedestrians({x1: cx + 56, y1: cy - 40, x2: cx + 64, y2: cy + 40, dir: "H"});
        }

        // Render visual cars
        visualCars.forEach((car) => {
            const isWaiting = !car.passed && car.progress <= 0;
            const idx = car.id;
            const lane = ((idx % 3) - 1) * 15;

            let x, y;
            if (isWaiting) {
                const gap = 34;
                if (car.road === "North") {
                    x = cx - 25; y = cy - 70;
                    drawCar(x, y, car.color, true, true, car.road);
                } else if (car.road === "South") {
                    x = cx + 25; y = cy + 70;
                    drawCar(x, y, car.color, true, true, car.road);
                } else if (car.road === "East") {
                    x = cx + 80; y = cy - 20;
                    drawCar(x, y, car.color, false, true, car.road);
                } else {
                    x = cx - 80; y = cy + 20;
                    drawCar(x, y, car.color, false, true, car.road);
                }
            } else {
                const p = Math.max(0, Math.min(car.progress / EXIT_PROGRESS, 1));
                const margin = 20;
                if (car.road === "North") {
                    x = cx - 25 + lane; y = -margin + (h + margin * 2) * p;
                    drawCar(x, y, car.color, true, false, car.road);
                } else if (car.road === "South") {
                    x = cx + 25 - lane; y = h + margin - (h + margin * 2) * p;
                    drawCar(x, y, car.color, true, false, car.road);
                } else if (car.road === "East") {
                    x = w + margin - (w + margin * 2) * p; y = cy - 20 + lane;
                    drawCar(x, y, car.color, false, false, car.road);
                } else {
                    x = -margin + (w + margin * 2) * p; y = cy + 20 - lane;
                    drawCar(x, y, car.color, false, false, car.road);
                }
            }
        });

    } else {
        // --- 2. Coordinated Corridor Mode (2 adjacent intersections) ---
        const cxW = w * 0.3;
        const cxE = w * 0.7;

        // Asphalt E-W Highway
        ctx.fillStyle = asphalt;
        ctx.fillRect(0, cy - 35, w, 70);
        // Vertical streets
        ctx.fillRect(cxW - 35, 0, 70, h);
        ctx.fillRect(cxE - 35, 0, 70, h);

        // Curbs
        ctx.strokeStyle = curb;
        ctx.lineWidth = 2.5;
        // West
        ctx.beginPath(); ctx.moveTo(0, cy - 35); ctx.lineTo(cxW - 35, cy - 35); ctx.lineTo(cxW - 35, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, cy + 35); ctx.lineTo(cxW - 35, cy + 35); ctx.lineTo(cxW - 35, h); ctx.stroke();
        // Middle E-W Curb
        ctx.beginPath(); ctx.moveTo(cxW + 35, 0); ctx.lineTo(cxW + 35, cy - 35); ctx.lineTo(cxE - 35, cy - 35); ctx.lineTo(cxE - 35, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cxW + 35, h); ctx.lineTo(cxW + 35, cy + 35); ctx.lineTo(cxE - 35, cy + 35); ctx.lineTo(cxE - 35, h); ctx.stroke();
        // East
        ctx.beginPath(); ctx.moveTo(w, cy - 35); ctx.lineTo(cxE + 35, cy - 35); ctx.lineTo(cxE + 35, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w, cy + 35); ctx.lineTo(cxE + 35, cy + 35); ctx.lineTo(cxE + 35, h); ctx.stroke();

        // Crosswalks
        drawCrosswalk(cxW - 35, cy - 47, cxW + 35, cy - 41, true);
        drawCrosswalk(cxW - 35, cy + 41, cxW + 35, cy + 47, true);
        drawCrosswalk(cxE - 35, cy - 47, cxE + 35, cy - 41, true);
        drawCrosswalk(cxE - 35, cy + 41, cxE + 35, cy + 47, true);

        // Calculate Green Wave offsets
        const isWestEWGreen = activeRoads.includes("East");
        let isEastEWGreen = activeRoads.includes("East");

        if (visualizedAlgo === "optimized") {
            const activeSim = clientSimOptimized;
            const cycleTime = nowSec() - activeSim.lastSwitchSec();
            // Offset delay is 3.5 seconds
            isEastEWGreen = isWestEWGreen && (cycleTime >= 3.5);
            // Let it persist slightly into the N-S phase to let the wave finish clearing
            if (!isWestEWGreen && cycleTime < 3.5) {
                isEastEWGreen = true;
            }
        }

        // Draw Signals at West Junction
        drawPhysicalSignal(cxW - 47, cy - 47, "North", activeRoads.includes("North"));
        drawPhysicalSignal(cxW - 47, cy + 47, "West", isWestEWGreen);

        // Draw Signals at East Junction
        drawPhysicalSignal(cxE + 47, cy + 47, "South", activeRoads.includes("South"));
        drawPhysicalSignal(cxE + 47, cy - 47, "East", isEastEWGreen);

        if (isPedPhase) {
            drawPedestrians({x1: cxW - 35, y1: cy - 47, x2: cxW + 35, y2: cy - 41, dir: "V"});
            drawPedestrians({x1: cxE - 35, y1: cy + 41, x2: cxE + 35, y2: cy + 47, dir: "V"});
        }

        // Render corridor cars with stop checking at intersections
        visualCars.forEach((car) => {
            let x = 0; let y = 0;
            let rot = 0;
            const progressRatio = Math.max(0, Math.min(1.0, car.progress / EXIT_PROGRESS));

            if (car.road === "North") {
                // Southbound at West Junction
                const startY = -10;
                const stopY = cy - 50;
                const endY = h + 10;
                const isRed = !activeRoads.includes("North");

                if (isRed && progressRatio < 0.35) {
                    y = stopY;
                } else {
                    y = startY + (endY - startY) * progressRatio;
                }
                x = cxW - 12;
                rot = Math.PI;
                drawCar(x, y, car.color, true, (isRed && progressRatio < 0.35), car.road);
            }
            else if (car.road === "South") {
                // Northbound at East Junction
                const startY = h + 10;
                const stopY = cy + 50;
                const endY = -10;
                const isRed = !activeRoads.includes("South");

                if (isRed && progressRatio < 0.35) {
                    y = stopY;
                } else {
                    y = startY + (endY - startY) * progressRatio;
                }
                x = cxE + 12;
                rot = 0;
                drawCar(x, y, car.color, true, (isRed && progressRatio < 0.35), car.road);
            }
            else if (car.road === "West") {
                // Eastbound Highway - enters West, crosses West Junction (stop if red), then crosses East Junction (stop if red), exits East.
                const startX = -10;
                const stopWestX = cxW - 45;
                const stopEastX = cxE - 45;
                const endX = w + 10;

                // Determine stop status based on positions
                let curX = startX + (endX - startX) * progressRatio;
                let waiting = false;

                if (curX < stopWestX) {
                    if (!isWestEWGreen) {
                        curX = stopWestX;
                        waiting = true;
                    }
                } else if (curX >= stopWestX && curX < stopEastX) {
                    if (!isEastEWGreen) {
                        curX = stopEastX;
                        waiting = true;
                    }
                }
                x = curX;
                y = cy + 12;
                rot = Math.PI / 2;
                drawCar(x, y, car.color, false, waiting, car.road);
            }
            else if (car.road === "East") {
                // Westbound Highway - enters East, crosses East Junction (stop if red), then crosses West Junction (stop if red), exits West.
                const startX = w + 10;
                const stopEastX = cxE + 45;
                const stopWestX = cxW + 45;
                const endX = -10;

                let curX = startX + (endX - startX) * progressRatio;
                let waiting = false;

                if (curX > stopEastX) {
                    if (!isEastEWGreen) {
                        curX = stopEastX;
                        waiting = true;
                    }
                } else if (curX <= stopEastX && curX > stopWestX) {
                    if (!isWestEWGreen) {
                        curX = stopWestX;
                        waiting = true;
                    }
                }
                x = curX;
                y = cy - 12;
                rot = -Math.PI / 2;
                drawCar(x, y, car.color, false, waiting, car.road);
            }
        });
    }
}

// ----------------------------------------------------
// Simulation State Integration
// ----------------------------------------------------
function mergeCarsFromState() {
    const incomingCars = state.cars || [];
    const byId = new Map(visualCars.map((car) => [car.id, car]));
    const nextCars = [];

    incomingCars.forEach((serverCar) => {
        const current = byId.get(serverCar.id);
        if (!current) {
            nextCars.push({ ...serverCar });
            return;
        }
        nextCars.push({
            ...current,
            road: serverCar.road,
            color: serverCar.color,
            passed: serverCar.passed,
            progress: Math.max(current.progress, serverCar.progress),
        });
    });

    visualCars = nextCars;
}

function advanceVisualCars(dtSeconds) {
    const activeRoads = state.active_roads || [];
    visualCars = visualCars
        .map((car) => {
            const shouldMove = activeRoads.includes(car.road) || car.progress > 0;
            if (!shouldMove) return car;
            const nextProgress = Math.min(EXIT_PROGRESS + 1, car.progress + CLIENT_SPEED_PER_SEC * dtSeconds * simSpeedFactor);
            return { ...car, progress: nextProgress };
        })
        .filter((car) => car.progress < EXIT_PROGRESS);
}

// ----------------------------------------------------
// Main animation loops & Synchronizer
// ----------------------------------------------------
function animationLoop(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    // Parallel stepping & spawn synchronization
    if (clientSimOptimized.isRunning()) {
        clientSimOptimized.step(dt * simSpeedFactor);
        clientSimNaive.step(dt * simSpeedFactor);

        // Global synchronized spawning based on optimized density weights
        const mode = clientSimOptimized.getMode();
        const cfg = CLIENT_SPAWN_CONFIG[mode];
        globalSpawnTimer += 1;

        if (globalSpawnTimer % cfg.interval === 0) {
            const burst = randomInt(cfg.minBurst, cfg.maxBurst);
            for (let i = 0; i < burst; i += 1) {
                const road = clientSimOptimized.chooseSpawnRoad();
                if (road) {
                    clientSimOptimized.spawnCar(road);
                    clientSimNaive.spawnCar(road);
                }
            }
        }
    }

    // Set state to currently visualized algorithm
    state = (visualizedAlgo === "optimized")
        ? clientSimOptimized.state()
        : clientSimNaive.state();

    mergeCarsFromState();

    const hasCars = visualCars.length > 0;
    const activeAnimation = state.running || hasCars;

    if (activeAnimation) {
        drewIdleScene = false;
        advanceVisualCars(dt);
        draw();
    } else if (!drewIdleScene) {
        draw();
        drewIdleScene = true;
    }

    requestAnimationFrame(animationLoop);
}

// ----------------------------------------------------
// DOM UI Update Engine
// ----------------------------------------------------
function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

let modeControlsKey = "";
function renderModeButtons() {
    const container = document.getElementById("mode-controls");
    if (!container) return;
    const key = JSON.stringify({ mode: state.mode || "" });
    if (key === modeControlsKey) return;
    modeControlsKey = key;

    container.innerHTML = Object.entries(CLIENT_MODES)
        .map(([mode, label]) => {
            const active = mode === state.mode ? " active" : "";
            return `<button class="mode-btn${active}" data-mode="${mode}">${label}</button>`;
        })
        .join("");
}

function renderRoadCards() {
    const queues = state.queue_by_road || {};
    const density = state.density || {};
    const activeRoads = state.active_roads || [];
    const grid = document.getElementById("road-status");
    if (!grid) return;
    grid.innerHTML = roads.map((road) => {
        const isActive = activeRoads.includes(road);
        const statusText = isActive ? "GREEN" : "RED";
        const className = isActive ? "active" : "";
        return `
            <div class="road-card ${className}">
                <div class="road-card-header">
                    <span class="road-card-name">${road}</span>
                    <div class="road-card-dot"></div>
                </div>
                <div class="road-card-meta">
                    Queue: <strong>${queues[road] ?? 0}</strong> | Density: <strong>${density[road] ?? 0}</strong>
                </div>
            </div>`;
    }).join("");
}

let densityControlsKey = "";
function renderDensityControls() {
    const density = state.density || {};
    const key = JSON.stringify(density);
    if (key === densityControlsKey) return;
    densityControlsKey = key;
    const container = document.getElementById("density-controls");
    if (!container) return;
    container.innerHTML = roads.map((road) => `
        <div class="density-row">
            <span>${road}</span>
            <div class="density-slider-container">
                <input type="range" min="1" max="9" value="${density[road] ?? 1}" class="density-slider" data-density-road="${road}">
            </div>
            <span class="density-value" id="density-val-${road}">${density[road] ?? 1}</span>
        </div>
    `).join("");
}

let scenarioControlsKey = "";
function renderScenarioButtons() {
    const container = document.getElementById("scenario-controls");
    if (!container) return;
    const key = JSON.stringify({ active: state.active_scenario || "" });
    if (key === scenarioControlsKey) return;
    scenarioControlsKey = key;
    container.innerHTML = Object.entries(CLIENT_SCENARIOS)
        .map(([k, v]) => {
            const active = k === state.active_scenario ? " active" : "";
            return `<button class="mode-btn scenario-btn${active}" data-scenario="${k}">${v.label}</button>`;
        })
        .join("");
}

function renderModeIntensity() {
    const badge = document.getElementById("mode-intensity");
    if (!badge) return;
    const intensity = state.mode_intensity || "Medium";
    badge.textContent = intensity;
    badge.className = `mode-intensity-badge intensity-${intensity.toLowerCase()}`;
}

function renderPerformance() {
    // Left column: Optimized Metrics
    const opt = clientSimOptimized.state();
    setText("opt-eff", `${opt.efficiency_score}% (${opt.efficiency})`);
    setText("opt-avg-wait", `${opt.average_wait}s`);
    setText("opt-queue", opt.queue_length);
    setText("opt-pass", opt.cars_passed);
    setText("opt-throughput", opt.throughput);

    // Right column: Naive Metrics
    const naive = clientSimNaive.state();
    setText("naive-eff", `${naive.efficiency_score}% (${naive.efficiency})`);
    setText("naive-avg-wait", `${naive.average_wait}s`);
    setText("naive-queue", naive.queue_length);
    setText("naive-pass", naive.cars_passed);
    setText("naive-throughput", naive.throughput);

    // Color metrics side-by-side depending on wins
    const optEffEl = document.getElementById("opt-eff");
    const naiveEffEl = document.getElementById("naive-eff");
    if (optEffEl && naiveEffEl) {
        optEffEl.className = opt.efficiency_score >= naive.efficiency_score ? "neon-green" : "neon-red";
        naiveEffEl.className = naive.efficiency_score >= opt.efficiency_score ? "neon-green" : "neon-muted";
    }

    const optWaitEl = document.getElementById("opt-avg-wait");
    const naiveWaitEl = document.getElementById("naive-avg-wait");
    if (optWaitEl && naiveWaitEl) {
        optWaitEl.className = opt.average_wait <= naive.average_wait ? "neon-blue" : "neon-red";
        naiveWaitEl.className = naive.average_wait < opt.average_wait ? "neon-blue" : "neon-red";
    }
}

function renderPhaseTimeline() {
    const currentPhase = state.current_phase; // index (0, 1, 2 for optimized, 0-4 for naive)
    const remainingTime = state.remaining_time ?? 0;

    const node0 = document.getElementById("timeline-phase-0");
    const node1 = document.getElementById("timeline-phase-1");
    const nodePed = document.getElementById("timeline-phase-ped");
    const pedChevron = document.querySelector(".ped-transition");

    const badge0 = document.getElementById("timeline-badge-0");
    const badge1 = document.getElementById("timeline-badge-1");
    const badgePed = document.getElementById("timeline-badge-ped");
    const title0 = node0?.querySelector(".title");
    const title1 = node1?.querySelector(".title");

    if (!node0 || !node1) return;

    // Reset timelines
    node0.classList.remove("active");
    node1.classList.remove("active");
    if (nodePed) nodePed.classList.remove("active");
    badge0.textContent = "WAITING";
    badge1.textContent = "WAITING";
    if (badgePed) badgePed.textContent = "WAITING";

    // Pedestrian phase visibility (only show when active or about to transition)
    const isPedActive = (visualizedAlgo === "optimized" && currentPhase === 2) || (visualizedAlgo === "naive" && currentPhase === 4);

    if (nodePed && pedChevron) {
        if (isPedActive) {
            nodePed.style.display = "flex";
            pedChevron.style.display = "block";
            nodePed.classList.add("active");
            badgePed.textContent = `ACTIVE (${remainingTime}s)`;
        } else {
            nodePed.style.display = "none";
            pedChevron.style.display = "none";
        }
    }

    if (!isPedActive) {
        // Optimized mapping
        if (visualizedAlgo === "optimized") {
            if (title0) title0.textContent = "North + South";
            if (title1) title1.textContent = "East + West";
            if (currentPhase === 0) {
                node0.classList.add("active");
                badge0.textContent = `ACTIVE (${remainingTime}s)`;
            } else if (currentPhase === 1) {
                node1.classList.add("active");
                badge1.textContent = `ACTIVE (${remainingTime}s)`;
            }
        } else {
            // Naive mapping (0 or 2 is N/S, 1 or 3 is E/W)
            if (title0) title0.textContent = currentPhase === 2 ? "South" : "North";
            if (title1) title1.textContent = currentPhase === 3 ? "West" : "East";
            if (currentPhase === 0 || currentPhase === 2) {
                node0.classList.add("active");
                badge0.textContent = `ACTIVE (${remainingTime}s)`;
            } else if (currentPhase === 1 || currentPhase === 3) {
                node1.classList.add("active");
                badge1.textContent = `ACTIVE (${remainingTime}s)`;
            }
        }
    }
}

function renderGraphDetails() {
    const groups = state.phase_groups || {};
    const phaseText = Object.keys(groups).map((phase) => `Phase ${phase}: ${groups[phase].join(" + ")}`).join(" | ") || "-";
    const conflicts = (state.conflicts || []).map((edge) => edge.join(" - ")).join(", ") || "-";
    setText("phase-groups", `Phases: ${phaseText}`);
    setText("conflict-edges", `Conflicts: ${conflicts}`);
    setText("phase-explanation", `${state.phase_explanation || "-"}`);
}

async function update() {
    setText("sig", `${state.remaining_time ?? "-"}s`);
    setText("priority-status", state.priority_message || "No priority active");
    setText("mode-status", `Mode: ${state.mode_label || "Normal Traffic"}`);
    setText("scenario-status", state.scenario_description || "Pick a preset to simulate a real-world traffic pattern.");

    const countdownLabel = document.getElementById("countdown-label");
    if (countdownLabel) {
        countdownLabel.textContent = `${visualizedAlgo === "optimized" ? "Optimized" : "Naive"} Signal Countdown`;
    }

    const duration = state.phase_duration || 1;
    const remaining = state.remaining_time ?? 0;
    const percent = Math.max(0, Math.min(100, (remaining / duration) * 100));
    const fillEl = document.getElementById("phase-fill");
    if (fillEl) fillEl.style.width = `${percent}%`;

    const startBtn = document.getElementById("s");
    const stopBtn = document.getElementById("t");
    if (startBtn) startBtn.disabled = state.running;
    if (stopBtn) stopBtn.disabled = !state.running;

    document.querySelectorAll(".priority-btn").forEach((btn) => {
        btn.classList.toggle("active", state.priority_road === btn.dataset.priority);
    });

    renderModeButtons();
    renderRoadCards();
    renderDensityControls();
    renderScenarioButtons();
    renderGraphDetails();
    renderPerformance();
    renderModeIntensity();
    renderPhaseTimeline();

    const hasCars = visualCars.length > 0;
    const activeAnimation = state.running || hasCars;

    if (activeAnimation) {
        drawGraphModel();
        chartTick += 1;
        if (chartTick % 3 === 0) {
            history.queue.push(state.queue_length ?? 0);
            history.throughput.push(state.throughput ?? 0);
            if (history.queue.length > MAX_HISTORY) history.queue.shift();
            if (history.throughput.length > MAX_HISTORY) history.throughput.shift();
            updateTrendChart();
        }
    } else if (!drewIdleScene) {
        drawGraphModel();
        updateTrendChart();
    }
}

// Global controllers triggers
async function callApi(path) {
    audio.playClick();

    if (path === "/api/start") {
        clientSimOptimized.start();
        clientSimNaive.start();
    }
    else if (path === "/api/stop") {
        clientSimOptimized.stop();
        clientSimNaive.stop();
    }
    else if (path === "/api/reset") {
        clientSimOptimized.reset();
        clientSimNaive.reset();
        visualCars = [];
        globalSpawnTimer = 0;
        history.queue = [];
        history.throughput = [];
    }
    else if (path.startsWith("/api/mode/")) {
        const mode = path.replace("/api/mode/", "");
        clientSimOptimized.setMode(mode);
        clientSimNaive.setMode(mode);
    }
    else if (path.startsWith("/api/priority/")) {
        const r = path.replace("/api/priority/", "");
        clientSimOptimized.prioritize(r);
        clientSimNaive.prioritize(r);
    }
    else if (path.startsWith("/api/scenario/")) {
        const key = path.replace("/api/scenario/", "");
        clientSimOptimized.applyScenario(key);
        clientSimNaive.applyScenario(key);
    }
    else if (path.startsWith("/api/density/")) {
        const parts = path.split("/");
        const r = parts[3];
        const val = Number(parts[4]);
        clientSimOptimized.setDensity(r, val);
        clientSimNaive.setDensity(r, val);
    }

    state = (visualizedAlgo === "optimized") ? clientSimOptimized.state() : clientSimNaive.state();
    await update();
}

async function startSimulation() { await callApi("/api/start"); }
async function stopSimulation() { await callApi("/api/stop"); }
async function resetSimulation() { await callApi("/api/reset"); }

// ----------------------------------------------------
// UI Toggle Listeners (Layout, Algorithm, Mute, theme)
// ----------------------------------------------------
function initLayoutControls() {
    const layoutSingle = document.getElementById("layout-single");
    const layoutCorridor = document.getElementById("layout-corridor");

    if (layoutSingle && layoutCorridor) {
        layoutSingle.addEventListener("click", () => {
            layoutMode = "single";
            layoutSingle.classList.add("active");
            layoutCorridor.classList.remove("active");
            audio.playClick();
            draw();
        });
        layoutCorridor.addEventListener("click", () => {
            layoutMode = "corridor";
            layoutSingle.classList.remove("active");
            layoutCorridor.classList.add("active");
            audio.playClick();
            draw();
        });
    }

    const algoOpt = document.getElementById("algo-opt");
    const algoNaive = document.getElementById("algo-naive");

    if (algoOpt && algoNaive) {
        algoOpt.addEventListener("click", () => {
            visualizedAlgo = "optimized";
            algoOpt.classList.add("active");
            algoNaive.classList.remove("active");
            audio.playClick();
            update();
        });
        algoNaive.addEventListener("click", () => {
            visualizedAlgo = "naive";
            algoOpt.classList.remove("active");
            algoNaive.classList.add("active");
            audio.playClick();
            update();
        });
    }

    document.getElementById("sound-toggle")?.addEventListener("click", () => {
        audio.toggleMute();
    });
    audio.updateUI();

    document.getElementById("download-report-btn")?.addEventListener("click", downloadSimulationReport);
}

// ----------------------------------------------------
// Keyboard Shortcuts and ARIA Event Binding
// ----------------------------------------------------
document.addEventListener("keydown", (event) => {
    if (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA") return;

    const key = event.key.toLowerCase();
    if (key === " ") {
        event.preventDefault();
        if (state.running) stopSimulation();
        else startSimulation();
    } else if (key === "r") {
        resetSimulation();
    } else if (key === "1") {
        setSpeed(0.5);
    } else if (key === "2") {
        setSpeed(1.0);
    } else if (key === "3") {
        setSpeed(2.0);
    } else if (key === "4") {
        setSpeed(4.0);
    } else if (key === "d") {
        downloadSimulationReport();
    } else if (key === "t") {
        theme.toggle();
    } else if (key === "m") {
        audio.toggleMute();
    }
});

function setSpeed(v) {
    simSpeedFactor = v;
    document.querySelectorAll(".speed-btn").forEach((btn) => {
        btn.classList.toggle("active", parseFloat(btn.dataset.speed) === v);
    });
    audio.playClick();
}

// ----------------------------------------------------
// Simulation Markdown Report Builder & Exporter
// ----------------------------------------------------
function downloadSimulationReport() {
    audio.playClick();
    const opt = clientSimOptimized.state();
    const naive = clientSimNaive.state();
    const now = new Date();

    const md = `# Smart Traffic Optimization Report
Generated on: ${now.toLocaleString()}

## Simulation Configurations
* **Active Layout:** ${layoutMode.toUpperCase()} Junction
* **Traffic Density Presets:** ${opt.mode_label}
* **Simulation Elapsed Time:** ${opt.elapsed_time}s

## Performance Benchmarks (Optimized vs Naive Scheduler)

| Metric Indicator | Optimized (Graph Coloring) | Naive (Round Robin) | Performance Delta |
| :--- | :---: | :---: | :---: |
| **Average Wait Time** | ${opt.average_wait}s | ${naive.average_wait}s | ${calculateImprovement(naive.average_wait, opt.average_wait, "s")} (reduction) |
| **System Throughput** | ${opt.throughput} cars/min | ${naive.throughput} cars/min | ${calculateImprovement(opt.throughput, naive.throughput, " cars/min")} |
| **Total Passed Cars** | ${opt.cars_passed} | ${naive.cars_passed} | ${calculateImprovement(opt.cars_passed, naive.cars_passed, " cars")} |
| **Efficiency Score** | ${opt.efficiency_score}% (${opt.efficiency}) | ${naive.efficiency_score}% (${naive.efficiency}) | ${calculateImprovement(opt.efficiency_score, naive.efficiency_score, "%")} |
| **Peak Queue Length** | ${opt.queue_length} cars | ${naive.queue_length} cars | - |

## Discrete Mathematics Analysis & Algorithms

### 1. Conflict Graphs ($G = (V,E)$)
The optimized scheduler constructs a graph where roads represent **vertices $V$** and conflict intersections represent **edges $E$**.
Using **Greedy Graph Coloring**, the independent non-conflicting vertices share colors, reducing the chromatic number to $\\chi(G) = 2$ (+ 1 Pedestrian phase).
In comparison, the Naive Round Robin uses 4 separate phases (+ 1 Pedestrian), resulting in significant waiting times because compatible directions cannot run green simultaneously.

### 2. Coordinated Green Wave (Corridor Offsets)
In Coordinated Corridor, the phase shift is synchronized mathematically using modular travel times:
$$\\Delta T = \\frac{d}{v} \\pmod T$$
Under Optimized coordination, E-W vehicles trigger green waves at East Junction, eliminating secondary queue blockages. The Naive model lacks offsets, causing E-W vehicles to halt at consecutive lights.

### 3. Key Conclusions
Applying Discrete Mathematics to traffic lights scheduling results in a **${calculateImprovement(naive.average_wait, opt.average_wait, "s")}** average delay reduction, demonstrating the importance of graph-coloring independent sets in optimization.
`;

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.setAttribute("download", `traffic_optimization_report_${now.getTime()}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function calculateImprovement(val1, val2, suffix) {
    if (val1 === val2) return "0" + suffix;
    if (val2 === 0) return "+" + val1.toFixed(1) + suffix;
    const diff = val1 - val2;
    const pct = (diff / val2) * 100;
    return `${diff > 0 ? "+" : ""}${diff.toFixed(1)}${suffix} (${diff > 0 ? "+" : ""}${pct.toFixed(0)}%)`;
}

// ----------------------------------------------------
// UI Listeners, Interactive Graph pointer bindings
// ----------------------------------------------------
document.addEventListener("click", (event) => {
    const aboutToggle = event.target.dataset.aboutToggle;
    if (aboutToggle) {
        const section = document.getElementById(aboutToggle);
        if (section) {
            section.classList.toggle("open");
            const isOpen = section.classList.contains("open");
            event.target.textContent = isOpen ? event.target.dataset.openLabel : event.target.dataset.closedLabel;
        }
        return;
    }
    const mode = event.target.dataset.mode;
    if (mode) { callApi(`/api/mode/${mode}`); return; }
    const priorityRoad = event.target.dataset.priority;
    if (priorityRoad) { callApi(`/api/priority/${priorityRoad}`); return; }
    const scenario = event.target.dataset.scenario;
    if (scenario) { callApi(`/api/scenario/${scenario}`); return; }
    const speedVal = event.target.dataset.speed;
    if (speedVal) { setSpeed(parseFloat(speedVal)); }
});

document.addEventListener("input", (event) => {
    const road = event.target.dataset.densityRoad;
    if (road && event.target.classList.contains("density-slider")) {
        const val = parseInt(event.target.value);
        const badge = document.getElementById(`density-val-${road}`);
        if (badge) badge.textContent = val;
        callApi(`/api/density/${road}/${val}`);
    }
});

if (graphCanvas) graphCanvas.addEventListener("mousemove", (event) => {
    const rect = graphCanvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const width = graphCanvas.width / graphDpr;
    const height = graphCanvas.height / graphDpr;

    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const canvasX = x * scaleX;
    const canvasY = y * scaleY;

    const nodes = getNodeLayout(width, height);
    const radius = 18;
    let foundNode = null;

    for (const [road, node] of Object.entries(nodes)) {
        const dist = Math.hypot(canvasX - node.x, canvasY - node.y);
        if (dist <= radius + 5) { foundNode = road; break; }
    }

    if (foundNode !== hoveredNode) { hoveredNode = foundNode; drawGraphModel(); }

    if (foundNode) {
        const queues = state.queue_by_road || {};
        const density = state.density || {};
        const activeRoads = state.active_roads || [];
        const status = activeRoads.includes(foundNode) ? "Active (GREEN)" : "Blocked (RED)";

        if (!graphTooltip) return;
        graphTooltip.style.opacity = "1";
        graphTooltip.style.left = `${x + 15}px`;
        graphTooltip.style.top = `${y + 15}px`;
        graphTooltip.innerHTML = `
            <strong>${nodes[foundNode].full}</strong><br/>
            Status: <span style="color: ${activeRoads.includes(foundNode) ? '#00ff88' : '#ff3b69'}">${status}</span><br/>
            Queue: ${queues[foundNode] ?? 0} cars<br/>
            Density: ${density[foundNode] ?? 0}<br/>
            <span style="color: #ffbd2e; font-size: 0.65rem;">Click to activate Priority</span>
        `;
    } else {
        if (graphTooltip) graphTooltip.style.opacity = "0";
    }
});

if (graphCanvas) graphCanvas.addEventListener("mouseleave", () => {
    hoveredNode = null;
    if (graphTooltip) graphTooltip.style.opacity = "0";
    drawGraphModel();
});

if (graphCanvas) graphCanvas.addEventListener("click", (event) => {
    const rect = graphCanvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const width = graphCanvas.width / graphDpr;
    const height = graphCanvas.height / graphDpr;

    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const canvasX = x * scaleX;
    const canvasY = y * scaleY;

    const nodes = getNodeLayout(width, height);
    const radius = 18;

    for (const [road, node] of Object.entries(nodes)) {
        const dist = Math.hypot(canvasX - node.x, canvasY - node.y);
        if (dist <= radius + 5) { callApi(`/api/priority/${road}`); break; }
    }
});

function updateClock() {
    const clockEl = document.getElementById("header-clock");
    if (!clockEl) return;
    const now = new Date();
    clockEl.textContent = `SYSTEM CLOCK: ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
}
setInterval(updateClock, 1000);
updateClock();

window.addEventListener("resize", () => {
    resizeCanvas();
    draw();
    drawGraphModel();
});

function pollDelay() {
    if (document.hidden || !state.running) return 700;
    return 100;
}

async function pollLoop() {
    await update();
    setTimeout(pollLoop, pollDelay());
}

function startPolling() {
    state = (visualizedAlgo === "optimized") ? clientSimOptimized.state() : clientSimNaive.state();
    pollLoop();
}

function startAnimation() {
    requestAnimationFrame(animationLoop);
}

// ----------------------------------------------------
// System Initialization
// ----------------------------------------------------
resizeCanvas();
initTrendChart();
initLayoutControls();
theme.init();
document.getElementById("s")?.addEventListener("click", startSimulation);
document.getElementById("t")?.addEventListener("click", stopSimulation);
document.getElementById("r")?.addEventListener("click", resetSimulation);
startPolling();
startAnimation();
