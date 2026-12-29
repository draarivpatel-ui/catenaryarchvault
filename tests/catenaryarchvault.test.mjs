import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import engineDefault, {
  solveCatenaryParameter as namedSolve,
  analyzeArch as namedAnalyzeArch,
  PRESETS as namedPresets
} from "../src/catenaryarchvault_engine.js";

const require = createRequire(import.meta.url);
const Engine = require("../src/catenaryarchvault_engine.js");
const projectRoot = fileURLToPath(new URL("..", import.meta.url));
let assertionCount = 0;

function ok(value, message) {
  assertionCount += 1;
  assert.ok(value, message);
}

function equal(actual, expected, message) {
  assertionCount += 1;
  assert.strictEqual(actual, expected, message);
}

function notEqual(actual, expected, message) {
  assertionCount += 1;
  assert.notStrictEqual(actual, expected, message);
}

function deepEqual(actual, expected, message) {
  assertionCount += 1;
  assert.deepStrictEqual(actual, expected, message);
}

function closeTo(actual, expected, tolerance, message) {
  assertionCount += 1;
  assert.ok(Math.abs(actual - expected) <= tolerance, message + " actual=" + actual + " expected=" + expected + " tolerance=" + tolerance);
}

function throwsCounting(callback, pattern, message) {
  assertionCount += 1;
  assert.throws(callback, pattern, message);
}

function containsSequence(buffer, sequence) {
  outer: for (let i = 0; i <= buffer.length - sequence.length; i += 1) {
    for (let j = 0; j < sequence.length; j += 1) {
      if (buffer[i + j] !== sequence[j]) continue outer;
    }
    return true;
  }
  return false;
}

function makeRng(seed) {
  let state = seed >>> 0;
  return function rng() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertXmlWellFormed(xml) {
  const stack = [];
  const tags = xml.match(/<[^>]+>/g) || [];
  ok(tags.length > 0, "svg contains tags");
  for (const tag of tags) {
    if (tag.startsWith("<?") || tag.startsWith("<!")) continue;
    if (tag.startsWith("</")) {
      equal(stack.pop(), tag.slice(2, -1).trim(), "closing xml tag order");
    } else if (!tag.endsWith("/>")) {
      stack.push(tag.slice(1).split(/\s|>/)[0]);
    }
  }
  deepEqual(stack, [], "all svg tags close");
}

const analysisCache = new Map();
function cachedArch(presetKey) {
  if (!analysisCache.has(presetKey)) {
    const preset = Engine.PRESETS.find((item) => item.key === presetKey);
    analysisCache.set(presetKey, Engine.analyzeArch(preset));
  }
  return analysisCache.get(presetKey);
}

test("dual export surface, validation, aliases, and curated presets", () => {
  equal(typeof engineDefault, "object", "default esm import object");
  equal(namedSolve, Engine.solveCatenaryParameter, "esm named catenary solver aliases commonjs");
  equal(namedAnalyzeArch, Engine.analyzeArch, "esm named analyzer aliases commonjs");
  equal(namedPresets, Engine.PRESETS, "esm presets alias commonjs");
  equal(Engine.VERSION, "1.0.0", "version exact");
  equal(typeof Engine.solveWeightedCatenary, "function", "weighted solver export");
  equal(typeof Engine.solveCircularArchLimit, "function", "circular limit solver export");
  equal(typeof Engine.computeCircularArchLimitNumerically, "function", "circular numerical solver export");
  equal(typeof Engine.computeCircularArchLimitConvergence, "function", "circular convergence solver export");
  equal(typeof Engine.generateSvgBlueprint, "function", "svg exporter export");
  equal(typeof Engine.voussoirsToCSV, "function", "csv exporter export");
  equal(typeof Engine.createMarkdownBrief, "function", "markdown exporter export");
  equal(typeof Engine.parseWorkspace, "function", "workspace parser export");
  equal(typeof globalThis.CatenaryArchVaultEngine, "undefined", "node import does not require browser global");
  const sandbox = {};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(projectRoot, "src/catenaryarchvault_engine.js"), "utf8"), sandbox);
  equal(typeof sandbox.CatenaryArchVaultEngine, "object", "browser global object installed");
  equal(sandbox.window.CatenaryArchVaultEngine, sandbox.CatenaryArchVaultEngine, "window binding exact");
  equal(typeof sandbox.CatenaryArchVaultEngine.analyzeArch, "function", "browser analyzer present");

  equal(Engine.CONSTANTS.gravity, 9.80665, "standard gravity exact");
  closeTo(Engine.CONSTANTS.milankovitchSemicircularTOverR, 0.107478, 1e-12, "Milankovitch reference constant exact");
  equal(Engine.STONE_DENSITIES.limestone, 2400, "limestone density");
  equal(Engine.STONE_DENSITIES.granite, 2650, "granite density");
  equal(Engine.STONE_DENSITIES.brick, 1850, "brick density");
  equal(Engine.STONE_DENSITIES.travertine, 2200, "travertine density");
  deepEqual(Engine.PROFILE_TYPES, ["catenary", "parabolic", "semicircular", "pointedGothic"], "four profile types exact");
  equal(Engine.PRESETS.length, 6, "six curated presets");
  deepEqual(Engine.PRESETS.map((preset) => preset.key), [
    "gaudi-sagrada-catenary",
    "st-louis-gateway-weighted",
    "roman-semicircular-middle-third",
    "thin-roman-collapse-limit",
    "asymmetric-point-load-shift",
    "brick-keystone-workshop"
  ], "preset keys exact");
  for (const preset of Engine.PRESETS) {
    const validation = Engine.validateInputs(preset);
    ok(validation.ok, preset.key + " validates");
    equal(validation.errors.length, 0, preset.key + " has no validation errors");
    ok(preset.span >= 1 && preset.span <= 200, preset.key + " span domain");
    ok(preset.rise >= 0.3 && preset.rise <= 200, preset.key + " rise domain");
    ok(preset.voussoirCount % 2 === 1, preset.key + " odd voussoir count");
  }

  const defaultValidation = Engine.validateInputs(Engine.DEFAULT_INPUTS);
  ok(defaultValidation.ok, "default inputs valid");
  const alias = Engine.normalizeInputs({ L: 10, H: 5, N: 9, t: 0.3, b: 0.5, rho_stone: 2200, P_live: 20, x_load: 2, r_taper: 0.8 });
  equal(alias.span, 10, "L alias");
  equal(alias.rise, 5, "H alias");
  equal(alias.voussoirCount, 9, "N alias");
  equal(alias.thickness, 0.3, "t alias");
  equal(alias.depth, 0.5, "b alias");
  equal(alias.densityKgM3, 2200, "rho alias");
  equal(alias.liveLoadKn, 20, "P_live alias");
  equal(alias.loadX, 2, "x_load alias");
  equal(alias.taperRatio, 0.8, "r_taper alias");

  const invalidCases = [
    { span: 0.9 },
    { span: 201 },
    { rise: 0.2 },
    { rise: 201 },
    { voussoirCount: 6 },
    { voussoirCount: 8 },
    { voussoirCount: 43 },
    { thickness: 0.01 },
    { depth: 0.01 },
    { densityKgM3: 100 },
    { taperRatio: 0.01 },
    { liveLoadKn: 5001 },
    { span: 10, loadX: 6 },
    { span: "not-a-number" }
  ];
  for (const bad of invalidCases) {
    throwsCounting(() => Engine.analyzeArch(bad), /Invalid CatenaryArchVault inputs/, "invalid input throws " + JSON.stringify(bad));
  }
});

