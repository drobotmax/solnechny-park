import { PARK_TO_WORLD_Z, KRASNAYA_PARK_X, KRASNAYA_PARK_Z } from './elevation.js?v=220';
import { STUNT_JUMPS, SPEED_TRAPS, DRIFT_ZONES, PIT_STOPS } from './open-world-activities.js?v=220';
import { PHOTO_SAFARI_SPOTS } from './photo-mode.js?v=220';

/** Curated teleport locations across Solnechny Island and 54 km^2 of Krasnodar (park coords -> world coords) */
export const CITY_TELEPORTS = [
  // Парк «Солнечный остров»
  { id: 'park-entrance', group: 'Парк «Солнечный остров»', name: 'Веранда и главная аллея', parkX: 8.2, parkZ: -417.0, yaw: 3.14, mode: 'foot' },
  { id: 'park-bridge', group: 'Парк «Солнечный остров»', name: 'Мост через Старую Кубань', parkX: -8.6, parkZ: -509.0, yaw: 3.35, mode: 'foot' },
  { id: 'park-train', group: 'Парк «Солнечный остров»', name: 'Парковый паровозик', parkX: 24.0, parkZ: -341.0, yaw: 3.30, mode: 'foot' },
  { id: 'park-wheel', group: 'Парк «Солнечный остров»', name: 'Колесо обозрения', parkX: -34.0, parkZ: -303.0, yaw: 2.65, mode: 'foot' },
  { id: 'park-zoo', group: 'Парк «Солнечный остров»', name: 'Сафари-парк · Зоопарк', parkX: -78.0, parkZ: -163.0, yaw: 2.85, mode: 'foot' },

  // ЧМР и ул. Ставропольская
  { id: 'city-kubanskaya-street', group: 'ЧМР и Ставропольская', name: 'ул. Кубанская', parkX: -348.4, parkZ: -639.5, yaw: -1.33, mode: 'car', hero: true },
  { id: 'city-kubanskaya', group: 'ЧМР и Ставропольская', name: 'Выезд · Ставропольская / Табрис', parkX: -405.0, parkZ: -742.0, yaw: 1.08, mode: 'car', hero: true },
  { id: 'city-stasova', group: 'ЧМР и Ставропольская', name: 'Ставропольская · Аллея и ул. Стасова', parkX: -883.5, parkZ: -981.5, yaw: 1.24, mode: 'car', hero: true },
  { id: 'city-bulgaria', group: 'ЧМР и Ставропольская', name: 'Кинотеатр «Болгария» и пл. Димитрова', parkX: -1374.0, parkZ: -1018.0, yaw: 2.84, mode: 'car', hero: true },
  { id: 'city-kubsu', group: 'ЧМР и Ставропольская', name: 'КубГУ · Площадь и стадион', parkX: -1838.0, parkZ: -1312.0, yaw: -0.14, mode: 'foot', hero: true },
  { id: 'city-market', group: 'ЧМР и Ставропольская', name: 'Восточный рынок · Стасова', parkX: -957.5, parkZ: -1332.7, yaw: -0.55, mode: 'car' },
  { id: 'city-vishnyaki', group: 'ЧМР и Ставропольская', name: 'Вишняковский рынок · Ставропольская', parkX: -4288.0, parkZ: -1462.0, yaw: 0.0, mode: 'car', hero: true },
  { id: 'city-vishnyaki-square', group: 'ЧМР и Ставропольская', name: 'Вишняковский сквер · Памятник Ленину', parkX: -4421.0, parkZ: -1434.0, yaw: 0.12, mode: 'foot', hero: true },
  { id: 'city-krasnodar-one', group: 'ЧМР и Ставропольская', name: 'Вокзал Краснодар-1', parkX: -5196.0, parkZ: -1298.0, yaw: -2.64, mode: 'foot', hero: true },

  // Центр и ул. Красная
  { id: 'city-alexandrovsky', group: 'Центр и ул. Красная', name: 'ул. Красная · Триумфальная арка (PBR)', parkX: KRASNAYA_PARK_X + 18.0, parkZ: KRASNAYA_PARK_Z + 36.0, yaw: -0.23, mode: 'car', hero: true },
  { id: 'city-teatralnaya', group: 'Центр и ул. Красная', name: 'Театральная площадь · Драмтеатр', parkX: -6208.0, parkZ: -3102.0, yaw: -1.57, mode: 'foot', hero: true },
  { id: 'city-galereya', group: 'Центр и ул. Красная', name: 'ТРК «Галерея Краснодар» · Шуховская башня', parkX: -6476.0, parkZ: -3704.0, yaw: 3.12, mode: 'car', hero: true },
  { id: 'city-circus', group: 'Центр и ул. Красная', name: 'Краснодарский государственный цирк', parkX: -6218.0, parkZ: -3648.0, yaw: 0.17, mode: 'car', hero: true },
  { id: 'city-avrora', group: 'Центр и ул. Красная', name: 'Кинотеатр «Аврора» · Статуя и фонтан', parkX: -5908.0, parkZ: -4620.0, yaw: -1.79, mode: 'car', hero: true },
  { id: 'city-krasnaya', group: 'Центр и ул. Красная', name: 'Красная · Сквер им. Жукова и арка', parkX: -6520.0, parkZ: -1852.0, yaw: 0.0, mode: 'foot', hero: true },
  { id: 'city-cathedral', group: 'Центр и ул. Красная', name: 'Свято-Екатерининский собор', parkX: -6354.0, parkZ: -1512.0, yaw: 0.0, mode: 'foot', hero: true },
  { id: 'city-pushkin-square', group: 'Центр и ул. Красная', name: 'Пушкинская пл. · Памятник Екатерине II', parkX: -6360.0, parkZ: -962.0, yaw: 0.0, mode: 'foot', hero: true },
  { id: 'city-kissing-bridge', group: 'Центр и ул. Красная', name: 'Мост Поцелуев · Кубанская набережная', parkX: -7045.0, parkZ: -1483.0, yaw: 1.57, mode: 'foot', hero: true },

  // Парк Галицкого и Север
  { id: 'city-galitsky', group: 'Парк Галицкого и Север', name: 'Парк Галицкого · Стадион «Краснодар»', parkX: -1820.0, parkZ: -3975.0, yaw: 0.87, mode: 'foot', hero: true },
  { id: 'city-japanese-garden', group: 'Парк Галицкого и Север', name: 'Японский сад', parkX: -1404.0, parkZ: -4012.0, yaw: 0.76, mode: 'foot', hero: true },
  { id: 'city-cloud-park', group: 'Парк Галицкого и Север', name: 'Парк облаков', parkX: -1092.0, parkZ: -4280.0, yaw: 1.52, mode: 'foot' },
  { id: 'city-chistyakovskaya', group: 'Парк Галицкого и Север', name: 'Чистяковская роща', parkX: -4118.0, parkZ: -4648.0, yaw: 1.52, mode: 'foot' },
  { id: 'city-severnaya', group: 'Парк Галицкого и Север', name: 'ул. Северная · Мосты', parkX: -4420.0, parkZ: -3238.0, yaw: 1.38, mode: 'car' },

  // ЮМР и Западный Краснодар (НОВОЕ РАСШИРЕНИЕ)
  { id: 'city-turgenev-bridge', group: 'ЮМР и Западный берег', name: 'Тургеневский мост · Затон', parkX: -8046.5, parkZ: -2148.1, yaw: 0.29, mode: 'car', hero: true },
  { id: 'city-park-pobedy', group: 'ЮМР и Западный берег', name: 'Парк 30-летия Победы · Затон', parkX: -7991.9, parkZ: 172.6, yaw: -2.71, mode: 'car', hero: true },
  { id: 'city-botanical', group: 'ЮМР и Западный берег', name: 'Ботанический сад · КубГАУ (Дендрарий)', parkX: -9850.0, parkZ: -3925.0, yaw: 0.25, mode: 'car', hero: true },
  { id: 'city-chekistov', group: 'ЮМР и Западный берег', name: 'ЮМР · Проспект Чекистов', parkX: -10525.0, parkZ: -2957.9, yaw: 2.12, mode: 'car', hero: true },
  { id: 'city-christmas-cathedral', group: 'ЮМР и Западный берег', name: 'Храм Рождества Христова · Набережная ЮМР', parkX: -10733.5, parkZ: -2420.0, yaw: -0.62, mode: 'car', hero: true },

  // СБС, Уральская и КМР (НОВОЕ РАСШИРЕНИЕ)
  { id: 'city-sbs', group: 'СБС, Уральская и КМР', name: 'СБС Мегамолл · ул. Уральская', parkX: -13.5, parkZ: -2499.5, yaw: 1.75, mode: 'car', hero: true },
  { id: 'city-galaktika', group: 'СБС, Уральская и КМР', name: 'ТРК «Галактика» · Океанариум', parkX: 697.8, parkZ: -2930.8, yaw: -3.06, mode: 'car', hero: true },
  { id: 'city-kmr-uralskaya', group: 'СБС, Уральская и КМР', name: 'КМР · ул. Уральская / Карасун', parkX: 1983.8, parkZ: -3289.0, yaw: -1.43, mode: 'car', hero: true },

  // ФМР (Фестивальный), Север и ГМР (Гидрострой)
  { id: 'city-fmr-atarbekova', group: 'ФМР, Север и ГМР', name: 'ФМР · ул. Атарбекова / Монтажников', parkX: -7175.9, parkZ: -5727.5, yaw: -1.23, mode: 'car', hero: true },
  { id: 'city-zip-moskovskaya', group: 'ФМР, Север и ГМР', name: 'ЗИП · ул. Московская / ККБ', parkX: -4083.7, parkZ: -5324.6, yaw: -3.07, mode: 'car', hero: true },
  { id: 'city-fmr-dzerzh', group: 'ФМР, Север и ГМР', name: 'ул. Дзержинского · Авиагородок', parkX: -6439.1, parkZ: -6813.8, yaw: 2.82, mode: 'car', hero: true },
  { id: 'city-krasnaya-ploshchad', group: 'ФМР, Север и ГМР', name: 'ТРК «Красная Площадь» · Дзержинского', parkX: -5758.1, parkZ: -10343.5, yaw: -0.36, mode: 'car', hero: true },
  { id: 'city-basket-hall', group: 'ФМР, Север и ГМР', name: 'Баскет-Холл · Город Спорта', parkX: -5576.9, parkZ: -11298.0, yaw: 3.03, mode: 'car', hero: true },
  { id: 'city-nemetskaya', group: 'ФМР, Север и ГМР', name: 'ЖК Немецкая деревня · Европея', parkX: -11304.7, parkZ: -7646.2, yaw: 2.73, mode: 'car', hero: true },
  { id: 'city-panorama', group: 'ФМР, Север и ГМР', name: 'ЖК Панорама · 40-летия Победы', parkX: -1657.2, parkZ: -5360.6, yaw: -1.58, mode: 'car', hero: true },
  { id: 'city-gubernsky', group: 'ФМР, Север и ГМР', name: 'ЖК Губернский · Черкасская', parkX: -1208.2, parkZ: -6492.0, yaw: -1.55, mode: 'car' },
  { id: 'city-gmr-blagoeva', group: 'ФМР, Север и ГМР', name: 'ГМР (Гидрострой) · ул. Благоева', parkX: 2175.9, parkZ: 693.1, yaw: -0.28, mode: 'car', hero: true },
  { id: 'city-gmr-machugi', group: 'ФМР, Север и ГМР', name: 'Пашковский · ул. Мачуги / Автолюбителей', parkX: 1071.2, parkZ: -565.0, yaw: -1.50, mode: 'car', hero: true },
  { id: 'city-oz-mall', group: 'СБС, Уральская и КМР', name: 'OZ Молл · М-4 «Дон» (Аэропорт)', parkX: 5145.4, parkZ: -719.5, yaw: -0.47, mode: 'car', hero: true },

  // Аэропорт KRR и Новая Адыгея (МЕГА-РАСШИРЕНИЕ 370 КМ²)
  { id: 'city-airport-krr', group: 'Аэропорт KRR и Адыгея', name: 'Аэропорт Краснодар (KRR) · Терминал', parkX: 6627.3, parkZ: -2965.7, yaw: -1.57, mode: 'car', hero: true },
  { id: 'city-airport-runway', group: 'Аэропорт KRR и Адыгея', name: 'ВПП Аэропорта KRR · 2.2 км (Разгон!)', parkX: 6850.0, parkZ: -2432.0, yaw: -0.920, mode: 'car', hero: true },
  { id: 'city-mega-adygeya', group: 'Аэропорт KRR и Адыгея', name: 'МЕГА Адыгея-Кубань · Новая Адыгея', parkX: -9564.3, parkZ: -541.2, yaw: 1.15, mode: 'car', hero: true },
  { id: 'city-yablonovsky-bridge', group: 'Аэропорт KRR и Адыгея', name: 'Яблоновский мост · За Кубанью', parkX: -7438.9, parkZ: 350.1, yaw: 2.90, mode: 'car', hero: true },
  { id: 'city-rossiyskaya', group: 'ФМР, Север и ГМР', name: 'ул. Российская · Музыкальный / Метальникова', parkX: -2618.5, parkZ: -8598.2, yaw: -0.15, mode: 'car', hero: true },
  { id: 'city-samolet', group: 'ФМР, Север и ГМР', name: 'ЖК «Самолёт» · Западный обход', parkX: -12760.3, parkZ: -5588.3, yaw: 0.35, mode: 'car', hero: true },
  { id: 'city-plodorodny', group: 'ФМР, Север и ГМР', name: 'п. Плодородный · Восточный обход', parkX: 2146.6, parkZ: -7612.5, yaw: -1.20, mode: 'car' },
  { id: 'city-rostov-hwy', group: 'ФМР, Север и ГМР', name: 'Ростовское шоссе · Северные ворота', parkX: -2145.2, parkZ: -12384.8, yaw: 0.08, mode: 'car', hero: true },
  { id: 'city-berezovy', group: 'ФМР, Север и ГМР', name: 'п. Берёзовый · Ейское шоссе', parkX: -5983.1, parkZ: -13146.0, yaw: 3.10, mode: 'car' },
  { id: 'city-znamensky', group: 'Аэропорт KRR и Адыгея', name: 'п. Знаменский · Трасса М-4 «Дон»', parkX: 7474.1, parkZ: -6417.0, yaw: -0.95, mode: 'car' },
  { id: 'city-elizavetinskaya', group: 'ФМР, Север и ГМР', name: 'ст. Елизаветинская · Западные ворота', parkX: -15702.9, parkZ: -3091.9, yaw: -1.45, mode: 'car', hero: true },
  { id: 'city-maryanskaya', group: 'ФМР, Север и ГМР', name: 'ст. Марьянская · Дальний Запад', parkX: -21807.9, parkZ: -3420.3, yaw: 0.05, mode: 'car', hero: true },
  { id: 'city-krasnodar-sea', group: 'Аэропорт KRR и Адыгея', name: 'Краснодарское водохранилище (Кубанское море)', parkX: 4694.4, parkZ: 1246.2, yaw: -1.42, mode: 'car', hero: true },
  { id: 'city-kozet', group: 'Аэропорт KRR и Адыгея', name: 'аул Козет · Южный берег Кубани', parkX: -2401.6, parkZ: 1299.7, yaw: 1.50, mode: 'car' },
  { id: 'city-enem', group: 'Аэропорт KRR и Адыгея', name: 'п. Энем · Трасса на Новороссийск', parkX: -8556.8, parkZ: 5164.8, yaw: 0.15, mode: 'car', hero: true },
  { id: 'city-loris', group: 'ФМР, Север и ГМР', name: 'п. Лорис · Индустриальный (СВ)', parkX: 6635.1, parkZ: -11399.3, yaw: 2.35, mode: 'car' },
  { id: 'city-kolosisty', group: 'ФМР, Север и ГМР', name: 'п. Колосистый · Западный обход (СЗ)', parkX: -11542.0, parkZ: -11304.4, yaw: 2.80, mode: 'car' },
  { id: 'city-yuzhny', group: 'ФМР, Север и ГМР', name: 'пос. Южный · Северный край', parkX: -3506.8, parkZ: -16249.4, yaw: 0.05, mode: 'car', hero: true },
  { id: 'city-novotitarovskaya', group: 'ФМР, Север и ГМР', name: 'ст. Новотитаровская · Ейское ш.', parkX: -2340.6, parkZ: -19498.0, yaw: 0.12, mode: 'car', hero: true },
  { id: 'city-dinskaya', group: 'ФМР, Север и ГМР', name: 'ст. Динская · Центр (М-4 Север)', parkX: 14453.3, parkZ: -22854.6, yaw: 2.25, mode: 'car', hero: true },
  { id: 'city-hutor-lenina', group: 'Аэропорт KRR и Адыгея', name: 'хутор Ленина · Восток Кубанского моря', parkX: 14181.4, parkZ: -1728.7, yaw: 1.55, mode: 'car', hero: true },
  { id: 'city-starokorsunskaya', group: 'Аэропорт KRR и Адыгея', name: 'ст. Старокорсунская · Дальний Восток', parkX: 18764.4, parkZ: -3109.0, yaw: 1.52, mode: 'car', hero: true },
  { id: 'city-afipsky', group: 'Аэропорт KRR и Адыгея', name: 'пгт. Афипский · Трасса А-146 (ЮЗ)', parkX: -13253.9, parkZ: 4201.7, yaw: -1.10, mode: 'car', hero: true },
  { id: 'city-takhtamukay', group: 'Аэропорт KRR и Адыгея', name: 'аул Тахтамукай · Юг Адыгеи', parkX: -5041.1, parkZ: 7228.5, yaw: 0.20, mode: 'car', hero: true },
  { id: 'city-tlyustenkhabl', group: 'Аэропорт KRR и Адыгея', name: 'пгт. Тлюстенхабль · Дамба Кубанского моря', parkX: 4085.2, parkZ: 5935.2, yaw: -0.45, mode: 'car', hero: true },
  { id: 'city-agronom', group: 'Аэропорт KRR и Адыгея', name: 'п. Агроном · Трасса М-4 Восток', parkX: 14768.9, parkZ: -7552.2, yaw: 0.15, mode: 'car' },
  { id: 'city-severskaya', group: 'Аэропорт KRR и Адыгея', name: 'п. Афипский / Северская (А-146 ЮЗ)', parkX: -17549.3, parkZ: 7747.1, yaw: -0.95, mode: 'car', hero: true },
  { id: 'city-vasiurinskaya', group: 'Аэропорт KRR и Адыгея', name: 'ст. Васюринская · Восточный край', parkX: 22553.8, parkZ: -6062.7, yaw: 1.50, mode: 'car', hero: true },
  { id: 'city-plastunovskaya', group: 'ФМР, Север и ГМР', name: 'ст. Пластуновская · Трасса М-4 (СВ)', parkX: 20971.8, parkZ: -21443.6, yaw: 2.30, mode: 'car', hero: true },
  { id: 'city-novovelichkovskaya', group: 'ФМР, Север и ГМР', name: 'х. Копанской / Нововеличковская (СЗ)', parkX: -15437.5, parkZ: -16202.7, yaw: 2.65, mode: 'car', hero: true },
  { id: 'city-novomyshastovskaya', group: 'ФМР, Север и ГМР', name: 'ст. Новомышастовская · Западный край', parkX: -19743.9, parkZ: -9285.5, yaw: 2.95, mode: 'car', hero: true },
  { id: 'city-staromyshastovskaya', group: 'ФМР, Север и ГМР', name: 'ст. Старомышастовская · Крайний Север', parkX: -1841.3, parkZ: -25645.0, yaw: 0.10, mode: 'car', hero: true },
  { id: 'city-voronezhskaya', group: 'Аэропорт KRR и Адыгея', name: 'ст. Воронежская · Дальний СВ', parkX: 24029.3, parkZ: -10995.5, yaw: 1.40, mode: 'car', hero: true },
  { id: 'city-ust-labinsk', group: 'Аэропорт KRR и Адыгея', name: 'Усть-Лабинск (Запад · р. Кубань)', parkX: 31002.4, parkZ: -12074.7, yaw: 1.50, mode: 'car', hero: true },
  { id: 'city-severskaya-center', group: 'Аэропорт KRR и Адыгея', name: 'ст. Северская · Трасса А-146 (Дальний ЮЗ)', parkX: -28102.3, parkZ: 4914.6, yaw: -1.10, mode: 'car', hero: true },
  { id: 'city-adygeysk', group: '🏔 Города и курорты Кубани', name: 'г. Адыгейск · Трасса М-4 «Дон» (Юг)', parkX: 10596.7, parkZ: 13904.1, yaw: -0.007, mode: 'car', hero: true },
  { id: 'city-ilsky', group: '🏔 Города и курорты Кубани', name: 'пгт. Ильский · Трасса А-146 (Дальний ЮЗ)', parkX: -38731.7, parkZ: 17830.3, yaw: 1.572, mode: 'car', hero: true },
  { id: 'city-ust-labinsk-center', group: '🏔 Города и курорты Кубани', name: 'г. Усть-Лабинск · Центр (Октябрьская ул.)', parkX: 49918.6, parkZ: -22602.7, yaw: -3.127, mode: 'car', hero: true },
  { id: 'city-saratovskaya', group: '🏔 Города и курорты Кубани', name: 'ст. Саратовская · Трасса М-4 «Дон»', parkX: 12690.8, parkZ: 31164.0, yaw: 2.774, mode: 'car', hero: true },
  { id: 'city-goryachy-klyuch', group: '🏔 Города и курорты Кубани', name: 'г. Горячий Ключ · Ворота Кавказа (55 км Юг)', parkX: 6421.8, parkZ: 41273.7, yaw: -1.849, mode: 'car', hero: true },
  { id: 'city-medvedovskaya', group: '🏔 Города и курорты Кубани', name: 'ст. Медведовская · Ейское ш. (55 км Север)', parkX: -4695.6, parkZ: -48849.8, yaw: 1.023, mode: 'car', hero: true },
  { id: 'city-korenovsk', group: '🏔 Города и курорты Кубани', name: 'г. Кореновск · Трасса М-4 «Дон» (69 км Север)', parkX: 31031.6, parkZ: -50591.4, yaw: 2.979, mode: 'car', hero: true },
  { id: 'city-abinsk', group: '🏔 Города и курорты Кубани', name: 'г. Абинск · Трасса А-146 (99 км Запад)', parkX: -70435.2, parkZ: 15624.3, yaw: -2.724, mode: 'car', hero: true },
  { id: 'city-timashevsk', group: '🏔 Города и курорты Кубани', name: 'г. Тимашёвск · Север Кубани (74 км Север)', parkX: -8530.2, parkZ: -67361.6, yaw: -2.492, mode: 'car', hero: true },
  { id: 'city-krymsk', group: '🏔 Города и курорты Кубани', name: 'г. Крымск · Трасса А-146 (118 км Запад)', parkX: -83706.8, parkZ: 8651.8, yaw: -0.455, mode: 'car', hero: true },
  { id: 'city-slavyansk', group: '🏔 Города и курорты Кубани', name: 'г. Славянск-на-Кубани · Трасса А-289 (88 км СЗ)', parkX: -73118.2, parkZ: -27371.8, yaw: 2.057, mode: 'car', hero: true },
  { id: 'city-novorossiysk', group: '🌊 Черноморская Ривьера (Море)', name: '🌊 г. Новороссийск · Чёрное море (Набережная)', parkX: -100006.7, parkZ: 32014.3, yaw: -0.84, mode: 'car', hero: true },
  { id: 'city-gelendzhik', group: '🌊 Черноморская Ривьера (Море)', name: '🌴 г. Геленджик · Геленджикская бухта (176 км ЮЗ)', parkX: -76930.9, parkZ: 49455.0, yaw: 1.55, mode: 'car', hero: true },
  { id: 'city-anapa', group: '🌊 Черноморская Ривьера (Море)', name: '🏖 г. Анапа · Чёрное море и Золотой пляж (177 км Запад)', parkX: -137194.9, parkZ: 12497.3, yaw: 1.55, mode: 'car', hero: true },
];

