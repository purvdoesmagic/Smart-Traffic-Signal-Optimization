"""Unit tests for the Smart Traffic Signal Optimization backend."""

import unittest
import json
import time
from app import app, Sim, MODES, SCENARIOS, MIN_DENSITY, MAX_DENSITY


class TestSimulationCore(unittest.TestCase):
    """Tests for the Sim class core logic."""

    def setUp(self):
        self.sim = Sim()

    def test_initial_state(self):
        """Simulation initializes with correct defaults."""
        self.assertEqual(self.sim.mode, "normal")
        self.assertFalse(self.sim.running)
        self.assertEqual(self.sim.cars_passed, 0)
        self.assertEqual(len(self.sim.roads), 4)
        self.assertIn("North", self.sim.roads)
        self.assertIn("South", self.sim.roads)
        self.assertIn("East", self.sim.roads)
        self.assertIn("West", self.sim.roads)

    def test_roads_are_finite_set(self):
        """Roads represent a finite set of exactly 4 elements."""
        self.assertEqual(len(set(self.sim.roads)), 4)

    def test_conflict_pairs_are_valid(self):
        """Every conflict edge connects two valid roads."""
        for a, b in self.sim.conflicts:
            self.assertIn(a, self.sim.roads)
            self.assertIn(b, self.sim.roads)
            self.assertNotEqual(a, b)

    def test_graph_coloring_produces_safe_phases(self):
        """Graph coloring produces phases with no conflicting roads."""
        for phase_key, roads_in_phase in self.sim.phases.items():
            for i, road_a in enumerate(roads_in_phase):
                for road_b in roads_in_phase[i + 1:]:
                    pair = (road_a, road_b)
                    reverse_pair = (road_b, road_a)
                    self.assertNotIn(pair, self.sim.conflicts,
                                     f"{road_a} and {road_b} conflict but share phase {phase_key}")
                    self.assertNotIn(reverse_pair, self.sim.conflicts,
                                     f"{road_b} and {road_a} conflict but share phase {phase_key}")

    def test_all_roads_assigned_to_phase(self):
        """Every road is assigned to exactly one phase."""
        assigned = []
        for roads_in_phase in self.sim.phases.values():
            assigned.extend(roads_in_phase)
        for road in self.sim.roads:
            self.assertIn(road, assigned, f"{road} not assigned to any phase")

    def test_pedestrian_phase_is_all_red(self):
        """A dedicated empty phase exists for pedestrian crossings."""
        self.assertIn([], list(self.sim.phases.values()))
        self.assertEqual(self.sim.phase_delay([]), 5)

    def test_start_sets_running(self):
        """Start sets the running flag."""
        self.sim.start()
        self.assertTrue(self.sim.running)

    def test_stop_clears_running(self):
        """Stop clears the running flag."""
        self.sim.start()
        self.sim.stop()
        self.assertFalse(self.sim.running)

    def test_reset_clears_state(self):
        """Reset returns simulation to clean state."""
        self.sim.start()
        self.sim.cars_passed = 42
        self.sim.reset()
        self.assertFalse(self.sim.running)
        self.assertEqual(self.sim.cars_passed, 0)
        self.assertEqual(len(self.sim.cars), 0)

    def test_set_density_within_bounds(self):
        """Density setting is clamped to [MIN, MAX]."""
        self.assertTrue(self.sim.set_density("North", 5))
        self.assertEqual(self.sim.density["North"], 5)
        self.assertTrue(self.sim.set_density("North", 0))
        self.assertEqual(self.sim.density["North"], MIN_DENSITY)
        self.assertTrue(self.sim.set_density("North", 100))
        self.assertEqual(self.sim.density["North"], MAX_DENSITY)

    def test_set_density_invalid_road(self):
        """Setting density for non-existent road returns False."""
        self.assertFalse(self.sim.set_density("Narnia", 5))

    def test_set_mode_valid(self):
        """Valid mode changes are accepted."""
        for mode in MODES:
            self.assertTrue(self.sim.set_mode(mode))
            self.assertEqual(self.sim.mode, mode)

    def test_set_mode_invalid(self):
        """Invalid mode is rejected."""
        self.assertFalse(self.sim.set_mode("nonexistent"))

    def test_prioritize_valid_road(self):
        """Priority activates for valid road."""
        self.assertTrue(self.sim.prioritize("East"))
        self.assertEqual(self.sim.priority_road, "East")
        self.assertIn("East", self.sim.priority_message)

    def test_prioritize_invalid_road(self):
        """Priority rejected for invalid road."""
        self.assertFalse(self.sim.prioritize("Mars"))

    def test_spawn_car_increments_counter(self):
        """Spawning a car increments the ID counter."""
        initial_count = self.sim.car_id_counter
        self.sim.spawn_car()
        self.assertEqual(self.sim.car_id_counter, initial_count + 1)

    def test_spawn_car_adds_to_list(self):
        """Spawning a car adds it to the cars list."""
        self.sim.spawn_car()
        self.assertEqual(len(self.sim.cars), 1)
        car = self.sim.cars[0]
        self.assertIn(car["road"], self.sim.roads)
        self.assertEqual(car["progress"], 0)
        self.assertFalse(car["passed"])

    def test_waiting_count(self):
        """Waiting count correctly counts waiting cars per road."""
        self.sim.spawn_car("North")
        self.sim.spawn_car("North")
        self.sim.spawn_car("South")
        self.assertEqual(self.sim.waiting_count("North"), 2)
        self.assertEqual(self.sim.waiting_count("South"), 1)
        self.assertEqual(self.sim.waiting_count("East"), 0)