test("exact catenary inversion, boundary conditions, quadrature, thrust, and axial compression", () => {
  const spans = [1, 2.4, 6, 12, 18, 60, 192, 200];
  const rises = [0.3, 1.4, 6, 24, 100, 192, 200];
  for (const span of spans) {
    for (const rise of rises) {
      const label = "L=" + span + " H=" + rise;
      const solution = Engine.solveCatenaryParameter(span, rise);
      ok(solution.converged, label + " Newton converged");
      ok(solution.absResidual < 1e-12, label + " Newton residual below 1e-12");
      const u = span / (2 * solution.a);
      const sh = Math.sinh(u / 2);
      closeTo(2 * solution.a * sh * sh, rise, 2e-12, label + " exact span-rise equation");
      closeTo(Engine.catenaryY(-span / 2, solution), 0, 1e-11, label + " left springing boundary");
      closeTo(Engine.catenaryY(0, solution), rise, 1e-12, label + " crown boundary");
      closeTo(Engine.catenaryY(span / 2, solution), 0, 1e-11, label + " right springing boundary");
      closeTo(Engine.catenaryY(-span / 4, solution), Engine.catenaryY(span / 4, solution), 1e-11, label + " symmetric profile");
      const exactLength = Engine.catenaryArcLength(solution);
      const quadrature = Engine.catenaryArcLengthQuadrature(span, rise, 4096);
      ok(Math.abs(quadrature - exactLength) / exactLength < 5e-12, label + " Simpson quadrature matches 2a sinh u");
      ok(Math.abs(Math.tan(Engine.catenarySpringingAngle(solution)) - Math.sinh(u)) / Math.sinh(u) < 1e-11, label + " springing angle identity");
      const lineWeight = 2.5;
      const horizontal = Engine.catenaryHorizontalThrust(solution, undefined, lineWeight);
      closeTo(horizontal, lineWeight * solution.a, 1e-11, label + " horizontal thrust w a");
      closeTo(Engine.catenaryAxialCompression(0, solution, undefined, lineWeight), horizontal, 1e-10, label + " crown axial equals horizontal");
      closeTo(Engine.catenaryAxialCompression(span / 2, solution, undefined, lineWeight), horizontal * Math.cosh(u), 1e-8, label + " springing axial amplification");
    }
  }
});

