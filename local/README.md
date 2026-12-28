# Shelf: inventory and returns (local)

Runs fully on your own computer. No login, no cloud. Data is stored in your local PostgreSQL.

## First time
1. Install Node.js 22 and PostgreSQL. Remember the password you set for the `postgres` user.
2. Copy `.env.example` to `.env.local` and put that password in it. Write special characters in URL form (`@` becomes `%40`, `#` becomes `%23`).
3. Windows: double-click `start.bat`. Other systems: `npm ci`, then `npm run local`.
4. Open http://localhost:3000

The first run needs internet to download packages. After that it works offline.

## Every day
Double-click `start.bat` (or `npm run local`). Keep the window open while using the app.

## Phones and other PCs on the same WiFi
1. On the main PC run `ipconfig` and note the IPv4 address, for example 192.168.1.20.
2. On the other device open http://192.168.1.20:3000
3. If Windows Firewall asks, allow Node.js on **Private** networks only.

**There is no login: anyone on that WiFi can view, change and delete data.** Do not use it on public or shared WiFi, and do not put it on the internet.

## Backup
    pg_dump -U postgres -d shelf -f backup.sql

On Windows, `pg_dump` is in `C:\Program Files\PostgreSQL\<version>\bin`.