class TestScenarios(unittest.TestCase):
    """Tests for scenario presets."""

    def setUp(self):
        self.sim = Sim()

    def test_apply_valid_scenario(self):
        """Valid scenarios are applied correctly."""
        for key in SCENARIOS:
            self.assertTrue(self.sim.apply_scenario(key))
            self.assertEqual(self.sim.active_scenario, key)

    def test_apply_invalid_scenario(self):
        """Invalid scenario key is rejected."""
        self.assertFalse(self.sim.apply_scenario("alien_invasion"))

    def test_event_dispersal_sets_focus_road(self):
        """Event dispersal scenario picks a focus road."""
        self.sim.apply_scenario("event_dispersal")
        self.assertIsNotNone(self.sim.scenario_focus_road)
        self.assertIn(self.sim.scenario_focus_road, self.sim.roads)

    def test_peak_hour_sets_heavy_mode(self):
        """Peak hour scenario sets mode to heavy."""
        self.sim.apply_scenario("peak_hour")
        self.assertEqual(self.sim.mode, "heavy")


class TestGetState(unittest.TestCase):
    """Tests for the state snapshot output."""

    def setUp(self):
        self.sim = Sim()

    def test_state_contains_required_keys(self):
        """State dictionary has all expected keys."""
        state = self.sim.get_state()
        required_keys = [
            "cars", "cars_passed", "queue_length", "queue_by_road",
            "current_phase", "active_roads", "inactive_roads",
            "remaining_time", "density", "conflicts", "phase_groups",
            "mode", "running", "efficiency", "efficiency_score",
            "throughput", "average_wait"
        ]
        for key in required_keys:
            self.assertIn(key, state, f"Missing key: {key}")

    def test_active_and_inactive_roads_partition(self):
        """Active and inactive roads form a complete partition of all roads."""
        state = self.sim.get_state()
        combined = sorted(state["active_roads"] + state["inactive_roads"])
        self.assertEqual(combined, sorted(self.sim.roads))
        # No overlap
        overlap = set(state["active_roads"]) & set(state["inactive_roads"])
        self.assertEqual(len(overlap), 0)

    def test_queue_by_road_has_all_roads(self):
        """Queue by road has an entry for every road."""
        state = self.sim.get_state()
        for road in self.sim.roads:
            self.assertIn(road, state["queue_by_road"])

    def test_efficiency_score_range(self):
        """Efficiency score is between 0 and 100."""
        state = self.sim.get_state()
        self.assertGreaterEqual(state["efficiency_score"], 0)
        self.assertLessEqual(state["efficiency_score"], 100)


class TestFlaskRoutes(unittest.TestCase):
    """Tests for the Flask HTTP API."""

    def setUp(self):
        self.app = app.test_client()
        self.app.testing = True

    def test_index_returns_200(self):
        """Index page loads successfully."""
        response = self.app.get("/")
        self.assertEqual(response.status_code, 200)

    def test_healthz_returns_ok(self):
        """Health check endpoint works."""
        response = self.app.get("/healthz")
        data = json.loads(response.data)
        self.assertTrue(data["ok"])

    def test_api_state_returns_json(self):
        """State API returns valid JSON with expected keys."""
        response = self.app.get("/api/state")
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertIn("cars", data)
        self.assertIn("running", data)

    def test_service_worker_route(self):
        """PWA service worker is served from the root scope."""
        response = self.app.get("/sw.js")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("Service-Worker-Allowed"), "/")
        response.close()

    def test_api_start_stop_reset_flow(self):
        """Start/Stop/Reset lifecycle works."""
        r = self.app.get("/api/start")
        self.assertTrue(json.loads(r.data)["ok"])
        r = self.app.get("/api/stop")
        self.assertTrue(json.loads(r.data)["ok"])
        r = self.app.get("/api/reset")
        self.assertTrue(json.loads(r.data)["ok"])

    def test_api_set_valid_mode(self):
        """Setting a valid mode via API returns ok."""
        response = self.app.get("/api/mode/heavy")
        data = json.loads(response.data)
        self.assertTrue(data["ok"])

    def test_api_set_invalid_mode(self):
        """Setting an invalid mode via API returns not ok."""
        response = self.app.get("/api/mode/unicorn")
        data = json.loads(response.data)
        self.assertFalse(data["ok"])

    def test_api_set_density(self):
        """Setting density via API works."""
        response = self.app.get("/api/density/North/7")
        data = json.loads(response.data)
        self.assertTrue(data["ok"])

    def test_api_set_priority(self):
        """Priority API works for valid road."""
        response = self.app.get("/api/priority/South")
        data = json.loads(response.data)
        self.assertTrue(data["ok"])

    def test_api_apply_scenario(self):
        """Scenario API works for valid preset."""
        response = self.app.get("/api/scenario/peak_hour")
        data = json.loads(response.data)
        self.assertTrue(data["ok"])


if __name__ == "__main__":
    unittest.main()
