# Alpine The Game

Публичная браузерная демка экспедиции на Эверест.

## Эверест и источники данных

- Игровой маршрут идёт через базовый лагерь, ледопад Кхумбу, лагеря I–III, Южное седло и лагерь IV, Балкон, Южную вершину и место исторической ступени Хиллари к вершине. [Южный маршрут и координаты лагерей](https://7summits.com/everest/nepal-route) · [Метеостанции 2019 года](https://doi.org/10.5194/gmd-17-7629-2024) · [Координаты ступени Хиллари](https://www.wikidata.org/wiki/Q15114831)
- Игровая тропа соединяет ориентиры по поверхности модели. Положения лагерей приблизительны. Высоты в интерфейсе взяты из опубликованных отметок, а высота точки внутри ледопада — из DEM. Высота на сетке рельефа может отличаться. Погода симулируется для игры.
- `assets/everest-elevation.u16` содержит 241 × 153 высоты в метрах. Значения записаны как беззнаковые 16-битные числа little-endian, построчно с севера на юг. Плитки GLO-30 N27/E086 и N28/E086 обрезаны по прямоугольнику 86.834°–86.954° E, 27.948°–28.015° N и пересчитаны билинейной интерполяцией. [Набор данных](https://registry.opendata.aws/copernicus-dem/) · [Условия использования](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
