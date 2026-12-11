<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/xperience-wordmark-white.png">
    <img src="public/brand/xperience-wordmark-black.png" alt="Xperience" width="270">
  </picture>

  <h1>Xperience Desktop</h1>
  <p><strong>An offline trading journal for Windows.</strong></p>
  <p>Log trades, review your performance, and keep your journal on your own computer.</p>

  <a href="https://github.com/iamshouu/xperience-desktop/releases/download/v0.1.0/Xperience-Setup-0.1.0-x64.exe"><img src="https://img.shields.io/badge/Download-Windows%20x64-2454EE?style=for-the-badge" alt="Download for Windows x64"></a>

  <p>
    <a href="https://github.com/iamshouu/xperience-desktop/releases">Releases</a> ·
    <a href="#build-from-source">Build from source</a> ·
    <a href="LICENSE">Apache 2.0</a> ·
    <a href="docs/README.ru.md">Русский</a>
  </p>
</div>

![Xperience Dashboard showing P&L, win rate, and session breakdown](docs/screenshots/dashboard.png)

<sub>Dashboard with fictional trades and account balances.</sub>

## Your trading workflow

| Feature | What you can do |
| --- | --- |
| **Journal** | Record entries, exits, risk, setups, and screenshots. Filter trades across accounts. |
| **Performance** | Review P&L, drawdown, win rate, and results by setup or trading session. |
| **Planning & review** | Keep trading plans, notes, a trade calendar, and backtests alongside your journal. |
| **Local storage** | Start offline without signing in. Export trades and attachments in a single `.xperience` archive. |

<details>
<summary>See the trade journal</summary>

![Trade journal with demo trades, positions, risk, and P&L](docs/screenshots/journal.png)

</details>

## Get started

1. Download the **Windows x64** installer from the [latest release](https://github.com/iamshouu/xperience-desktop/releases/latest). The installer is unsigned, so Windows may show a SmartScreen prompt.
2. Open Xperience, create a trading account in **Accounts**, then select **New trade** in **Journal**. If you already have a `.xperience` archive, use **Import** in the bottom bar.
3. Use **Backup** in the bottom bar to save your journal and attachments as a `.xperience` file.

Xperience stores the database at `%APPDATA%Xperienceworkspace.sqlite`. Import keeps existing records and accepts archives up to 256 MB. Trade charts use the prices recorded in your journal. For currency conversion in the calculator, enter the exchange rate in the contract settings.

## Build from source

Use Node.js 24 and pnpm 11.25.0 on Windows x64.

```powershell
git clone https://github.com/iamshouu/xperience-desktop.git
cd xperience-desktop
pnpm install --frozen-lockfile
pnpm typecheck
pnpm package:windows
```

Find the installer in `release-desktop/`. For a local development run, use `pnpm build:desktop` followed by `pnpm desktop`.

## Contribute

Report bugs and propose improvements in [Issues](https://github.com/iamshouu/xperience-desktop/issues). For bug reports, include your Xperience version, Windows version, and steps to reproduce the issue. Use sample data when sharing screenshots or archives.

## License

Xperience Desktop is available under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) and [third-party notices](THIRD-PARTY-NOTICES.txt) for bundled components.