test("weighted catenary solver matches span and rise and changes shape with taper", () => {
  const cases = [
    [192, 192, 0.34],
    [24, 9, 0.1],
    [24, 9, 0.5],
    [24, 9, 0.9],
    [18, 24, 0.72],
    [8, 3, 0.2]
  ];
  for (const [span, rise, taper] of cases) {
    const weighted = Engine.solveWeightedCatenary(span, rise, taper);
    ok(weighted.weighted, "weighted mode active");
    ok(Math.abs(weighted.residualSpan) < 1e-8, "weighted span residual tiny");
    ok(Math.abs(weighted.residualRise) < 1e-8, "weighted rise residual tiny");
    ok(weighted.parameter > 0, "weighted parameter positive");
    const profile = Engine.createProfile("catenary", span, rise, taper);
    closeTo(profile.yAt(-span / 2), 0, 1e-9, "weighted left boundary");
    closeTo(profile.yAt(0), rise, 1e-9, "weighted crown boundary");
    closeTo(profile.yAt(span / 2), 0, 1e-9, "weighted right boundary");
    ok(profile.slopeAt(span / 4) < 0, "weighted right half descends");
    ok(profile.slopeAt(-span / 4) > 0, "weighted left half ascends");
  }
  const thinCrown = Engine.solveWeightedCatenary(24, 9, 0.2);
  const nearlyUniform = Engine.solveWeightedCatenary(24, 9, 0.95);
  ok(thinCrown.parameter < nearlyUniform.parameter, "stronger crown-to-base taper lowers weighted parameter");
  const cached = Engine.solveWeightedCatenary(24, 9, 0.2);
  equal(cached, thinCrown, "weighted solver deterministic cache identity");
});

test("unloaded catenary has exact zero eccentricity and exact vertical equilibrium", () => {
  const cases = [
    { span: 6, rise: 3, voussoirCount: 7, thickness: 0.25, depth: 0.4 },
    { span: 12, rise: 6, voussoirCount: 15, thickness: 0.45, depth: 0.65 },
    { span: 18, rise: 24, voussoirCount: 21, thickness: 0.38, depth: 0.45 },
    { span: 30, rise: 8, voussoirCount: 31, thickness: 0.5, depth: 1.2 }
  ];
  for (const partial of cases) {
    const input = Engine.normalizeInputs(Object.assign({}, Engine.DEFAULT_INPUTS, partial, { profile: "catenary", liveLoadKn: 0, loadX: 0 }));
    const analysis = Engine.analyzeProfile("catenary", input);
    equal(analysis.thrust.maxAbsEccentricityM, 0, "pure catenary max eccentricity exactly zero");
    equal(analysis.audit.minimumThicknessM, 0, "ideal funicular minimum thickness exactly zero");
    equal(analysis.audit.geometricSafetyFactor, Engine.CONSTANTS.geometricSafetyCap, "ideal funicular safety cap");
    equal(analysis.audit.overallStatus, "MIDDLE_THIRD_OK", "pure catenary middle third status");
    closeTo(analysis.load.reactionLeftKn + analysis.load.reactionRightKn, analysis.load.totalLoadKn, 1e-9, "vertical reaction sum exact");
    closeTo(analysis.load.reactionLeftKn, analysis.load.reactionRightKn, 1e-9, "symmetric reactions equal");
    for (const section of analysis.thrust.sections) {
      equal(section.eccentricityM, 0, "joint " + section.jointIndex + " eccentricity exactly zero");
      equal(section.status, "MIDDLE_THIRD_OK", "joint " + section.jointIndex + " status exactly middle third");
    }
    for (const voussoir of analysis.ring.voussoirs) {
      ok(voussoir.axialThrustKn >= analysis.load.horizontalThrustKn - 1e-8, voussoir.id + " axial compression at least horizontal thrust");
    }
  }
});

