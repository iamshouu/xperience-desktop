# Xperience Desktop

Xperience is a Windows trading journal that works offline. It includes accounts, trades, screenshots, trading plans, notes, calendar, backtests, analytics and a calculator.

## Install on Windows

Get the x64 installer from [GitHub Releases](https://github.com/iamshouu/xperience-desktop/releases). The current installer is unsigned.

Xperience stores the journal and attachments in `%APPDATA%\Xperience\workspace.sqlite`. Use **Import** to load a `.xperience` archive or **Backup** to save a copy. Imports preserve document IDs and leave existing records in place. The archive limit is 256 MB. Archives contain your trading data, so keep them in storage you control.

Trade charts use recorded entry and exit prices. For cross-currency calculations, enter the exchange rate in the contract settings.

## Build from source

Use Node.js 24 and pnpm 11.25.0 on Windows x64.

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm package:windows
```

The installer is written to `release-desktop`. To run the application directly while developing, use `pnpm build:desktop` followed by `pnpm desktop`.

The source is licensed under Apache‑2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
