<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../public/brand/xperience-wordmark-white.png">
    <img src="../public/brand/xperience-wordmark-black.png" alt="Xperience" width="270">
  </picture>

  <h1>Xperience Desktop</h1>
  <p><strong>Офлайн-журнал сделок для Windows.</strong></p>
  <p>Записывай сделки, анализируй результаты и храни журнал на своём компьютере.</p>

  <a href="https://github.com/iamshouu/xperience-desktop/releases/download/v0.1.0/Xperience-Setup-0.1.0-x64.exe"><img src="https://img.shields.io/badge/%D0%A1%D0%BA%D0%B0%D1%87%D0%B0%D1%82%D1%8C-Windows%20x64-2454EE?style=for-the-badge" alt="Скачать для Windows x64"></a>

  <p>
    <a href="https://github.com/iamshouu/xperience-desktop/releases">Релизы</a> ·
    <a href="../README.md#build-from-source">Сборка из исходников</a> ·
    <a href="../LICENSE">Apache 2.0</a> ·
    <a href="../README.md">English</a>
  </p>
</div>

![Дашборд Xperience с графиком P&L и результатами по торговым сессиям](screenshots/dashboard.png)

<sub>На скриншотах показаны вымышленные сделки и балансы.</sub>

## Возможности

| Раздел | Что в нём можно делать |
| --- | --- |
| **Журнал сделок** | Записывай входы, выходы, риск и сетапы, прикрепляй скриншоты. Фильтруй сделки по торговым счетам. |
| **Аналитика** | Следи за прибылью, просадкой, долей прибыльных сделок и результатами по сетапам и сессиям. |
| **Подготовка и разбор** | Веди торговые планы, заметки, календарь и бэктесты рядом с журналом. |
| **Локальное хранение** | Запускай приложение офлайн без регистрации. Журнал и вложения можно выгрузить в один файл `.xperience`. |

<details>
<summary>Посмотреть журнал сделок</summary>

![Журнал Xperience со сделками, риском и результатом](screenshots/journal.png)

</details>

## Как начать

1. Скачай установщик для **Windows x64** из [последнего релиза](https://github.com/iamshouu/xperience-desktop/releases/latest). Установщик без цифровой подписи, поэтому Windows может показать предупреждение SmartScreen.
2. Открой Xperience, создай торговый счёт в разделе **«Счета»** и добавь сделку в **«Журнале»**. Если у тебя уже есть архив `.xperience`, нажми **«Импорт»** в нижней панели.
3. Кнопка **«Резервная копия»** сохраняет журнал и вложения в файл `.xperience`.

База хранится в `%APPDATA%Xperienceworkspace.sqlite`. Импорт сохраняет существующие записи и принимает архивы до 256 МБ. Графики сделок строятся по ценам из журнала. Для расчёта в другой валюте укажи курс в параметрах контракта.

## Участие в проекте

О проблемах и предложениях можно написать в [Issues на GitHub](https://github.com/iamshouu/xperience-desktop/issues). Если сообщаешь об ошибке, укажи версию Xperience и Windows, а также шаги, на которых она возникает. Для скриншотов и архивов используй демонстрационные данные.

Исходники доступны по [лицензии Apache 2.0](../LICENSE). [Уведомления о сторонних компонентах](../THIRD-PARTY-NOTICES.txt).
