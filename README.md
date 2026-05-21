# Smart Traffic Signal Optimization – Operations Deck

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-Simulation%20API-000000?logo=flask&logoColor=white)
![Canvas](https://img.shields.io/badge/HTML5%20Canvas-Live%20Renderer-E34F26?logo=html5&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web%20Audio%20API-Synth-FF5722?logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-5A0FC8?logo=pwa&logoColor=white)
![A11y](https://img.shields.io/badge/A11y-Keyboard%20Accessible-0D47A1?logoColor=white)
![Tests](https://img.shields.io/badge/Tests-unittest%20%2B%20E2E-brightgreen)

A **world-class interactive operations deck** demonstrating:
- **Discrete Mathematics** via conflict graph theory and chromatic number optimization
- **Simulation Engineering** with dual parallel comparison engines 
- **Civil Engineering** principles (Green Wave coordination, pedestrian safety)
- **Web Audio API** synthesis (retro signal chimes, vehicle whoosh effects)
- **Progressive Web App** architecture (offline-first, service worker caching)
- **Accessibility & UX** (keyboard shortcuts, dark/light themes, ARIA labels)

**Core Algorithm Comparison:**
- **Optimized Scheduler** uses **Graph Coloring** to group non-conflicting roads into minimal phases  
- **Naive Scheduler** uses **Round Robin** to serve each road separately, exposing wait-time penalties

## Key Features

### 🎯 Simulation & Optimization
- **Dual Parallel Engines**: Optimized (Graph Coloring) and Naive (Round Robin) run simultaneously with **synchronized vehicle arrivals** for fair benchmarking
- **Real-Time Comparison Table**: Live metrics including queue length, average wait time, throughput (cars/min), efficiency score
- **3 Traffic Density Modes**: Normal, Heavy, Random, Balanced – plus 3 preset scenarios (Peak Hour, School Exit, Event Dispersal)
- **Single-Junction & Coordinated Corridor Layouts**: Demonstrate local optimization vs. networked coordination

### 🌊 Green Wave Coordination
- **Modular Phase Offset**: East Junction green delays based on travel-time modulo cycle-time: $\Delta T = \frac{d}{v} \mod T$
- **Inter-Intersection Synchronization**: Vehicles experience continuous green waves on E-W highway without secondary stops
- **Real-Time Cycle Visualization**: Phase timeline with countdown badges

### 🚶 Pedestrian Safety
- **Dedicated All-Red Phase**: Explicit pedestrian phase where all vehicle signals are RED
- **Animated Crosswalk Figures**: Stylized walking figures cross in both directions during active phase
- **Walk/Don't Walk Signage**: Flashing WALK indicators synchronized to pedestrian phase

### 🔊 Web Audio Synthesis
- **Retro Signal Chime**: Sine wave ramp-up (850→1250 Hz) with exponential decay when phase changes
- **Vehicle Whoosh**: Low-pass filtered triangle wave with dynamic panning on 35% of passing vehicles
- **Zero-Asset Design**: No MP3/WAV files – all synthesis is algorithmic, preventing CDN failures
- **Persistent Mute Toggle**: Sound state saved in `localStorage`

### 🎨 Visual & UX
- **Dark/Light Themes**: Comprehensive CSS variable system with automatic contrast adjustment
- **Keyboard Shortcuts** (accessibility-first):
  - `Space` → Start/Stop simulation
  - `R` → Reset
  - `1/2/3/4` → Speed ×0.5/1.0/2.0/4.0
  - `D` → Download Markdown report
  - `T` → Toggle theme
  - `M` → Toggle mute
- **ARIA Labels** & semantic HTML for screen reader support
- **Responsive Canvas**: DPI-aware rendering, mobile-optimized

### 📊 Analytics & Reporting
- **Real-Time Trend Charts**: Queue length and throughput history (30-point sliding window)
- **Conflict Graph Visualization**: Interactive nodes + edges showing active conflicts
- **Markdown Report Export**: Benchmarks, mathematical analysis, performance deltas with percentage improvements
- **Performance Badges**: Efficiency ratings (Poor → Excellent) based on cars passed

### 📱 PWA & Offline
- **Service Worker Caching**: Install event caches CSS, JS, manifest; activate cleans old caches
- **Cache-First Strategy**: Static assets served from cache; API calls bypass for real-time state
- **Offline Fallback**: "Offline mode active" message; local simulation continues without backend
- **Web App Manifest**: Standalone display mode, theme colors, auto-installed icons
- **Root-Scoped SW**: Service worker served at `/sw.js` with scope `/` for app-wide coverage

### ✅ Testing & Robustness
- **18+ Unit Tests** covering:
  - Graph coloring safety (no conflicting roads in same phase)
  - Pedestrian all-red state verification
  - Density clamping and scenario selection
  - Flask API lifecycle (start/stop/reset/mode/density/priority/scenario)
  - PWA service worker route and headers
- **Deterministic Tests**: Synchronized spawning ensures reproducible benchmarks

## System Architecture

### Component Topology

```
┌─────────────────────────────────────────────────────────────────┐
│                     Browser Application                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐         ┌──────────────────────────┐      │
│  │   HTML5 Canvas  │         │   Web Audio Synth        │      │
│  │ ┌─────────────┐ │         │ ┌────────────────────┐   │      │
│  │ │ Single      │ │         │ │ AudioContext       │   │      │
│  │ │ Junction    │ │         │ │ ├─ playClick()     │   │      │
│  │ │ rendering   │ │         │ │ ├─ playWhoosh()    │   │      │
│  │ │ (4 signals) │ │         │ │ └─ toggleMute()    │   │      │
│  │ └─────────────┘ │         │ └────────────────────┘   │      │
│  │ ┌─────────────┐ │         │                          │      │
│  │ │ Corridor    │ │         │ Retro chip-tune style   │      │
│  │ │ rendering   │ │         │ (oscillators + filters) │      │
│  │ │ (2 signals) │ │         │                          │      │
│  │ │ + cars      │ │         │ Persistent mute toggle  │      │
│  │ │ + peds      │ │         │ (localStorage)          │      │
│  │ └─────────────┘ │         │                          │      │
│  │                 │         └──────────────────────────┘      │
│  │ DPI-aware with  │                                            │
│  │ requestAnimation │         ┌──────────────────────────┐      │
│  │ Frame timing    │         │   Theme Controller      │      │
│  └─────────────────┘         │ ┌────────────────────┐   │      │
│                              │ │ Dark/Light toggle  │   │      │
│                              │ │ CSS var switching  │   │      │
│  ┌─────────────────────────┐ │ │ localStorage       │   │      │
│  │  Client Simulation      │ │ │ persistence        │   │      │
│  │  (Dual Parallel)        │ │ └────────────────────┘   │      │
│  │                         │ └──────────────────────────┘      │
│  │  ┌─────────────────┐    │                                    │
│  │  │  Optimized Sim  │    │  ┌─────────────────────────┐      │
│  │  │ (Graph Coloring)│    │  │  DOM Update Engine      │      │
│  │  │                 │    │  │ ┌───────────────────┐   │      │
│  │  │ phases: {       │    │  │ │ renderModeButtons │   │      │
│  │  │   0: [N, S]     │    │  │ │ renderRoadCards   │   │      │
│  │  │   1: [E, W]     │    │  │ │ renderPerformance │   │      │
│  │  │   2: []         │    │  │ │ renderPhaseTimeline│  │      │
│  │  │ }               │    │  │ └───────────────────┘   │      │
│  │  └─────────────────┘    │  └─────────────────────────┘      │
│  │  ┌─────────────────┐    │                                    │
│  │  │  Naive Sim      │    │  ┌─────────────────────────┐      │
│  │  │ (Round Robin)   │    │  │  Report Generator       │      │
│  │  │                 │    │  │ ┌───────────────────┐   │      │
│  │  │ phases: {       │    │  │ │ Markdown builder  │   │      │
│  │  │   0: [N]        │    │  │ │ Math notation     │   │      │
│  │  │   1: [E]        │    │  │ │ Performance delta │   │      │
│  │  │   2: [S]        │    │  │ │ Blob download     │   │      │
│  │  │   3: [W]        │    │  │ └───────────────────┘   │      │
│  │  │   4: []         │    │  └─────────────────────────┘      │
│  │  │ }               │    │                                    │
│  │  └─────────────────┘    │                                    │
│  │                         │                                    │
│  │  Synchronized spawning: │                                    │
│  │  • Same arrival stream  │  ┌─────────────────────────┐      │
│  │  • Fair benchmarking    │  │  PWA Service Worker    │      │
│  │  • Density weighting    │  │ ┌───────────────────┐   │      │
│  │  • Scenario focus boost │  │ │ Cache strategy    │   │      │
│  │                         │  │ │ Asset pre-cache   │   │      │
│  │  Step increment: Δt     │  │ │ Offline fallback  │   │      │
│  │  with simSpeedFactor    │  │ └───────────────────┘   │      │
│  │                         │  └─────────────────────────┘      │
│  └─────────────────────────┘                                    │
│                                                                 │
│  Keyboard Events Layer:                                         │
│  Space, R, 1-4, D, T, M → callApi() → simulation methods      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
         ▼ /api/* endpoints (async)
┌─────────────────────────────────────────────────────────────────┐
│                     Flask Backend                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌────────────────────────────────────────────────────────┐    │
│  │  Reference Sim (Sim class)                             │    │
│  │  └─ Validates phase safety                             │    │
│  │  └─ Tracks cars, density, modes, scenarios             │    │
│  │  └─ get_state() → JSON for UI updates                  │    │
│  │  └─ (Note: mainly for API validation; heavy lifting    │    │
│  │      is client-side for better UX)                     │    │
│  └────────────────────────────────────────────────────────┘    │
│                                                                 │
│  Routes:                                                        │
│  GET  /                     ← Render index.html                │
│  GET  /healthz              ← Health check                     │
│  GET  /api/state            ← Current simulation state         │
│  GET  /api/{start|stop|...} ← Control API calls                │
│  GET  /sw.js                ← PWA service worker               │
│                              (Service-Worker-Allowed: /)       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **User Input** (click button / press key)  
   ↓  
2. **callApi()** triggers simulation method (e.g., `start()`, `setMode()`)  
   ↓  
3. **Both simulations step in parallel** with shared spawn stream  
   ↓  
4. **state = visualizedAlgo.state()** returns current snapshot  
   ↓  
5. **update()** refreshes DOM (performance table, road cards, phase timeline)  
   ↓  
6. **animationLoop()** advances visual cars and re-draws canvas (60 FPS)  
   ↓  
7. **Audio synthesis** on phase change or car pass (if not muted)

### Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend UI** | HTML5 / CSS3 / Vanilla JS | Responsive canvas + DOM |
| **Simulation** | JavaScript (client-side) | Parallel graph coloring + round-robin engines |
| **Graphics** | HTML5 Canvas 2D API | Junction rendering, cars, signals, crosswalks |
| **Audio** | Web Audio API (OscillatorNode, BiquadFilterNode) | Algorithmic synth (no MP3/WAV) |
| **State** | localStorage | Theme, mute, PWA cache control |
| **Offline** | Service Worker + Cache API | Static asset caching, offline fallback |
| **Backend** | Python + Flask | Reference simulation validation, API routes |
| **Testing** | Python unittest | 18+ test cases covering core logic |
| **Build/Deploy** | Gunicorn, Render/Railway | 1-worker process for consistent state |

## Discrete Mathematics & Optimization Theory

### 1. Conflict Graph & Chromatic Coloring

The fundamental problem: **Minimize the chromatic number** $\chi(G)$ of the conflict graph.

**Graph Definition:**
- **Vertices:** Roads = {North, South, East, West}
- **Edges:** Unsafe simultaneous movements:
  - (North, East): collision risk at intersection  
  - (North, West): collision risk at intersection
  - (South, East): collision risk at intersection
  - (South, West): collision risk at intersection

```
       N
       |
    W--+--E
       |
       S

Conflict edges (cannot both be green):
- N conflictsWith [E, W]
- S conflictsWith [E, W]
- E conflictsWith [N, S]
- W conflictsWith [N, S]
```

**Graph Coloring (Optimized Scheduler):**  
Using a greedy coloring algorithm, we achieve $\chi(G) = 2$ for this bipartite graph:
- **Color 0 (Green Phase 0):** {North, South} – opposite roads, safe to run together
- **Color 1 (Green Phase 1):** {East, West} – opposite roads, safe to run together  
- **Color 2 (Pedestrian Phase 2):** {} – empty set (all roads RED)

**Independent Sets:**
- $I_0 = \{N, S\}$ is an **independent set** (no edges between them)
- $I_1 = \{E, W\}$ is an **independent set** (no edges between them)
- Covers all vertices: $V = I_0 \cup I_1 \cup \{\text{ped}\}$
- **Result:** Only 2 vehicle phases needed (+ 1 pedestrian) = **3 total phases**

**Round-Robin (Naive Scheduler):**
- Phase 0: {North only}
- Phase 1: {East only}
- Phase 2: {South only}
- Phase 3: {West only}
- Phase 4: {} (pedestrian)
- **Result:** 4 vehicle phases (+ 1 pedestrian) = **5 total phases**

**Impact on Wait Times:**
With $n_p$ phases and constant duration per phase ($d_p$), the cycle length is $T = n_p \cdot d_p$.
A car on a given road waits on average $\frac{(n_p - 1) \cdot d_p}{2}$ before seeing its green phase.

$$\text{Optimized Wait} = \frac{(3-1) \cdot d}{2} = d$$
$$\text{Naive Wait} = \frac{(5-1) \cdot d}{2} = 2d$$

**Improvement Factor:** Up to **50% reduction** in average wait time.

### 2. Green Wave Coordination (Corridor Offset)

In the Coordinated Corridor layout, two junctions are separated by distance $d$. Vehicles travel E-W at speed $v$.

**Travel Time:**
$$t_{\text{travel}} = \frac{d}{v}$$

**Cycle Time:**  
$$T_{\text{cycle}} = \sum_{i=0}^{n_p-1} d_{p_i}$$

**Optimal Offset (Modular Arithmetic):**
$$\Delta T = t_{\text{travel}} \bmod T_{\text{cycle}}$$

The **East Junction's E-W green is delayed** by $\Delta T$ after **West Junction's E-W green starts**, such that vehicles hitting the West green reach the East intersection exactly when it turns green (or vice versa).

**Mathematical Property:**  
If a vehicle exits West Junction at time $t_0$ (green phase start), it arrives at East Junction at time $t_0 + t_{\text{travel}}$.  
We set East green to start at time $t_0 + \Delta T$ where $\Delta T \equiv t_{\text{travel}} \pmod{T_{\text{cycle}}}$.

**Benefits:**
- **Eliminates secondary stops** for E-W vehicles
- **Improves throughput** on arterial corridors
- **Reduces total delay** in platoon scenarios
- Used in real-world signal coordination systems (adaptive control centers)

### 3. Phase Safety & Deadlock Prevention

**Theorem:** If phases partition vertices into independent sets, no collision is possible.

**Proof:**  
Assume two roads $u, v$ are both in phase $p$. If $(u, v) \in E$ (they conflict), then $u$ and $v$ would both have green signals simultaneously, causing a collision. But since $\{u, v\}$ are in the same independent set $I_p$, we have $(u, v) \notin E$ by definition. Contradiction. ✓

**Pedestrian Phase Property:**  
The pedestrian phase is empty: $I_{\text{ped}} = \{\}$ (no roads).  
This ensures **all vehicle signals are RED**, making crosswalks safe. ✓

### 4. Efficiency Metrics

Three real-time metrics are tracked:

**Queue Length** (instantaneous):
$$Q(t) = |\{c \in \text{cars} : \text{progress}_c \leq 0 \land \neg \text{passed}_c\}|$$

**Throughput** (cars per minute):
$$\text{Throughput} = \frac{\text{cars\_passed}}{t_{\text{elapsed}}} \times 60$$

**Average Wait Time** (seconds):
$$\text{AvgWait} = \frac{\sum_{\text{cars}} (t_{\text{first\_green}} - t_{\text{arrival}})}{|\text{cars}|}$$

**Efficiency Score** (heuristic):
$$\text{Score} = \begin{cases}
20 & \text{if cars\_passed} < 8 \\
45 & \text{if } 8 \leq \text{cars\_passed} < 18 \\
65 & \text{if } 18 \leq \text{cars\_passed} < 32 \\
80 & \text{if } 32 \leq \text{cars\_passed} < 50 \\
95 & \text{if } \text{cars\_passed} \geq 50
\end{cases}$$

Maps to ratings: Poor → Moderate → Good → Very Good → Excellent

## Quick Start

### Prerequisites
- Python 3.10+
- pip

### Local Development

```bash
# Clone/navigate to project directory
cd Smart\ Traffic\ System

# Install dependencies
pip install -r requirements.txt

# Run local dev server
python code.py
```

Open browser to: **http://127.0.0.1:5000**

### Testing

```bash
# Run full test suite
python -m unittest test_app.py -v

# Run specific test class
python -m unittest test_app.py TestSimulationCore -v

# Run with verbose output
python -m unittest test_app.py -v 2>&1 | tee test_results.txt
```

**Test Coverage:**
- ✓ Graph coloring phase safety (no conflicting roads in same phase)
- ✓ Pedestrian all-red phase verification  
- ✓ Density value clamping (MIN_DENSITY to MAX_DENSITY)
- ✓ Scenario application & focus road selection
- ✓ Flask API lifecycle (start/stop/reset/mode/priority/density/scenario)
- ✓ PWA service worker route with correct headers
- ✓ State snapshot completeness

### Browser Console Verification

Once running locally, open Chrome DevTools and verify:

```javascript
// Check theme persistence
localStorage.getItem('traffic_theme')  // 'dark' or 'light'

// Check audio mute state
localStorage.getItem('traffic_muted')  // 'true' or 'false'

// Verify service worker registration
navigator.serviceWorker.getRegistrations()  
// Should show { state: 'activated', scope: 'http://127.0.0.1:5000/' }

// Test audio API
audio.playClick()   // Should hear a chime
audio.playWhoosh()  // Should hear a whoosh

// Verify simulation states
console.log(clientSimOptimized.state())
console.log(clientSimNaive.state())
```

## Project Structure

```text
app.py                 Flask app, reference simulation, API routes
code.py                Local launcher
test_app.py            unittest suite
templates/index.html   Operations dashboard layout
static/app.js          Client simulations, canvas rendering, audio, PWA registration
static/styles.css      Responsive dark/light operations UI
static/manifest.json   PWA metadata
static/sw.js           Offline cache service worker
```

## Deployment

### Environment Variables

```bash
# Flask
FLASK_ENV=production
FLASK_DEBUG=0

# Server
WORKERS=1          # Keep single worker for in-memory state consistency
THREADS=8
TIMEOUT=120
```

### Render Deployment

```bash
# render.yaml (included)
services:
  - type: web
    name: smart-traffic
    env: python
    plan: starter
    buildCommand: pip install -r requirements.txt
    startCommand: gunicorn app:app --workers 1 --threads 8 --timeout 120 --bind 0.0.0.0:$PORT
```

```bash
# Push to deploy (if using Render GitHub integration)
git push origin main
```

### Railway / Other Platforms

```bash
# Gunicorn with single worker (critical for state consistency)
gunicorn app:app --workers 1 --threads 8 --timeout 120
```

**Important:** Use **exactly 1 worker** to maintain shared in-memory simulation state. Multiple workers would each have separate state, breaking the synchronized dual-simulation comparison.

### Docker (Optional)

```dockerfile
FROM python:3.10-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["gunicorn", "app:app", "--workers", "1", "--threads", "8", "--timeout", "120"]
```

```bash
docker build -t smart-traffic .
docker run -p 5000:5000 smart-traffic
```

### PWA Verification on Deployed Instance

1. Open DevTools → **Application** tab
2. Navigate to **Service Workers**: Should show "activated and running"
3. Navigate to **Manifest**: Verify `display: "standalone"`, theme colors
4. Navigate to **Cache Storage**: Should have entry "smart-traffic-vX"
5. Go **offline** (DevTools → Network → Offline)
6. Reload page: Should display cached version with message "Offline mode active"
7. Local simulation continues to run without backend

## Engineering Principles & Takeaways

### 1. Graph Theory in Real-World Systems
**Principle:** Complex constraint problems (traffic, scheduling, coloring) reduce to graph algorithms.

**Application:** Chromatic coloring of conflict graphs eliminates mutual exclusion deadlocks without explicit locks.

**Lesson:** Discrete math provides **provably safe** solutions vs. heuristic workarounds.

---

### 2. Fair Benchmarking Requires Synchronized Inputs
**Problem:** If two algorithms receive different input streams, throughput comparisons become noisy.

**Solution:** Dual simulations run in **lockstep** with identical vehicle arrivals. Differences in metrics are purely algorithmic, not arrival-dependent.

**Lesson:** "Isolate the variable you want to measure" – a fundamental principle in experimental design.

---

### 3. Pedestrian Safety as State Machine
**Principle:** Pedestrians and vehicles must NEVER have simultaneous green signals.

**Design:** Make pedestrian phase an **explicit empty phase** in the cycle, not a passive state.  
This forces the code to acknowledge: "Phase 2 means ALL roads are RED, all people walk."

**Lesson:** Make implicit safety properties **explicit in the code**. This is verifiable and testable.

---

### 4. Web Audio Avoids Asset Brittleness
**Problem:** Static audio files (MP3, WAV) introduce:
- CDN dependency failures
- CORS complexity  
- Cache invalidation issues
- Mobile download overhead

**Solution:** Algorithmic synthesis via Web Audio API means:
- **Zero network calls** for sound
- **Tiny code footprint** (few KB)
- **Offline-first** design
- **Instant play** (no decode latency)

**Lesson:** Synthesize when possible; fetch when necessary.

---

### 5. Service Workers for PWA Offline-First
**Pattern:** Cache-first strategy for static assets, network-first for APIs.

```javascript
// Static assets → cache (may be stale)
caches.match(request) ?? fetch(request)

// API calls → network (must bypass)
if (request.url.includes("/api/")) return;  // Skip caching
```

**Lesson:** Service workers aren't just offline; they're **progressive enhancement** – better UX even online (instant cache hits).

---

### 6. Keyboard Shortcuts for Accessibility
**Standard Shortcuts:**
- `Space` → Play/Pause (universal)
- `R` → Reset (nearby to Space, familiar)
- `1/2/3/4` → Speed (visual feedback: active button)
- `D` → Download (common in web apps)
- `T` → Theme (discoverable)
- `M` → Mute (discoverable)

**Lesson:** Keyboard-first UX benefits power users AND accessibility users. Test with screen readers.

---

### 7. localStorage for Non-Critical State
**Good fits:**
- Theme preference (if missing, default to dark – no crash)
- Mute state (if missing, default to muted – no crash)
- UI scroll position (if missing, scrolls to top – acceptable)

**Bad fits:**
- Simulation state (critical logic – use backend)
- User authentication (use secure cookies/tokens)
- Sensitive data (not encrypted)

**Lesson:** Use localStorage for **preference/convenience**, never for **safety-critical or sensitive** data.

---

### 8. Responsive Canvas Rendering
**Challenge:** Canvas resolution must match device pixel ratio (DPI).

**Solution:**
```javascript
const dpr = window.devicePixelRatio;
canvas.width = logicalWidth * dpr;
canvas.height = logicalHeight * dpr;
ctx.scale(dpr, dpr);  // Scale coordinate system
```

**Without scaling:** Blurry on high-DPI (Retina, mobile).  
**With scaling:** Crisp rendering, perfect for traffic signal details.

**Lesson:** Mobile-first requires DPI awareness; not just responsive breakpoints.

---

### 9. Architecture for Testability
**Design:** Backend simulation engine runs independently of Flask routes.

```python
class Sim:
    # Pure logic; no I/O
    def graph_coloring_phases(self):
        # Returns deterministic phase structure
    
    def step(self):
        # Deterministic state transitions
    
    def get_state(self):
        # Returns snapshot; no side effects

# Tests can instantiate Sim() directly
# Routes are thin wrappers that call Sim methods
```

**Lesson:** **Separate domain logic from transport**. Makes testing feasible and code reusable.

---

### 10. Real-Time Feedback Loops
**Pattern:** Simulation → State → UI Update → User Feedback → (repeat)

Latency budget:
- **Simulation step:** ~1 ms (fast)
- **State extraction:** ~0.1 ms (trivial)
- **DOM update:** ~5 ms (repaint)
- **Canvas draw:** ~5 ms (60 FPS = ~16 ms per frame)
- **Audio playback:** ~0 ms (hardware queued)

Total: **~16 ms per frame** (60 FPS) = **responsive feel**

**Lesson:** Real-time systems require **sub-frame latency thinking**. Optimize bottlenecks early.

## Author

**Purv Doshi**
