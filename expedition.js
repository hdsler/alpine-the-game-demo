(() => {
  const { waypoints } = globalThis.Everest;
  const route = waypoints.map(({ name }) => name);
  const clients = {
    trained: { name: "Подготовленный клиент", fee: 1800, health: 100, exposure: 0 },
    novice: { name: "Клиент с малым опытом", fee: 2900, health: 85, exposure: 8 },
  };
  const guides = {
    standard: { name: "Штатный гид", cost: 550, protection: 0 },
    senior: { name: "Опытный гид", cost: 1000, protection: 9 },
  };
  const elevations = waypoints.map(({ elevation }) => elevation);
  const frontTrack = [7390, 5680, 6170, 6970, 7750, 8500, 8890, 7780];
  const conditions = { clear: "Ясно", snow: "Снег", storm: "Шторм" };

  function elevationAt(point) {
    const lower = Math.floor(point);
    return Math.round((elevations[Math.ceil(point)] - elevations[lower]) * (point - lower) + elevations[lower]);
  }

  function locationAt(point) {
    if (Number.isInteger(point)) return route[point];
    return route[Math.floor(point)] + " → " + route[Math.ceil(point)];
  }

  function weatherBands(state) {
    const offset = (state.seed % 7 - 3) * 52;
    const center = frontTrack[state.turn % frontTrack.length] + offset;
    return [
      { min: center - 510, max: center - 190, type: "snow" },
      { min: center - 190, max: center + 200, type: "storm" },
      { min: center + 200, max: center + 470, type: "snow" },
    ];
  }

  function weatherAt(state, elevation = elevationAt(state.point)) {
    return weatherBands(state).find(({ min, max }) => elevation >= min && elevation < max)?.type ?? "clear";
  }

  const forecast = (state) => conditions[weatherAt(state)];
  const baseCost = 550;

  const events = {
    1: {
      title: "Трещина на леднике",
      description: "Свежий снег скрывает край трещины. Гид предлагает поискать широкий обход.",
      choices: [
        { label: "Обойти · 1 запас", supplies: -1, note: "Группа нашла безопасный проход в стороне." },
        { label: "Продолжить в связке · риск для здоровья", health: -9, guideBonus: 4, note: "Переход по леднику измотал группу." },
      ],
    },
    3: {
      title: "Клиент вымотался",
      description: "При переходе через Западный цирк клиент начал отставать. Часть запасов можно потратить на восстановление.",
      choices: [
        { label: "Устроить привал · 1 запас, +12% здоровья", supplies: -1, health: 12, note: "После привала группа чувствует себя лучше." },
        { label: "Сберечь запасы", note: "Группа сохранила запасы на подъём и спуск." },
      ],
    },
    6: {
      title: "Порывы ветра",
      description: "Выше Южного седла группа вышла на открытый склон по пути к Балкону. Можно подготовить страховку или идти дальше тем же темпом.",
      choices: [
        { label: "Подготовить страховку · 1 запас", supplies: -1, note: "Группа закрепила страховку и прошла участок." },
        { label: "Идти дальше · риск для здоровья", health: -15, guideBonus: 5, note: "На открытом участке ветер отнял у группы силы." },
      ],
    },
  };

  function start(client, guide, seed = 3) {
    return {
      client: clients[client],
      guide: guides[guide],
      point: 0,
      health: clients[client].health,
      supplies: 48,
      seed,
      weatherChange: null,
      turn: 0,
      summited: false,
      result: null,
      event: null,
      seenEvents: [],
      note: "Экспедиция в базовом лагере. Дальше — ледопад Кхумбу.",
    };
  }

  function act(current, action) {
    if (current.result || current.event || !["up", "down", "wait"].includes(action)) return current;
    if ((action === "down" && current.point === 0) ||
        (action === "up" && current.point === route.length - 1) ||
        (action === "wait" && current.point === 0)) return current;

    const state = { ...current, turn: current.turn + 1 };
    const previousWeather = weatherAt(current);
    const climbing = action === "up";
    if (action !== "wait") state.point += climbing ? 0.5 : -0.5;
    const localWeather = weatherAt(state);
    const elevation = elevationAt(state.point);
    const earlierWeather = weatherAt(current, elevation);
    state.weatherChange = earlierWeather === localWeather ? null : {
      from: conditions[earlierWeather], to: conditions[localWeather], elevation,
    };

    const { protection } = state.guide;
    const { exposure } = state.client;
    if (action === "wait") {
      const sheltered = waypoints[state.point]?.camp;
      state.supplies -= 1;
      state.health = Math.min(100, state.health + (sheltered ? 16 : 4) - (localWeather === "storm" && !sheltered ? 12 : 0));
      state.note = sheltered ? "Группа восстановилась в лагере." : "Группа переждала один ход на маршруте.";
    } else {
      state.supplies -= 1;
      const exposed = previousWeather === "storm" || localWeather === "storm";
      const snow = previousWeather === "snow" || localWeather === "snow";
      const altitudeCost = climbing && state.point >= 4 ? 5 + Math.floor(exposure / 2) : 1;
      const weatherCost = exposed ? 12 + Math.floor(exposure / 2) : snow ? 4 : 0;
      state.health -= Math.max(0, altitudeCost + weatherCost - protection);
      const between = !Number.isInteger(state.point);
      const leg = Math.ceil(state.point);
      state.note = between ? "Группа на переходе между точками." : "Группа достигла точки маршрута.";
      if (between && climbing && events[leg] && !state.seenEvents.includes(leg)) {
        state.event = leg;
        state.seenEvents = [...state.seenEvents, leg];
      }
      if (state.point === route.length - 1) {
        state.summited = true;
        state.note = "Вершина достигнута. Теперь нужно вернуть группу в базовый лагерь.";
      }
    }

    if (state.health <= 0 || state.supplies < 0) {
      return rescue(state);
    }
    if (action === "down" && state.point === 0) {
      state.result = state.summited ? "summit" : "return";
    }
    return state;
  }

  function rescue(state) {
    return {
      ...state,
      result: "rescue",
      event: null,
      health: Math.max(0, state.health),
      supplies: Math.max(0, state.supplies),
    };
  }

  function canChoose(state, choice) {
    return state.supplies + (choice.supplies ?? 0) >= 0;
  }

  function resolveEvent(current, index) {
    const choice = events[current.event]?.choices[index];
    if (current.result || !choice || !canChoose(current, choice)) return current;
    const guideBonus = current.guide === guides.senior ? (choice.guideBonus ?? 0) : 0;
    const state = {
      ...current,
      event: null,
      health: Math.min(100, current.health + (choice.health ?? 0) + guideBonus),
      supplies: current.supplies + (choice.supplies ?? 0),
      note: choice.note,
    };
    return state.health <= 0 ? rescue(state) : state;
  }

  function settlement(state) {
    const revenue = state.result === "summit" ? state.client.fee : Math.floor(state.client.fee * 0.6);
    const cost = baseCost + state.guide.cost;
    if (state.result === "rescue") return { revenue: 0, cost: cost + 800, reputation: -3 };
    return { revenue, cost, reputation: state.result === "summit" ? 2 : 1 };
  }

  globalThis.Alpine = { route, clients, guides, baseCost, start, act, forecast, settlement, events, canChoose, resolveEvent, elevations, elevationAt, locationAt, weatherBands, weatherAt };
})();