test("semicircular collapse threshold and catenary superiority", () => {
  const roman = cachedArch("roman-semicircular-middle-third");
  const semi = roman.profiles.semicircular;
  closeTo(semi.audit.minimumThicknessOverR, 0.10748, 1e-3, "computed semicircular t/R matches the published Milankovitch value");
  closeTo(semi.audit.minimumThicknessM, 0.10748 * 6, 6e-3, "semicircular minimum thickness meters against the published value");
  closeTo(semi.audit.geometricSafetyFactor, 1.1165071684691694, 1e-9, "GSF from the computed minimum thickness");
  ok(semi.thrust.polar.ruptureAngleDeg > 50 && semi.thrust.polar.ruptureAngleDeg < 61, "rupture angle in classical haunch range");
  equal(semi.audit.overallStatus, "CRACKED_STABLE", "roman reference is cracked but stable");

  const thin = cachedArch("thin-roman-collapse-limit");
  const thinSemi = thin.profiles.semicircular;
  const thinCat = thin.profiles.catenary;
  closeTo(thinSemi.input.thickness / thinSemi.audit.radiusForRatioM, 0.095, 1e-12, "thin Roman actual t/R is 0.095");
  equal(thinSemi.audit.overallStatus, "HINGE_COLLAPSE", "thin Roman explicitly collapses");
  equal(thinCat.audit.overallStatus, "MIDDLE_THIRD_OK", "same-size catenary remains in kernel");
  ok(thinCat.audit.geometricSafetyFactor > thinSemi.audit.geometricSafetyFactor, "catenary GSF strictly beats semicircular");
  ok(thinSemi.audit.geometricSafetyFactor < 1, "thin Roman GSF below unity");

  const geometries = [
    [6, 3, 0.25],
    [10, 5, 0.4],
    [12, 6, 0.55],
    [20, 10, 0.7],
    [2.4, 1.2, 0.1]
  ];
  for (const [span, rise, thickness] of geometries) {
    const input = Engine.normalizeInputs({ span, rise, thickness, depth: 0.6, voussoirCount: 15, liveLoadKn: 0 });
    const cat = Engine.analyzeProfile("catenary", input);
    const rom = Engine.analyzeProfile("semicircular", input);
    ok(cat.audit.geometricSafetyFactor > rom.audit.geometricSafetyFactor, "catenary outperforms semicircular at span " + span);
    ok(rom.audit.minimumThicknessOverR > 0.1, "semicircular minimum ratio near classic bound " + span);
    closeTo(cat.thrust.maxAbsEccentricityM, 0, 0, "catenary exact zero comparison case " + span);
  }
});

test("circular arch at sixty degree half angle matches the independent limit solution", () => {
  const input = Engine.normalizeInputs({
    span: Math.sqrt(3),
    rise: 0.5,
    voussoirCount: 41,
    thickness: 0.05,
    depth: 0.8,
    liveLoadKn: 0,
    profile: "semicircular"
  });
  const roman = Engine.analyzeProfile("semicircular", input);
  closeTo(roman.geometry.radiusM, 1, 1e-12, "unit radius control geometry");
  closeTo(roman.thrust.polar.phiMaxDeg, 60, 1e-9, "sixty degree half angle control geometry");
  closeTo(roman.audit.minimumThicknessOverR, 0.0228489, 2e-7, "Milankovitch t/R at sixty degree half angle");
  closeTo(roman.thrust.polar.ruptureAngleDeg, 39.4606, 0.05, "Milankovitch rupture angle at sixty degree half angle");
});

test("semicircular numerical limit converges toward the independent equilibrium solution", () => {
  const closed = Engine.solveCircularArchLimit(Math.PI / 2, "milankovitch");
  const centerline = Engine.solveCircularArchLimit(Math.PI / 2, "centerline");
  const rows = Engine.computeCircularArchLimitConvergence(Math.PI / 2, [60, 120, 240, 480], "milankovitch");
  deepEqual(rows.map((row) => row.divisions), [60, 120, 240, 480], "requested convergence divisions exact");
  closeTo(closed.eta, 0.107478, 2e-6, "closed equilibrium matches Milankovitch t/R");
  closeTo(closed.ruptureAngleDeg, 54.484, 0.001, "closed equilibrium matches Milankovitch rupture angle");
  closeTo(closed.h, 0.620881, 1e-5, "closed equilibrium matches Milankovitch thrust");
  closeTo(centerline.eta, 0.107426, 2e-6, "same solver with centerline weight matches CCR t/R");
  closeTo(centerline.ruptureAngleDeg, 54.4963, 0.001, "same solver with centerline weight matches CCR rupture angle");
  closeTo(centerline.h, 0.621772, 1e-5, "same solver with centerline weight matches CCR thrust");
  ok(closed.equilibriumResidual < 1e-12, "closed equilibrium equations mutually agree");
  ok(centerline.equilibriumResidual < 1e-12, "centerline equilibrium equations mutually agree");
  const rho0 = 1 + closed.eta / 2;
  const radiusAt = (phi) => {
    if (phi === 0) return rho0;
    const oneMinusCos = 2 * Math.sin(phi / 2) * Math.sin(phi / 2);
    return (closed.h * rho0 + closed.weightFactor * oneMinusCos) / (closed.h * Math.cos(phi) + phi * Math.sin(phi));
  };
  closeTo(radiusAt(closed.beta), 1 - closed.eta / 2, 2e-10, "thrust line touches the haunch intrados");
  closeTo(radiusAt(closed.alpha), rho0, 2e-10, "thrust line touches the springing extrados");
  let largestNormalized = 0;
  for (let i = 0; i <= 720; i += 1) {
    largestNormalized = Math.max(largestNormalized, Math.abs(radiusAt(closed.alpha * i / 720) - 1));
  }
  closeTo(largestNormalized, closed.eta / 2, 2e-10, "continuous thrust line stays within the solved ring");
  const errors = rows.map((row) => Math.abs(row.eta - closed.eta));
  console.log("SEMICIRCULAR_LIMIT_CONVERGENCE " + rows.map((row) => row.divisions + ":" + row.eta.toFixed(9)).join(" "));
  for (let i = 1; i < errors.length; i += 1) {
    ok(errors[i] < errors[i - 1], "division row error decreases at step " + i);
  }
  ok(errors[errors.length - 1] < 1e-6, "finest minimax division within 1e-6 of equilibrium");
  closeTo(rows[rows.length - 1].eta, closed.eta, 6e-7, "finest numerical t/R agrees with equilibrium");
  closeTo(rows[rows.length - 1].h, closed.h, 2e-6, "finest numerical thrust agrees with equilibrium");
  for (const row of rows) {
    equal(row.weightModel, "milankovitch", "row weight model exact");
    ok(row.h > 0 && row.rho0OverR > 1, "row thrust parameters physical");
  }
});

