(function () {
  "use strict";

  const Engine = window.CatenaryArchVaultEngine;
  if (!Engine) {
    document.body.insertAdjacentHTML("afterbegin", '<div class="noscript-panel">CatenaryArchVault engine failed to load.</div>');
    return;
  }

  const STORAGE_KEY = "catenaryarchvault.workspace.v1";
  const THEME_KEY = "catenaryarchvault.theme.v1";
  const colors = {
    catenary: "#226f54",
    parabolic: "#286da8",
    semicircular: "#a64732",
    pointedGothic: "#6d4fa3"
  };

  const elements = {
    form: document.getElementById("inputForm"),
    presetSelect: document.getElementById("presetSelect"),
    loadPresetButton: document.getElementById("loadPresetButton"),
    resetButton: document.getElementById("resetButton"),
    validationMessages: document.getElementById("validationMessages"),
    themeToggle: document.getElementById("themeToggle"),
    printButton: document.getElementById("printButton"),
    exportSvgButton: document.getElementById("exportSvgButton"),
    exportCsvButton: document.getElementById("exportCsvButton"),
    exportBriefButton: document.getElementById("exportBriefButton"),
    exportJsonButton: document.getElementById("exportJsonButton"),
    importJsonButton: document.getElementById("importJsonButton"),
    importFileInput: document.getElementById("importFileInput"),
    metricStatus: document.getElementById("metricStatus"),
    metricGsf: document.getElementById("metricGsf"),
    metricThrust: document.getElementById("metricThrust"),
    metricTRatio: document.getElementById("metricTRatio"),
    metricEccentricity: document.getElementById("metricEccentricity"),
    metricReactions: document.getElementById("metricReactions"),
    archCanvas: document.getElementById("archCanvas"),
    profileCanvas: document.getElementById("profileCanvas"),
    safetyCanvas: document.getElementById("safetyCanvas"),
    archReadout: document.getElementById("archReadout"),
    profileReadout: document.getElementById("profileReadout"),
    safetyReadout: document.getElementById("safetyReadout"),
    loadScrubber: document.getElementById("loadScrubber"),
    loadReadout: document.getElementById("loadReadout"),
    comparisonTable: document.getElementById("comparisonTable")
  };

  const state = {
    inputs: null,
    analysis: null,
    mirrorMode: false,
    activePresetKey: "gaudi-sagrada-catenary",
    archLayout: null,
    profileLayout: null,
    safetyLayout: null,
    sweep: null,
    sweepToken: 0,
    hoverJoint: null,
    draggingLoad: false,
    analyzeTimer: 0
  };

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#666";
  }

  function fmt(value, digits) {
    if (!Number.isFinite(value)) return "-";
    return Number(value).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  }

  function fixed(value, digits) {
    if (!Number.isFinite(value)) return "-";
    return Number(value).toFixed(digits);
  }

  function presetCopy(key) {
    const preset = Engine.PRESETS.find((item) => item.key === key) || Engine.PRESETS[0];
    const copy = {};
    for (const name of Object.keys(Engine.DEFAULT_INPUTS)) {
      if (preset[name] !== undefined) copy[name] = preset[name];
    }
    copy.scenarioName = preset.title;
    return Engine.normalizeInputs(copy);
  }

  function fillForm(inputs) {
    const form = elements.form;
    for (const name of ["scenarioName", "span", "rise", "profile", "taperRatio", "voussoirCount", "thickness", "depth", "stoneType", "densityKgM3", "liveLoadKn", "loadX"]) {
      if (form.elements[name]) form.elements[name].value = inputs[name];
    }
    form.elements.mirrorMode.checked = state.mirrorMode;
    updateLoadScrubber(inputs);
  }

  function collectForm() {
    const form = elements.form;
    return Engine.normalizeInputs({
      scenarioName: form.elements.scenarioName.value,
      span: Number(form.elements.span.value),
      rise: Number(form.elements.rise.value),
      profile: form.elements.profile.value,
      taperRatio: Number(form.elements.taperRatio.value),
      voussoirCount: Number(form.elements.voussoirCount.value),
      thickness: Number(form.elements.thickness.value),
      depth: Number(form.elements.depth.value),
      stoneType: form.elements.stoneType.value,
      densityKgM3: Number(form.elements.densityKgM3.value),
      liveLoadKn: Number(form.elements.liveLoadKn.value),
      loadX: Number(form.elements.loadX.value)
    });
  }

  function updateLoadScrubber(inputs) {
    const half = inputs.span / 2;
    elements.loadScrubber.min = String(-half);
    elements.loadScrubber.max = String(half);
    elements.loadScrubber.step = String(Math.max(0.001, inputs.span / 1000));
    elements.loadScrubber.value = String(inputs.loadX);
    elements.loadReadout.value = fixed(inputs.loadX, 3) + " m";
  }

  function showValidation(validation) {
    if (validation.ok) {
      elements.validationMessages.className = "validation-box ok";
      elements.validationMessages.textContent = validation.warnings.length ? validation.warnings.join(" ") : "inputs valid";
    } else {
      elements.validationMessages.className = "validation-box";
      elements.validationMessages.textContent = validation.errors.join(" ");
    }
  }

  function saveWorkspace() {
    try {
      localStorage.setItem(STORAGE_KEY, Engine.serializeWorkspace(state.inputs));
    } catch (error) {
      console.warn("autosave failed", error);
    }
  }

  function analyzeNow() {
    const inputs = collectForm();
    const validation = Engine.validateInputs(inputs);
    showValidation(validation);
    if (!validation.ok) return;
    state.inputs = validation.input;
    try {
      state.analysis = Engine.analyzeArch(validation.input);
      state.sweep = null;
      saveWorkspace();
      renderAll();
      scheduleSweep();
    } catch (error) {
      elements.validationMessages.className = "validation-box";
      elements.validationMessages.textContent = error.message;
    }
  }

  function scheduleAnalyze(delay) {
    clearTimeout(state.analyzeTimer);
    state.analyzeTimer = setTimeout(analyzeNow, delay === undefined ? 90 : delay);
  }

  function canvasContext(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, rect.width || 640);
    const height = Math.max(220, rect.height || 360);
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function line(ctx, a, b, color, width, dash) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 1;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  function polyline(ctx, points, color, width, dash, close) {
    if (!points.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 1;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    if (close) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function fillPolygon(ctx, points, fill, stroke, width) {
    if (!points.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width || 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function makeIsoTransform(width, height, xmin, xmax, ymin, ymax, padding) {
    const pad = padding || 34;
    const scale = Math.min((width - 2 * pad) / Math.max(1e-12, xmax - xmin), (height - 2 * pad) / Math.max(1e-12, ymax - ymin));
    const cx = (xmin + xmax) / 2;
    const cy = (ymin + ymax) / 2;
    return {
      scale,
      x: (x) => width / 2 + (x - cx) * scale,
      y: (y) => height / 2 - (y - cy) * scale,
      invertX: (px) => cx + (px - width / 2) / scale,
      invertY: (py) => cy - (py - height / 2) / scale
    };
  }

  function makeChartTransform(width, height, xmin, xmax, ymin, ymax, padding) {
    const pad = padding || { left: 48, right: 18, top: 24, bottom: 34 };
    return {
      x: (x) => pad.left + (x - xmin) / Math.max(1e-12, xmax - xmin) * (width - pad.left - pad.right),
      y: (y) => height - pad.bottom - (y - ymin) / Math.max(1e-12, ymax - ymin) * (height - pad.top - pad.bottom),
      invertX: (px) => xmin + (px - pad.left) / Math.max(1e-12, width - pad.left - pad.right) * (xmax - xmin),
      width,
      height,
      pad
    };
  }

  function pointerPosition(event, canvas) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function renderMetrics() {
    const analysis = state.analysis.analysis;
    elements.metricStatus.textContent = analysis.audit.overallStatus;
    elements.metricStatus.className = analysis.audit.overallStatus === "MIDDLE_THIRD_OK" ? "status-ok" : (analysis.audit.overallStatus === "CRACKED_STABLE" ? "status-cracked" : "status-collapse");
    elements.metricGsf.textContent = analysis.audit.geometricSafetyFactor >= 999999 ? "ideal" : fmt(analysis.audit.geometricSafetyFactor, 3);
    elements.metricThrust.textContent = fmt(analysis.load.horizontalThrustKn, 2) + " kN";
    elements.metricTRatio.textContent = fmt(analysis.audit.minimumThicknessOverR, 4);
    elements.metricEccentricity.textContent = fmt(analysis.thrust.maxAbsEccentricityM, 4) + " m";
    elements.metricReactions.textContent = fmt(analysis.load.reactionLeftKn, 1) + " / " + fmt(analysis.load.reactionRightKn, 1);
  }

  function drawArchCanvas() {
    if (!state.analysis) return;
    const analysis = state.analysis.analysis;
    const input = state.inputs;
    const surface = canvasContext(elements.archCanvas);
    const ctx = surface.ctx;
    const mirror = state.mirrorMode;
    const ymin = mirror ? -input.rise * 1.14 : -input.rise * 0.12;
    const ymax = input.rise * 1.18;
    const transform = makeIsoTransform(surface.width, surface.height, -input.span / 2, input.span / 2, ymin, ymax, 42);
    state.archLayout = transform;
    const textColor = cssVar("--text");
    const muted = cssVar("--muted");
    const lineColor = cssVar("--line");

    ctx.fillStyle = cssVar("--canvas-bg");
    ctx.fillRect(0, 0, surface.width, surface.height);

    const springY = transform.y(0);
    line(ctx, { x: 24, y: springY }, { x: surface.width - 24, y: springY }, muted, 1.2, [5, 5]);
    line(ctx, { x: transform.x(0), y: transform.y(ymin) }, { x: transform.x(0), y: transform.y(input.rise) }, lineColor, 1, [3, 5]);

    const upperKernel = analysis.ring.joints.map((joint) => ({
      x: transform.x(joint.x + joint.normalX * joint.thicknessM / 6),
      y: transform.y(joint.y + joint.normalY * joint.thicknessM / 6)
    }));
    const lowerKernel = analysis.ring.joints.map((joint) => ({
      x: transform.x(joint.x - joint.normalX * joint.thicknessM / 6),
      y: transform.y(joint.y - joint.normalY * joint.thicknessM / 6)
    }));
    const kernelFill = upperKernel.concat(lowerKernel.slice().reverse());
    fillPolygon(ctx, kernelFill, "rgba(48, 150, 82, 0.16)", null);
    polyline(ctx, upperKernel, "#2b8b57", 1.7);
    polyline(ctx, lowerKernel, "#2b8b57", 1.7);

    for (const voussoir of analysis.ring.voussoirs) {
      const points = voussoir.polygon.map((point) => ({ x: transform.x(point.x), y: transform.y(point.y) }));
      fillPolygon(ctx, points, voussoir.isKeystone ? "rgba(190, 126, 51, 0.86)" : (voussoir.index % 2 ? "rgba(205, 178, 126, 0.74)" : "rgba(176, 149, 101, 0.74)"), "#3f3528", voussoir.isKeystone ? 1.8 : 1.1);
    }

    const centerline = analysis.ring.joints.map((joint) => ({ x: transform.x(joint.x), y: transform.y(joint.y) }));
    polyline(ctx, centerline, cssVar("--blue"), 1.5, [8, 5]);
    const thrust = analysis.thrust.sections.map((section) => ({ x: transform.x(section.x), y: transform.y(section.thrustY) }));
    polyline(ctx, thrust, "#bd2f32", 3.2);

    for (const joint of analysis.ring.joints) {
      const point = { x: transform.x(joint.x), y: transform.y(joint.y) };
      ctx.fillStyle = joint.index === state.hoverJoint ? "#ffdf6e" : "#fff7df";
      ctx.strokeStyle = "#3c3328";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(point.x, point.y, joint.index === state.hoverJoint ? 5 : 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (mirror) {
      const mirrorCenter = analysis.ring.joints.map((joint) => ({ x: transform.x(joint.x), y: transform.y(-joint.y) }));
      const mirrorThrust = analysis.thrust.sections.map((section) => ({ x: transform.x(section.x), y: transform.y(-section.thrustY) }));
      polyline(ctx, mirrorCenter, "#7b5ac8", 2.2, [7, 5]);
      polyline(ctx, mirrorThrust, "#315d9e", 2.2);
      for (const joint of analysis.ring.joints) {
        const chain = { x: transform.x(joint.x), y: transform.y(-joint.y) };
        const weight = { x: chain.x, y: chain.y + 13 };
        line(ctx, chain, weight, "#7b5ac8", 0.9);
        ctx.fillStyle = "#5c438e";
        ctx.beginPath();
        ctx.arc(weight.x, weight.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = muted;
      ctx.font = "12px ui-monospace, monospace";
      ctx.fillText("inverted hanging-chain mirror", transform.x(-input.span / 2) + 8, transform.y(-input.rise * 0.92));
    }

    if (input.liveLoadKn > 0) {
      const x = transform.x(input.loadX);
      const top = transform.y(input.rise * 1.12);
      const bottom = transform.y(input.rise * 0.76);
      line(ctx, { x, y: top }, { x, y: bottom }, "#8b2fc2", 4);
      fillPolygon(ctx, [
        { x: x - 8, y: bottom - 10 },
        { x: x + 8, y: bottom - 10 },
        { x, y: bottom + 2 }
      ], "#8b2fc2", null);
      ctx.fillStyle = "#8b2fc2";
      ctx.font = "bold 12px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(fmt(input.liveLoadKn, 1) + " kN", x, top - 7);
    }

    if (state.hoverJoint !== null && analysis.thrust.sections[state.hoverJoint]) {
      const section = analysis.thrust.sections[state.hoverJoint];
      const x = transform.x(section.x);
      line(ctx, { x, y: transform.y(0) }, { x, y: transform.y(input.rise) }, "#ffbf3f", 1.4, [4, 4]);
    }

    ctx.fillStyle = textColor;
    ctx.font = "12px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillText("red: live thrust line", 14, 18);
    ctx.fillStyle = "#2b8b57";
    ctx.fillText("green: middle-third kernel", 14, 34);
    ctx.fillStyle = muted;
    ctx.fillText("span " + fmt(input.span, 3) + " m, rise " + fmt(input.rise, 3) + " m", 14, surface.height - 12);
  }

  function drawProfileCanvas() {
    if (!state.analysis) return;
    const surface = canvasContext(elements.profileCanvas);
    const ctx = surface.ctx;
    const input = state.inputs;
    const profiles = state.analysis.profiles;
    let maxRatio = 1.15;
    for (const type of Engine.PROFILE_TYPES) {
      for (const section of profiles[type].thrust.sections) {
        maxRatio = Math.max(maxRatio, Math.min(3, Math.abs(section.eccentricityRatio)));
      }
    }
    const transform = makeChartTransform(surface.width, surface.height, -input.span / 2, input.span / 2, 0, maxRatio, { left: 52, right: 22, top: 30, bottom: 38 });
    state.profileLayout = transform;
    ctx.fillStyle = cssVar("--canvas-bg");
    ctx.fillRect(0, 0, surface.width, surface.height);

    for (const level of [0, 1 / 3, 1, Math.floor(maxRatio * 2) / 2]) {
      if (level > maxRatio) continue;
      const y = transform.y(level);
      line(ctx, { x: transform.x(-input.span / 2), y }, { x: transform.x(input.span / 2), y }, level === 1 / 3 || level === 1 ? (level === 1 ? "#b93030" : "#2b8b57") : cssVar("--line"), level === 0 ? 1 : 1.2, level === 0 ? null : [5, 5]);
      ctx.fillStyle = cssVar("--muted");
      ctx.font = "11px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.fillText(level === 1 / 3 ? "1/3" : fixed(level, 1), transform.x(-input.span / 2) - 7, y + 4);
    }
    for (const fraction of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const xValue = input.span * fraction;
      const x = transform.x(xValue);
      line(ctx, { x, y: transform.y(0) }, { x, y: transform.y(maxRatio) }, cssVar("--line"), 0.7, [3, 6]);
      ctx.fillStyle = cssVar("--muted");
      ctx.textAlign = "center";
      ctx.fillText(fixed(xValue, 1), x, surface.height - 15);
    }

    for (const type of Engine.PROFILE_TYPES) {
      const analysis = profiles[type];
      const points = analysis.thrust.sections.map((section) => ({
        x: transform.x(section.x),
        y: transform.y(Math.min(maxRatio, Math.abs(section.eccentricityRatio)))
      }));
      polyline(ctx, points, colors[type], type === input.profile ? 3.4 : 1.8);
    }

    ctx.textAlign = "left";
    ctx.font = "11px ui-monospace, monospace";
    Engine.PROFILE_TYPES.forEach((type, index) => {
      ctx.fillStyle = colors[type];
      ctx.fillText(type, 14 + index * 112, 16);
    });
    ctx.fillStyle = cssVar("--muted");
    ctx.fillText("x in m, y = |e|/(t/2)", 14, surface.height - 2);
  }

  function scheduleSweep() {
    const token = state.sweepToken + 1;
    state.sweepToken = token;
    setTimeout(() => {
      if (!state.inputs || token !== state.sweepToken) return;
      const ratios = [];
      for (let i = 0; i <= 10; i += 1) ratios.push(0.3 + i * 0.17);
      try {
        const sweep = Engine.computeRiseSweep(state.inputs, ratios);
        if (token === state.sweepToken) {
          state.sweep = sweep;
          drawSafetyCanvas();
        }
      } catch (error) {
        console.warn("rise sweep failed", error);
      }
    }, 40);
  }

  function drawSafetyCanvas() {
    const surface = canvasContext(elements.safetyCanvas);
    const ctx = surface.ctx;
    ctx.fillStyle = cssVar("--canvas-bg");
    ctx.fillRect(0, 0, surface.width, surface.height);
    if (!state.sweep || !state.sweep.points.length) {
      ctx.fillStyle = cssVar("--muted");
      ctx.font = "13px ui-monospace, monospace";
      ctx.fillText("computing rise sweep...", 18, 28);
      return;
    }
    const points = state.sweep.points.filter((point) => point.geometricSafetyFactor > 0 && point.horizontalThrustKn > 0);
    const ratios = points.map((point) => point.riseToSpan);
    const xmin = Math.min.apply(null, ratios);
    const xmax = Math.max.apply(null, ratios);
    const logValues = points.flatMap((point) => [Math.log10(point.geometricSafetyFactor), Math.log10(point.horizontalThrustKn)]);
    let ymin = Math.min.apply(null, logValues);
    let ymax = Math.max.apply(null, logValues);
    if (ymax - ymin < 1) {
      ymax += 0.5;
      ymin -= 0.5;
    }
    const transform = makeChartTransform(surface.width, surface.height, xmin, xmax, ymin, ymax, { left: 52, right: 22, top: 30, bottom: 38 });
    state.safetyLayout = transform;
    for (let power = Math.ceil(ymin); power <= Math.floor(ymax); power += 1) {
      const y = transform.y(power);
      line(ctx, { x: transform.x(xmin), y }, { x: transform.x(xmax), y }, cssVar("--line"), 0.8, [4, 5]);
      ctx.fillStyle = cssVar("--muted");
      ctx.font = "11px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.fillText("1e" + power, transform.x(xmin) - 7, y + 4);
    }
    const gsfPoints = points.map((point) => ({ x: transform.x(point.riseToSpan), y: transform.y(Math.log10(point.geometricSafetyFactor)) }));
    const thrustPoints = points.map((point) => ({ x: transform.x(point.riseToSpan), y: transform.y(Math.log10(point.horizontalThrustKn)) }));
    polyline(ctx, gsfPoints, "#2b8b57", 3);
    polyline(ctx, thrustPoints, "#b35a24", 2.4, [8, 5]);
    for (const point of points) {
      ctx.fillStyle = "#2b8b57";
      ctx.beginPath();
      ctx.arc(transform.x(point.riseToSpan), transform.y(Math.log10(point.geometricSafetyFactor)), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const currentRatio = state.inputs.rise / state.inputs.span;
    if (currentRatio >= xmin && currentRatio <= xmax) {
      const x = transform.x(currentRatio);
      line(ctx, { x, y: transform.y(ymin) }, { x, y: transform.y(ymax) }, cssVar("--accent"), 1.6, [6, 4]);
    }
    ctx.fillStyle = "#2b8b57";
    ctx.font = "12px ui-monospace, monospace";
    ctx.textAlign = "left";
    ctx.fillText("GSF log10", 16, 17);
    ctx.fillStyle = "#b35a24";
    ctx.fillText("thrust kN log10", 112, 17);
    ctx.fillStyle = cssVar("--muted");
    ctx.fillText("H/L", surface.width - 44, surface.height - 12);
  }

  function renderComparisonTable() {
    const tbody = elements.comparisonTable.querySelector("tbody");
    tbody.textContent = "";
    for (const row of state.analysis.comparison) {
      const tr = document.createElement("tr");
      const cells = [
        row.profileType,
        row.overallStatus,
        row.geometricSafetyFactor >= 999999 ? "ideal" : fmt(row.geometricSafetyFactor, 3),
        fmt(row.minimumThicknessOverR, 4),
        fmt(row.maxAbsEccentricityM, 4),
        fmt(row.horizontalThrustKn, 2)
      ];
      cells.forEach((value, index) => {
        const td = document.createElement("td");
        td.textContent = value;
        if (index === 1) {
          td.className = value === "MIDDLE_THIRD_OK" ? "status-ok" : (value === "CRACKED_STABLE" ? "status-cracked" : "status-collapse");
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
  }

  function renderAll() {
    updateLoadScrubber(state.inputs);
    renderMetrics();
    renderComparisonTable();
    drawArchCanvas();
    drawProfileCanvas();
    drawSafetyCanvas();
    const analysis = state.analysis.analysis;
    elements.archReadout.value = analysis.profileType + " | " + analysis.audit.overallStatus;
    elements.profileReadout.value = "kernel limit 0.333, hinge limit 1.0";
    elements.safetyReadout.value = "sweep pending";
  }

  function updateArchHover(event) {
    if (!state.archLayout || !state.analysis) return;
    const pos = pointerPosition(event, elements.archCanvas);
    const wx = state.archLayout.invertX(pos.x);
    if (state.draggingLoad) {
      const half = state.inputs.span / 2;
      const clamped = Engine.clamp(wx, -half, half);
      elements.form.elements.loadX.value = fixed(clamped, 4);
      elements.loadScrubber.value = String(clamped);
      elements.loadReadout.value = fixed(clamped, 3) + " m";
      scheduleAnalyze(130);
    }
    let nearest = 0;
    let best = Infinity;
    const sections = state.analysis.analysis.thrust.sections;
    for (const section of sections) {
      const d = Math.abs(section.x - wx);
      if (d < best) {
        best = d;
        nearest = section.jointIndex;
      }
    }
    state.hoverJoint = nearest;
    const section = sections[nearest];
    elements.archReadout.value = "joint " + nearest + " | x " + fixed(section.x, 3) + " m | e " + fixed(section.eccentricityM, 4) + " m | " + section.status;
    drawArchCanvas();
  }

  function updateProfileHover(event) {
    if (!state.profileLayout || !state.analysis) return;
    const pos = pointerPosition(event, elements.profileCanvas);
    const x = state.profileLayout.invertX(pos.x);
    const parts = [];
    for (const type of Engine.PROFILE_TYPES) {
      const sections = state.analysis.profiles[type].thrust.sections;
      let nearest = sections[0];
      for (const section of sections) {
        if (Math.abs(section.x - x) < Math.abs(nearest.x - x)) nearest = section;
      }
      parts.push(type.slice(0, 4) + " " + fixed(Math.abs(nearest.eccentricityRatio), 3));
    }
    elements.profileReadout.value = "x " + fixed(x, 2) + " m | " + parts.join(" | ");
  }

  function updateSafetyHover(event) {
    if (!state.safetyLayout || !state.sweep) return;
    const pos = pointerPosition(event, elements.safetyCanvas);
    const ratio = state.safetyLayout.invertX(pos.x);
    let nearest = state.sweep.points[0];
    for (const point of state.sweep.points) {
      if (Math.abs(point.riseToSpan - ratio) < Math.abs(nearest.riseToSpan - ratio)) nearest = point;
    }
    elements.safetyReadout.value = "H/L " + fixed(nearest.riseToSpan, 2) + " | GSF " + fmt(nearest.geometricSafetyFactor, 2) + " | H " + fmt(nearest.horizontalThrustKn, 1) + " kN";
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function exportCurrent(kind) {
    if (!state.analysis) return;
    const analysis = state.analysis.analysis;
    const stamp = inputSafeFilename(state.inputs.scenarioName || "catenary-arch");
    if (kind === "svg") download(stamp + "-blueprint.svg", Engine.generateSvgBlueprint(analysis), "image/svg+xml;charset=utf-8");
    if (kind === "csv") download(stamp + "-voussoirs.csv", Engine.voussoirsToCSV(analysis), "text/csv;charset=utf-8");
    if (kind === "md") download(stamp + "-brief.md", Engine.createMarkdownBrief(analysis), "text/markdown;charset=utf-8");
    if (kind === "json") download(stamp + "-workspace.json", Engine.serializeWorkspace(state.inputs), "application/json;charset=utf-8");
  }

  function inputSafeFilename(text) {
    return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "catenary-arch";
  }

  function loadPreset(key) {
    state.activePresetKey = key;
    state.inputs = presetCopy(key);
    fillForm(state.inputs);
    analyzeNow();
  }

  function initializeControls() {
    for (const preset of Engine.PRESETS) {
      const option = document.createElement("option");
      option.value = preset.key;
      option.textContent = preset.title;
      elements.presetSelect.appendChild(option);
    }
    elements.presetSelect.value = state.activePresetKey;
    elements.loadPresetButton.addEventListener("click", () => loadPreset(elements.presetSelect.value));
    elements.resetButton.addEventListener("click", () => loadPreset(state.activePresetKey));
    elements.form.addEventListener("submit", (event) => {
      event.preventDefault();
      analyzeNow();
    });
    elements.form.addEventListener("change", (event) => {
      if (event.target.name === "mirrorMode") {
        state.mirrorMode = elements.form.elements.mirrorMode.checked;
        drawArchCanvas();
        return;
      }
      if (event.target.name === "stoneType") {
        elements.form.elements.densityKgM3.value = Engine.STONE_DENSITIES[elements.form.elements.stoneType.value];
      }
      scheduleAnalyze(120);
    });
    elements.loadScrubber.addEventListener("input", () => {
      elements.form.elements.loadX.value = elements.loadScrubber.value;
      elements.loadReadout.value = fixed(Number(elements.loadScrubber.value), 3) + " m";
      scheduleAnalyze(110);
    });
    elements.themeToggle.addEventListener("click", toggleTheme);
    elements.printButton.addEventListener("click", () => window.print());
    elements.exportSvgButton.addEventListener("click", () => exportCurrent("svg"));
    elements.exportCsvButton.addEventListener("click", () => exportCurrent("csv"));
    elements.exportBriefButton.addEventListener("click", () => exportCurrent("md"));
    elements.exportJsonButton.addEventListener("click", () => exportCurrent("json"));
    elements.importJsonButton.addEventListener("click", () => elements.importFileInput.click());
    elements.importFileInput.addEventListener("change", importWorkspaceFile);

    elements.archCanvas.addEventListener("pointermove", updateArchHover);
    elements.archCanvas.addEventListener("pointerdown", (event) => {
      state.draggingLoad = true;
      elements.archCanvas.setPointerCapture(event.pointerId);
      updateArchHover(event);
    });
    elements.archCanvas.addEventListener("pointerup", (event) => {
      state.draggingLoad = false;
      elements.archCanvas.releasePointerCapture(event.pointerId);
      analyzeNow();
    });
    elements.archCanvas.addEventListener("pointerleave", () => {
      state.hoverJoint = null;
      if (!state.draggingLoad) drawArchCanvas();
    });
    elements.profileCanvas.addEventListener("pointermove", updateProfileHover);
    elements.safetyCanvas.addEventListener("pointermove", updateSafetyHover);
    window.addEventListener("resize", () => {
      drawArchCanvas();
      drawProfileCanvas();
      drawSafetyCanvas();
    });
  }

  function importWorkspaceFile() {
    const file = elements.importFileInput.files && elements.importFileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const workspace = Engine.parseWorkspace(String(reader.result));
        state.inputs = workspace.inputs;
        fillForm(state.inputs);
        analyzeNow();
      } catch (error) {
        elements.validationMessages.className = "validation-box";
        elements.validationMessages.textContent = error.message;
      }
    };
    reader.readAsText(file);
    elements.importFileInput.value = "";
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    elements.themeToggle.textContent = theme === "dark" ? "Light theme" : "Dark theme";
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      console.warn("theme save failed", error);
    }
    if (state.analysis) {
      drawArchCanvas();
      drawProfileCanvas();
      drawSafetyCanvas();
    }
  }

  function toggleTheme() {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  }

  function restoreInitialState() {
    let restored = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) restored = Engine.parseWorkspace(saved).inputs;
    } catch (error) {
      console.warn("workspace restore failed", error);
    }
    state.inputs = restored || presetCopy(state.activePresetKey);
    fillForm(state.inputs);
    analyzeNow();
  }

  function initializeServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("service worker registration failed", error));
    }
  }

  initializeControls();
  const savedTheme = (() => {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (error) {
      return null;
    }
  })();
  if (savedTheme) applyTheme(savedTheme);
  restoreInitialState();
  initializeServiceWorker();
})();
