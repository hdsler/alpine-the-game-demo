import { MountainView, loadElevation } from "./terrain.js";

(async () => {
  const { grid, waypoints } = globalThis.Everest;
  const {
    route, clients, guides, baseCost, start, act, forecast, settlement, events, canChoose,
    resolveEvent, elevations, elevationAt, locationAt, weatherBands,
  } = globalThis.Alpine;
  const meters = (value) => Intl.NumberFormat("ru").format(value) + " м";
  const money = (value) => Intl.NumberFormat("ru", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(value);
  let state = null;
  const mountainCanvas = document.querySelector("#mountain-view");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const outcomes = {
    summit: ["Вершина взята", "Команда побывала на вершине и вернулась в базовый лагерь."],
    return: ["Группа вернулась", "Команда спустилась в лагерь. Клиент оплатил часть стоимости."],
    rescue: ["Экспедиция прервана", "Потребовалась спасательная операция. Расходы выросли."],
  };
  const error = document.querySelector("#startup-error");
  const status = document.querySelector("#game-status");
  const portrait = matchMedia("(max-aspect-ratio: 1/1)");
  const dimensions = () => portrait.matches ? [640, 1110] : [1440, 850];
  const palette = {
    ink: 0x111b25, fill: 0x202e3a, edge: 0x53626b, accent: 0xffc28b,
    warm: "#ffc28b", paper: "#f6f1e4", soft: "#bfc9cc", dark: "#1d2025",
  };

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }

  if (!globalThis.Phaser) {
    showError("Phaser не загрузился. Установи зависимости командой npm install.");
    return;
  }
  let mountain;
  try {
    const elevationGrid = await loadElevation(grid);
    mountain = new MountainView(mountainCanvas, elevationGrid, waypoints, reducedMotion);
  } catch (failure) {
    console.error(failure);
    showError(failure.message === "WebGL 2 unavailable"
      ? "Для 3D-горы нужен WebGL 2. Проверь графическое ускорение в браузере."
      : "Данные Эвереста не загрузились. Открой демку через локальный HTTP-сервер.");
    return;
  }

  class Ridge extends Phaser.Scene {
    create() {
      this.shade = this.add.graphics();
      this.chrome = this.add.container(0, 0);
      this.geo = this.add.container(0, 0);
      this.leaders = this.add.graphics();
      this.geo.add(this.leaders);
      this.waypoints = waypoints.map(({ name, mapName }, i) => {
        const label = this.mapTag(mapName ?? name, i === route.length - 1);
        label.setInteractive({ useHandCursor: true });
        label.on("pointerup", () => {
          if (this.mapDragDistance < 5) mountain.focusWaypoint(i);
        });
        return label;
      });
      this.groupTag = this.mapTag("", true).setDepth(1).setVisible(false);
      this.geo.bringToTop(this.groupTag);
      this.ui = this.add.container(0, 0);
      this.buttons = [];
      this.selected = 0;
      this.client = "trained";
      this.guide = "standard";
      this.nextSeed = 3;
      this.keyboardMode = false;

      const canvas = this.game.canvas;
      canvas.tabIndex = 0;
      canvas.setAttribute("aria-label", "Alpine The Game. Выбор клавишами Tab или стрелками, подтверждение Enter. F — камера к группе.");
      canvas.addEventListener("keydown", (event) => {
        if (!this.cameraKey(event)) this.key(event);
      });
      this.bindCamera(canvas);
      this.scale.on("resize", () => this.sizeMountain());
      canvas.addEventListener("blur", () => {
        this.keyboardMode = false;
        this.highlight();
      });
      this.input.on("pointerdown", () => canvas.focus({ preventScroll: true }));
      portrait.addEventListener("change", () => this.layout());
      this.layout();
    }

    layout() {
      const [w, h] = dimensions();
      this.scale.setGameSize(w, h);
      const vertical = portrait.matches;
      const artWidth = vertical ? w : 1044;
      const artHeight = vertical ? 522 : h;
      this.mapWidth = artWidth;
      this.mapHeight = artHeight;
      this.sizeMountain();
      this.shade.clear();
      if (vertical) this.shade.fillStyle(palette.ink).fillRect(0, artHeight, w, h - artHeight);
      else this.shade.fillStyle(palette.ink).fillRect(artWidth, 0, w - artWidth, h);
      if (vertical) {
        this.shade.fillGradientStyle(palette.ink, palette.ink, palette.ink, palette.ink, 0, 0, 1, 1);
        this.shade.fillRect(0, artHeight - 87, w, 88);
      } else {
        this.shade.fillGradientStyle(palette.ink, palette.ink, palette.ink, palette.ink, 0, 1, 0, 1);
        this.shade.fillRect(artWidth - 350, 0, 351, h);
      }
      this.shade.fillGradientStyle(0x0b141f, 0x0b141f, 0x0b141f, 0x0b141f, 0.88, 0.88, 0, 0);
      this.shade.fillRect(0, 0, artWidth, vertical ? 125 : 155);

      this.chrome.removeAll(true);
      this.text(28, 20, "Alpine The Game", { size: vertical ? 36 : 51, family: "Georgia, serif" }, this.chrome);
      this.text(31, vertical ? 69 : 81, "ЭВЕРЕСТ  /  ЮЖНЫЙ МАРШРУТ  /  8 849 М",
        { size: vertical ? 15 : 17, color: palette.warm, tracking: 2 }, this.chrome);
      this.text(30, vertical ? 92 : 111, "Поверни перетаскиванием · нажми на метку для зума",
        { size: vertical ? 16 : 17, color: palette.soft }, this.chrome);
      this.mapTools();
      this.text(26, artHeight - 78, "Рельеф © Copernicus GLO-30", { size: 12, color: palette.soft }, this.chrome);
      this.updateLegend();
      this.drawHUD();
    }

    mapTag(value, emphasized = false) {
      const tag = this.add.text(0, 0, value, {
        fontFamily: "system-ui, sans-serif", fontSize: emphasized ? "17px" : "15px",
        color: emphasized ? palette.warm : palette.paper,
        backgroundColor: "#142431",
        padding: { x: 7, y: 3 },
      }).setOrigin(0.5, 1);
      this.geo.add(tag);
      return tag;
    }

    sizeMountain() {
      if (!this.mapWidth) return;
      const bounds = this.game.canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const width = Math.round(bounds.width * this.mapWidth / this.scale.gameSize.width);
      const height = Math.round(bounds.height * this.mapHeight / this.scale.gameSize.height);
      mountainCanvas.style.left = bounds.left + "px";
      mountainCanvas.style.top = bounds.top + "px";
      mountainCanvas.style.width = width + "px";
      mountainCanvas.style.height = height + "px";
      mountain.resize(width, height);
    }

    mapTools() {
      const y = this.mapHeight - 55;
      const buttons = [
        ["−", 45, () => mountain.magnify(1 / 1.24)],
        ["+", 45, () => mountain.magnify(1.24)],
        ["Сбросить вид", 145, () => mountain.reset()],
        ["К группе", 145, () => mountain.followTeam()],
      ];
      let x = 25;
      for (const [label, width, use] of buttons) {
        const panel = this.add.rectangle(x, y, width, 36, 0x182a38, 0.96).setOrigin(0);
        panel.setStrokeStyle(1, 0x637b8a).setInteractive({ useHandCursor: true });
        panel.on("pointerover", () => panel.setFillStyle(0x304855));
        panel.on("pointerout", () => panel.setFillStyle(0x182a38, 0.96));
        panel.on("pointerup", use);
        this.chrome.add(panel);
        const caption = this.text(x + width / 2, y + 18, label,
          { size: label.length === 1 ? 25 : 16 }, this.chrome).setOrigin(0.5);
        if (label === "К группе") this.followControl = { panel, caption };
        x += width + 6;
      }
      this.mapToolsRight = x;
      this.followControlState = null;
    }

    updateCameraControl() {
      const mode = !mountain.teamVisible ? "hidden" : mountain.following ? "following" : "free";
      if (mode === this.followControlState) return;
      this.followControlState = mode;
      const { panel, caption } = this.followControl;
      panel.setVisible(mode !== "hidden");
      caption.setVisible(mode !== "hidden");
      if (mode === "hidden") return;
      caption.setText(mode === "following" ? "●  К группе" : "К группе");
      caption.setColor(mode === "following" ? palette.warm : palette.paper);
      panel.setStrokeStyle(mode === "following" ? 2 : 1,
        mode === "following" ? palette.accent : 0x637b8a);
    }

    updateLegend() {
      this.legend?.destroy();
      this.legend = null;
      if (!state || state.result) return;
      const bands = weatherBands(state);
      const [lower, storm, upper] = bands;
      const mapRange = (band) => {
        const low = Math.max(band.min, elevations[0]);
        const high = Math.min(band.max, elevations.at(-1));
        return high > low ? meters(low) + " – " + meters(high) : null;
      };
      const stormRange = mapRange(storm);
      const snow = [mapRange(lower), mapRange(upper)].filter(Boolean);
      const lines = [
        stormRange && "Шторм  " + stormRange,
        snow.length && "Снег  " + snow.join("  /  "),
      ].filter(Boolean);
      if (!lines.length) return;
      this.legend = this.text(29, portrait.matches ? 122 : 146, lines.join("\n"), {
        size: portrait.matches ? 16 : 17, color: "#e3eef6",
      }, this.chrome);
      this.legend.setBackgroundColor("#172937");
      this.legend.setPadding(9, 6, 9, 6);
    }

    cameraKey(event) {
      const moves = { KeyA: [24, 0], KeyD: [-24, 0], KeyW: [0, 20], KeyS: [0, -20] };
      if (moves[event.code]) mountain.rotate(...moves[event.code]);
      else if (event.key === "+" || event.key === "=") mountain.magnify(1.18);
      else if (event.key === "-") mountain.magnify(1 / 1.18);
      else if (event.code === "KeyR") mountain.reset();
      else if (event.code === "KeyF" && mountain.teamVisible) mountain.followTeam();
      else return false;
      event.preventDefault();
      return true;
    }

    bindCamera(canvas) {
      const pointers = new Map();
      this.mapDragDistance = 0;
      const pinchDistance = () => {
        const [first, second] = pointers.values();
        return Math.hypot(first[0] - second[0], first[1] - second[1]);
      };
      const overMap = (event, includeTools = false) => {
        const box = canvas.getBoundingClientRect();
        const x = (event.clientX - box.left) * this.scale.gameSize.width / box.width;
        const y = (event.clientY - box.top) * this.scale.gameSize.height / box.height;
        const areaWidth = portrait.matches ? this.mapWidth : Math.min(this.mapWidth, 981);
        const onTools = x < this.mapToolsRight && y >= this.mapHeight - 62;
        return x >= 0 && x < areaWidth && y >= 0 && y < this.mapHeight && (includeTools || !onTools);
      };
      canvas.addEventListener("wheel", (event) => {
        if (!overMap(event, true)) return;
        event.preventDefault();
        mountain.magnify(Math.exp(-Math.sign(event.deltaY) * 0.13));
      }, { passive: false });
      canvas.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || !overMap(event) || pointers.size >= 2) return;
        if (!pointers.size) this.mapDragDistance = 0;
        pointers.set(event.pointerId, [event.clientX, event.clientY]);
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = "grabbing";
      });
      canvas.addEventListener("pointermove", (event) => {
        const previous = pointers.get(event.pointerId);
        if (!previous) return;
        const before = pointers.size === 2 ? pinchDistance() : 0;
        pointers.set(event.pointerId, [event.clientX, event.clientY]);
        if (before > 0) {
          this.mapDragDistance = Math.max(5, this.mapDragDistance);
          mountain.magnify(pinchDistance() / before);
        } else if (pointers.size === 1) {
          const dx = event.clientX - previous[0];
          const dy = event.clientY - previous[1];
          this.mapDragDistance += Math.hypot(dx, dy);
          if (this.mapDragDistance >= 4) mountain.rotate(dx, dy);
        }
      });
      const stop = (event) => {
        if (pointers.delete(event.pointerId) && pointers.size === 0) canvas.style.cursor = "";
      };
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
        canvas.addEventListener(event, stop);
      }
    }

    text(x, y, value, options = {}, parent = this.ui) {
      const label = this.add.text(x, y, value, {
        fontFamily: options.family ?? "system-ui, sans-serif",
        fontSize: (options.size ?? 21) + "px",
        fontStyle: options.bold ? "bold" : "normal",
        color: options.color ?? palette.paper,
        lineSpacing: 4,
        ...(options.width ? { wordWrap: { width: options.width, useAdvancedWrap: true } } : {}),
      });
      if (options.tracking) label.setLetterSpacing(options.tracking);
      parent.add(label);
      return label;
    }

    plate(x, y, w, h, fill, alpha = 1) {
      const graphic = this.add.graphics();
      graphic.fillStyle(fill, alpha).fillRoundedRect(x, y, w, h, 5);
      this.ui.add(graphic);
      return graphic;
    }

    control(x, y, w, h, title, onUse, options = {}) {
      const { chosen = false, primary = false, disabled = false, trailing } = options;
      const enabled = !disabled;
      const shape = this.add.graphics();
      this.ui.add(shape);
      const color = primary ? palette.dark : enabled ? palette.paper : "#829299";
      const label = this.text(x + 13, y, title, { size: 19, color, bold: primary || chosen,
        width: w - (trailing ? 128 : 26) });
      label.y += Math.round((h - label.height) / 2);
      if (trailing) this.text(x + w - 13, y + h / 2, trailing, { size: 18, color: palette.warm }).setOrigin(1, 0.5);
      const zone = this.add.zone(x, y, w, h).setOrigin(0);
      this.ui.add(zone);
      const row = { enabled, onUse, paint: (active, hover = false) => {
        const fill = primary && enabled ? (hover ? 0xffd7af : palette.accent) :
          chosen || hover ? 0x39464d : palette.fill;
        shape.clear();
        shape.fillStyle(fill, enabled ? 1 : 0.5).fillRoundedRect(x, y, w, h, 5);
        shape.lineStyle(active ? 3 : 1, active || chosen ? palette.accent : palette.edge, enabled ? 1 : 0.38);
        shape.strokeRoundedRect(x, y, w, h, 5);
      } };
      row.paint(false);
      if (enabled) {
        const index = this.buttons.length;
        this.buttons.push(row);
        zone.setInteractive({ useHandCursor: true });
        zone.on("pointerover", () => row.paint(false, true));
        zone.on("pointerout", () => row.paint(this.keyboardMode && this.selected === index));
        zone.on("pointerup", () => {
          this.keyboardMode = false;
          this.selected = index;
          onUse();
        });
      }
    }

    highlight() {
      this.buttons.forEach((button, index) => button.paint(this.keyboardMode && this.selected === index));
    }

    key(event) {
      if (!this.buttons.length || event.repeat) return;
      const direction = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
      if (event.key === "Escape") {
        this.game.canvas.blur();
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (this.keyboardMode) this.buttons[this.selected]?.onUse();
        else {
          this.keyboardMode = true;
          this.highlight();
        }
      } else if (event.key === "Tab" || event.key in direction) {
        const delta = event.key === "Tab" ? (event.shiftKey ? -1 : 1) : direction[event.key];
        const next = this.selected + delta;
        if (this.keyboardMode && event.key === "Tab" && (next < 0 || next >= this.buttons.length)) return;
        event.preventDefault();
        this.selected = this.keyboardMode ? (next + this.buttons.length) % this.buttons.length :
          delta > 0 ? 0 : this.buttons.length - 1;
        this.keyboardMode = true;
        this.highlight();
      }
    }

    metrics(x, y, w, items) {
      const gap = 9;
      const tile = (w - gap) / 2;
      for (const [i, [title, value]] of items.entries()) {
        const col = i % 2;
        const left = x + col * (tile + gap);
        const top = y + Math.floor(i / 2) * 67;
        this.plate(left, top, tile, 59, 0x283641);
        this.text(left + 11, top + 5, title, { size: 15, color: palette.soft });
        this.text(left + 11, top + 22, String(value), { size: 23, bold: true });
      }
    }

    drawHUD() {
      this.ui.removeAll(true);
      this.buttons = [];
      const vertical = portrait.matches;
      const x = vertical ? 24 : 984;
      const y = vertical ? 536 : 126;
      const w = vertical ? 592 : 418;
      const h = vertical ? 554 : 625;
      const inset = 24;
      const left = x + inset;
      const width = w - inset * 2;
      this.plate(x, y, w, h, palette.ink, 0.97);
      this.plate(left, y + 22, 32, 3, palette.accent);

      const heading = (section, title, description) => {
        this.text(left, y + 34, section, { size: 15, color: palette.warm, tracking: 1.4 });
        this.text(left, y + 60, title, { size: 32, family: "Georgia, serif", width });
        return this.text(left, y + 108, description, { size: 19, color: palette.soft, width });
      };
      const redraw = () => this.drawHUD();
      const action = (run) => () => {
        state = run();
        mountain.setState(state, state && !state.result ? weatherBands(state) : null);
        this.updateLegend();
        this.selected = 0;
        redraw();
      };

      if (!state) {
        heading("БАЗОВЫЙ ЛАГЕРЬ", "Собери группу", "Выбери клиента и гида для восхождения.");
        this.text(left, y + 162, "Клиент", { size: 17, bold: true });
        Object.entries(clients).forEach(([id, client], i) => {
          this.control(left, y + 189 + i * 48, width, 43, client.name,
            () => { this.client = id; redraw(); }, { chosen: id === this.client, trailing: money(client.fee) });
        });
        this.text(left, y + 296, "Гид", { size: 17, bold: true });
        Object.entries(guides).forEach(([id, guide], i) => {
          this.control(left, y + 323 + i * 48, width, 43, guide.name,
            () => { this.guide = id; redraw(); }, { chosen: id === this.guide, trailing: money(guide.cost) });
        });
        this.control(left, y + 434, width, 51, "Начать экспедицию",
          action(() => start(this.client, this.guide, this.nextSeed++)), { primary: true });
        this.text(left, y + 499, "Снаряжение и логистика · " + money(baseCost), { size: 16, color: palette.soft });
        status.textContent = "Подготовка. Выбери клиента и гида.";
      } else if (state.result) {
        const [title, description] = outcomes[state.result];
        const { revenue, cost, reputation } = settlement(state);
        heading("ИТОГИ ЭКСПЕДИЦИИ", title, description);
        this.metrics(left, y + 205, width, [
          ["Выручка", money(revenue)], ["Расходы", money(cost)],
          ["Прибыль / убыток", money(revenue - cost)], ["Репутация", (reputation > 0 ? "+" : "") + reputation],
        ]);
        this.control(left, y + 373, width, 52, "Новая экспедиция", action(() => {
          this.client = "trained";
          this.guide = "standard";
          return null;
        }), { primary: true });
        status.textContent = title + ". " + description;
      } else if (state.event) {
        const event = events[state.event];
        heading(meters(elevationAt(state.point)) + "  /  " + forecast(state).toUpperCase(), event.title, event.description);
        this.metrics(left, y + 225, width, [["Здоровье группы", state.health + "%"], ["Запасы", state.supplies]]);
        event.choices.forEach((choice, index) => {
          this.control(left, y + 312 + index * 64, width, 56, choice.label,
            action(() => resolveEvent(state, index)), { disabled: !canChoose(state, choice) });
        });
        this.text(left, y + 453, locationAt(state.point), { size: 16, color: palette.soft, width });
        this.weatherNotice(left, y + 480, width);
        status.textContent = event.title + ". " + event.description + this.weatherStatus();
      } else {
        const between = !Number.isInteger(state.point);
        heading("ХОД " + (state.turn + 1), between ? "На переходе" : locationAt(state.point),
          between ? locationAt(state.point) + ". " + state.note : state.note);
        this.metrics(left, y + 205, width, [
          ["Здоровье группы", state.health + "%"], ["Запасы", state.supplies],
          ["Погода", forecast(state)], ["Высота", meters(elevationAt(state.point))],
        ]);
        [
          ["up", between ? "Продолжить вверх" : "Подняться", state.point === route.length - 1, !state.summited],
          ["wait", "Переждать", state.point === 0, false],
          ["down", between ? "Продолжить вниз" : "Спуститься", state.point === 0, state.summited],
        ].forEach(([id, title, disabled, primary], i) => {
          this.control(left, y + 350 + i * 50, width, 44, title,
            action(() => act(state, id)), { primary, disabled });
        });
        if (state.weatherChange) this.weatherNotice(left, y + 504, width);
        else this.text(left, y + 504, "В лагере отдых лучше восстанавливает силы.", { size: 15, color: palette.soft, width });
        status.textContent = locationAt(state.point) + ". " + state.note + this.weatherStatus();
      }
      this.selected = Math.min(this.selected, this.buttons.length - 1);
      this.highlight();
    }

    weatherNotice(x, y, width) {
      const shift = state.weatherChange;
      if (!shift) return;
      const label = shift.from + " → " + shift.to + "  ·  " + meters(shift.elevation);
      this.text(x, y, label, { size: 17, color: palette.warm, bold: true, width });
    }

    weatherStatus() {
      const shift = state.weatherChange;
      return shift ? " Погода на высоте " + meters(shift.elevation) + " изменилась: " + shift.to + "." : "";
    }

    update(time, delta) {
      mountain.render(time, delta);
      this.updateCameraControl();
      const [width, height] = [this.mapWidth, this.mapHeight];
      const edge = portrait.matches ? width : 980;
      const group = mountain.groupLabel(width, height);
      this.leaders.clear();
      if (group?.inside) {
        this.groupTag.setText("Группа  ·  " + meters(elevationAt(state.point)))
          .setPosition(Math.max(80, Math.min(edge - 86, group.x)), Math.max(100, Math.min(height - 61, group.y)))
          .setVisible(true);
      } else {
        this.groupTag.setVisible(false);
      }
      const occupied = [];
      if (this.groupTag.visible) occupied.push(this.groupTag.getBounds());
      if (this.legend) occupied.push(this.legend.getBounds());
      const anchors = mountain.waypointLabels(width, height);
      const offsets = [[0, -6], [0, -31], [66, -17], [-66, -17], [40, 23], [-40, 23], [0, -57]];
      for (let i = this.waypoints.length - 1; i >= 0; i--) {
        const label = this.waypoints[i];
        const point = anchors[i];
        label.setVisible(false);
        if (!point.inside || point.x < 12 || point.x > edge - 12 || point.y < 72 || point.y > height - 33) continue;
        for (const [dx, dy] of offsets) {
          const half = label.width / 2 + 5;
          const x = Math.max(half, Math.min(edge - half, point.x + dx));
          const y = Math.max(149, point.y + dy);
          label.setPosition(x, y);
          const bounds = label.getBounds();
          if (bounds.top < 118 || bounds.bottom > height - 57 ||
              occupied.some((other) => Phaser.Geom.Intersects.RectangleToRectangle(other, bounds))) continue;
          label.setVisible(true);
          occupied.push(bounds);
          this.leaders.lineStyle(1, 0xffc88e, 0.6).lineBetween(point.x, point.y, x, y);
          break;
        }
      }
    }
  }

  const [width, height] = dimensions();
  new Phaser.Game({
    type: Phaser.WEBGL,
    parent: "game",
    width,
    height,
    transparent: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    scene: Ridge,
  });
})();