export function parkToWorld(px, pz) {
  return { x: px, z: pz + PARK_TO_WORLD_Z };
}

export function createCityMapOverlay({ onTeleport, onRoute, onClearRoute = null, getPlayerPose, drawRouteOverlay = null, searchStreets = null, getStatsSummary = null, getStoryTarget = null }) {
  const modal = document.getElementById('mapModal');
  const canvas = document.getElementById('cityMapCanvas');
  const listEl = document.getElementById('mapPlaceList');
  const searchInput = document.getElementById('mapSearchInput');
  const closeBtn = document.getElementById('mapCloseBtn');
  const coordsEl = document.getElementById('mapHoverCoords');
  const modeGpsBtn = document.getElementById('mapModeGps');
  const modeTpBtn = document.getElementById('mapModeTp');
  if (!modal || !canvas || !listEl) {
    return { open() {}, close() {}, toggle() {}, isOpen: () => false, setManifest() {}, redraw() {} };
  }

  const ctx = canvas.getContext('2d');
  let manifest = null;
  let open = false;
  let hoveredTp = null;
  let clickMode = 'gps'; // 'gps' (build 3D road route) | 'tp' (instant teleport)
  let lightTheme = false;
  try { lightTheme = localStorage.getItem('krasnodar3d_map_theme_v1') === 'atlas'; } catch {}
  const initThemeBtn = document.getElementById('mapThemeBtn');
  if (initThemeBtn && lightTheme) {
    initThemeBtn.classList.add('active');
    initThemeBtn.textContent = '🌙 Неон';
  }

  function setClickMode(m) {
    clickMode = m;
    modeGpsBtn?.classList.toggle('active', m === 'gps');
    modeTpBtn?.classList.toggle('active', m === 'tp');
    draw();
  }
  modeGpsBtn?.addEventListener('click', () => setClickMode('gps'));
  modeTpBtn?.addEventListener('click', () => setClickMode('tp'));

  // World bounds in park coordinates (~25,230 km^2 197x128 km Black Sea Golden Triangle: -141824..+55296, -73728..+54272)
  let bounds = { minX: -141824, maxX: 55296, minZ: -73728, maxZ: 54272 };
  let viewZoom = 1.0;
  let viewPanX = 0; // canvas pixel pan offset relative to center
  let viewPanY = 0;
  let forceShowPins = false;
  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0, dragStartY = 0, dragOriginX = 0, dragOriginY = 0;

  function _baseTransform() {
    const pad = 28;
    const w = canvas.width - pad * 2;
    const h = canvas.height - pad * 2;
    const sx = w / (bounds.maxX - bounds.minX);
    const sz = h / (bounds.maxZ - bounds.minZ);
    const s0 = Math.min(sx, sz);
    const s = s0 * viewZoom;
    const cx0 = canvas.width * 0.5 + viewPanX;
    const cy0 = canvas.height * 0.5 + viewPanY;
    const midX = (bounds.minX + bounds.maxX) * 0.5;
    const midZ = (bounds.minZ + bounds.maxZ) * 0.5;
    return { s, cx0, cy0, midX, midZ };
  }

  function toCanvas(px, pz) {
    const { s, cx0, cy0, midX, midZ } = _baseTransform();
    return [cx0 + (px - midX) * s, cy0 + (pz - midZ) * s, s];
  }

  function fromCanvas(cx, cy) {
    const { s, cx0, cy0, midX, midZ } = _baseTransform();
    return {
      parkX: midX + (cx - cx0) / s,
      parkZ: midZ + (cy - cy0) / s,
    };
  }

  function setZoom(nextZoom, anchorCx = canvas.width * 0.5, anchorCy = canvas.height * 0.5) {
    const clamped = Math.max(1.0, Math.min(14.0, nextZoom));
    const before = fromCanvas(anchorCx, anchorCy);
    viewZoom = clamped;
    if (viewZoom <= 1.01) {
      viewZoom = 1.0;
      viewPanX = 0;
      viewPanY = 0;
    } else {
      const after = toCanvas(before.parkX, before.parkZ);
      viewPanX += (anchorCx - after[0]);
      viewPanY += (anchorCy - after[1]);
    }
    const zLbl = document.getElementById('mapZoomReset');
    if (zLbl) zLbl.textContent = `${viewZoom.toFixed(1).replace('.0', '')}×`;
    draw();
  }

  function centerOnPlayer(zoomLevel = 6.0) {
    const pose = getPlayerPose();
    if (!pose) return;
    viewZoom = zoomLevel;
    const { s, midX, midZ } = _baseTransform();
    viewPanX = -(pose.x - midX) * s;
    viewPanY = -((pose.z - PARK_TO_WORLD_Z) - midZ) * s;
    const zLbl = document.getElementById('mapZoomReset');
    if (zLbl) zLbl.textContent = `${viewZoom.toFixed(1).replace('.0', '')}×`;
    draw();
  }

  document.getElementById('mapZoomIn')?.addEventListener('click', () => setZoom(viewZoom * 1.65));
  document.getElementById('mapZoomOut')?.addEventListener('click', () => setZoom(viewZoom / 1.65));
  document.getElementById('mapZoomReset')?.addEventListener('click', () => setZoom(1.0));
  document.getElementById('mapFocusCar')?.addEventListener('click', () => centerOnPlayer(6.0));
  document.getElementById('mapFocusKrd')?.addEventListener('click', () => {
    viewZoom = 5.5;
    const { s, midX, midZ } = _baseTransform();
    viewPanX = -(-3200 - midX) * s;
    viewPanY = -(-2600 - midZ) * s;
    const zLbl = document.getElementById('mapZoomReset');
    if (zLbl) zLbl.textContent = '5.5×';
    draw();
  });
  document.getElementById('mapRandTp')?.addEventListener('click', () => {
    const heroes = CITY_TELEPORTS.filter(t => t.hero);
    const pick = heroes[Math.floor(Math.random() * heroes.length)];
    if (pick) {
      close();
      onTeleport({ x: pick.parkX, z: pick.parkZ + PARK_TO_WORLD_Z, yaw: pick.yaw ?? 0, name: pick.name, mode: pick.mode || 'car' });
    }
  });
  document.getElementById('mapTogglePins')?.addEventListener('click', e => {
    forceShowPins = !forceShowPins;
    e.currentTarget.classList.toggle('active', forceShowPins);
    draw();
  });
  document.getElementById('mapThemeBtn')?.addEventListener('click', e => {
    lightTheme = !lightTheme;
    try { localStorage.setItem('krasnodar3d_map_theme_v1', lightTheme ? 'atlas' : 'neon'); } catch {}
    e.currentTarget.classList.toggle('active', lightTheme);
    e.currentTarget.textContent = lightTheme ? '🌙 Неон' : '🗺 Атлас';
    draw();
  });
  document.getElementById('mapClearGps')?.addEventListener('click', () => {
    if (onClearRoute) onClearRoute();
    draw();
  });

  function buildRow(tp) {
    const row = document.createElement('div');
    row.className = 'map-place-row' + (tp.hero ? ' hero' : '');
    row.addEventListener('mouseenter', () => { hoveredTp = tp; draw(); });
    row.addEventListener('mouseleave', () => { hoveredTp = null; draw(); });

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'map-place-main';
    mainBtn.textContent = tp.name;
    mainBtn.addEventListener('click', () => {
      const target = { x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, yaw: tp.yaw ?? 0, name: tp.name, mode: tp.mode || 'car' };
      if (clickMode === 'gps' && onRoute) {
        onRoute(target);
        draw();
      } else {
        close();
        onTeleport(target);
      }
    });

    const acts = document.createElement('div');
    acts.className = 'map-place-acts';
    const gpsBtn = document.createElement('button');
    gpsBtn.type = 'button';
    gpsBtn.title = 'Проложить GPS-маршрут по дорогам';
    gpsBtn.textContent = 'GPS';
    gpsBtn.addEventListener('click', ev => {
      ev.stopPropagation();
      if (onRoute) {
        onRoute({ x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, name: tp.name });
        draw();
      }
    });
    const tpBtn = document.createElement('button');
    tpBtn.type = 'button';
    tpBtn.className = 'map-place-tp';
    tpBtn.title = 'Мгновенный телепорт (Shift+Enter)';
    tpBtn.textContent = '⚡';
    tpBtn.addEventListener('click', ev => {
      ev.stopPropagation();
      close();
      onTeleport({ x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, yaw: tp.yaw ?? 0, name: tp.name, mode: tp.mode || 'car' });
    });
    acts.append(gpsBtn, tpBtn);
    row.append(mainBtn, acts);
    return row;
  }

  function buildSidebar(query = '') {
    listEl.innerHTML = '';
    const q = (query || '').trim().toLowerCase();
    if (q.length >= 2) {
      const matchedTps = CITY_TELEPORTS.filter(tp => tp.name.toLowerCase().includes(q) || tp.group.toLowerCase().includes(q));
      if (matchedTps.length) {
        const h = document.createElement('div');
        h.className = 'map-group-title';
        h.textContent = `Ориентиры (${matchedTps.length}) · Enter GPS · Shift+Enter ⚡`;
        listEl.appendChild(h);
        for (const tp of matchedTps) listEl.appendChild(buildRow(tp));
      }
      const streets = searchStreets ? searchStreets(q, 24) : [];
      if (streets.length) {
        const h = document.createElement('div');
        h.className = 'map-group-title';
        h.textContent = `Реальные улицы OSM (${streets.length})`;
        listEl.appendChild(h);
        for (const st of streets) {
          listEl.appendChild(buildRow({ name: st.name, parkX: st.parkX, parkZ: st.parkZ, yaw: st.yaw, mode: 'car', hero: false }));
        }
      }
      if (!matchedTps.length && !streets.length) {
        const emp = document.createElement('div');
        emp.className = 'map-group-title';
        emp.textContent = 'Ничего не найдено';
        listEl.appendChild(emp);
      }
      return;
    }

    const activeFilter = listEl.dataset.filter || 'all';
    const filterMatches = tp => {
      if (activeFilter === 'all') return true;
      const n = (tp.name + ' ' + tp.group).toLowerCase();
      if (activeFilter === 'sea') return n.includes('море') || n.includes('новороссийск') || n.includes('геленджик') || n.includes('анапа') || n.includes('бухта');
      if (activeFilter === 'center') return n.includes('красная') || n.includes('галицк') || n.includes('ставропольск') || n.includes('парк') || n.includes('центр') || n.includes('солнечн');
      if (activeFilter === 'south') return n.includes('аэропорт') || n.includes('krr') || n.includes('м-4') || n.includes('адыге') || n.includes('горячий') || n.includes('оз ') || n.includes('oz ');
      if (activeFilter === 'cities') return n.includes('г. ') || n.includes('ст. ') || n.includes('пгт') || n.includes('славянск') || n.includes('тимаш') || n.includes('кореновск') || n.includes('усть-лабинск') || n.includes('абинск') || n.includes('крымск');
      return true;
    };

    const groups = new Map();
    for (const tp of CITY_TELEPORTS) {
      if (!filterMatches(tp)) continue;
      if (!groups.has(tp.group)) groups.set(tp.group, []);
      groups.get(tp.group).push(tp);
    }
    for (const [gName, items] of groups.entries()) {
      const h = document.createElement('div');
      h.className = 'map-group-title';
      h.textContent = gName;
      listEl.appendChild(h);
      for (const tp of items) listEl.appendChild(buildRow(tp));
    }
  }
  searchInput?.addEventListener('input', () => buildSidebar(searchInput.value));
  searchInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const targetBtn = e.shiftKey
        ? (listEl.querySelector('.map-place-tp') || listEl.querySelector('.map-place-main'))
        : listEl.querySelector('.map-place-main');
      if (targetBtn) {
        e.preventDefault();
        targetBtn.click();
      }
    }
  });
  document.querySelectorAll('#mapFilterBar button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#mapFilterBar button').forEach(b => b.classList.toggle('active', b === btn));
      listEl.dataset.filter = btn.dataset.mf || 'all';
      buildSidebar(searchInput?.value || '');
    });
  });
  document.querySelectorAll('#mapGrandTours button').forEach(btn => {
    btn.addEventListener('click', () => {
      const gt = btn.dataset.gt;
      const targets = {
        novoros:    { x: -100006.7, z: 32014.3 + PARK_TO_WORLD_Z, name: '🌊 Новороссийск · Чёрное море' },
        gelendzhik: { x: -76930.9,  z: 49455.0 + PARK_TO_WORLD_Z, name: '🌴 Геленджик · Бухта Ривьера' },
        anapa:      { x: -137194.9, z: 12497.3 + PARK_TO_WORLD_Z, name: '🏖 Анапа · Золотой пляж' },
        goryachy:   { x:  6421.8,   z: 41273.7 + PARK_TO_WORLD_Z, name: '🏔 Горячий Ключ · Ворота Кавказа' },
      };
      if (targets[gt] && onRoute) {
        setZoom(1.0);
        onRoute(targets[gt]);
        draw();
      }
    });
  });

  function draw() {
    if (!open) return;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = lightTheme ? '#d9e3ec' : '#070d19';
    ctx.fillRect(0, 0, W, H);

    // Subtle grid
    ctx.strokeStyle = lightTheme ? 'rgba(22, 48, 78, 0.12)' : 'rgba(255, 214, 140, 0.06)';
    ctx.lineWidth = 1;
    const gridStep = viewZoom >= 4 ? 2000 : 10000;
    for (let x = Math.ceil(bounds.minX / gridStep) * gridStep; x <= bounds.maxX; x += gridStep) {
      const [cx] = toCanvas(x, 0);
      ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(cx, H - 10); ctx.stroke();
    }
    for (let z = Math.ceil(bounds.minZ / gridStep) * gridStep; z <= bounds.maxZ; z += gridStep) {
      const [, cy] = toCanvas(0, z);
      ctx.beginPath(); ctx.moveTo(10, cy); ctx.lineTo(W - 10, cy); ctx.stroke();
    }

    // Scenic Black Sea Ocean Shelf shading along the SW Riviera coast (Anapa -> Novorossiysk -> Gelendzhik)
    ctx.save();
    ctx.fillStyle = lightTheme ? 'rgba(54, 152, 216, 0.36)' : 'rgba(18, 92, 146, 0.34)';
    ctx.beginPath();
    const coastPts = [
      [-155000, -12000], [-137500, 12500], [-112000, 29000], [-100500, 33000],
      [-77200, 49800], [-58000, 66000], [-155000, 66000],
    ];
    coastPts.forEach(([px, pz], i) => {
      const [mx, my] = toCanvas(px, pz);
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 204, 245, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const [seaLx, seaLy] = toCanvas(-122000, 46000);
    ctx.fillStyle = lightTheme ? 'rgba(14, 62, 112, 0.78)' : 'rgba(124, 224, 255, 0.65)';
    ctx.font = '800 12px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Ч Ё Р Н О Е   М О Р Е', seaLx, seaLy);
    ctx.textAlign = 'left';
    ctx.restore();

    // 154 city tiles footprint
    if (manifest?.tiles) {
      const [ox, oz] = manifest.origin || [0, -256];
      const sz = manifest.size || 512;
      for (const t of manifest.tiles) {
        const x0 = ox + t.ix * sz;
        const z0 = oz + t.iz * sz;
        const [cx0, cy0, sc] = toCanvas(x0, z0);
        const tw = sz * sc;
        ctx.fillStyle = 'rgba(46, 68, 98, 0.28)';
        ctx.fillRect(cx0 + 0.5, cy0 + 0.5, tw - 1, tw - 1);
        ctx.strokeStyle = 'rgba(130, 170, 215, 0.14)';
        ctx.strokeRect(cx0 + 0.5, cy0 + 0.5, tw - 1, tw - 1);
      }
      // Highlight newly expanded OSM districts across all ~165 km^2
      for (const [ex0, ez0, ex1, ez1, tint] of [
        [-11008, -3584, -7168, -1280, 'rgba(64, 152, 224, 0.22)'],
        [-11008, -4864, -7168, -3584, 'rgba(54, 188, 134, 0.20)'],
        [-8960, -1280, -7168, 256, 'rgba(220, 102, 74, 0.20)'],
        [512, -3584, 2816, -1280, 'rgba(58, 198, 152, 0.22)'],
        [-8192, -7424, -4864, -4864, 'rgba(182, 118, 255, 0.22)'],
        [-4864, -7424, -2816, -4864, 'rgba(116, 162, 245, 0.20)'],
        [512, -1280, 2816, 1280, 'rgba(255, 174, 68, 0.20)'],
        [-2816, -7424, 512, -4864, 'rgba(68, 212, 168, 0.20)'],
        [-6912, -10496, -4352, -7424, 'rgba(244, 92, 116, 0.22)'],
        [2816, -2560, 6144, 768, 'rgba(255, 112, 42, 0.22)'],
        [-6912, -12544, -3840, -10496, 'rgba(66, 178, 255, 0.22)'],
        [-12032, -8192, -8192, -4864, 'rgba(232, 184, 78, 0.22)'],
        [6144, -4608, 12032, -512, 'rgba(56, 224, 255, 0.22)'],
        [2816, -3584, 6144, -2560, 'rgba(56, 224, 255, 0.16)'],
        [-11008, -1280, -5120, 2816, 'rgba(246, 196, 24, 0.20)'],
        [-4864, -10496, 512, -7424, 'rgba(138, 118, 255, 0.20)'],
        [512, -4864, 6144, -3584, 'rgba(62, 198, 168, 0.18)'],
        [2816, 768, 7168, 2816, 'rgba(38, 148, 232, 0.24)'],
        [512, -10496, 4864, -4864, 'rgba(102, 212, 142, 0.18)'],
        [-14848, -8192, -11008, -1280, 'rgba(218, 146, 86, 0.20)'],
        [-3840, -14848, 4864, -10496, 'rgba(154, 128, 255, 0.18)'],
        [-17920, -5632, -14848, -1280, 'rgba(242, 174, 82, 0.20)'],
        [-5120, 768, 2816, 2816, 'rgba(84, 186, 134, 0.18)'],
        [-8192, -14848, -3840, -10496, 'rgba(116, 198, 245, 0.18)'],
        [4864, -9216, 10240, -4608, 'rgba(232, 146, 98, 0.18)'],
        [-11008, 2816, -5120, 6144, 'rgba(238, 174, 62, 0.18)'],
        [6144, -512, 12032, 2816, 'rgba(42, 168, 232, 0.18)'],
        [4864, -14848, 10240, -9216, 'rgba(138, 198, 112, 0.18)'],
        [-14848, -14848, -8192, -8192, 'rgba(196, 146, 245, 0.18)'],
        [12032, -4608, 16384, 768, 'rgba(72, 212, 198, 0.20)'],
        [-8192, -18432, 4864, -14848, 'rgba(130, 180, 255, 0.20)'],
        [16384, -4608, 20480, 768, 'rgba(92, 232, 180, 0.20)'],
        [-8192, -22016, 2048, -18432, 'rgba(116, 198, 255, 0.20)'],
        [-16384, 1536, -10240, 6144, 'rgba(255, 170, 96, 0.18)'],
        [4864, -22016, 16384, -11264, 'rgba(148, 232, 140, 0.18)'],
        [10240, -24576, 20480, -21504, 'rgba(104, 240, 168, 0.22)'],
        [-10240, 2816, -2048, 8192, 'rgba(255, 144, 118, 0.18)'],
        [-24576, -6144, -17920, 0, 'rgba(255, 196, 86, 0.20)'],
        [2048, -24576, 10240, -18432, 'rgba(116, 210, 248, 0.18)'],
        [-2048, 2816, 6144, 8192, 'rgba(78, 196, 224, 0.18)'],
        [10240, -11264, 20480, -4608, 'rgba(128, 226, 166, 0.18)'],
        [-24576, 0, -16384, 8192, 'rgba(255, 168, 86, 0.18)'],
        [20480, -6144, 28672, 768, 'rgba(86, 232, 196, 0.18)'],
        [16384, -24576, 24576, -16384, 'rgba(132, 238, 148, 0.18)'],
        [-17920, -24576, -8192, -14848, 'rgba(156, 178, 255, 0.18)'],
        [-24576, -14848, -17920, -6144, 'rgba(218, 174, 255, 0.18)'],
        [-8192, -28672, 4864, -22016, 'rgba(98, 224, 255, 0.18)'],
        [4864, -28672, 16384, -24576, 'rgba(116, 242, 164, 0.18)'],
        [20480, -16384, 28672, -6144, 'rgba(138, 232, 186, 0.18)'],
        [-32768, 0, -24576, 8192, 'rgba(255, 148, 86, 0.18)'],
        [28672, -14336, 36864, -4608, 'rgba(92, 236, 212, 0.18)'],
        [36864, -14336, 45056, -4608, 'rgba(82, 220, 240, 0.18)'],
        [16384, -28672, 28672, -21504, 'rgba(148, 236, 140, 0.18)'],
        [-16384, 6656, 18432, 18432, 'rgba(255, 198, 92, 0.18)'],
        [6144, 2816, 18432, 8192, 'rgba(84, 214, 240, 0.16)'],
        [-45056, 2048, -29696, 20480, 'rgba(255, 134, 96, 0.18)'],
        [28672, -23552, 43008, -13824, 'rgba(86, 232, 180, 0.18)'],
        [41984, -28672, 55296, -13824, 'rgba(92, 216, 255, 0.20)'],
        [-2048, 16384, 18432, 45056, 'rgba(64, 216, 136, 0.20)'],
        [-14848, -55296, 14336, -28160, 'rgba(130, 198, 255, 0.18)'],
        [14336, -55296, 38912, -28160, 'rgba(164, 236, 128, 0.20)'],
        [-75776, 8192, -44544, 24064, 'rgba(255, 118, 128, 0.19)'],
        [-18432, -73728, 4096, -54784, 'rgba(116, 186, 255, 0.19)'],
        [-91648, 0, -73728, 18432, 'rgba(255, 168, 92, 0.18)'],
        [-107520, 12288, -86016, 39424, 'rgba(42, 212, 255, 0.24)'],
        [-81920, -35840, -51200, -10240, 'rgba(164, 214, 255, 0.18)'],
        [-53248, -30720, -24576, -9216, 'rgba(136, 196, 240, 0.16)'],
        [-93184, 34816, -68096, 54272, 'rgba(32, 232, 210, 0.24)'],
        [-141824, -1024, -104448, 21504, 'rgba(255, 208, 92, 0.24)'],
      ]) {
        const [mx0, my0] = toCanvas(ex0, ez0);
        const [mx1, my1] = toCanvas(ex1, ez1);
        ctx.fillStyle = tint;
        ctx.fillRect(mx0, my0, mx1 - mx0, my1 - my0);
        ctx.strokeStyle = 'rgba(140, 220, 255, 0.35)';
        ctx.strokeRect(mx0, my0, mx1 - mx0, my1 - my0);
      }

      // Draw real Krasnodar Airport (KRR) parallel 2.2 km & 3.0 km runways on the map!
      ctx.strokeStyle = 'rgba(124, 244, 255, 0.85)';
      ctx.lineWidth = 3.0;
      for (const [rx0, rz0, rx1, rz1] of [
        [6822.7, -2411.7, 8554.6, -3731.8],
        [9337.2, -2073.1, 11713.0, -3881.6],
      ]) {
        const [a, b] = toCanvas(rx0, rz0);
        const [c, d] = toCanvas(rx1, rz1);
        ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
      }

      // District roads preview
      if (manifest.districts) {
        ctx.strokeStyle = 'rgba(195, 215, 240, 0.34)';
        ctx.lineWidth = 1.4;
        for (const dist of Object.values(manifest.districts)) {
          for (const road of (dist.roads || [])) {
            if (road.length < 2) continue;
            ctx.beginPath();
            road.forEach(([rx, rz], i) => {
              const [cx, cy] = toCanvas(rx, rz);
              if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
            });
            ctx.stroke();
          }
        }
      }

      // Tram routes
      if (Array.isArray(manifest.tramRoutes)) {
        ctx.strokeStyle = 'rgba(255, 190, 85, 0.55)';
        ctx.lineWidth = 2.0;
        for (const route of manifest.tramRoutes) {
          const pts = route.pts || route.points || (Array.isArray(route) ? route : []);
          if (pts.length < 2) continue;
          ctx.beginPath();
          pts.forEach((pt, i) => {
            const [cx, cy] = toCanvas(pt[0], pt[1]);
            if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
          });
          ctx.stroke();
        }
      }
    }

    // Solnechny Island Park highlight
    {
      const [px0, py0] = toCanvas(-460, -607);
      const [px1, py1] = toCanvas(460, 480);
      ctx.fillStyle = 'rgba(42, 138, 92, 0.36)';
      ctx.strokeStyle = 'rgba(98, 224, 152, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
      ctx.strokeRect(px0, py0, px1 - px0, py1 - py0);
    }

    // Hero Krasnaya 3D PBR highlight
    {
      const [kx0, ky0] = toCanvas(KRASNAYA_PARK_X - 420, KRASNAYA_PARK_Z - 810);
      const [kx1, ky1] = toCanvas(KRASNAYA_PARK_X + 420, KRASNAYA_PARK_Z + 810);
      ctx.fillStyle = 'rgba(255, 180, 72, 0.20)';
      ctx.strokeStyle = 'rgba(255, 206, 112, 0.90)';
      ctx.lineWidth = 1.8;
      ctx.fillRect(kx0, ky0, kx1 - kx0, ky1 - ky0);
      ctx.strokeRect(kx0, ky0, kx1 - kx0, ky1 - ky0);
    }

    // Teleport pins with smart 2-tier cartographic zoom hierarchy (regional cities at 1x, all Krasnodar districts at >=2.2x!)
    const placedBoxes = [];
    const regionalIds = new Set([
      'city-anapa', 'city-novorossiysk', 'city-gelendzhik', 'city-goryachy-klyuch', 'city-korenovsk',
      'city-timashevsk', 'city-abinsk', 'city-krymsk', 'city-slavyansk', 'city-adygeysk',
      'city-ust-labinsk-center', 'city-dinskaya', 'city-ilsky', 'city-kubanskaya-street',
    ]);
    const majorIds = new Set([
      'city-anapa', 'city-novorossiysk', 'city-gelendzhik', 'city-goryachy-klyuch', 'city-korenovsk',
      'city-timashevsk', 'city-abinsk', 'city-krymsk', 'city-slavyansk', 'city-adygeysk', 'city-ilsky',
      'city-ust-labinsk', 'city-ust-labinsk-center', 'city-kubanskaya-street', 'park-entrance', 'city-galitsky', 'city-kubsu', 'city-krasnodar-one',
      'city-chistyakovskaya', 'city-alexandrovsky', 'city-teatralnaya', 'city-avrora', 'city-kissing-bridge',
      'city-chekistov', 'city-christmas-cathedral', 'city-botanical', 'city-park-pobedy', 'city-sbs', 'city-kmr-uralskaya',
      'city-fmr-atarbekova', 'city-zip-moskovskaya', 'city-krasnaya-ploshchad', 'city-basket-hall', 'city-nemetskaya', 'city-oz-mall', 'city-panorama', 'city-gmr-blagoeva',
      'city-yuzhny', 'city-novotitarovskaya', 'city-staromyshastovskaya', 'city-dinskaya', 'city-plastunovskaya', 'city-voronezhskaya', 'city-novovelichkovskaya', 'city-novomyshastovskaya', 'city-starokorsunskaya', 'city-vasiurinskaya', 'city-severskaya', 'city-severskaya-center', 'city-afipsky', 'city-takhtamukay', 'city-tlyustenkhabl', 'city-elizavetinskaya', 'city-maryanskaya', 'city-enem', 'city-airport-krr',
    ]);
    for (const tp of CITY_TELEPORTS) {
      const [cx, cy] = toCanvas(tp.parkX, tp.parkZ);
      const isHover = hoveredTp && hoveredTp.id === tp.id;
      const isKrdHub = viewZoom < 2.2 && tp.id === 'city-kubanskaya-street';
      const showLabel = isHover || (viewZoom < 2.2 ? regionalIds.has(tp.id) : majorIds.has(tp.id));
      ctx.beginPath();
      ctx.arc(cx, cy, isHover ? 7 : isKrdHub ? 6.5 : tp.hero ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isHover ? '#fff4d4' : isKrdHub ? '#ff52a8' : tp.hero ? '#ffbe55' : '#69c2ff';
      ctx.fill();
      ctx.strokeStyle = '#08101c';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (showLabel) {
        const lbl = isKrdHub ? '★ г. Краснодар' : tp.name.split('·')[0].trim();
        ctx.font = (isHover || isKrdHub) ? '700 12px -apple-system, sans-serif' : '600 10.5px -apple-system, sans-serif';
        const tw = ctx.measureText(lbl).width + 8;
        const th = 14;
        const flipLeft = cx > W - 145;
        let lx = flipLeft ? cx - tw - 5 : cx + 8;
        let ly = cy - 7;
        const overlaps = (x, y) => y < 34 || y + th > H - 24 || placedBoxes.some(b => x < b[2] && x + tw > b[0] && y < b[3] && y + th > b[1]);
        if (!isHover && overlaps(lx, ly)) {
          // Try vertical/opposite nudges before hiding redundant close label
          const alts = [[lx, ly - 15], [lx, ly + 15], [flipLeft ? cx + 8 : cx - tw - 5, ly]];
          let placed = false;
          for (const [ax, ay] of alts) {
            if (!overlaps(ax, ay) && ax > 8 && ax + tw < W - 8 && ay >= 34 && ay + th < H - 24) {
              lx = ax; ly = ay; placed = true; break;
            }
          }
          if (!placed) continue;
        }
        placedBoxes.push([lx, ly, lx + tw, ly + th]);
        // Subtle dark pill behind label for ultra-crisp GTA map legibility
        ctx.fillStyle = isHover ? 'rgba(18, 28, 44, 0.94)' : 'rgba(8, 14, 24, 0.72)';
        ctx.fillRect(lx - 3, ly, tw, th);
        ctx.fillStyle = isHover ? '#ffffff' : 'rgba(246, 239, 226, 0.92)';
        ctx.textAlign = 'left';
        ctx.fillText(lbl, lx + 1, ly + 10.5);
      }
    }

    // Highlight Open-World GTA Activities (Stunt Jumps, Speed Traps, Drift Zones, Pit-Stops & Car Meets) when zoomed in (>=2.0x) or pinned!
    if (viewZoom >= 2.0 || forceShowPins) {
      for (const ps of PIT_STOPS) {
        const [cx, cy] = toCanvas(ps.px, ps.pz);
        ctx.beginPath(); ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(46, 232, 138, 0.85)'; ctx.fill();
        ctx.strokeStyle = '#06141a'; ctx.lineWidth = 1.1; ctx.stroke();
      }
      for (const dz of DRIFT_ZONES) {
        const [cx, cy] = toCanvas(dz.px, dz.pz);
        ctx.beginPath(); ctx.arc(cx, cy, 5.0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 68, 178, 0.30)'; ctx.fill();
        ctx.strokeStyle = '#ff54b8'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      for (const tr of SPEED_TRAPS) {
        const [cx, cy] = toCanvas(tr.px, tr.pz);
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4.8); ctx.lineTo(cx + 4.4, cy); ctx.lineTo(cx, cy + 4.8); ctx.lineTo(cx - 4.4, cy);
        ctx.closePath();
        ctx.fillStyle = '#38ecff'; ctx.fill();
        ctx.strokeStyle = '#06141a'; ctx.lineWidth = 1.1; ctx.stroke();
      }
      for (const sj of STUNT_JUMPS) {
        const [cx, cy] = toCanvas(sj.px, sj.pz);
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5.2); ctx.lineTo(cx + 4.8, cy + 4.0); ctx.lineTo(cx - 4.8, cy + 4.0);
        ctx.closePath();
        ctx.fillStyle = '#ffbe38'; ctx.fill();
        ctx.strokeStyle = '#06141a'; ctx.lineWidth = 1.1; ctx.stroke();
      }
      const meets = [
        [-1838, -3952], [-6172, -3118], [5140, -712], [-10540, -2942],
        [-5745, -10325], [-9550, -530], [6635, -2950], [-11290, -7635],
        [-100048, 32048], [-76902, 49448], [-137168, 12492],
      ];
      for (const [mx, mz] of meets) {
        const [cx, cy] = toCanvas(mx, mz);
        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(184, 72, 255, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#d478ff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      for (const sp of PHOTO_SAFARI_SPOTS) {
        const [cx, cy] = toCanvas(sp.wx, sp.wz - PARK_TO_WORLD_Z);
        ctx.beginPath();
        ctx.arc(cx, cy, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = '#ff68c4';
        ctx.fill();
        ctx.strokeStyle = '#fff0fa';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      // Crisp top-right activity legend pill (zero overlap with bottom caption)
      ctx.fillStyle = 'rgba(6, 12, 22, 0.86)';
      ctx.fillRect(W - 404, 10, 392, 22);
      ctx.strokeStyle = 'rgba(56, 224, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(W - 404, 10, 392, 22);
      ctx.font = '600 10px -apple-system, sans-serif';
      ctx.fillStyle = '#ffbe38'; ctx.fillText('▲ Трамплин', W - 396, 24);
      ctx.fillStyle = '#38ecff'; ctx.fillText('◆ Радар', W - 320, 24);
      ctx.fillStyle = '#ff54b8'; ctx.fillText('○ Дрифт', W - 262, 24);
      ctx.fillStyle = '#2ee88a'; ctx.fillText('● АЗС', W - 204, 24);
      ctx.fillStyle = '#d478ff'; ctx.fillText('◎ Сходка', W - 154, 24);
      ctx.fillStyle = '#ff68c4'; ctx.fillText('● Фото', W - 88, 24);
    }

    // Glowing GTA target reticle ring around hovered landmark or activity pin!
    if (hoveredTp) {
      const [hx, hy] = toCanvas(hoveredTp.parkX, hoveredTp.parkZ);
      ctx.save();
      ctx.strokeStyle = '#4ef8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(hx, hy, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx - 16, hy); ctx.lineTo(hx - 8, hy);
      ctx.moveTo(hx + 8, hy);  ctx.lineTo(hx + 16, hy);
      ctx.moveTo(hx, hy - 16); ctx.lineTo(hx, hy - 8);
      ctx.moveTo(hx, hy + 8);  ctx.lineTo(hx, hy + 16);
      ctx.stroke();
      ctx.restore();
    }

    // Active GPS route overlay on full 25,230 km^2 map
    if (drawRouteOverlay) drawRouteOverlay(ctx, toCanvas);

    // Highlight active Story 123 destination beacon if any
    const stT = getStoryTarget ? getStoryTarget() : null;
    if (stT) {
      const [sx, sy] = toCanvas(stT.x, stT.z - PARK_TO_WORLD_Z);
      ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 84, 184, 0.34)'; ctx.fill();
      ctx.strokeStyle = '#ff68c4'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffe89c'; ctx.font = '900 12px -apple-system, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('📜', sx, sy + 4); ctx.textAlign = 'left';
    }

    // Highlight active mission destination star if any
    const ms = window.__missionState?.();
    if (ms?.active?.targetWorld) {
      const [mx, my] = toCanvas(ms.active.targetWorld.wx, ms.active.targetWorld.wz - PARK_TO_WORLD_Z);
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 200, 56, 0.32)';
      ctx.fill();
      ctx.fillStyle = '#ffd848';
      ctx.font = '900 14px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', mx, my + 5);
      ctx.textAlign = 'left';
    }

    // Live player arrow with high-visibility cyan radar locate halo
    const pose = getPlayerPose();
    if (pose) {
      const [px, py] = toCanvas(pose.x, pose.z - PARK_TO_WORLD_Z);
      ctx.save();
      ctx.strokeStyle = 'rgba(78, 248, 255, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px, py, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(78, 248, 255, 0.14)';
      ctx.fill();
      ctx.translate(px, py);
      ctx.rotate(-pose.yaw);
      ctx.fillStyle = '#ff4b3a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Live GTA World Completion Progress Strip (top-left of map canvas)
    if (getStatsSummary) {
      const sTxt = getStatsSummary();
      if (sTxt) {
        ctx.font = '600 10.5px -apple-system, sans-serif';
        const sw = ctx.measureText(sTxt).width + 18;
        ctx.fillStyle = 'rgba(6, 12, 22, 0.86)';
        ctx.fillRect(10, 10, sw, 22);
        ctx.strokeStyle = 'rgba(255, 206, 112, 0.36)';
        ctx.lineWidth = 1;
        ctx.strokeRect(10, 10, sw, 22);
        ctx.fillStyle = '#ffe8b4';
        ctx.fillText(sTxt, 19, 24.5);
      }
    }

    // Dynamic Cartographic Metric Scale Bar (bottom-right of map canvas, auto-adapts to 1x..14x zoom!)
    {
      const { s } = _baseTransform();
      const targetPx = 76;
      const rawMeters = targetPx / Math.max(1e-6, s);
      const niceSteps = [250, 500, 1000, 2000, 5000, 10000, 20000, 50000];
      let meters = niceSteps[niceSteps.length - 1];
      for (const st of niceSteps) {
        if (st >= rawMeters * 0.72) { meters = st; break; }
      }
      const barW = Math.max(24, Math.min(130, meters * s));
      const bx = W - 18 - barW;
      const by = H - 16;
      ctx.strokeStyle = lightTheme ? 'rgba(16, 32, 54, 0.85)' : 'rgba(246, 239, 226, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by); ctx.lineTo(bx + barW, by); ctx.lineTo(bx + barW, by - 5);
      ctx.stroke();
      ctx.fillStyle = lightTheme ? 'rgba(16, 32, 54, 0.92)' : 'rgba(246, 239, 226, 0.90)';
      ctx.font = '700 10px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(meters >= 1000 ? `${meters / 1000} км` : `${meters} м`, bx + barW * 0.5, by - 6);
      ctx.textAlign = 'left';
    }

    // Scale bar & compass
    ctx.fillStyle = lightTheme ? 'rgba(16, 32, 54, 0.82)' : 'rgba(246, 239, 226, 0.72)';
    ctx.font = '600 11px -apple-system, sans-serif';
    ctx.fillText(
      clickMode === 'gps'
        ? 'С ↑  ·  Клик по карте – проложить GPS-маршрут по дорогам (Shift+клик – телепорт)'
        : 'С ↑  ·  Клик по карте – мгновенный телепорт (25 230 км² · Анапа · Новороссийск · Геленджик · Краснодар!)',
      18,
      H - 12
    );
  }

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    const factor = e.deltaY < 0 ? 1.28 : 1 / 1.28;
    setZoom(viewZoom * factor, cx, cy);
  }, { passive: false });

  canvas.addEventListener('dblclick', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    setZoom(viewZoom >= 8 ? 1.0 : viewZoom * 2.4, cx, cy);
  });

  canvas.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    isDragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragOriginX = viewPanX;
    dragOriginY = viewPanY;
  });

  window.addEventListener('mouseup', () => { isDragging = false; });

  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    if (isDragging) {
      const dx = (e.clientX - dragStartX) * (canvas.width / rect.width);
      const dy = (e.clientY - dragStartY) * (canvas.height / rect.height);
      if (Math.hypot(dx, dy) > 4) dragMoved = true;
      if (viewZoom > 1.01) {
        viewPanX = dragOriginX + dx;
        viewPanY = dragOriginY + dy;
        draw();
      }
      return;
    }
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    const { parkX, parkZ } = fromCanvas(cx, cy);
    let nearest = null, bestD = 18;
    for (const tp of CITY_TELEPORTS) {
      const [tx, ty] = toCanvas(tp.parkX, tp.parkZ);
      const d = Math.hypot(tx - cx, ty - cy);
      if (d < bestD) { bestD = d; nearest = tp; }
    }
    if (!nearest && (viewZoom >= 2.0 || forceShowPins)) {
      const actPools = [
        ...STUNT_JUMPS.map(a => ({ id: a.id, name: `▲ ${a.name}`, parkX: a.px, parkZ: a.pz, yaw: a.yaw || 0, mode: 'car' })),
        ...SPEED_TRAPS.map(a => ({ id: a.id, name: `◆ ${a.name} (${a.targetKmh} км/ч)`, parkX: a.px, parkZ: a.pz, yaw: 0, mode: 'car' })),
        ...DRIFT_ZONES.map(a => ({ id: a.id, name: `○ ${a.name}`, parkX: a.px, parkZ: a.pz, yaw: a.yaw || 0, mode: 'car' })),
        ...PIT_STOPS.map(a => ({ id: a.id, name: `● ${a.name}`, parkX: a.px, parkZ: a.pz, yaw: a.yaw || 0, mode: 'car' })),
        ...PHOTO_SAFARI_SPOTS.map(a => ({ id: a.id, name: `📸 Фото-сафари · ${a.name}`, parkX: a.wx, parkZ: a.wz - PARK_TO_WORLD_Z, yaw: 0, mode: 'car' })),
      ];
      for (const ap of actPools) {
        const [tx, ty] = toCanvas(ap.parkX, ap.parkZ);
        const d = Math.hypot(tx - cx, ty - cy);
        if (d < 14 && d < bestD) { bestD = d; nearest = ap; }
      }
    }
    hoveredTp = nearest;
    if (coordsEl) {
      const pose = getPlayerPose();
      let distStr = '';
      if (pose) {
        const dM = Math.hypot(parkX - pose.x, (parkZ + PARK_TO_WORLD_Z) - pose.z);
        const etaMin = Math.max(1, Math.round(dM / (32 * 60)));
        distStr = dM >= 1000 ? ` · ${(dM / 1000).toFixed(1)} км (~${etaMin} мин)` : ` · ${Math.round(dM)} м`;
      }
      coordsEl.textContent = nearest
        ? `${nearest.name}${distStr} · ПКМ – телепорт`
        : `X: ${Math.round(parkX)}, Z: ${Math.round(parkZ)}${distStr} · ПКМ – телепорт`;
    }
    draw();
  });

  // Right-click anywhere on the 25,230 km² map for instant teleport!
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    if (hoveredTp) {
      const tp = hoveredTp;
      close();
      onTeleport({ x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, yaw: tp.yaw ?? 0, name: tp.name, mode: tp.mode });
      return;
    }
    const { parkX, parkZ } = fromCanvas(cx, cy);
    if (parkX < bounds.minX || parkX > bounds.maxX || parkZ < bounds.minZ || parkZ > bounds.maxZ) return;
    close();
    onTeleport({ x: parkX, z: parkZ + PARK_TO_WORLD_Z, yaw: 0, name: `Телепорт (${Math.round(parkX)}, ${Math.round(parkZ)})`, mode: null });
  });

  canvas.addEventListener('click', e => {
    if (dragMoved) { dragMoved = false; return; }
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    const doRoute = clickMode === 'gps' && !e.shiftKey && !!onRoute;
    if (hoveredTp) {
      const tp = hoveredTp;
      const target = { x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, yaw: tp.yaw, name: tp.name, mode: tp.mode };
      if (doRoute) {
        onRoute(target);
        draw();
      } else {
        close();
        onTeleport(target);
      }
      return;
    }
    const { parkX, parkZ } = fromCanvas(cx, cy);
    if (parkX < bounds.minX || parkX > bounds.maxX || parkZ < bounds.minZ || parkZ > bounds.maxZ) return;
    const target = {
      x: parkX,
      z: parkZ + PARK_TO_WORLD_Z,
      yaw: 0,
      name: `Точка на карте (${Math.round(parkX)}, ${Math.round(parkZ)})`,
      mode: null,
    };
    if (doRoute) {
      onRoute(target);
      draw();
    } else {
      close();
      onTeleport(target);
    }
  });

  closeBtn?.addEventListener('click', close);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });

  function setManifest(m) {
    manifest = m;
    if (m?.origin && m?.limits && m?.size) {
      const [ox, oz] = m.origin;
      const [l, t, r, b] = m.limits;
      bounds = {
        minX: Math.min(-141824, ox + l * m.size),
        maxX: Math.max(55296, ox + r * m.size),
        minZ: Math.min(-73728, oz + t * m.size),
        maxZ: Math.max(54272, oz + b * m.size),
      };
    }
    if (open) draw();
  }

  function openMap() {
    open = true;
    modal.classList.add('show');
    if (coordsEl) {
      const st = document.getElementById('streetName')?.textContent || 'Краснодар';
      const tm = (document.getElementById('timeBtn')?.textContent || '').replace(/^T\s*·\s*/, '');
      const wt = (document.getElementById('weatherBtn')?.textContent || '').replace(/^Y\s*·\s*/, '');
      const mood = tm && wt ? ` · ${tm} / ${wt}` : '';
      coordsEl.textContent = `📍 Вы здесь: ${st}${mood} · Клик – GPS · ПКМ – телепорт`;
    }
    draw();
  }

  function close() {
    open = false;
    modal.classList.remove('show');
  }

  function toggle() {
    if (open) close(); else openMap();
  }

  buildSidebar();

  return { open: openMap, close, toggle, isOpen: () => open, setManifest, redraw: draw };
}