test("semicircular minimum thickness is computed by limit equilibrium, not calibrated to a constant", () => {
  // Published references for this check: Milankovitch's closed-form solution with the
  // true weight distribution gives t/R = 0.107478 with rupture near 54.48 deg, as
  // quoted by Forgacs, Sarhosis and Bagi, "Minimum thickness of semi-circular skewed
  // masonry arches" (White Rose eprints 144597). The centerline-only CCR model gives
  // t/R = 0.107426. The engine uses the annular-ring center of gravity, so it must
  // compute the Milankovitch value itself instead of scaling to a hardcoded constant.
  const input = Engine.normalizeInputs({ span: 12, rise: 6, voussoirCount: 17, thickness: 0.72, depth: 0.8, liveLoadKn: 0 });
  const roman = Engine.analyzeProfile("semicircular", input);
  equal(roman.thrust.polar.calibration, undefined, "polar fit reports no calibration scaling");
  notEqual(roman.audit.minimumThicknessOverR, Engine.CONSTANTS.milankovitchSemicircularTOverR, "computed t/R is not copied from the reference constant");
  closeTo(roman.audit.minimumThicknessOverR, 0.10748, 1e-3, "computed t/R within 1e-3 of the published Milankovitch value 0.10748");
  closeTo(roman.audit.minimumThicknessM, 2 * roman.thrust.maxAbsEccentricityM, 1e-12, "minimum thickness derives from the computed eccentricity");
});

test("brief prints the Milankovitch reference and no Couplet-Heyman label", () => {
  const input = Engine.normalizeInputs({ span: 12, rise: 6, voussoirCount: 17, thickness: 0.72, depth: 0.8, liveLoadKn: 0 });
  const analysis = Engine.analyzeProfile("semicircular", input);
  const markdown = Engine.createMarkdownBrief(analysis);
  ok(markdown.includes("Reference Milankovitch semicircular solution"), "brief names the Milankovitch reference");
  ok(markdown.includes("0.107478"), "brief prints the Milankovitch t/R value");
  ok(markdown.includes("54.48"), "brief prints the Milankovitch rupture angle");
  ok(!markdown.includes("Couplet-Heyman"), "brief carries no Couplet-Heyman label");
});

