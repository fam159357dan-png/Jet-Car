# Машина ↔ самолёт

Гонка в браузере: машина на ходу раскладывается в самолёт и складывается обратно.

- `blender/vehicle.py` строит модель в Blender 5.3. Просмотр: `bash blender/run.sh look front:0 back:48`, выгрузка: `bash blender/run.sh export` (готовый файл положить в `assets/`).
- `world.js` форма трассы, `look.js` картинка, `game.js` игра. Проверка трассы: `node world.test.js`.
- Запуск у себя: `python -m http.server 4180`, затем http://localhost:4180. Качество вручную: `?q=0` (лучшее) … `?q=4` (самое лёгкое).

Библиотека Three.js (MIT), шрифт Onest (OFL).
