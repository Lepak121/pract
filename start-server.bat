@echo off
chcp 65001 >nul
title IT Сервіс Борислав - Сервер & База даних
echo =======================================================
echo    IT СЕРВІС БОРИСЛАВ (вул. Д. Галицького, 34)
echo    Запуск локального сервера та бази даних...
echo =======================================================
echo.
echo [1] Перевірка Node.js...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ПОМИЛКА] Node.js не знайдено на комп'ютері!
    echo Будь ласка, встановіть Node.js з сайту https://nodejs.org/
    pause
    exit /b
)

echo [2] Запуск сервера на http://localhost:3000 ...
echo [3] База даних: data\tickets.json
echo [4] Фотографії зберігаються в: uploads\
echo.
echo Відкриття сайту у браузері...
start http://localhost:3000

node server.js
pause

