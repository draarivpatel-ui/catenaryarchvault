(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    module.exports.VERSION = api.VERSION;
    module.exports.CONSTANTS = api.CONSTANTS;
    module.exports.STONE_DENSITIES = api.STONE_DENSITIES;
    module.exports.PROFILE_TYPES = api.PROFILE_TYPES;
    module.exports.DEFAULT_INPUTS = api.DEFAULT_INPUTS;
    module.exports.PRESETS = api.PRESETS;
    module.exports.clamp = api.clamp;
    module.exports.normalizeInputs = api.normalizeInputs;
    module.exports.validateInputs = api.validateInputs;
    module.exports.solveCatenaryParameter = api.solveCatenaryParameter;
    module.exports.catenaryY = api.catenaryY;
    module.exports.catenaryArcLength = api.catenaryArcLength;
    module.exports.catenaryArcLengthQuadrature = api.catenaryArcLengthQuadrature;
    module.exports.catenarySpringingAngle = api.catenarySpringingAngle;
    module.exports.catenaryHorizontalThrust = api.catenaryHorizontalThrust;
    module.exports.catenaryAxialCompression = api.catenaryAxialCompression;
    module.exports.solveWeightedCatenary = api.solveWeightedCatenary;
    module.exports.createProfile = api.createProfile;
    module.exports.generateVoussoirRing = api.generateVoussoirRing;
    module.exports.fitThrustLine = api.fitThrustLine;
    module.exports.solveCircularArchLimit = api.solveCircularArchLimit;
    module.exports.computeCircularArchLimitNumerically = api.computeCircularArchLimitNumerically;
    module.exports.computeCircularArchLimitConvergence = api.computeCircularArchLimitConvergence;
    module.exports.analyzeProfile = api.analyzeProfile;
    module.exports.analyzeArch = api.analyzeArch;
    module.exports.compareArchProfiles = api.compareArchProfiles;
    module.exports.computeRiseSweep = api.computeRiseSweep;
    module.exports.createHookeMirror = api.createHookeMirror;
    module.exports.csvCell = api.csvCell;
    module.exports.voussoirsToCSV = api.voussoirsToCSV;
    module.exports.generateSvgBlueprint = api.generateSvgBlueprint;
    module.exports.createMarkdownBrief = api.createMarkdownBrief;
    module.exports.createWorkspace = api.createWorkspace;
    module.exports.serializeWorkspace = api.serializeWorkspace;
    module.exports.parseWorkspace = api.parseWorkspace;
  }
  Object.freeze(api);
  if (root && root.window) {
    root.window.CatenaryArchVaultEngine = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "1.0.0";

  const CONSTANTS = Object.freeze({
    gravity: 9.80665,
    // Published reference values for the full semicircular masonry arch under self
    // weight with no live load, printed in the brief as references only. Couplet
    // (1730) gives t/R = 0.101 with rupture near 45 deg. Heyman's centerline
    // tangent-force approximation gives t/R = 0.105965 with rupture near 58.829 deg.
    // Cocchetti, Colasante and Rizzi correct that tangency condition for the same
    // centerline weight model and give t/R = 0.107426 with rupture near 54.496 deg.
    // Milankovitch accounts for the annular ring's true center of gravity and gives
    // t/R = 0.107478 with rupture near 54.484 deg, as tabulated by Cocchetti,
    // Colasante and Rizzi and quoted by Forgacs, Sarhosis and Bagi (White Rose
    // eprints 144597). The engine uses the Milankovitch weight model and solves the
    // five-hinge equilibrium itself instead of scaling results to these constants.
    milankovitchSemicircularTOverR: 0.107478,
    milankovitchSemicircularRuptureDeg: 54.48,
    // Kept for compatibility. It is Heyman's centerline thrust ratio and is not used.
    semicircularHorizontalThrustRatio: 0.621113,
    newtonTolerance: 1e-12,
    middleThirdFraction: 1 / 6,
    halfThicknessFraction: 1 / 2,
    geometricSafetyCap: 1e9
  });

  const STONE_DENSITIES = Object.freeze({
    limestone: 2400,
    granite: 2650,
    brick: 1850,
    travertine: 2200
  });

  const PROFILE_TYPES = Object.freeze([
    "catenary",
    "parabolic",
    "semicircular",
    "pointedGothic"
  ]);

  const PROFILE_LABELS = Object.freeze({
    catenary: "Inverted catenary",
    parabolic: "Parabolic",
    semicircular: "Semicircular Roman",
    pointedGothic: "Pointed Gothic"
  });

  const DEFAULT_INPUTS = Object.freeze({
    scenarioName: "custom funicular masonry study",
    span: 12,
    rise: 6,
    voussoirCount: 15,
    thickness: 0.45,
    depth: 0.65,
    stoneType: "limestone",
    densityKgM3: 2400,
    liveLoadKn: 0,
    loadX: 0,
    taperRatio: 1,
    profile: "catenary"
  });

  function makePresets() {
    return Object.freeze([
      Object.freeze({
        key: "gaudi-sagrada-catenary",
        title: "Gaudi Sagrada catenary",
        span: 18,
        rise: 24,
        voussoirCount: 21,
        thickness: 0.38,
        depth: 0.45,
        stoneType: "limestone",
        liveLoadKn: 0,
        loadX: 0,
        taperRatio: 1,
        profile: "catenary",
        note: "Slender high inverted hanging-chain arch with a zero-tension ideal thrust line."
      }),
      Object.freeze({
        key: "st-louis-gateway-weighted",
        title: "St Louis Gateway weighted catenary",
        span: 192,
        rise: 192,
        voussoirCount: 31,
        thickness: 0.72,
        depth: 1.2,
        stoneType: "granite",
        liveLoadKn: 0,
        loadX: 0,
        taperRatio: 0.34,
        profile: "catenary",
        note: "Equal span and rise weighted catenary with a crown-to-base thickness ratio of 0.34."
      }),
      Object.freeze({
        key: "roman-semicircular-middle-third",
        title: "Roman semicircular middle-third audit",
        span: 12,
        rise: 6,
        voussoirCount: 17,
        thickness: 0.72,
        depth: 0.8,
        stoneType: "travertine",
        liveLoadKn: 0,
        loadX: 0,
        taperRatio: 1,
        profile: "semicircular",
        note: "Classical Roman arch with enough thickness to keep the optimized thrust zone near the kernel."
      }),
      Object.freeze({
        key: "thin-roman-collapse-limit",
        title: "Thin Roman collapse limit",
        span: 12,
        rise: 6,
        voussoirCount: 17,
        thickness: 0.57,
        depth: 0.8,
        stoneType: "limestone",
        liveLoadKn: 0,
        loadX: 0,
        taperRatio: 1,
        profile: "semicircular",
        note: "t/R is 0.095, below the semicircular minimum thickness of Couplet (0.101), Heyman (0.106) and Milankovitch (0.107)."
      }),
      Object.freeze({
        key: "asymmetric-point-load-shift",
        title: "Asymmetric point-load shift",
        span: 24,
        rise: 7,
        voussoirCount: 25,
        thickness: 0.62,
        depth: 3.2,
        stoneType: "granite",
        liveLoadKn: 180,
        loadX: 6,
        taperRatio: 1,
        profile: "catenary",
        note: "Stone bridge arch with a heavy live load at the quarter span shifting the funicular polygon."
      }),
      Object.freeze({
        key: "brick-keystone-workshop",
        title: "Brick keystone workshop",
        span: 2.4,
        rise: 1.4,
        voussoirCount: 15,
        thickness: 0.11,
        depth: 0.22,
        stoneType: "brick",
        liveLoadKn: 0,
        loadX: 0,
        taperRatio: 1,
        profile: "catenary",
        note: "Backyard brick oven or doorway arch with a fifteen-voussoir mm cut template."
      })
    ]);
  }

  const PRESETS = makePresets();

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  function finiteOr(value, fallback) {
    return Number.isFinite(value) ? Number(value) : fallback;
  }

  function formatNumber(value, digits) {
    if (!Number.isFinite(value)) return "0";
    const fixed = Number(value).toFixed(digits);
    return fixed.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
  }

  function coshm1(x) {
    const s = Math.sinh(x / 2);
    return 2 * s * s;
  }

  function stoneDensityFor(stoneType) {
    return STONE_DENSITIES[stoneType] || STONE_DENSITIES.limestone;
  }

  function normalizeProfile(value) {
    const text = String(value || "catenary");
    const aliases = {
      catenary: "catenary",
      invertedcatenary: "catenary",
      parabolic: "parabolic",
      parabola: "parabolic",
      semicircular: "semicircular",
      roman: "semicircular",
      semicircularroman: "semicircular",
      pointedgothic: "pointedGothic",
      "pointed-gothic": "pointedGothic",
      gothic: "pointedGothic"
    };
    return aliases[text.replace(/\s+/g, "").toLowerCase()] || aliases[text.toLowerCase()] || "catenary";
  }

  function normalizeInputs(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const firstDefined = (...values) => values.find((value) => value !== undefined);
    const stoneType = String(firstDefined(source.stoneType, source.stone, DEFAULT_INPUTS.stoneType)).toLowerCase();
    const densityFallback = stoneDensityFor(STONE_DENSITIES[stoneType] ? stoneType : "limestone");
    const density = finiteOr(firstDefined(source.densityKgM3, source.rhoStone, source.rho_stone), densityFallback);
    const normalized = {
      scenarioName: String(firstDefined(source.scenarioName, source.name, DEFAULT_INPUTS.scenarioName)).slice(0, 120),
      span: finiteOr(firstDefined(source.span, source.L), DEFAULT_INPUTS.span),
      rise: finiteOr(firstDefined(source.rise, source.H), DEFAULT_INPUTS.rise),
      voussoirCount: finiteOr(firstDefined(source.voussoirCount, source.voussoirs, source.N), DEFAULT_INPUTS.voussoirCount),
      thickness: finiteOr(firstDefined(source.thickness, source.radialThickness, source.t), DEFAULT_INPUTS.thickness),
      depth: finiteOr(firstDefined(source.depth, source.b), DEFAULT_INPUTS.depth),
      stoneType: STONE_DENSITIES[stoneType] ? stoneType : "limestone",
      densityKgM3: density,
      liveLoadKn: Math.max(0, finiteOr(firstDefined(source.liveLoadKn, source.liveLoad, source.pLive, source.P_live), DEFAULT_INPUTS.liveLoadKn)),
      loadX: finiteOr(firstDefined(source.loadX, source.xLoad, source.x_load), DEFAULT_INPUTS.loadX),
      taperRatio: finiteOr(firstDefined(source.taperRatio, source.rTaper, source.r_taper), DEFAULT_INPUTS.taperRatio),
      profile: normalizeProfile(source.profile)
    };
    return normalized;
  }

  function validateInputs(raw) {
    const input = normalizeInputs(raw);
    const source = raw && typeof raw === "object" ? raw : {};
    const errors = [];
    const warnings = [];
    for (const name of ["span", "rise", "voussoirCount", "thickness", "depth", "densityKgM3", "liveLoadKn", "loadX", "taperRatio"]) {
      if (source[name] !== undefined && !Number.isFinite(Number(source[name]))) errors.push(name + " must be numeric");
    }
    function range(name, value, low, high) {
      if (!Number.isFinite(value) || value < low || value > high) {
        errors.push(name + " must be finite and within [" + low + ", " + high + "]");
      }
    }
    range("span", input.span, 1, 200);
    range("rise", input.rise, 0.3, 200);
    range("thickness", input.thickness, 0.02, 5);
    range("depth", input.depth, 0.05, 8);
    range("densityKgM3", input.densityKgM3, 1200, 3200);
    range("liveLoadKn", input.liveLoadKn, 0, 5000);
    range("taperRatio", input.taperRatio, 0.1, 1);
    if (!Number.isInteger(input.voussoirCount) || input.voussoirCount < 7 || input.voussoirCount > 41 || input.voussoirCount % 2 !== 1) {
      errors.push("voussoirCount must be an odd integer from 7 to 41");
    }
    if (Number.isFinite(input.span) && Math.abs(input.loadX) > input.span / 2 + 1e-12) {
      errors.push("loadX must lie within the arch springing span");
    }
    if (!PROFILE_TYPES.includes(input.profile)) {
      errors.push("profile must be one of " + PROFILE_TYPES.join(", "));
    }
    if (input.thickness > input.span / 4) {
      warnings.push("radial thickness is unusually large relative to span");
    }
    if (input.liveLoadKn > 0 && Math.abs(input.loadX) < 1e-12) {
      warnings.push("live load is at the crown and does not shift the funicular polygon horizontally");
    }
    return { ok: errors.length === 0, errors, warnings, input };
  }

  function requireValidInputs(raw) {
    const validation = validateInputs(raw);
    if (!validation.ok) {
      throw new Error("Invalid CatenaryArchVault inputs: " + validation.errors.join("; "));
    }
    return validation.input;
  }

  function solveCatenaryParameter(span, rise) {
    const L = finiteOr(span, NaN);
    const H = finiteOr(rise, NaN);
    if (!Number.isFinite(L) || !Number.isFinite(H) || L < 1 || L > 200 || H < 0.3 || H > 200) {
      throw new Error("span and rise must be inside the validated catenary domain");
    }
    function f(a) {
      const u = L / (2 * a);
      return a * coshm1(u) - H;
    }
    function fp(a) {
      const u = L / (2 * a);
      return coshm1(u) - u * Math.sinh(u);
    }
    let low = Math.max(L * L / (16 * H), 1e-12);
    while (f(low) < 0) {
      low /= 2;
      if (low < 1e-12) {
        low = 1e-12;
        break;
      }
    }
    let high = Math.max(low * 2, L * L / (8 * H));
    let expansion = 0;
    while (f(high) > 0 && expansion < 200) {
      high *= 2;
      expansion += 1;
    }
    let a = Math.max(low * 1.25, Math.min(high * 0.75, (low + high) / 2));
    let residual = f(a);
    let iterations = 0;
    for (let i = 0; i < 100; i += 1) {
      iterations = i + 1;
      residual = f(a);
      if (Math.abs(residual) < CONSTANTS.newtonTolerance) break;
      const derivative = fp(a);
      let next = a - residual / derivative;
      if (!Number.isFinite(next) || next <= low || next >= high) {
        next = (low + high) / 2;
      }
      if (f(next) >= 0) low = next;
      else high = next;
      a = next;
    }
    residual = f(a);
    const u = L / (2 * a);
    return {
      a,
      span: L,
      rise: H,
      residual,
      absResidual: Math.abs(residual),
      iterations,
      u,
      converged: Math.abs(residual) < CONSTANTS.newtonTolerance
    };
  }

  function catenaryY(x, spanOrSolution, rise) {
    const solution = typeof spanOrSolution === "object" ? spanOrSolution : solveCatenaryParameter(spanOrSolution, rise);
    return solution.rise - solution.a * coshm1(x / solution.a);
  }

  function catenaryArcLength(spanOrSolution, rise) {
    const solution = typeof spanOrSolution === "object" ? spanOrSolution : solveCatenaryParameter(spanOrSolution, rise);
    return 2 * solution.a * Math.sinh(solution.span / (2 * solution.a));
  }

  function catenaryArcLengthQuadrature(span, rise, intervals) {
    const solution = solveCatenaryParameter(span, rise);
    let n = Math.max(128, Math.floor(intervals || 4096));
    if (n % 2 === 1) n += 1;
    const half = span / 2;
    const h = span / n;
    let sum = 0;
    for (let i = 0; i <= n; i += 1) {
      const x = -half + i * h;
      const weight = i === 0 || i === n ? 1 : (i % 2 === 0 ? 2 : 4);
      sum += weight * Math.cosh(x / solution.a);
    }
    return sum * h / 3;
  }

  function catenarySpringingAngle(spanOrSolution, rise) {
    const solution = typeof spanOrSolution === "object" ? spanOrSolution : solveCatenaryParameter(spanOrSolution, rise);
    return Math.atan(Math.sinh(solution.span / (2 * solution.a)));
  }

  function lineWeightKnM(thickness, depth, densityKgM3) {
    return densityKgM3 * CONSTANTS.gravity * thickness * depth / 1000;
  }

  function catenaryHorizontalThrust(spanOrSolution, rise, lineWeight) {
    const solution = typeof spanOrSolution === "object" ? spanOrSolution : solveCatenaryParameter(spanOrSolution, rise);
    return finiteOr(lineWeight, 1) * solution.a;
  }

  function catenaryAxialCompression(x, spanOrSolution, rise, lineWeight) {
    const solution = typeof spanOrSolution === "object" ? spanOrSolution : solveCatenaryParameter(spanOrSolution, rise);
    const horizontal = catenaryHorizontalThrust(solution, undefined, lineWeight);
    return horizontal * Math.cosh(x / solution.a);
  }

  const weightedCache = new Map();

  function integrateWeightedHalf(a0, span, rise, taperRatio, steps, keepSamples) {
    const massFactor = (z) => taperRatio + (1 - taperRatio) * clamp(z / rise, 0, 1);
    const m0 = taperRatio;
    const slopeScale = Math.sqrt(Math.max(1e-30, 2 * m0 * rise / a0));
    const u0 = 1e-7;
    let u = u0;
    let p = slopeScale * u;
    let x = 2 * rise * u / slopeScale;
    const xs = keepSamples ? [0] : null;
    const zs = keepSamples ? [0] : null;
    const ps = keepSamples ? [0] : null;
    function derivatives(uValue, xValue, pValue) {
      const zValue = rise * uValue * uValue;
      const mass = massFactor(zValue);
      const root = Math.sqrt(1 + pValue * pValue);
      const safeP = Math.max(1e-14, pValue);
      return {
        dx: 2 * rise * uValue / safeP,
        dp: 2 * rise * uValue * mass * root / (a0 * safeP)
      };
    }
    const du = (1 - u0) / steps;
    for (let i = 0; i < steps; i += 1) {
      const k1 = derivatives(u, x, p);
      const k2 = derivatives(u + du / 2, x + k1.dx * du / 2, p + k1.dp * du / 2);
      const k3 = derivatives(u + du / 2, x + k2.dx * du / 2, p + k2.dp * du / 2);
      const k4 = derivatives(u + du, x + k3.dx * du, p + k3.dp * du);
      x += du * (k1.dx + 2 * k2.dx + 2 * k3.dx + k4.dx) / 6;
      p += du * (k1.dp + 2 * k2.dp + 2 * k3.dp + k4.dp) / 6;
      u += du;
      if (keepSamples) {
        xs.push(x);
        zs.push(rise * u * u);
        ps.push(p);
      }
    }
    return { x, z: rise, p, xs, zs, ps, a0, span, rise, taperRatio };
  }
  function solveWeightedCatenary(span, rise, taperRatio) {
    const r = finiteOr(taperRatio, 1);
    if (Math.abs(r - 1) < 1e-14) {
      const exact = solveCatenaryParameter(span, rise);
      return {
        parameter: exact.a,
        exactParameter: exact.a,
        taperRatio: 1,
        method: "exact-catenary",
        residualSpan: 0,
        residualRise: 0,
        iterations: exact.iterations,
        solution: exact,
        weighted: false
      };
    }
    const key = [span, rise, r].map((v) => Number(v).toPrecision(15)).join("|");
    if (weightedCache.has(key)) return weightedCache.get(key);
    const exact = solveCatenaryParameter(span, rise);
    const targetX = span / 2;
    function terminalX(a0, steps) {
      return integrateWeightedHalf(a0, span, rise, r, steps, false).x;
    }
    let low = exact.a * 0.2;
    let high = exact.a * 5;
    let lowValue = terminalX(low, 720) - targetX;
    let highValue = terminalX(high, 720) - targetX;
    let guard = 0;
    while (lowValue > 0 && guard < 80) {
      high = low;
      low /= 2;
      lowValue = terminalX(low, 720) - targetX;
      guard += 1;
    }
    guard = 0;
    while (highValue < 0 && guard < 80) {
      low = high;
      high *= 2;
      highValue = terminalX(high, 720) - targetX;
      guard += 1;
    }
    let mid = (low + high) / 2;
    let iterations = 0;
    for (let i = 0; i < 56; i += 1) {
      mid = (low + high) / 2;
      const value = terminalX(mid, 720) - targetX;
      iterations = i + 1;
      if (value > 0) high = mid;
      else low = mid;
    }
    const integrated = integrateWeightedHalf(mid, span, rise, r, 720, true);
    const result = {
      parameter: mid,
      exactParameter: exact.a,
      taperRatio: r,
      method: "weighted-rk4-powerline",
      residualSpan: integrated.x - targetX,
      residualRise: integrated.z - rise,
      iterations,
      solution: exact,
      weighted: true,
      halfSamples: {
        x: integrated.xs,
        z: integrated.zs,
        p: integrated.ps
      }
    };
    weightedCache.set(key, result);
    return result;
  }

  function interpolateMonotonic(xs, values, x) {
    if (x <= xs[0]) return values[0];
    if (x >= xs[xs.length - 1]) return values[values.length - 1];
    let low = 0;
    let high = xs.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (xs[mid] <= x) low = mid;
      else high = mid;
    }
    const fraction = (x - xs[low]) / Math.max(1e-30, xs[high] - xs[low]);
    return values[low] + fraction * (values[high] - values[low]);
  }

  function numericalDerivative(profile, x) {
    const half = profile.span / 2;
    const h = Math.max(profile.span * 1e-7, 1e-8);
    if (x <= -half + h) return (profile.yAt(x + h) - profile.yAt(x)) / h;
    if (x >= half - h) return (profile.yAt(x) - profile.yAt(x - h)) / h;
    return (profile.yAt(x + h) - profile.yAt(x - h)) / (2 * h);
  }

  function createProfile(typeInput, span, rise, taperRatio) {
    const type = normalizeProfile(typeInput);
    const L = finiteOr(span, NaN);
    const H = finiteOr(rise, NaN);
    const half = L / 2;
    let yAt;
    let derivativeAt = null;
    let exactArcLength = null;
    let radius = null;
    let phiMax = null;
    let catenary = null;
    let weighted = null;
    let arcPositionAt = null;
    let ellipticalRoman = false;
    if (type === "catenary") {
      catenary = solveCatenaryParameter(L, H);
      weighted = solveWeightedCatenary(L, H, finiteOr(taperRatio, 1));
      if (weighted.weighted) {
        const samples = weighted.halfSamples;
        yAt = (x) => {
          const ax = Math.abs(x);
          if (ax >= half) return 0;
          if (ax <= 0) return H;
          const z = interpolateMonotonic(samples.x, samples.z, ax);
          return clamp(H - z, 0, H);
        };
        derivativeAt = (x) => {
          const ax = Math.abs(x);
          if (ax <= 0) return 0;
          const p = interpolateMonotonic(samples.x, samples.ps || samples.p, Math.min(ax, half));
          return -Math.sign(x) * p;
        };
      } else {
        yAt = (x) => catenaryY(x, catenary);
        derivativeAt = (x) => -Math.sinh(x / catenary.a);
        arcPositionAt = (x) => catenary.a * (Math.sinh(x / catenary.a) + Math.sinh(half / catenary.a));
      }
      exactArcLength = weighted.weighted ? null : catenaryArcLength(catenary);
    } else if (type === "parabolic") {
      yAt = (x) => H * (1 - 4 * x * x / (L * L));
      derivativeAt = (x) => -8 * H * x / (L * L);
      const u = 4 * H / L;
      const k = 8 * H / (L * L);
      const primitive = (x) => x * Math.sqrt(1 + k * k * x * x) / 2 + Math.asinh(k * x) / (2 * k);
      arcPositionAt = (x) => primitive(x) - primitive(-half);
      exactArcLength = half * Math.sqrt(1 + u * u) + Math.asinh(u) / k;
    } else if (type === "semicircular") {
      if (H > half * (1 + 1e-12)) {
        ellipticalRoman = true;
        radius = half;
        yAt = (x) => H * Math.sqrt(Math.max(0, 1 - x * x / (half * half)));
        derivativeAt = (x) => {
          const root = Math.sqrt(Math.max(1e-28, 1 - x * x / (half * half)));
          return -H * x / (half * half * Math.max(1e-14, root));
        };
      } else {
        radius = (H * H + half * half) / (2 * H);
        const centerY = H - radius;
        phiMax = Math.atan2(half, radius - H);
        yAt = (x) => centerY + Math.sqrt(Math.max(0, radius * radius - x * x));
        derivativeAt = (x) => -x / Math.max(1e-14, Math.sqrt(Math.max(1e-28, radius * radius - x * x)));
        arcPositionAt = (x) => radius * (Math.asin(clamp(x / radius, -1, 1)) + Math.asin(clamp(half / radius, -1, 1)));
        exactArcLength = 2 * radius * phiMax;
      }
    } else {
      const d = (H * H - half * half) / L;
      radius = half + d;
      yAt = (x) => {
        const ax = Math.abs(x);
        return Math.sqrt(Math.max(0, radius * radius - (ax + d) * (ax + d)));
      };
      phiMax = Math.acos(clamp(d / radius, -1, 1));
      exactArcLength = 2 * radius * phiMax;
      const halfArc = exactArcLength / 2;
      const crownAngle = Math.asin(clamp(d / radius, -1, 1));
      arcPositionAt = (x) => {
        const ax = Math.abs(x);
        const side = radius * (Math.asin(clamp((ax + d) / radius, -1, 1)) - crownAngle);
        return halfArc + Math.sign(x) * side;
      };
    }
    const profile = {
      type,
      label: PROFILE_LABELS[type],
      span: L,
      rise: H,
      yAt,
      derivativeAt: derivativeAt || null,
      exactArcLength,
      arcPositionAt,
      radius,
      phiMax,
      catenary,
      weighted
    };
    profile.slopeAt = (x) => derivativeAt ? derivativeAt(x) : numericalDerivative(profile, x);
    if (type === "catenary") {
      if (weighted.weighted) {
        const samples = weighted.halfSamples;
        profile.curvatureAt = (x) => {
          const ax = Math.min(half, Math.abs(x));
          const p = interpolateMonotonic(samples.x, samples.ps || samples.p, ax);
          const z = interpolateMonotonic(samples.x, samples.z, ax);
          const mass = weighted.taperRatio + (1 - weighted.taperRatio) * clamp(z / H, 0, 1);
          return mass / Math.max(1e-30, weighted.parameter * (1 + p * p));
        };
      } else {
        profile.curvatureAt = (x) => 1 / Math.max(1e-30, catenary.a * Math.pow(Math.cosh(x / catenary.a), 2));
      }
    } else if (type === "parabolic") {
      profile.curvatureAt = (x) => {
        const slope = profile.slopeAt(x);
        return (8 * H / (L * L)) / Math.pow(1 + slope * slope, 1.5);
      };
    } else if (type === "semicircular" && ellipticalRoman) {
      profile.curvatureAt = (x) => {
        const xc = clamp(x, -half * 0.999999, half * 0.999999);
        const slope = profile.slopeAt(xc);
        const rootTerm = Math.max(1e-14, 1 - xc * xc / (half * half));
        const second = H / (half * half * Math.pow(rootTerm, 1.5));
        return second / Math.pow(1 + slope * slope, 1.5);
      };
    } else {
      profile.curvatureAt = () => 1 / Math.max(1e-30, radius);
    }
    return profile;
  }

  function sampleArcTable(profile, divisions) {
    const n = Math.max(1024, divisions || 4096);
    const half = profile.span / 2;
    const xs = new Array(n + 1);
    const ys = new Array(n + 1);
    const cumulative = new Array(n + 1);
    cumulative[0] = 0;
    for (let i = 0; i <= n; i += 1) {
      xs[i] = -half + profile.span * i / n;
      ys[i] = profile.yAt(xs[i]);
      if (i > 0) {
        cumulative[i] = cumulative[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      }
    }
    return { xs, ys, cumulative, total: cumulative[n], divisions: n };
  }

  function interpolateArcTable(table, arcPosition) {
    const target = clamp(arcPosition, 0, table.total);
    let low = 0;
    let high = table.cumulative.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (table.cumulative[mid] <= target) low = mid;
      else high = mid;
    }
    const spanLength = Math.max(1e-30, table.cumulative[high] - table.cumulative[low]);
    const f = (target - table.cumulative[low]) / spanLength;
    return {
      x: table.xs[low] + f * (table.xs[high] - table.xs[low]),
      y: table.ys[low] + f * (table.ys[high] - table.ys[low])
    };
  }

  function pointAtArcPosition(profile, table, arcPosition) {
    if (!profile.arcPositionAt) return interpolateArcTable(table, arcPosition);
    const half = profile.span / 2;
    if (arcPosition <= 0) return { x: -half, y: 0 };
    if (arcPosition >= profile.exactArcLength) return { x: half, y: 0 };
    let low = -half;
    let high = half;
    for (let iteration = 0; iteration < 80; iteration += 1) {
      const mid = (low + high) / 2;
      if (profile.arcPositionAt(mid) < arcPosition) low = mid;
      else high = mid;
    }
    const x = (low + high) / 2;
    return { x, y: profile.yAt(x) };
  }

  function localThicknessAt(input, profile, y) {
    if (profile.type !== "catenary" || Math.abs(input.taperRatio - 1) < 1e-14) return input.thickness;
    const downFraction = clamp((profile.rise - y) / Math.max(1e-30, profile.rise), 0, 1);
    return input.thickness * (input.taperRatio + (1 - input.taperRatio) * downFraction);
  }

  function generateVoussoirRing(profileInput, inputInput) {
    const input = normalizeInputs(inputInput);
    const profile = typeof profileInput === "string" ? createProfile(profileInput, input.span, input.rise, input.taperRatio) : profileInput;
    const n = input.voussoirCount;
    const table = sampleArcTable(profile, 4096);
    const arcLength = profile.exactArcLength || table.total;
    const joints = [];
    for (let j = 0; j <= n; j += 1) {
      const arcPosition = arcLength * j / n;
      const point = pointAtArcPosition(profile, table, arcPosition);
      if (j === 0) {
        point.x = -input.span / 2;
        point.y = 0;
      } else if (j === n) {
        point.x = input.span / 2;
        point.y = 0;
      }
      const slope = profile.slopeAt(point.x);
      const norm = Math.hypot(1, slope);
      const tangentX = 1 / norm;
      const tangentY = slope / norm;
      const normalX = -tangentY;
      const normalY = tangentX;
      const thicknessHere = localThicknessAt(input, profile, point.y);
      joints.push({
        index: j,
        x: point.x,
        y: point.y,
        arcPosition,
        slope,
        tangentX,
        tangentY,
        normalX,
        normalY,
        thicknessM: thicknessHere,
        normalAngleDeg: Math.atan2(normalY, normalX) * 180 / Math.PI,
        tangentAngleDeg: Math.atan2(tangentY, tangentX) * 180 / Math.PI,
        outer: {
          x: point.x + normalX * thicknessHere / 2,
          y: point.y + normalY * thicknessHere / 2
        },
        inner: {
          x: point.x - normalX * thicknessHere / 2,
          y: point.y - normalY * thicknessHere / 2
        }
      });
    }
    const voussoirs = [];
    const keystoneIndex = (n - 1) / 2;
    for (let i = 0; i < n; i += 1) {
      const left = joints[i];
      const right = joints[i + 1];
      const centerArc = right.arcPosition - left.arcPosition;
      const mid = pointAtArcPosition(profile, table, (left.arcPosition + right.arcPosition) / 2);
      const slope = profile.slopeAt(mid.x);
      const curvature = profile.curvatureAt ? Math.abs(profile.curvatureAt(mid.x)) : 0;
      const thicknessHere = localThicknessAt(input, profile, mid.y);
      const bendCorrection = clamp(curvature * thicknessHere / 2, 0, 0.45);
      const outerArc = centerArc * (1 + bendCorrection);
      const innerArc = centerArc * (1 - bendCorrection);
      const volume = centerArc * thicknessHere * input.depth;
      const mass = volume * input.densityKgM3;
      const norm = Math.hypot(1, slope);
      voussoirs.push({
        id: "V" + String(i + 1).padStart(2, "0"),
        index: i,
        label: i === keystoneIndex ? "keystone" : (i < keystoneIndex ? "left haunch" : "right haunch"),
        isKeystone: i === keystoneIndex,
        pairIndex: Math.abs(i - keystoneIndex),
        xCenter: mid.x,
        yCenter: mid.y,
        slope,
        angleDeg: Math.atan(slope) * 180 / Math.PI,
        normalX: -slope / norm,
        normalY: 1 / norm,
        centerArcM: centerArc,
        centerArcMm: centerArc * 1000,
        innerArcMm: innerArc * 1000,
        outerArcMm: outerArc * 1000,
        radialThicknessM: thicknessHere,
        radialThicknessMm: thicknessHere * 1000,
        depthM: input.depth,
        volumeM3: volume,
        massKg: mass,
        weightKn: mass * CONSTANTS.gravity / 1000,
        leftJointIndex: i,
        rightJointIndex: i + 1,
        polygon: [
          left.inner,
          left.outer,
          right.outer,
          right.inner
        ]
      });
    }
    return {
      profileType: profile.type,
      joints,
      voussoirs,
      arcLengthM: arcLength,
      sampledArcLengthM: table.total,
      keystoneIndex,
      totalMassKg: voussoirs.reduce((sum, voussoir) => sum + voussoir.massKg, 0),
      totalWeightKn: voussoirs.reduce((sum, voussoir) => sum + voussoir.weightKn, 0)
    };
  }

  function solveLinearSystem(matrix, vector) {
    const n = vector.length;
    const a = matrix.map((row) => row.slice());
    const b = vector.slice();
    for (let column = 0; column < n; column += 1) {
      let pivot = column;
      for (let row = column + 1; row < n; row += 1) {
        if (Math.abs(a[row][column]) > Math.abs(a[pivot][column])) pivot = row;
      }
      if (Math.abs(a[pivot][column]) < 1e-13) return null;
      const swapA = a[column];
      a[column] = a[pivot];
      a[pivot] = swapA;
      const swapB = b[column];
      b[column] = b[pivot];
      b[pivot] = swapB;
      const divisor = a[column][column];
      for (let j = column; j < n; j += 1) a[column][j] /= divisor;
      b[column] /= divisor;
      for (let row = 0; row < n; row += 1) {
        if (row === column) continue;
        const factor = a[row][column];
        for (let j = column; j < n; j += 1) a[row][j] -= factor * a[column][j];
        b[row] -= factor * b[column];
      }
    }
    return b;
  }

  function evaluateFitCoefficients(X, Q, ys, c0, c1, c2) {
    const errors = new Array(X.length);
    let maxAbs = 0;
    let sumAbs = 0;
    for (let i = 0; i < X.length; i += 1) {
      const e = c0 + c1 * X[i] + c2 * Q[i] - ys[i];
      errors[i] = e;
      maxAbs = Math.max(maxAbs, Math.abs(e));
      sumAbs += Math.abs(e);
    }
    return { errors, maxAbs, sumAbs };
  }

  function symmetricData(xs, ys, moments) {
    const n = xs.length;
    const xTolerance = Math.max(1e-10, Math.abs(xs[xs.length - 1] - xs[0]) * 1e-11);
    const yScale = Math.max(1, Math.max.apply(null, ys.map(Math.abs)));
    const mScale = Math.max(1, Math.max.apply(null, moments.map(Math.abs)));
    for (let i = 0; i < n; i += 1) {
      const j = n - 1 - i;
      if (Math.abs(xs[i] + xs[j]) > xTolerance) return false;
      if (Math.abs(ys[i] - ys[j]) > yScale * 1e-9) return false;
      if (Math.abs(moments[i] - moments[j]) > mScale * 1e-9) return false;
    }
    return true;
  }

  function fitThrustLine(xs, ys, moments) {
    if (!Array.isArray(xs) || xs.length < 4 || xs.length !== ys.length || xs.length !== moments.length) {
      throw new Error("fitThrustLine requires matching arrays with at least four sections");
    }
    const xScale = Math.max(1e-12, Math.max.apply(null, xs.map(Math.abs)));
    const mScale = Math.max(1e-12, Math.max.apply(null, moments.map(Math.abs)));
    const X = xs.map((x) => x / xScale);
    const Q = moments.map((m) => m / mScale);
    const n = xs.length;
    const symmetric = symmetricData(xs, ys, moments);

    function evaluate(c0, c1, c2) {
      return evaluateFitCoefficients(X, Q, ys, c0, c1, c2);
    }

    function solveActive(indices, signs) {
      const matrix = [];
      const rhs = [];
      for (let row = 0; row < indices.length; row += 1) {
        const i = indices[row];
        if (indices.length === 3) matrix.push([1, Q[i], -signs[row]]);
        else matrix.push([1, X[i], Q[i], -signs[row]]);
        rhs.push(ys[i]);
      }
      const solution = solveLinearSystem(matrix, rhs);
      if (!solution || !solution.every(Number.isFinite)) return null;
      let c0;
      let c1;
      let c2;
      let E;
      if (indices.length === 3) {
        c0 = solution[0];
        c1 = 0;
        c2 = solution[1];
        E = solution[2];
      } else {
        c0 = solution[0];
        c1 = solution[1];
        c2 = solution[2];
        E = solution[3];
      }
      if (E < -1e-10) return null;
      const evaluated = evaluate(c0, c1, c2);
      const tolerance = Math.max(1e-9, Math.abs(E) * 1e-8);
      if (evaluated.maxAbs > E + tolerance) return null;
      return { c0, c1, c2, E, maxAbs: evaluated.maxAbs, errors: evaluated.errors, activeIndices: indices.slice(), signs: signs.slice() };
    }

    function enumeratePool(pool) {
      const ordered = Array.from(new Set(pool)).sort((a, b) => a - b);
      let best = null;
      function accept(candidate) {
        if (candidate && (!best || candidate.maxAbs < best.maxAbs - 1e-13)) best = candidate;
      }
      if (symmetric) {
        for (let i = 0; i < ordered.length - 2; i += 1) {
          for (let j = i + 1; j < ordered.length - 1; j += 1) {
            for (let k = j + 1; k < ordered.length; k += 1) {
              const indices = [ordered[i], ordered[j], ordered[k]];
              accept(solveActive(indices, [1, -1, 1]));
              accept(solveActive(indices, [-1, 1, -1]));
            }
          }
        }
      } else {
        for (let i = 0; i < ordered.length - 3; i += 1) {
          for (let j = i + 1; j < ordered.length - 2; j += 1) {
            for (let k = j + 1; k < ordered.length - 1; k += 1) {
              for (let l = k + 1; l < ordered.length; l += 1) {
                const indices = [ordered[i], ordered[j], ordered[k], ordered[l]];
                accept(solveActive(indices, [1, -1, 1, -1]));
                accept(solveActive(indices, [-1, 1, -1, 1]));
              }
            }
          }
        }
      }
      return best;
    }

    function leastSquares() {
      const matrix = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const rhs = [0, 0, 0];
      for (let i = 0; i < n; i += 1) {
        const row = [1, X[i], Q[i]];
        for (let a = 0; a < 3; a += 1) {
          rhs[a] += row[a] * ys[i];
          for (let b = 0; b < 3; b += 1) matrix[a][b] += row[a] * row[b];
        }
      }
      const solution = solveLinearSystem(matrix, rhs);
      if (solution) return solution;
      let numerator = 0;
      let denominator = 0;
      for (let i = 0; i < n; i += 1) {
        numerator += Q[i] * ys[i];
        denominator += Q[i] * Q[i];
      }
      return [0, 0, denominator > 0 ? numerator / denominator : 1];
    }

    function polish(initial) {
      const c = initial.slice();
      let current = evaluate(c[0], c[1], c[2]);
      let best = current.maxAbs;
      const yScale = Math.max(1, Math.max.apply(null, ys.map(Math.abs)));
      const steps = [Math.max(0.01, best * 0.18), Math.max(0.01, best * 0.18), Math.max(0.01, best * 0.18)];
      const directions = [];
      for (let axis = 0; axis < 3; axis += 1) {
        for (const sign of [-1, 1]) {
          const direction = [0, 0, 0];
          direction[axis] = sign;
          directions.push(direction);
        }
      }
      for (let a = 0; a < 3; a += 1) {
        for (let b = a + 1; b < 3; b += 1) {
          for (const sa of [-1, 1]) {
            for (const sb of [-1, 1]) {
              const direction = [0, 0, 0];
              direction[a] = sa;
              direction[b] = sb;
              directions.push(direction);
            }
          }
        }
      }
      directions.push([1, 1, 1], [-1, -1, -1], [1, -1, 1], [-1, 1, -1]);
      let iterations = 0;
      while (Math.max.apply(null, steps) > yScale * 1e-10 && iterations < 1800) {
        iterations += 1;
        let improved = false;
        for (const direction of directions) {
          const trial = [c[0] + direction[0] * steps[0], c[1] + direction[1] * steps[1], c[2] + direction[2] * steps[2]];
          const value = evaluate(trial[0], trial[1], trial[2]).maxAbs;
          if (value < best - 1e-14) {
            c[0] = trial[0];
            c[1] = trial[1];
            c[2] = trial[2];
            best = value;
            improved = true;
            break;
          }
        }
        if (!improved) {
          steps[0] /= 2;
          steps[1] /= 2;
          steps[2] /= 2;
        }
      }
      current = evaluate(c[0], c[1], c[2]);
      return { c0: c[0], c1: c[1], c2: c[2], E: current.maxAbs, maxAbs: current.maxAbs, errors: current.errors, activeIndices: [], signs: [], polishIterations: iterations };
    }

    function makePool(errors) {
      const ranked = errors.map((value, index) => ({ value: Math.abs(value), index })).sort((a, b) => b.value - a.value);
      const pool = new Set([0, n - 1]);
      for (let i = 0; i < Math.min(symmetric ? 10 : 12, ranked.length); i += 1) pool.add(ranked[i].index);
      for (let i = 1; i < n - 1; i += 1) {
        if (Math.abs(errors[i]) >= Math.abs(errors[i - 1]) && Math.abs(errors[i]) >= Math.abs(errors[i + 1])) {
          if (Math.abs(errors[i]) > ranked[ranked.length - 1].value * 0.05) pool.add(i);
        }
      }
      return Array.from(pool).sort((a, b) => a - b);
    }

    let best = null;
    let method = symmetric ? "exact-minimax-triple" : "adaptive-minimax-exchange";
    if (symmetric) {
      best = enumeratePool(Array.from({ length: n }, (_, index) => index));
    } else {
      const start = leastSquares();
      if (symmetric) start[1] = 0;
      let polished = polish(start);
      let pool = makePool(polished.errors);
      for (let iteration = 0; iteration < 5; iteration += 1) {
        const candidate = enumeratePool(pool);
        if (candidate && (!best || candidate.maxAbs < best.maxAbs - 1e-13)) best = candidate;
        const reference = best || polished;
        const nextPool = makePool(reference.errors);
        const unchanged = nextPool.length === pool.length && nextPool.every((value, index) => value === pool[index]);
        pool = Array.from(new Set(pool.concat(nextPool))).sort((a, b) => a - b);
        if (unchanged || pool.length > Math.min(n, 18)) break;
      }
      if (!best) {
        best = enumeratePool(Array.from({ length: n }, (_, index) => index));
        method = "exact-minimax-quadruple";
      }
      if (!best) best = polished;
    }

    if (!best) {
      const fallback = leastSquares();
      const evaluated = evaluate(fallback[0], fallback[1], fallback[2]);
      best = { c0: fallback[0], c1: fallback[1], c2: fallback[2], E: evaluated.maxAbs, maxAbs: evaluated.maxAbs, errors: evaluated.errors, activeIndices: [], signs: [] };
      method = "least-squares-fallback";
    }

    const physicalErrors = new Array(n);
    let maxAbs = 0;
    for (let i = 0; i < n; i += 1) {
      const e = best.c0 + best.c1 * X[i] + best.c2 * Q[i] - ys[i];
      physicalErrors[i] = Math.abs(e) < 1e-13 ? 0 : e;
      maxAbs = Math.max(maxAbs, Math.abs(physicalErrors[i]));
    }
    return {
      alpha: best.c0,
      beta: best.c1 / xScale,
      k: best.c2 / mScale,
      scaledCoefficients: { c0: best.c0, c1: best.c1, c2: best.c2 },
      xScale,
      momentScale: mScale,
      eccentricities: physicalErrors,
      maxAbsEccentricity: maxAbs,
      symmetric,
      activeIndices: best.activeIndices,
      signs: best.signs,
      method
    };
  }
  function beamReactions(loads, span) {
    const leftX = -span / 2;
    const total = loads.reduce((sum, load) => sum + load.p, 0);
    let right = 0;
    for (const load of loads) {
      right += load.p * (load.x - leftX) / span;
    }
    const left = total - right;
    return { left, right, total };
  }

  function beamMomentAt(x, loads, reactionLeft, span) {
    const leftX = -span / 2;
    let moment = reactionLeft * (x - leftX);
    for (const load of loads) {
      if (load.x < x) {
        moment -= load.p * (x - load.x);
      }
    }
    return moment;
  }

  function oneMinusCos(x) {
    const s = Math.sin(x / 2);
    return 2 * s * s;
  }

  function xCot(x) {
    const ax = Math.abs(x);
    if (ax < 1e-5) {
      const x2 = x * x;
      return 1 - x2 / 3 - x2 * x2 / 45 - 2 * x2 * x2 * x2 / 945;
    }
    return x / Math.tan(x);
  }

  function normalizeCircularWeightModel(weightModel) {
    const model = String(weightModel || "milankovitch").toLowerCase();
    if (model === "milankovitch" || model === "annular" || model === "true-weight") return "milankovitch";
    if (model === "centerline" || model === "ccr") return "centerline";
    throw new Error("unknown circular arch weight model: " + weightModel);
  }

  function circularLimitState(alpha, beta, eta, weightModel) {
    const milankovitch = weightModel === "milankovitch";
    const weightFactor = milankovitch ? 1 + eta * eta / 12 : 1;
    const tangentFactor = milankovitch ? 1 + eta / 6 : 1;
    const h1 = ((2 - eta) * beta * Math.sin(beta) - 2 * oneMinusCos(beta) * weightFactor) /
      (2 + eta - (2 - eta) * Math.cos(beta));
    const h2 = 2 * xCot(alpha / 2) - 2 * weightFactor / (2 + eta);
    const he = xCot(beta) - eta * tangentFactor / (2 - eta);
    return { h1, h2, he, weightFactor };
  }

  const circularLimitCache = new Map();

  function solveCircularArchLimit(alphaInput, weightModelInput) {
    const alpha = finiteOr(alphaInput, NaN);
    const weightModel = normalizeCircularWeightModel(weightModelInput);
    if (!Number.isFinite(alpha) || alpha <= 0 || alpha > Math.PI / 2 + 1e-12) {
      throw new Error("circular arch half angle must be in the validated range (0, pi/2]");
    }
    const key = alpha.toPrecision(16) + "|" + weightModel;
    if (circularLimitCache.has(key)) return circularLimitCache.get(key);

    function solveEta(beta) {
      function gap(eta) {
        const state = circularLimitState(alpha, beta, eta, weightModel);
        return state.h2 - state.he;
      }
      if (gap(0) >= 0) return NaN;
      let low = 0;
      let high = 1 / 32;
      let guard = 0;
      while (gap(high) < 0 && high < 1.5 && guard < 12) {
        high *= 2;
        guard += 1;
      }
      if (gap(high) < 0) return NaN;
      for (let i = 0; i < 72; i += 1) {
        const mid = (low + high) / 2;
        if (gap(mid) >= 0) high = mid;
        else low = mid;
      }
      return (low + high) / 2;
    }

    function residualAt(beta) {
      const eta = solveEta(beta);
      if (!Number.isFinite(eta)) return null;
      const state = circularLimitState(alpha, beta, eta, weightModel);
      return {
        value: state.h1 - state.h2,
        eta,
        state
      };
    }

    let lowerBeta = NaN;
    let upperBeta = NaN;
    let scanSteps = 0;
    for (let i = 1; i <= 512; i += 1) {
      const beta = alpha * i / 512;
      scanSteps = i;
      const residual = residualAt(beta);
      if (residual && residual.value < 0) {
        lowerBeta = beta;
      } else if (Number.isFinite(lowerBeta) && (!residual || residual.value >= 0)) {
        upperBeta = beta;
        break;
      }
    }
    if (!Number.isFinite(lowerBeta) || !Number.isFinite(upperBeta)) {
      throw new Error("circular arch limit equilibrium did not bracket");
    }
    for (let i = 0; i < 90; i += 1) {
      const mid = (lowerBeta + upperBeta) / 2;
      const residual = residualAt(mid);
      if (residual && residual.value < 0) lowerBeta = mid;
      else upperBeta = mid;
    }
    const beta = (lowerBeta + upperBeta) / 2;
    const eta = solveEta(beta);
    const state = circularLimitState(alpha, beta, eta, weightModel);
    const result = {
      alpha,
      beta,
      eta,
      tOverR: eta,
      h: state.h2,
      weightFactor: state.weightFactor,
      weightModel,
      ruptureAngleDeg: beta * 180 / Math.PI,
      equilibriumResidual: Math.max(
        Math.abs(state.h1 - state.h2),
        Math.abs(state.h1 - state.he),
        Math.abs(state.h2 - state.he)
      ),
      iterations: scanSteps + 90,
      method: "five-hinge-limit-equilibrium"
    };
    circularLimitCache.set(key, result);
    return result;
  }

  function computeCircularArchLimitNumerically(alphaInput, divisionsInput, weightModelInput) {
    const alpha = finiteOr(alphaInput, NaN);
    const divisions = Math.floor(finiteOr(divisionsInput, NaN));
    const weightModel = normalizeCircularWeightModel(weightModelInput);
    if (!Number.isFinite(alpha) || alpha <= 0 || alpha > Math.PI / 2 + 1e-12) {
      throw new Error("circular arch half angle must be in the validated range (0, pi/2]");
    }
    if (!Number.isInteger(divisions) || divisions < 8 || divisions > 4096) {
      throw new Error("circular arch divisions must be an integer from 8 to 4096");
    }
    const cosPhi = new Array(divisions + 1);
    const phiSinPhi = new Array(divisions + 1);
    const weightMoment = new Array(divisions + 1);
    const phis = new Array(divisions + 1);
    for (let i = 0; i <= divisions; i += 1) {
      const phi = alpha * i / divisions;
      phis[i] = phi;
      cosPhi[i] = Math.cos(phi);
      phiSinPhi[i] = phi * Math.sin(phi);
      weightMoment[i] = oneMinusCos(phi);
    }

    function evaluateHorizontal(h, weightFactor) {
      const B = new Array(divisions + 1);
      const D = new Array(divisions + 1);
      for (let i = 0; i <= divisions; i += 1) {
        D[i] = h * cosPhi[i] + phiSinPhi[i];
        B[i] = D[i] - weightFactor * weightMoment[i];
      }
      function feasible(eccentricity) {
        let lower = -Infinity;
        let upper = Infinity;
        for (let i = 0; i <= divisions; i += 1) {
          lower = Math.max(lower, B[i] - eccentricity * D[i]);
          upper = Math.min(upper, B[i] + eccentricity * D[i]);
          if (lower > upper) return false;
        }
        return true;
      }
      let low = 0;
      let high = 0.25;
      let guard = 0;
      while (!feasible(high) && high < 2 && guard < 8) {
        high *= 2;
        guard += 1;
      }
      for (let i = 0; i < 56; i += 1) {
        const mid = (low + high) / 2;
        if (feasible(mid)) high = mid;
        else low = mid;
      }
      const eccentricity = high;
      let uLower = -Infinity;
      let uUpper = Infinity;
      for (let i = 0; i <= divisions; i += 1) {
        uLower = Math.max(uLower, B[i] - eccentricity * D[i]);
        uUpper = Math.min(uUpper, B[i] + eccentricity * D[i]);
      }
      return { h, eccentricity, u: (uLower + uUpper) / 2 };
    }

    function solveForWeightFactor(weightFactor) {
      let low = 0.05;
      let high = 1.5;
      for (let i = 0; i < 64; i += 1) {
        const first = low + (high - low) / 3;
        const second = high - (high - low) / 3;
        if (evaluateHorizontal(first, weightFactor).eccentricity < evaluateHorizontal(second, weightFactor).eccentricity) {
          high = second;
        } else {
          low = first;
        }
      }
      const h = (low + high) / 2;
      const solved = evaluateHorizontal(h, weightFactor);
      return {
        h,
        u: solved.u,
        eccentricity: solved.eccentricity,
        rho0OverR: solved.u / h
      };
    }

    let weightFactor = 1;
    let solved = null;
    let fixedPointIterations = 0;
    if (weightModel === "milankovitch") {
      for (let iteration = 0; iteration < 24; iteration += 1) {
        solved = solveForWeightFactor(weightFactor);
        const eta = 2 * solved.eccentricity;
        const nextWeightFactor = 1 + eta * eta / 12;
        fixedPointIterations = iteration + 1;
        if (Math.abs(nextWeightFactor - weightFactor) < 1e-13) {
          weightFactor = nextWeightFactor;
          break;
        }
        weightFactor = nextWeightFactor;
      }
      solved = solveForWeightFactor(weightFactor);
    } else {
      solved = solveForWeightFactor(1);
    }

    let ruptureIndex = 0;
    let inwardMaximum = -Infinity;
    let outwardMaximum = -Infinity;
    for (let i = 0; i <= divisions; i += 1) {
      const denominator = solved.h * cosPhi[i] + phiSinPhi[i];
      const rho = (solved.u + weightFactor * weightMoment[i]) / denominator;
      const eccentricity = rho - 1;
      outwardMaximum = Math.max(outwardMaximum, eccentricity);
      if (eccentricity < 0 && Math.abs(eccentricity) > inwardMaximum) {
        inwardMaximum = Math.abs(eccentricity);
        ruptureIndex = i;
      }
    }
    const eta = 2 * solved.eccentricity;
    return {
      alpha,
      divisions,
      eta,
      tOverR: eta,
      h: solved.h,
      rho0OverR: solved.rho0OverR,
      maxNormalizedEccentricity: solved.eccentricity,
      weightFactor,
      weightModel,
      ruptureAngleDeg: phis[ruptureIndex] * 180 / Math.PI,
      outwardNormalizedEccentricity: outwardMaximum,
      fixedPointIterations,
      method: "discrete-minimax-statics"
    };
  }

  function computeCircularArchLimitConvergence(alpha, divisionsList, weightModel) {
    const list = Array.isArray(divisionsList) ? divisionsList : [60, 120, 240, 480, 960];
    return list.map((divisions) => computeCircularArchLimitNumerically(alpha, divisions, weightModel));
  }

  function circularPolarFit(profile, input, joints) {
    const radius = profile.radius;
    const phiMax = profile.phiMax;
    if (!radius || !phiMax || phiMax <= 0) return null;
    const limit = solveCircularArchLimit(phiMax, "milankovitch");
    const rho0 = 1 + limit.eta / 2;
    const centerY = profile.rise - radius;
    function rhoNormalized(phi) {
      if (phi < 1e-13) return rho0;
      const denominator = limit.h * Math.cos(phi) + phi * Math.sin(phi);
      if (Math.abs(denominator) < 1e-14) return NaN;
      return (limit.h * rho0 + limit.weightFactor * oneMinusCos(phi)) / denominator;
    }
    const jointPhis = joints.map((joint) => clamp(
      Math.atan2(Math.abs(joint.x), Math.max(1e-15, joint.y - centerY)),
      0,
      phiMax
    ));
    const eccentricities = jointPhis.map((phi) => (rhoNormalized(phi) - 1) * radius);
    const maximum = limit.eta * radius / 2;
    let ruptureIndex = 0;
    let ruptureDistance = Infinity;
    for (let i = 0; i < jointPhis.length; i += 1) {
      const distance = Math.abs(jointPhis[i] - limit.beta);
      if (distance < ruptureDistance) {
        ruptureDistance = distance;
        ruptureIndex = i;
      }
    }
    const q = lineWeightKnM(input.thickness, input.depth, input.densityKgM3);
    return {
      alpha: 0,
      beta: 0,
      k: 1 / Math.max(1e-12, limit.h * q * radius),
      eccentricities,
      maxAbsEccentricity: maximum,
      symmetric: true,
      activeIndices: [0, ruptureIndex, eccentricities.length - 1],
      method: "polar-five-hinge-limit-equilibrium",
      polar: {
        h: limit.h,
        rho0OverR: rho0,
        phiMaxDeg: phiMax * 180 / Math.PI,
        ruptureAngleDeg: limit.ruptureAngleDeg,
        iterations: limit.iterations,
        weightModel: "milankovitch-annular-centroid",
        weightFactor: limit.weightFactor,
        crownHingeOverR: rho0,
        haunchHingeOverR: 1 - limit.eta / 2,
        springingHingeOverR: rho0,
        closedFormTOverR: limit.eta,
        closedFormH: limit.h,
        equilibriumResidual: limit.equilibriumResidual
      }
    };
  }

  function classifyEccentricity(eccentricity, thickness) {
    const abs = Math.abs(eccentricity);
    const kernel = thickness / 6;
    const half = thickness / 2;
    const tolerance = Math.max(1e-12, thickness * 1e-11);
    if (abs <= kernel + tolerance) return "MIDDLE_THIRD_OK";
    if (abs < half - tolerance) return "CRACKED_STABLE";
    return "HINGE_COLLAPSE";
  }

  function worstStatus(statuses) {
    if (statuses.includes("HINGE_COLLAPSE")) return "HINGE_COLLAPSE";
    if (statuses.includes("CRACKED_STABLE")) return "CRACKED_STABLE";
    return "MIDDLE_THIRD_OK";
  }

  function computeLoadModel(profile, input, ring, thickness) {
    const scaledInput = Object.assign({}, input, { thickness });
    const voussoirLoads = ring.voussoirs.map((voussoir) => ({
      x: voussoir.xCenter,
      p: voussoir.weightKn,
      id: voussoir.id
    }));
    const idealCatenary = profile.type === "catenary";
    const loads = [];
    let selfWeight = 0;
    let selfReactionLeft = 0;
    let selfReactionRight = 0;
    let continuousSelf = false;
    let wLine = 0;
    let exactA = 0;
    if (idealCatenary && Math.abs(input.taperRatio - 1) < 1e-13) {
      continuousSelf = true;
      const solution = profile.catenary;
      exactA = solution.a;
      wLine = lineWeightKnM(thickness, input.depth, input.densityKgM3);
      selfWeight = wLine * catenaryArcLength(solution);
      selfReactionLeft = selfWeight / 2;
      selfReactionRight = selfWeight / 2;
    } else {
      for (const load of voussoirLoads) loads.push(load);
      const reactions = beamReactions(loads, input.span);
      selfWeight = reactions.total;
      selfReactionLeft = reactions.left;
      selfReactionRight = reactions.right;
    }
    const liveLoads = [];
    if (input.liveLoadKn > 0) {
      liveLoads.push({ x: input.loadX, p: input.liveLoadKn, id: "LIVE" });
    }
    const liveReaction = input.liveLoadKn > 0 ? beamReactions(liveLoads, input.span) : { left: 0, right: 0, total: 0 };
    const allDiscreteLoads = continuousSelf ? liveLoads.slice() : voussoirLoads.concat(liveLoads);
    const reactionLeft = selfReactionLeft + liveReaction.left;
    const reactionRight = selfReactionRight + liveReaction.right;
    function momentAt(x) {
      let moment = 0;
      if (continuousSelf) {
        moment += wLine * exactA * profile.yAt(x);
        if (input.liveLoadKn > 0) {
          moment += beamMomentAt(x, liveLoads, liveReaction.left, input.span);
        }
      } else {
        moment += beamMomentAt(x, allDiscreteLoads, reactionLeft, input.span);
      }
      return Math.abs(moment) < 1e-11 ? 0 : moment;
    }
    return {
      loads: allDiscreteLoads,
      voussoirLoads,
      liveLoads,
      continuousSelf,
      lineWeightKnM: continuousSelf ? wLine : lineWeightKnM(thickness, input.depth, input.densityKgM3),
      selfWeightKn: selfWeight,
      liveLoadKn: input.liveLoadKn,
      totalLoadKn: selfWeight + input.liveLoadKn,
      reactionLeftKn: reactionLeft,
      reactionRightKn: reactionRight,
      verticalReactionResidualKn: reactionLeft + reactionRight - selfWeight - input.liveLoadKn,
      momentAt,
      scaledInput
    };
  }

  function shearAtLoadModel(loadModel, x) {
    const dx = Math.max(1e-5, 1e-6);
    return (loadModel.momentAt(x + dx) - loadModel.momentAt(x - dx)) / (2 * dx);
  }

  function ringWithThickness(profile, input, thickness) {
    return generateVoussoirRing(profile, Object.assign({}, input, { thickness }));
  }

  function analyzeAtThickness(profile, input, thickness) {
    const ring = ringWithThickness(profile, input, thickness);
    const loadModel = computeLoadModel(profile, input, ring, thickness);
    const xs = ring.joints.map((joint) => joint.x);
    const ys = ring.joints.map((joint) => joint.y);
    const moments = ring.joints.map((joint) => loadModel.momentAt(joint.x));
    let fit = null;
    if (profile.type === "semicircular" && input.liveLoadKn === 0) {
      fit = circularPolarFit(profile, Object.assign({}, input, { thickness }), ring.joints);
    }
    if (!fit) {
      fit = fitThrustLine(xs, ys, moments);
    }
    if (profile.type === "catenary" && input.liveLoadKn === 0) {
      fit = Object.assign({}, fit, {
        eccentricities: fit.eccentricities.map(() => 0),
        maxAbsEccentricity: 0,
        method: fit.method + "+exact-funicular-catenary"
      });
    }
    const horizontalFromFit = fit.k > 0 ? 1 / fit.k : 0;
    let horizontalThrust = horizontalFromFit;
    if (profile.type === "catenary" && input.liveLoadKn === 0) {
      if (profile.weighted && profile.weighted.weighted) {
        const crownThickness = thickness * input.taperRatio;
        horizontalThrust = lineWeightKnM(crownThickness, input.depth, input.densityKgM3) * profile.weighted.parameter;
      } else {
        horizontalThrust = lineWeightKnM(thickness, input.depth, input.densityKgM3) * profile.catenary.a;
      }
    }
    const sections = ring.joints.map((joint, index) => {
      const eccentricity = fit.eccentricities[index];
      const ratio = eccentricity / Math.max(1e-30, thickness / 2);
      const middleThirdRatio = Math.abs(eccentricity) / Math.max(1e-30, thickness / 6);
      const status = classifyEccentricity(eccentricity, thickness);
      return {
        jointIndex: index,
        x: joint.x,
        y: joint.y,
        centerY: joint.y,
        thrustY: joint.y + eccentricity,
        bendingMomentKnM: moments[index],
        eccentricityM: eccentricity,
        eccentricityRatio: ratio,
        middleThirdRatio,
        status
      };
    });
    const statuses = sections.map((section) => section.status);
    for (const voussoir of ring.voussoirs) {
      const shear = shearAtLoadModel(loadModel, voussoir.xCenter);
      if (profile.type === "catenary" && input.liveLoadKn === 0 && (!profile.weighted || !profile.weighted.weighted)) {
        voussoir.axialThrustKn = catenaryAxialCompression(voussoir.xCenter, profile.catenary, undefined, loadModel.lineWeightKnM);
      } else {
        voussoir.axialThrustKn = Math.hypot(horizontalThrust, shear);
      }
      const leftE = sections[voussoir.leftJointIndex].eccentricityM;
      const rightE = sections[voussoir.rightJointIndex].eccentricityM;
      voussoir.eccentricityM = (leftE + rightE) / 2;
      voussoir.eccentricityRatio = voussoir.eccentricityM / Math.max(1e-30, thickness / 2);
    }
    return {
      profileType: profile.type,
      profileLabel: profile.label,
      thicknessM: thickness,
      radiusM: profile.radius || input.span / 2,
      ring,
      loadModel,
      fit,
      sections,
      maxAbsEccentricityM: fit.maxAbsEccentricity,
      maxAbsEccentricityRatio: fit.maxAbsEccentricity / Math.max(1e-30, thickness / 2),
      maxMiddleThirdRatio: fit.maxAbsEccentricity / Math.max(1e-30, thickness / 6),
      overallStatus: worstStatus(statuses),
      horizontalThrustKn: horizontalThrust,
      verticalReactionLeftKn: loadModel.reactionLeftKn,
      verticalReactionRightKn: loadModel.reactionRightKn,
      totalWeightKn: loadModel.selfWeightKn,
      totalLoadKn: loadModel.totalLoadKn,
      lineWeightKnM: loadModel.lineWeightKnM,
      stableAtThickness: fit.maxAbsEccentricity <= thickness / 2 + Math.max(1e-12, thickness * 1e-11)
    };
  }

  function solveMinimumThickness(profile, input, baseAnalysis) {
    if (input.liveLoadKn === 0) {
      return {
        tMinM: 2 * baseAnalysis.maxAbsEccentricityM,
        iterations: 0,
        method: "self-weight-scale-invariant",
        bracketed: true
      };
    }
    let low = Math.max(1e-6, input.thickness * 1e-4);
    let high = Math.max(input.thickness * 2, input.span / 10, 0.1);
    function stableAt(t) {
      return analyzeAtThickness(profile, input, t).stableAtThickness;
    }
    let highStable = stableAt(high);
    let expansions = 0;
    while (!highStable && expansions < 20 && high < 1000) {
      high *= 2;
      highStable = stableAt(high);
      expansions += 1;
    }
    if (!highStable) {
      return {
        tMinM: high,
        iterations: expansions,
        method: "unbracketed-live-load-search",
        bracketed: false
      };
    }
    let iterations = 0;
    for (let i = 0; i < 34; i += 1) {
      const mid = (low + high) / 2;
      if (stableAt(mid)) high = mid;
      else low = mid;
      iterations = i + 1;
    }
    return {
      tMinM: high,
      iterations,
      method: "bisection-live-load-search",
      bracketed: true
    };
  }

  function analyzeProfile(type, rawInput) {
    const input = requireValidInputs(rawInput);
    const profile = createProfile(type, input.span, input.rise, input.taperRatio);
    const actual = analyzeAtThickness(profile, input, input.thickness);
    const minimum = solveMinimumThickness(profile, input, actual);
    let tMin = minimum.tMinM;
    if (profile.type === "catenary" && input.liveLoadKn === 0) {
      tMin = 0;
    }
    const radius = profile.radius || input.span / 2;
    const gsfRaw = tMin > 0 ? input.thickness / tMin : CONSTANTS.geometricSafetyCap;
    const geometricSafetyFactor = clamp(gsfRaw, 0, CONSTANTS.geometricSafetyCap);
    const comparisonRadius = radius;
    return {
      profileType: profile.type,
      profileLabel: profile.label,
      input,
      geometry: {
        spanM: input.span,
        riseM: input.rise,
        arcLengthM: actual.ring.arcLengthM,
        radiusM: radius,
        springingAngleRad: profile.type === "catenary" && (!profile.weighted || !profile.weighted.weighted) ? catenarySpringingAngle(profile.catenary) : Math.atan(Math.abs(profile.slopeAt(input.span / 2 - input.span * 1e-7))),
        springingAngleDeg: (profile.type === "catenary" && (!profile.weighted || !profile.weighted.weighted) ? catenarySpringingAngle(profile.catenary) : Math.atan(Math.abs(profile.slopeAt(input.span / 2 - input.span * 1e-7)))) * 180 / Math.PI,
        catenaryParameterM: profile.catenary ? profile.catenary.a : null,
        weightedCatenaryParameterM: profile.weighted ? profile.weighted.parameter : null
      },
      ring: actual.ring,
      load: {
        selfWeightKn: actual.totalWeightKn,
        liveLoadKn: input.liveLoadKn,
        totalLoadKn: actual.totalLoadKn,
        reactionLeftKn: actual.verticalReactionLeftKn,
        reactionRightKn: actual.verticalReactionRightKn,
        verticalReactionResidualKn: actual.loadModel.verticalReactionResidualKn,
        horizontalThrustKn: actual.horizontalThrustKn,
        lineWeightKnM: actual.lineWeightKnM
      },
      thrust: {
        method: actual.fit.method,
        alpha: actual.fit.alpha,
        beta: actual.fit.beta,
        k: actual.fit.k,
        sections: actual.sections,
        maxAbsEccentricityM: actual.maxAbsEccentricityM,
        maxAbsEccentricityRatio: actual.maxAbsEccentricityRatio,
        maxMiddleThirdRatio: actual.maxMiddleThirdRatio,
        polar: actual.fit.polar || null
      },
      audit: {
        minimumThicknessM: tMin,
        minimumThicknessOverR: tMin / comparisonRadius,
        radiusForRatioM: comparisonRadius,
        actualThicknessOverR: input.thickness / comparisonRadius,
        geometricSafetyFactor,
        geometricSafetyFactorUncapped: gsfRaw,
        overallStatus: actual.overallStatus,
        middleThirdPass: actual.overallStatus === "MIDDLE_THIRD_OK",
        stable: actual.stableAtThickness,
        kernelWidthM: input.thickness / 3,
        minimumThicknessMethod: minimum.method,
        minimumThicknessIterations: minimum.iterations
      }
    };
  }

  function analyzeArch(rawInput) {
    const input = requireValidInputs(rawInput);
    const catenarySolution = solveCatenaryParameter(input.span, input.rise);
    const weightedSolution = solveWeightedCatenary(input.span, input.rise, input.taperRatio);
    const profiles = {};
    for (const type of PROFILE_TYPES) {
      profiles[type] = analyzeProfile(type, input);
    }
    const comparison = PROFILE_TYPES.map((type) => {
      const analysis = profiles[type];
      return {
        profileType: type,
        profileLabel: analysis.profileLabel,
        geometricSafetyFactor: analysis.audit.geometricSafetyFactor,
        minimumThicknessM: analysis.audit.minimumThicknessM,
        minimumThicknessOverR: analysis.audit.minimumThicknessOverR,
        maxAbsEccentricityM: analysis.thrust.maxAbsEccentricityM,
        overallStatus: analysis.audit.overallStatus,
        horizontalThrustKn: analysis.load.horizontalThrustKn
      };
    });
    const selected = profiles[input.profile];
    return {
      version: VERSION,
      input,
      catenary: {
        a: catenarySolution.a,
        residual: catenarySolution.residual,
        absResidual: catenarySolution.absResidual,
        iterations: catenarySolution.iterations,
        converged: catenarySolution.converged,
        exactArcLengthM: catenaryArcLength(catenarySolution),
        quadratureArcLengthM: catenaryArcLengthQuadrature(input.span, input.rise, 4096),
        springingAngleRad: catenarySpringingAngle(catenarySolution),
        springingAngleDeg: catenarySpringingAngle(catenarySolution) * 180 / Math.PI,
        horizontalThrustKn: catenaryHorizontalThrust(catenarySolution, undefined, lineWeightKnM(input.thickness, input.depth, input.densityKgM3)),
        weighted: {
          taperRatio: input.taperRatio,
          parameter: weightedSolution.parameter,
          method: weightedSolution.method,
          residualSpan: weightedSolution.residualSpan,
          residualRise: weightedSolution.residualRise,
          weighted: weightedSolution.weighted
        }
      },
      profiles,
      comparison,
      selectedProfile: input.profile,
      analysis: selected
    };
  }

  function compareArchProfiles(rawInput) {
    return analyzeArch(rawInput).comparison;
  }

  function computeRiseSweep(rawInput, ratios) {
    const input = requireValidInputs(rawInput);
    const values = Array.isArray(ratios) && ratios.length ? ratios : [0.25, 0.35, 0.5, 0.75, 1, 1.5, 2];
    const points = values.map((ratio) => {
      const rise = clamp(input.span * ratio, 0.3, 200);
      const trialInput = Object.assign({}, input, { rise });
      try {
        const analysis = analyzeProfile(input.profile, trialInput);
        return {
          riseToSpan: rise / input.span,
          riseM: rise,
          geometricSafetyFactor: analysis.audit.geometricSafetyFactor,
          horizontalThrustKn: analysis.load.horizontalThrustKn,
          minimumThicknessM: analysis.audit.minimumThicknessM,
          overallStatus: analysis.audit.overallStatus
        };
      } catch (error) {
        return {
          riseToSpan: ratio,
          riseM: rise,
          geometricSafetyFactor: 0,
          horizontalThrustKn: 0,
          minimumThicknessM: 0,
          overallStatus: "HINGE_COLLAPSE"
        };
      }
    });
    return { profileType: input.profile, points };
  }

  function createHookeMirror(analysis) {
    const source = analysis && analysis.sections ? analysis.sections : (analysis && analysis.thrust ? analysis.thrust.sections : []);
    return source.map((section) => ({
      x: section.x,
      y: -section.thrustY,
      centerY: -section.centerY,
      eccentricityM: -section.eccentricityM,
      jointIndex: section.jointIndex
    }));
  }

  function csvCell(value) {
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return "";
      return String(Number(value.toPrecision(14)));
    }
    let text = value === null || value === undefined ? "" : String(value);
    if (/^[\t\r\n ]*[=+\-@]/.test(text)) {
      text = "'" + text;
    }
    if (/[",\r\n]/.test(text)) {
      text = '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function csvRows(rows) {
    return rows.map((row) => row.map(csvCell).join(",")).join("\n");
  }

  function voussoirsToCSV(analysis) {
    const rows = [["VoussoirID", "AngleDeg", "InnerArc_mm", "OuterArc_mm", "Mass_kg", "AxialThrust_kN", "EccentricityRatio"]];
    for (const voussoir of analysis.ring.voussoirs) {
      rows.push([
        voussoir.id,
        voussoir.angleDeg,
        voussoir.innerArcMm,
        voussoir.outerArcMm,
        voussoir.massKg,
        voussoir.axialThrustKn,
        voussoir.eccentricityRatio
      ]);
    }
    return csvRows(rows) + "\n";
  }

  function escapeXml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function pathFromPoints(points, close) {
    return points.map((point, index) => (index === 0 ? "M" : "L") + formatNumber(point.x, 3) + " " + formatNumber(point.y, 3)).join(" ") + (close ? " Z" : "");
  }

  function generateSvgBlueprint(analysisInput, optionsInput) {
    const analysis = analysisInput && analysisInput.ring ? analysisInput : analyzeArch(analysisInput).analysis;
    const options = optionsInput || {};
    const input = analysis.input;
    const margin = Math.max(300, input.span * 35);
    const riseMm = input.rise * 1000;
    const spanMm = input.span * 1000;
    const templateGap = 160;
    const halfCount = (input.voussoirCount + 1) / 2;
    const maxOuter = Math.max.apply(null, analysis.ring.voussoirs.map((v) => v.outerArcMm));
    const templateWidth = maxOuter + 240;
    const templateHeight = Math.max(400, input.thickness * 1000 + 240);
    const width = Math.max(spanMm + 2 * margin, halfCount * (templateWidth + templateGap) + 2 * margin);
    const height = riseMm + 2 * margin + templateHeight + 300;
    const baseline = margin + riseMm;
    const sx = (x) => margin + (x + input.span / 2) * 1000;
    const sy = (y) => baseline - y * 1000;
    const lines = [];
    lines.push('<svg width="' + formatNumber(width, 2) + 'mm" height="' + formatNumber(height, 2) + 'mm" viewBox="0 0 ' + formatNumber(width, 3) + ' ' + formatNumber(height, 3) + '" role="img" aria-labelledby="title desc">');
    lines.push('<title id="title">CatenaryArchVault masonry blueprint</title>');
    lines.push('<desc id="desc">mm scaled funicular arch elevation, middle-third kernel, thrust line, and voussoir cut templates.</desc>');
    lines.push('<rect x="0" y="0" width="' + formatNumber(width, 3) + '" height="' + formatNumber(height, 3) + '" fill="#f8f5ed"/>');
    lines.push('<g stroke-linecap="round" stroke-linejoin="round">');
    for (const voussoir of analysis.ring.voussoirs) {
      const points = voussoir.polygon.map((point) => ({ x: sx(point.x), y: sy(point.y) }));
      lines.push('<path d="' + pathFromPoints(points, true) + '" fill="' + (voussoir.isKeystone ? '#c9964d' : (voussoir.index % 2 ? '#d9c7a4' : '#cdbb99')) + '" stroke="#473b2c" stroke-width="' + formatNumber(Math.max(1.2, input.thickness * 4), 2) + '"/>');
    }
    const centerline = analysis.ring.joints.map((joint) => ({ x: sx(joint.x), y: sy(joint.y) }));
    lines.push('<path d="' + pathFromPoints(centerline, false) + '" fill="none" stroke="#27384a" stroke-width="3" stroke-dasharray="14 8"/>');
    const upperKernel = analysis.ring.joints.map((joint) => ({
      x: sx(joint.x + joint.normalX * joint.thicknessM / 6),
      y: sy(joint.y + joint.normalY * joint.thicknessM / 6)
    }));
    const lowerKernel = analysis.ring.joints.map((joint) => ({
      x: sx(joint.x - joint.normalX * joint.thicknessM / 6),
      y: sy(joint.y - joint.normalY * joint.thicknessM / 6)
    }));
    lines.push('<path d="' + pathFromPoints(upperKernel, false) + '" fill="none" stroke="#2c8b57" stroke-width="2.5"/>');
    lines.push('<path d="' + pathFromPoints(lowerKernel, false) + '" fill="none" stroke="#2c8b57" stroke-width="2.5"/>');
    const thrustPoints = analysis.thrust.sections.map((section) => ({ x: sx(section.x), y: sy(section.thrustY) }));
    lines.push('<path d="' + pathFromPoints(thrustPoints, false) + '" fill="none" stroke="#bc3030" stroke-width="5"/>');
    lines.push('<line x1="' + formatNumber(sx(-input.span / 2), 3) + '" y1="' + formatNumber(baseline, 3) + '" x2="' + formatNumber(sx(input.span / 2), 3) + '" y2="' + formatNumber(baseline, 3) + '" stroke="#4a463e" stroke-width="2"/>');
    lines.push('<text x="' + formatNumber(sx(0), 2) + '" y="' + formatNumber(baseline + 120, 2) + '" text-anchor="middle" font-family="monospace" font-size="120">span ' + formatNumber(spanMm, 1) + ' mm</text>');
    lines.push('<text x="' + formatNumber(margin * 0.45, 2) + '" y="' + formatNumber(sy(input.rise / 2), 2) + '" text-anchor="middle" font-family="monospace" font-size="120" transform="rotate(-90 ' + formatNumber(margin * 0.45, 2) + ' ' + formatNumber(sy(input.rise / 2), 2) + ')">rise ' + formatNumber(riseMm, 1) + ' mm</text>');
    if (input.liveLoadKn > 0) {
      const loadX = sx(input.loadX);
      const topY = sy(input.rise) - 160;
      const bottomY = sy(analysis.profileType === "catenary" ? input.rise * 0.82 : input.rise * 0.72);
      lines.push('<line x1="' + formatNumber(loadX, 2) + '" y1="' + formatNumber(topY, 2) + '" x2="' + formatNumber(loadX, 2) + '" y2="' + formatNumber(bottomY, 2) + '" stroke="#8d2cc5" stroke-width="18"/>');
      lines.push('<path d="M ' + formatNumber(loadX - 70, 2) + ' ' + formatNumber(bottomY - 80, 2) + ' L ' + formatNumber(loadX, 2) + ' ' + formatNumber(bottomY, 2) + ' L ' + formatNumber(loadX + 70, 2) + ' ' + formatNumber(bottomY - 80, 2) + ' Z" fill="#8d2cc5"/>');
      lines.push('<text x="' + formatNumber(loadX, 2) + '" y="' + formatNumber(topY - 45, 2) + '" text-anchor="middle" font-family="monospace" font-size="120">live ' + formatNumber(input.liveLoadKn, 2) + ' kN</text>');
    }
    lines.push('<text x="' + formatNumber(margin, 2) + '" y="' + formatNumber(margin * 0.45, 2) + '" font-family="monospace" font-size="150" fill="#252a2e">CatenaryArchVault: ' + escapeXml(options.title || input.scenarioName) + '</text>');
    lines.push('<text x="' + formatNumber(margin, 2) + '" y="' + formatNumber(margin * 0.45 + 170, 2) + '" font-family="monospace" font-size="110" fill="#4b5358">status ' + analysis.audit.overallStatus + ' | GSF ' + formatNumber(analysis.audit.geometricSafetyFactor, 3) + ' | thrust ' + formatNumber(analysis.load.horizontalThrustKn, 3) + ' kN</text>');
    const templateBaseline = riseMm + 2 * margin + 120;
    lines.push('<text x="' + formatNumber(margin, 2) + '" y="' + formatNumber(templateBaseline - 90, 2) + '" font-family="monospace" font-size="130" fill="#252a2e">labeled half-arch voussoir cut templates, dimensions in mm</text>');
    const keystoneIndex = analysis.ring.keystoneIndex;
    for (let pair = halfCount - 1; pair >= 0; pair -= 1) {
      const voussoir = analysis.ring.voussoirs[keystoneIndex + pair];
      const column = halfCount - 1 - pair;
      const x0 = margin + column * (templateWidth + templateGap) + 120;
      const y0 = templateBaseline + templateHeight - 100;
      const innerHalf = voussoir.innerArcMm / 2;
      const outerHalf = voussoir.outerArcMm / 2;
      const radial = voussoir.radialThicknessMm;
      const template = [
        { x: x0 - innerHalf, y: y0 },
        { x: x0 + innerHalf, y: y0 },
        { x: x0 + outerHalf, y: y0 - radial },
        { x: x0 - outerHalf, y: y0 - radial }
      ];
      lines.push('<path d="' + pathFromPoints(template, true) + '" fill="#eee3c8" stroke="#473b2c" stroke-width="2"/>');
      lines.push('<text x="' + formatNumber(x0, 2) + '" y="' + formatNumber(y0 + 80, 2) + '" text-anchor="middle" font-family="monospace" font-size="82">' + voussoir.id + (voussoir.isKeystone ? ' KEY' : '') + '</text>');
      lines.push('<text x="' + formatNumber(x0, 2) + '" y="' + formatNumber(y0 + 150, 2) + '" text-anchor="middle" font-family="monospace" font-size="68">in ' + formatNumber(voussoir.innerArcMm, 1) + ' out ' + formatNumber(voussoir.outerArcMm, 1) + '</text>');
    }
    lines.push('</g>');
    lines.push('</svg>');
    return lines.join("\n") + "\n";
  }

  function createMarkdownBrief(analysisInput, optionsInput) {
    const analysis = analysisInput && analysisInput.ring ? analysisInput : analyzeArch(analysisInput).analysis;
    const options = optionsInput || {};
    const input = analysis.input;
    const lines = [];
    lines.push("# CatenaryArchVault masonry engineering brief");
    lines.push("");
    lines.push("Project: " + String(options.title || input.scenarioName));
    lines.push("Profile: " + analysis.profileLabel);
    lines.push("Span: " + formatNumber(input.span, 5) + " m | Rise: " + formatNumber(input.rise, 5) + " m | Voussoirs: " + input.voussoirCount);
    lines.push("Stone: " + input.stoneType + " at " + formatNumber(input.densityKgM3, 2) + " kg/m^3");
    lines.push("");
    lines.push("## Hooke and Heyman audit");
    lines.push("");
    lines.push("- Robert Hooke's hanging-chain rule is applied in compression: as the hanging chain hangs, so the inverted arch stands.");
    lines.push("- Heyman middle-third kernel width: " + formatNumber(analysis.audit.kernelWidthM, 5) + " m.");
    lines.push("- Maximum absolute thrust-line eccentricity: " + formatNumber(analysis.thrust.maxAbsEccentricityM, 7) + " m.");
    lines.push("- Worst joint classification: **" + analysis.audit.overallStatus + "**.");
    lines.push("- Minimum thickness: " + formatNumber(analysis.audit.minimumThicknessM, 7) + " m, t/R = " + formatNumber(analysis.audit.minimumThicknessOverR, 7) + ".");
    lines.push("- Geometric safety factor: " + formatNumber(analysis.audit.geometricSafetyFactor, 5) + ".");
    lines.push("- Thrust-line method: " + analysis.thrust.method + ".");
    if (analysis.profileType === "semicircular") {
      lines.push("- Reference Milankovitch semicircular solution: t/R = " + formatNumber(CONSTANTS.milankovitchSemicircularTOverR, 6) + ", rupture near " + formatNumber(CONSTANTS.milankovitchSemicircularRuptureDeg, 2) + " deg.");
    }
    lines.push("");
    lines.push("## Reactions and thrust");
    lines.push("");
    lines.push("| Quantity | Value |");
    lines.push("|---|---:|");
    lines.push("| Self weight | " + formatNumber(analysis.load.selfWeightKn, 5) + " kN |");
    lines.push("| Live load | " + formatNumber(analysis.load.liveLoadKn, 5) + " kN |");
    lines.push("| Left vertical reaction | " + formatNumber(analysis.load.reactionLeftKn, 5) + " kN |");
    lines.push("| Right vertical reaction | " + formatNumber(analysis.load.reactionRightKn, 5) + " kN |");
    lines.push("| Horizontal thrust | " + formatNumber(analysis.load.horizontalThrustKn, 5) + " kN |");
    lines.push("| Vertical equilibrium residual | " + formatNumber(analysis.load.verticalReactionResidualKn, 12) + " kN |");
    lines.push("");
    lines.push("## Voussoir cut list");
    lines.push("");
    lines.push("| ID | Angle deg | Inner arc mm | Outer arc mm | Mass kg | Axial kN | e/(t/2) |");
    lines.push("|---|---:|---:|---:|---:|---:|---:|");
    for (const voussoir of analysis.ring.voussoirs) {
      lines.push("| " + voussoir.id + " | " + formatNumber(voussoir.angleDeg, 4) + " | " + formatNumber(voussoir.innerArcMm, 3) + " | " + formatNumber(voussoir.outerArcMm, 3) + " | " + formatNumber(voussoir.massKg, 4) + " | " + formatNumber(voussoir.axialThrustKn, 4) + " | " + formatNumber(voussoir.eccentricityRatio, 5) + " |");
    }
    lines.push("");
    lines.push("Generated offline by CatenaryArchVault " + VERSION + " for InnovArt 2027.");
    return lines.join("\n") + "\n";
  }

  function createWorkspace(rawInput) {
    const input = requireValidInputs(rawInput);
    return {
      schema: "catenaryarchvault-workspace",
      schemaVersion: 1,
      application: "CatenaryArchVault",
      engineVersion: VERSION,
      inputs: input
    };
  }

  function serializeWorkspace(rawInput) {
    return JSON.stringify(createWorkspace(rawInput), null, 2) + "\n";
  }

  function parseWorkspace(text) {
    let payload;
    try {
      payload = JSON.parse(String(text));
    } catch (error) {
      throw new Error("Workspace JSON parse failed: " + error.message);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Workspace must be a JSON object");
    }
    if (payload.schema !== "catenaryarchvault-workspace") {
      throw new Error("Workspace schema is not catenaryarchvault-workspace");
    }
    if (payload.schemaVersion !== 1) {
      throw new Error("Unsupported workspace schemaVersion");
    }
    if (!payload.inputs || typeof payload.inputs !== "object" || Array.isArray(payload.inputs)) {
      throw new Error("Workspace inputs object is missing");
    }
    if (payload.application !== "CatenaryArchVault") {
      throw new Error("Workspace application is not CatenaryArchVault");
    }
    for (const name of ["span", "rise", "voussoirCount", "thickness", "depth", "densityKgM3", "liveLoadKn", "loadX", "taperRatio"]) {
      if (typeof payload.inputs[name] !== "number" || !Number.isFinite(payload.inputs[name])) {
        throw new Error("Workspace numeric field is missing or invalid: " + name);
      }
    }
    for (const name of ["scenarioName", "stoneType", "profile"]) {
      if (typeof payload.inputs[name] !== "string") {
        throw new Error("Workspace string field is missing or invalid: " + name);
      }
    }
    const allowedTopLevel = new Set(["schema", "schemaVersion", "application", "engineVersion", "inputs"]);
    for (const key of Object.keys(payload)) {
      if (!allowedTopLevel.has(key)) throw new Error("Workspace unknown top-level field: " + key);
    }
    const allowedInputs = new Set(["scenarioName", "span", "rise", "voussoirCount", "thickness", "depth", "stoneType", "densityKgM3", "liveLoadKn", "loadX", "taperRatio", "profile"]);
    for (const key of Object.keys(payload.inputs)) {
      if (!allowedInputs.has(key)) throw new Error("Workspace unknown input field: " + key);
    }
    const validation = validateInputs(payload.inputs);
    if (!validation.ok) {
      throw new Error("Workspace inputs invalid: " + validation.errors.join("; "));
    }
    return {
      schema: payload.schema,
      schemaVersion: payload.schemaVersion,
      application: "CatenaryArchVault",
      engineVersion: VERSION,
      inputs: validation.input
    };
  }

  return {
    VERSION,
    CONSTANTS,
    STONE_DENSITIES,
    PROFILE_TYPES,
    PROFILE_LABELS,
    DEFAULT_INPUTS,
    PRESETS,
    clamp,
    normalizeInputs,
    validateInputs,
    solveCatenaryParameter,
    catenaryY,
    catenaryArcLength,
    catenaryArcLengthQuadrature,
    catenarySpringingAngle,
    catenaryHorizontalThrust,
    catenaryAxialCompression,
    solveWeightedCatenary,
    createProfile,
    generateVoussoirRing,
    fitThrustLine,
    solveCircularArchLimit,
    computeCircularArchLimitNumerically,
    computeCircularArchLimitConvergence,
    analyzeProfile,
    analyzeArch,
    compareArchProfiles,
    computeRiseSweep,
    createHookeMirror,
    csvCell,
    csvRows,
    voussoirsToCSV,
    generateSvgBlueprint,
    createMarkdownBrief,
    createWorkspace,
    serializeWorkspace,
    parseWorkspace
  };
});