test("asymmetric live load shifts funicular polygon while preserving vertical statics", () => {
  const model = cachedArch("asymmetric-point-load-shift");
  const analysis = model.profiles.catenary;
  equal(analysis.input.liveLoadKn, 180, "live load exact");
  equal(analysis.input.loadX, 6, "quarter span load position exact");
  closeTo(analysis.load.reactionLeftKn + analysis.load.reactionRightKn, analysis.load.totalLoadKn, 1e-9, "loaded reaction sum exact");
  ok(analysis.load.reactionRightKn > analysis.load.reactionLeftKn, "positive x load increases right reaction");
  const selfHalf = analysis.load.selfWeightKn / 2;
  closeTo(analysis.load.reactionLeftKn, selfHalf + 45, 1e-8, "left live reaction quarter exact");
  closeTo(analysis.load.reactionRightKn, selfHalf + 135, 1e-8, "right live reaction three quarters exact");
  ok(Math.abs(analysis.thrust.beta) > 1e-8, "linear funicular term nonzero for asymmetric load");
  let asymmetry = 0;
  const sections = analysis.thrust.sections;
  for (let i = 0; i < sections.length; i += 1) {
    asymmetry = Math.max(asymmetry, Math.abs(sections[i].eccentricityM - sections[sections.length - 1 - i].eccentricityM));
  }
  ok(asymmetry > 0.01, "eccentricity polygon is measurably asymmetric");
  ok(analysis.audit.minimumThicknessM > 0, "live-load minimum thickness positive");
  ok(["MIDDLE_THIRD_OK", "CRACKED_STABLE", "HINGE_COLLAPSE"].includes(analysis.audit.overallStatus), "loaded status enumerable");
  ok(analysis.thrust.method.includes("minimax"), "loaded thrust uses minimax fit");
});

test("all curated presets produce coherent rings, voussoir masses, and model comparison data", () => {
  for (const preset of Engine.PRESETS) {
    const model = cachedArch(preset.key);
    equal(model.input.span, preset.span, preset.key + " span preserved");
    equal(model.input.rise, preset.rise, preset.key + " rise preserved");
    equal(model.input.voussoirCount, preset.voussoirCount, preset.key + " voussoir count preserved");
    equal(model.input.profile, preset.profile, preset.key + " selected profile preserved");
    deepEqual(Object.keys(model.profiles), ["catenary", "parabolic", "semicircular", "pointedGothic"], preset.key + " four comparison profiles");
    equal(model.comparison.length, 4, preset.key + " four comparison rows");
    const analysis = model.analysis;
    equal(analysis.ring.voussoirs.length, preset.voussoirCount, preset.key + " ring voussoir count");
    equal(analysis.ring.joints.length, preset.voussoirCount + 1, preset.key + " ring joint count");
    equal(analysis.ring.voussoirs[analysis.ring.keystoneIndex].isKeystone, true, preset.key + " central keystone exists");
    closeTo(analysis.ring.joints[0].y, 0, 1e-10, preset.key + " left springing joint");
    closeTo(analysis.ring.joints[analysis.ring.joints.length - 1].y, 0, 1e-10, preset.key + " right springing joint");
    ok(analysis.geometry.arcLengthM >= Math.hypot(preset.span, preset.rise), preset.key + " arc length exceeds chord");
    ok(analysis.load.selfWeightKn > 0, preset.key + " self weight positive");
    closeTo(analysis.load.reactionLeftKn + analysis.load.reactionRightKn, analysis.load.totalLoadKn, 1e-8, preset.key + " vertical statics");
    ok(Number.isFinite(analysis.load.horizontalThrustKn), preset.key + " finite horizontal thrust");
    ok(analysis.audit.geometricSafetyFactor >= 0, preset.key + " nonnegative GSF");
    let massSum = 0;
    for (const voussoir of analysis.ring.voussoirs) {
      ok(Number.isFinite(voussoir.massKg) && voussoir.massKg > 0, preset.key + " " + voussoir.id + " positive finite mass");
      ok(voussoir.innerArcMm > 0 && voussoir.outerArcMm >= voussoir.innerArcMm, preset.key + " " + voussoir.id + " ordered template arcs");
      massSum += voussoir.massKg;
    }
    closeTo(massSum, analysis.ring.totalMassKg, 1e-8, preset.key + " mass schedule sum");
  }
});

