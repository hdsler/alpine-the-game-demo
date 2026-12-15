(() => {
  const waypoints = [
    { name: "Базовый лагерь", lat: 27.99970, lon: 86.84880, elevation: 5364, camp: true, model: "base", offset: [0.8, 0.3] },
    { name: "Ледопад Кхумбу", lat: 27.99583, lon: 86.87278, elevation: 5759, model: "icefall", offset: [0.25, 0.46] },
    { name: "Лагерь I", lat: 27.98640, lon: 86.87650, elevation: 6060, camp: true, model: "glacierCamp", offset: [0.75, -0.5] },
    { name: "Лагерь II", mapName: "Лагерь II · Западный цирк", lat: 27.98100, lon: 86.90230, elevation: 6464, camp: true, model: "cwm", offset: [0.68, 0.6] },
    { name: "Лагерь III", mapName: "Лагерь III · Стена Лхоцзе", lat: 27.96845, lon: 86.91937, elevation: 7200, camp: true, model: "lhotse", offset: [0.56, 0.33] },
    { name: "Южное седло", mapName: "Южное седло · Лагерь IV", lat: 27.97190, lon: 86.92950, elevation: 7945, camp: true, model: "southCol", offset: [0.35, 0.4] },
    { name: "Балкон", lat: 27.98260, lon: 86.92920, elevation: 8430, model: "balcony", offset: [0.46, 0.37] },
    { name: "Южная вершина", lat: 27.98500, lon: 86.92583, elevation: 8749, model: "southSummit", offset: [0.22, 0.23] },
    { name: "Место ступени Хиллари", lat: 27.98747, lon: 86.92483, elevation: 8790, model: "hillary", offset: [0.25, -0.23] },
    { name: "Вершина Эвереста", lat: 27.98810, lon: 86.92520, elevation: 8849, model: "summit", offset: [0, 0] },
  ];

  globalThis.Everest = {
    waypoints,
    grid: { west: 86.834, south: 27.948, east: 86.954, north: 28.015, columns: 241, rows: 153 },
  };
})();
