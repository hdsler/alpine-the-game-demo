(() => {
  const waypoints = [
    { name: "Базовый лагерь", lat: 27.99970, lon: 86.84880, elevation: 5364, camp: true },
    { name: "Ледопад Кхумбу", lat: 27.99583, lon: 86.87278, elevation: 5759 },
    { name: "Лагерь I", lat: 27.98640, lon: 86.87650, elevation: 6060, camp: true },
    { name: "Лагерь II", mapName: "Лагерь II · Западный цирк", lat: 27.98100, lon: 86.90230, elevation: 6464, camp: true },
    { name: "Лагерь III", mapName: "Лагерь III · Стена Лхоцзе", lat: 27.96845, lon: 86.91937, elevation: 7200, camp: true },
    { name: "Южное седло", mapName: "Южное седло · Лагерь IV", lat: 27.97190, lon: 86.92950, elevation: 7945, camp: true },
    { name: "Балкон", lat: 27.98260, lon: 86.92920, elevation: 8430 },
    { name: "Южная вершина", lat: 27.98500, lon: 86.92583, elevation: 8749 },
    { name: "Место ступени Хиллари", lat: 27.98747, lon: 86.92483, elevation: 8790 },
    { name: "Вершина Эвереста", lat: 27.98810, lon: 86.92520, elevation: 8849 },
  ];

  globalThis.Everest = {
    waypoints,
    grid: { west: 86.834, south: 27.948, east: 86.954, north: 28.015, columns: 241, rows: 153 },
  };
})();