test("SVG CSV Markdown and strict JSON exporters are deterministic and fabrication ready", () => {
  const model = cachedArch("brick-keystone-workshop");
  const analysis = model.analysis;
  const svg = Engine.generateSvgBlueprint(analysis);
  const svgAgain = Engine.generateSvgBlueprint(analysis);
  equal(svg, svgAgain, "svg deterministic byte for byte");
  ok(svg.startsWith("<svg"), "svg root starts exactly");
  ok(svg.includes("mm\" height"), "svg uses mm units");
  ok(svg.includes("voussoir cut templates"), "svg includes cut template label");
  ok(svg.includes("V08"), "svg labels central keystone V08");
  ok(svg.includes("MIDDLE_THIRD"), "svg includes audit status");
  assertXmlWellFormed(svg);
  const insecure = [104, 116, 116, 112, 58, 47, 47];
  const secure = [104, 116, 116, 112, 115, 58, 47, 47];
  const svgBuffer = Buffer.from(svg, "utf8");
  ok(!containsSequence(svgBuffer, insecure), "svg has no insecure web scheme");
  ok(!containsSequence(svgBuffer, secure), "svg has no secure web scheme");

  const csv = Engine.voussoirsToCSV(analysis);
  const lines = csv.trimEnd().split("\n");
  equal(lines[0], "VoussoirID,AngleDeg,InnerArc_mm,OuterArc_mm,Mass_kg,AxialThrust_kN,EccentricityRatio", "csv header exact");
  equal(lines.length, analysis.ring.voussoirs.length + 1, "csv row count exact");
  for (let i = 1; i < lines.length; i += 1) {
    const cells = lines[i].split(",");
    equal(cells.length, 7, "csv row width " + i);
    ok(Number(cells[1]) <= 90 && Number(cells[1]) >= -90, "csv angle finite range " + i);
    ok(Number(cells[2]) > 0, "csv inner arc positive " + i);
    ok(Number(cells[3]) >= Number(cells[2]), "csv outer arc ordered " + i);
    ok(Number(cells[4]) > 0, "csv mass positive " + i);
    ok(Number(cells[5]) > 0, "csv axial positive " + i);
  }
  for (const hostile of ["=1+1", "+2+2", "-3+3", "@SUM(1)", " =cmd", "\t=cmd"]) {
    ok(Engine.csvCell(hostile).startsWith("'"), "csv formula injection prefixed");
  }
  equal(Engine.csvCell('plain " quote'), '"plain "" quote"', "csv quote escaping exact");

  const markdown = Engine.createMarkdownBrief(analysis);
  ok(markdown.includes("# CatenaryArchVault masonry engineering brief"), "markdown title");
  ok(markdown.includes("## Hooke and Heyman audit"), "markdown audit heading");
  ok(markdown.includes("## Voussoir cut list"), "markdown cut list heading");
  ok(markdown.includes("| V08 |"), "markdown keystone row");
  ok(markdown.includes("Robert Hooke"), "markdown Hooke attribution");
  equal(Engine.createMarkdownBrief(analysis), markdown, "markdown deterministic");

  const workspaceText = Engine.serializeWorkspace(analysis.input);
  const workspace = Engine.parseWorkspace(workspaceText);
  deepEqual(workspace.inputs, analysis.input, "strict workspace roundtrip exact");
  equal(Engine.serializeWorkspace(analysis.input), workspaceText, "workspace serialization deterministic");
  const badPayloads = [
    "not json",
    "[]",
    "{}",
    JSON.stringify({ schema: "wrong", schemaVersion: 1, inputs: {} }),
    JSON.stringify({ schema: "catenaryarchvault-workspace", schemaVersion: 2, inputs: {} }),
    JSON.stringify({ schema: "catenaryarchvault-workspace", schemaVersion: 1, application: "wrong", inputs: {} }),
    JSON.stringify({ schema: "catenaryarchvault-workspace", schemaVersion: 1, application: "CatenaryArchVault", inputs: Object.assign({}, analysis.input, { span: "12" }) }),
    JSON.stringify({ schema: "catenaryarchvault-workspace", schemaVersion: 1, application: "CatenaryArchVault", inputs: Object.assign({}, analysis.input, { voussoirCount: 8 }) })
  ];
  for (const payload of badPayloads) {
    throwsCounting(() => Engine.parseWorkspace(payload), undefined, "strict workspace rejects malformed payload");
  }
});

test("deterministic fuzzing preserves catenary exactness, equilibrium, and superiority", () => {
  const rng = makeRng(0xcafe2027);
  const stoneTypes = ["limestone", "granite", "brick", "travertine"];
  for (let i = 0; i < 28; i += 1) {
    const span = 1 + 70 * rng();
    const rise = 0.3 + 40 * rng();
    const input = Engine.normalizeInputs({
      span,
      rise,
      voussoirCount: 7 + 2 * Math.floor(rng() * 18),
      thickness: 0.05 + 0.7 * rng(),
      depth: 0.1 + 1.2 * rng(),
      stoneType: stoneTypes[i % stoneTypes.length],
      liveLoadKn: 0,
      loadX: 0,
      taperRatio: 1,
      profile: "catenary"
    });
    const label = "fuzz " + i;
    ok(Engine.validateInputs(input).ok, label + " validates");
    const solution = Engine.solveCatenaryParameter(input.span, input.rise);
    ok(solution.absResidual < 1e-12, label + " Newton residual");
    const catenary = Engine.analyzeProfile("catenary", input);
    const roman = Engine.analyzeProfile("semicircular", input);
    equal(catenary.thrust.maxAbsEccentricityM, 0, label + " exact zero eccentricity");
    closeTo(catenary.load.reactionLeftKn + catenary.load.reactionRightKn, catenary.load.totalLoadKn, 1e-8, label + " reaction sum");
    equal(catenary.audit.overallStatus, "MIDDLE_THIRD_OK", label + " catenary kernel status");
    ok(catenary.audit.geometricSafetyFactor >= roman.audit.geometricSafetyFactor, label + " catenary GSF dominates");
    ok(Number.isFinite(roman.audit.minimumThicknessM), label + " roman finite minimum");
    ok(roman.ring.voussoirs.every((voussoir) => Number.isFinite(voussoir.massKg)), label + " roman finite masses");
  }

  for (let i = 0; i < 5; i += 1) {
    const span = 12 + 4 * i;
    const rise = 4 + i;
    const input = Engine.normalizeInputs({
      span,
      rise,
      voussoirCount: 15,
      thickness: 0.4 + 0.05 * i,
      depth: 1.2,
      stoneType: "granite",
      liveLoadKn: 30 + 20 * i,
      loadX: -span / 4,
      profile: "catenary"
    });
    const loaded = Engine.analyzeProfile("catenary", input);
    closeTo(loaded.load.reactionLeftKn + loaded.load.reactionRightKn, loaded.load.totalLoadKn, 1e-8, "loaded fuzz reaction sum " + i);
    ok(loaded.load.reactionLeftKn > loaded.load.reactionRightKn, "negative x load increases left reaction " + i);
    ok(loaded.thrust.maxAbsEccentricityM > 0, "loaded catenary nonzero eccentricity " + i);
    ok(loaded.audit.minimumThicknessM > 0, "loaded minimum thickness positive " + i);
    ok(Number.isFinite(loaded.audit.geometricSafetyFactor), "loaded finite GSF " + i);
  }
});

