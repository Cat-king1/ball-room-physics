(() => {
  const canvas = document.querySelector("#room");
  const context = canvas.getContext("2d");
  const addButton = document.querySelector("#add-ball");
  const addSpikeButton = document.querySelector("#add-spike");
  const addBalloonButton = document.querySelector("#add-balloon");
  const toggleButton = document.querySelector("#toggle-play");
  const toggleLabel = document.querySelector("#toggle-label");
  const resetButton = document.querySelector("#reset");
  const gravitySlider = document.querySelector("#gravity");
  const gravityValue = document.querySelector("#gravity-value");
  const gravityDirection = document.querySelector("#gravity-direction");
  const airResistanceToggle = document.querySelector("#air-resistance");
  const airResistanceState = document.querySelector("#air-resistance-state");
  const countLabel = document.querySelector("#ball-count");
  const roomState = document.querySelector("#room-state");
  const badge = document.querySelector(".canvas-badge");
  const badgeState = document.querySelector("#badge-state");
  const emptyHint = document.querySelector("#empty-hint");

  const colors = [
    { hex: "#ff3434", name: "red", polarity: 1 },
    { hex: "#3485ff", name: "blue", polarity: -1 },
    { hex: "#ffffff", name: "white", polarity: 1 },
  ];
  const balls = [];
  const spikes = [];
  const fixedStep = 1 / 120;
  const clumpMergeThreshold = 8;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let gravity = Number(gravitySlider.value);
  let airResistance = false;
  let running = true;
  let accumulator = 0;
  let lastFrame = 0;
  let nextId = 0;
  let drag = null;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    for (const ball of balls) {
      ball.x = clamp(ball.x, ball.radius, Math.max(ball.radius, width - ball.radius));
      ball.y = clamp(ball.y, ball.radius, Math.max(ball.radius, height - ball.radius));
    }
    for (const spike of spikes) {
      spike.x = clamp(spike.x, spike.radius, Math.max(spike.radius, width - spike.radius));
      spike.y = clamp(spike.y, spike.radius, Math.max(spike.radius, height - spike.radius));
    }
    draw();
  }

  function addBall(x = random(48, Math.max(49, width - 48)), y = random(35, Math.max(36, height * 0.45))) {
    const radius = random(8, 12);
    const color = colors[Math.floor(Math.random() * colors.length)];
    balls.push({
      id: nextId++,
      x: clamp(x, radius, Math.max(radius, width - radius)),
      y: clamp(y, radius, Math.max(radius, height - radius)),
      vx: random(-100, 100),
      vy: random(-25, 30),
      radius,
      mass: radius * radius,
      memberCount: 1,
      merged: false,
      tier: "regular",
      color: color.hex,
      colorName: color.name,
      polarity: color.polarity,
      rotation: random(0, Math.PI * 2),
    });
    updateCount();
    draw();
  }

  function addSpikyBall() {
    const radius = random(14, 18);
    spikes.push({
      x: random(radius, Math.max(radius, width - radius)),
      y: random(radius, Math.max(radius, height - radius)),
      radius,
      rotation: random(0, Math.PI * 2),
    });
    draw();
  }

  function addBalloon() {
    const radius = random(22, 28);
    balls.push({
      id: nextId++,
      x: random(radius, Math.max(radius, width - radius)),
      y: random(radius, Math.max(radius, height - radius)),
      vx: random(-120, 120),
      vy: random(-90, 50),
      radius,
      initialRadius: radius,
      mass: radius * radius,
      memberCount: 1,
      merged: false,
      tier: "regular",
      color: "#f061c6",
      colorName: "balloon",
      polarity: 1,
      balloon: true,
      balloonAge: 0,
      balloonDuration: 10,
      nozzleAngle: random(0, Math.PI * 2),
      spin: random(-3, 3),
      thrust: random(80, 140),
      rotation: random(0, Math.PI * 2),
    });
    updateCount();
    draw();
  }

  function updateCount() {
    countLabel.textContent = String(balls.length).padStart(2, "0");
    emptyHint.hidden = balls.length > 0;
  }

  function resolveWalls(ball) {
    const bounce = 1;
    if (ball.x - ball.radius < 0) {
      ball.x = ball.radius;
      ball.vx = Math.abs(ball.vx) * bounce;
    } else if (ball.x + ball.radius > width) {
      ball.x = width - ball.radius;
      ball.vx = -Math.abs(ball.vx) * bounce;
    }
    if (ball.y - ball.radius < 0) {
      ball.y = ball.radius;
      ball.vy = Math.abs(ball.vy) * bounce;
    } else if (ball.y + ball.radius > height) {
      ball.y = height - ball.radius;
      ball.vy = -Math.abs(ball.vy) * bounce;
    }
  }

  function resolveBallCollision(a, b) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let distance = Math.hypot(dx, dy);
    const minimumDistance = a.radius + b.radius;
    if (distance >= minimumDistance) return;
    if (distance < 0.001) {
      dx = 0.001;
      dy = 0;
      distance = 0.001;
    }

    const nx = dx / distance;
    const ny = dy / distance;
    const overlap = minimumDistance - distance;
    const inverseA = 1 / a.mass;
    const inverseB = 1 / b.mass;
    const inverseTotal = inverseA + inverseB;
    const correction = Math.max(overlap - 0.01, 0) * 0.82 / inverseTotal;
    a.x -= nx * correction * inverseA;
    a.y -= ny * correction * inverseA;
    b.x += nx * correction * inverseB;
    b.y += ny * correction * inverseB;

    const relativeVelocity = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (relativeVelocity >= 0) return;
    const impulse = -2 * relativeVelocity / inverseTotal;
    a.vx -= impulse * inverseA * nx;
    a.vy -= impulse * inverseA * ny;
    b.vx += impulse * inverseB * nx;
    b.vy += impulse * inverseB * ny;
  }

  function popBallsTouchingSpikes() {
    if (spikes.length === 0 || balls.length === 0) return;
    const remaining = balls.filter((ball) => !spikes.some((spike) =>
      (ball.x - spike.x) ** 2 + (ball.y - spike.y) ** 2 <= (ball.radius + spike.radius) ** 2
    ));
    if (remaining.length === balls.length) return;
    if (drag && !remaining.includes(drag.ball)) {
      drag = null;
      canvas.classList.remove("is-dragging");
    }
    balls.splice(0, balls.length, ...remaining);
    updateCount();
  }

  function attractsByColor(a, b) {
    if (a.merged || b.merged) return true;
    return a.colorName === "blue" && (b.colorName === "red" || b.colorName === "white") ||
      b.colorName === "blue" && (a.colorName === "red" || a.colorName === "white");
  }

  function mergeAttractedClumps() {
    const parents = balls.map((_, index) => index);
    const find = (index) => {
      while (parents[index] !== index) {
        parents[index] = parents[parents[index]];
        index = parents[index];
      }
      return index;
    };

    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i];
        const b = balls[j];
        if (a.balloon || b.balloon) continue;
        const tier = a.tier || "regular";
        if (tier === "extra" || tier !== (b.tier || "regular")) continue;
        if (!attractsByColor(a, b)) continue;
        const mergeRange = (a.radius + b.radius) * 1.6;
        if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > mergeRange ** 2) continue;
        const rootA = find(i);
        const rootB = find(j);
        if (rootA !== rootB) parents[rootB] = rootA;
      }
    }

    const groups = new Map();
    balls.forEach((ball, index) => {
      const root = find(index);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(ball);
    });

    const mergedGroups = [...groups.values()].filter((group) =>
      group.length > 1 &&
      (group[0].tier === "big"
        ? group.length >= clumpMergeThreshold
        : group.reduce((count, ball) => count + (ball.memberCount || 1), 0) >= clumpMergeThreshold)
    );
    if (mergedGroups.length === 0) return;

    const consumed = new Set(mergedGroups.flat());
    const survivors = balls.filter((ball) => !consumed.has(ball));
    for (const group of mergedGroups) {
      let mass = 0;
      let x = 0;
      let y = 0;
      let vx = 0;
      let vy = 0;
      let memberCount = 0;
      let selectedColor = group[0];
      const colorMass = new Map();

      for (const ball of group) {
        mass += ball.mass;
        x += ball.x * ball.mass;
        y += ball.y * ball.mass;
        vx += ball.vx * ball.mass;
        vy += ball.vy * ball.mass;
        memberCount += ball.memberCount || 1;
        colorMass.set(ball.colorName, (colorMass.get(ball.colorName) || 0) + ball.mass);
      }

      const dominantColor = [...colorMass].sort((a, b) => b[1] - a[1])[0][0];
      selectedColor = group.find((ball) => ball.colorName === dominantColor);
      survivors.push({
        id: nextId++,
        x: x / mass,
        y: y / mass,
        vx: vx / mass,
        vy: vy / mass,
        mass,
        radius: Math.sqrt(mass),
        memberCount,
        merged: true,
        tier: group[0].tier === "big" ? "extra" : "big",
        color: selectedColor.color,
        colorName: selectedColor.colorName,
        polarity: selectedColor.polarity,
        rotation: 0,
      });
    }

    balls.splice(0, balls.length, ...survivors);
    updateCount();
  }

  function applyColorForces(dt) {
    const interactionRange = 340;
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i];
        const b = balls[j];
        if (a.balloon || b.balloon) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared > interactionRange * interactionRange || distanceSquared < 1) continue;

        const distance = Math.sqrt(distanceSquared);
        let forceStrength;
        if (a.merged || b.merged || attractsByColor(a, b)) {
          forceStrength = -60000;
        } else if (a.colorName === b.colorName) {
          forceStrength = 24000;
        } else {
          forceStrength = 48000;
        }
        const distanceScale = Math.min(1, 4000 / distanceSquared);
        const impulse = forceStrength * distanceScale * dt;
        const inverseA = 1 / a.mass;
        const inverseB = 1 / b.mass;
        const nx = dx / distance;
        const ny = dy / distance;
        a.vx -= nx * impulse * inverseA;
        a.vy -= ny * impulse * inverseA;
        b.vx += nx * impulse * inverseB;
        b.vy += ny * impulse * inverseB;
      }
    }
  }

  function step(dt) {
    mergeAttractedClumps();
    applyColorForces(dt);
    for (const ball of balls) {
      if (ball.balloon) {
        ball.balloonAge += dt;
        const deflation = clamp(ball.balloonAge / ball.balloonDuration, 0, 1);
        ball.radius = ball.initialRadius * (1 - 0.78 * deflation);
        ball.mass = ball.radius * ball.radius;
        ball.rotation += ball.spin * dt;
        const nozzleDirection = ball.nozzleAngle + Math.sin(ball.balloonAge * 4) * 0.8;
        ball.vx += Math.cos(nozzleDirection) * ball.thrust * dt;
        ball.vy += Math.sin(nozzleDirection) * ball.thrust * dt;
      }
      if (drag?.ball === ball) continue;
      ball.vy += gravity * dt;
      if (airResistance) {
        const drag = Math.exp(-0.65 * dt);
        ball.vx *= drag;
        ball.vy *= drag;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.rotation += ball.vx * dt / ball.radius;
      resolveWalls(ball);
    }
    const remaining = balls.filter((ball) => !ball.balloon || ball.balloonAge < ball.balloonDuration);
    if (remaining.length !== balls.length) {
      if (drag && !remaining.includes(drag.ball)) {
        drag = null;
        canvas.classList.remove("is-dragging");
      }
      balls.splice(0, balls.length, ...remaining);
      updateCount();
    }
    popBallsTouchingSpikes();
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        resolveBallCollision(balls[i], balls[j]);
      }
    }
    for (const ball of balls) resolveWalls(ball);
  }

  function drawBall(ball) {
    if (ball.balloon) {
      drawBalloon(ball);
      return;
    }
    context.save();
    context.translate(ball.x, ball.y);
    context.rotate(ball.rotation);
    context.shadowColor = `${ball.color}66`;
    context.shadowBlur = 17;
    const gradient = context.createRadialGradient(
      -ball.radius * 0.34, -ball.radius * 0.4, ball.radius * 0.08,
      0, 0, ball.radius * 1.1,
    );
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.13, ball.color);
    gradient.addColorStop(1, ball.color);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(0, 0, ball.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(255,255,255,.35)";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(0, 0, ball.radius - 1, 0, Math.PI * 2);
    context.stroke();
    if (ball.tier === "big" || ball.tier === "extra") {
      context.save();
      context.beginPath();
      context.arc(0, 0, ball.radius - 1, 0, Math.PI * 2);
      context.clip();
      const shade = ball.colorName === "white" ? "rgba(54, 62, 76, .28)" : "rgba(15, 20, 32, .3)";
      const highlight = ball.colorName === "white" ? "rgba(255, 255, 255, .55)" : "rgba(255, 255, 255, .32)";
      const craters = [
        [-0.38, -0.28, 0.19],
        [0.18, -0.43, 0.12],
        [0.42, -0.08, 0.2],
        [-0.12, 0.02, 0.25],
        [-0.42, 0.35, 0.13],
        [0.24, 0.37, 0.17],
        [0.03, 0.61, 0.09],
      ];
      for (const [x, y, size] of craters) {
        const craterX = x * ball.radius;
        const craterY = y * ball.radius;
        const craterRadius = size * ball.radius;
        context.fillStyle = shade;
        context.beginPath();
        context.arc(craterX, craterY, craterRadius, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = highlight;
        context.lineWidth = Math.max(0.7, ball.radius * 0.025);
        context.beginPath();
        context.arc(craterX - craterRadius * 0.08, craterY - craterRadius * 0.08, craterRadius * 0.76, Math.PI * 1.05, Math.PI * 1.85);
        context.stroke();
      }
      context.restore();
    }
    context.restore();
  }

  function drawBalloon(ball) {
    context.save();
    context.translate(ball.x, ball.y);
    context.rotate(ball.rotation);
    context.shadowColor = "rgba(240, 97, 198, .58)";
    context.shadowBlur = 17;
    const gradient = context.createRadialGradient(
      -ball.radius * 0.32, -ball.radius * 0.38, ball.radius * 0.06,
      0, 0, ball.radius * 1.1,
    );
    gradient.addColorStop(0, "#ffe8fa");
    gradient.addColorStop(0.18, "#ff9ae5");
    gradient.addColorStop(1, "#d938a9");
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(0, ball.radius);
    context.quadraticCurveTo(-ball.radius * 0.18, ball.radius * 0.68, -ball.radius * 0.62, ball.radius * 0.32);
    context.bezierCurveTo(-ball.radius * 1.02, -ball.radius * 0.08, -ball.radius * 0.8, -ball.radius, 0, -ball.radius);
    context.bezierCurveTo(ball.radius * 0.8, -ball.radius, ball.radius * 1.02, -ball.radius * 0.08, ball.radius * 0.62, ball.radius * 0.32);
    context.quadraticCurveTo(ball.radius * 0.18, ball.radius * 0.68, 0, ball.radius);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = "rgba(255,255,255,.62)";
    context.beginPath();
    context.ellipse(-ball.radius * 0.36, -ball.radius * 0.28, ball.radius * 0.12, ball.radius * 0.3, -0.35, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#b92c8a";
    context.beginPath();
    context.moveTo(-ball.radius * 0.13, ball.radius * 0.83);
    context.lineTo(ball.radius * 0.13, ball.radius * 0.83);
    context.lineTo(0, ball.radius * 1.08);
    context.closePath();
    context.fill();
    context.restore();
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    for (const ball of balls) drawBall(ball);
    for (const spike of spikes) drawSpikyBall(spike);
  }

  function drawSpikyBall(spike) {
    context.save();
    context.translate(spike.x, spike.y);
    context.rotate(spike.rotation);
    context.shadowColor = "rgba(255, 174, 64, .75)";
    context.shadowBlur = 14;
    context.beginPath();
    const points = 16;
    for (let i = 0; i < points * 2; i++) {
      const angle = (i * Math.PI) / points;
      const radius = i % 2 === 0 ? spike.radius : spike.radius * 0.68;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    const gradient = context.createRadialGradient(-spike.radius * 0.2, -spike.radius * 0.25, 1, 0, 0, spike.radius);
    gradient.addColorStop(0, "#fff3c2");
    gradient.addColorStop(0.45, "#ffbd59");
    gradient.addColorStop(1, "#e87932");
    context.fillStyle = gradient;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(255, 239, 190, .8)";
    context.lineWidth = 1;
    context.stroke();
    context.beginPath();
    context.arc(0, 0, spike.radius * 0.42, 0, Math.PI * 2);
    context.fillStyle = "#b94c32";
    context.fill();
    context.beginPath();
    context.arc(-spike.radius * 0.12, -spike.radius * 0.14, spike.radius * 0.13, 0, Math.PI * 2);
    context.fillStyle = "rgba(255, 243, 194, .8)";
    context.fill();
    context.restore();
  }

  function frame(timestamp) {
    if (!lastFrame) lastFrame = timestamp;
    const elapsed = Math.min((timestamp - lastFrame) / 1000, 0.05);
    lastFrame = timestamp;
    if (running) {
      accumulator += elapsed;
      while (accumulator >= fixedStep) {
        step(fixedStep);
        accumulator -= fixedStep;
      }
    }
    draw();
    requestAnimationFrame(frame);
  }

  function pointerPosition(event) {
    const bounds = canvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  canvas.addEventListener("pointerdown", (event) => {
    const point = pointerPosition(event);
    const ball = [...balls].reverse().find((item) => Math.hypot(item.x - point.x, item.y - point.y) <= item.radius + 5);
    if (!ball) {
      addBall(point.x, point.y);
      return;
    }
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
    drag = { ball, pointerId: event.pointerId, lastX: point.x, lastY: point.y, lastTime: performance.now(), vx: 0, vy: 0 };
    ball.vx = 0;
    ball.vy = 0;
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = pointerPosition(event);
    const now = performance.now();
    const elapsed = Math.max((now - drag.lastTime) / 1000, 0.001);
    drag.vx = (point.x - drag.lastX) / elapsed;
    drag.vy = (point.y - drag.lastY) / elapsed;
    drag.ball.x = clamp(point.x, drag.ball.radius, Math.max(drag.ball.radius, width - drag.ball.radius));
    drag.ball.y = clamp(point.y, drag.ball.radius, Math.max(drag.ball.radius, height - drag.ball.radius));
    drag.lastX = point.x;
    drag.lastY = point.y;
    drag.lastTime = now;
  });

  function releaseBall(event) {
    if (!drag || (event && drag.pointerId !== event.pointerId)) return;
    drag.ball.vx = clamp(drag.vx * 0.58, -1500, 1500);
    drag.ball.vy = clamp(drag.vy * 0.58, -1500, 1500);
    drag = null;
    canvas.classList.remove("is-dragging");
  }
  canvas.addEventListener("pointerup", releaseBall);
  canvas.addEventListener("pointercancel", releaseBall);
  canvas.addEventListener("lostpointercapture", releaseBall);

  addButton.addEventListener("click", () => addBall());
  addSpikeButton.addEventListener("click", addSpikyBall);
  addBalloonButton.addEventListener("click", addBalloon);
  toggleButton.addEventListener("click", () => {
    running = !running;
    toggleButton.setAttribute("aria-pressed", String(!running));
    toggleLabel.textContent = running ? "Pause" : "Resume";
    roomState.textContent = running ? "IN MOTION" : "PAUSED";
    badgeState.textContent = running ? "SIMULATION LIVE" : "SIMULATION PAUSED";
    badge.classList.toggle("paused", !running);
    toggleButton.querySelector(".play-icon").textContent = running ? "Ⅱ" : "▶";
    if (running) lastFrame = 0;
  });
  resetButton.addEventListener("click", () => {
    balls.length = 0;
    spikes.length = 0;
    drag = null;
    updateCount();
    draw();
  });
  gravitySlider.addEventListener("input", () => {
    gravity = Number(gravitySlider.value);
    gravityValue.textContent = String(gravity);
    gravityDirection.textContent = gravity < 0 ? "↑" : "↓";
    const min = Number(gravitySlider.min);
    const max = Number(gravitySlider.max);
    const progress = ((gravity - min) / (max - min)) * 100;
    gravitySlider.style.setProperty("--progress", `${progress}%`);
  });
  airResistanceToggle.addEventListener("change", () => {
    airResistance = airResistanceToggle.checked;
    airResistanceState.textContent = airResistance ? "ON" : "OFF";
  });

  window.addEventListener("resize", resize);
  resize();
  updateCount();
  gravitySlider.dispatchEvent(new Event("input"));
  requestAnimationFrame(frame);
})();