test("offline PWA files, generated icons, and byte hygiene are exact", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, "manifest.webmanifest"), "utf8"));
  equal(manifest.display, "standalone", "manifest standalone");
  equal(manifest.start_url, "./", "manifest relative start");
  equal(manifest.scope, "./", "manifest relative scope");
  equal(manifest.icons.length, 2, "two manifest icons");
  for (const icon of manifest.icons) {
    ok(icon.src.startsWith("./"), "relative icon path " + icon.sizes);
  }
  for (const [iconPath, size] of [["assets/icon-192.png", 192], ["assets/icon-512.png", 512]]) {
    const buffer = fs.readFileSync(path.join(projectRoot, iconPath));
    equal(buffer[0], 0x89, "png signature first byte " + size);
    equal(buffer[1], 0x50, "png signature second byte " + size);
    equal(buffer.readUInt32BE(16), size, "png width " + size);
    equal(buffer.readUInt32BE(20), size, "png height " + size);
  }
  const worker = fs.readFileSync(path.join(projectRoot, "sw.js"), "utf8");
  for (const asset of ["./index.html", "./styles.css", "./src/app.js", "./src/catenaryarchvault_engine.js", "./assets/icon-192.png"]) {
    ok(worker.includes('"' + asset + '"'), "service worker caches " + asset);
  }
  ok(worker.includes('"catenaryarchvault-v2"'), "service worker cache name raised to v2");
  ok(!worker.includes('"/'), "service worker uses no root absolute path");
  const html = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  ok(html.includes("./src/app.js"), "html includes app");
  ok(html.includes("./src/catenaryarchvault_engine.js"), "html includes engine");
  ok(html.includes("./styles.css"), "html includes root stylesheet");
  ok(html.includes("./manifest.webmanifest"), "html includes manifest");

  const packageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"));
  deepEqual(packageJson.dependencies, {}, "zero dependencies");
  deepEqual(packageJson.devDependencies, {}, "zero dev dependencies");
  equal(packageJson.scripts.test, "node --test tests/catenaryarchvault.test.mjs", "test script exact");
  equal(packageJson.scripts.check, "node scripts/check.js", "check script exact");

  const insecure = Buffer.from([104, 116, 116, 112, 58, 47, 47]);
  const secure = Buffer.from([104, 116, 116, 112, 115, 58, 47, 47]);
  const emDash = Buffer.from([0xe2, 0x80, 0x94]);
  const enDash = Buffer.from([0xe2, 0x80, 0x93]);
  const files = [];
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(full);
    }
  }
  walk(projectRoot);
  files.sort();
  ok(files.length >= 10, "project file count sane");
  for (const file of files) {
    const relative = path.relative(projectRoot, file);
    const buffer = fs.readFileSync(file);
    ok(!containsSequence(buffer, insecure), "no insecure web scheme bytes " + relative);
    ok(!containsSequence(buffer, secure), "no secure web scheme bytes " + relative);
    ok(!containsSequence(buffer, emDash), "no em dash bytes " + relative);
    ok(!containsSequence(buffer, enDash), "no en dash bytes " + relative);
  }
});

test("deterministic assertion count", () => {
  ok(assertionCount >= 1500, "at least 1500 deterministic assertions");
  console.log("EXACT_ASSERTION_COUNT " + assertionCount);
});
