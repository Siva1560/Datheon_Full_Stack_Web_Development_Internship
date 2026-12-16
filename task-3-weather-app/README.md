# Task 3: SkyPulse, Real-Time Weather App

A live weather dashboard. Search any city to see current conditions, a 24-hour forecast and a 7-day forecast. The background and icons change with the weather and with day or night.

**Live demo:** https://siva1560.github.io/Datheon_Full_Stack_Web_Development_Internship/task-3-weather-app/

## Features
- City search with autocomplete, plus a "My location" button
- Current temperature, feels-like, humidity, wind, pressure, UV index, air quality, sunrise and sunset
- Next-24-hours strip and a 7-day forecast with a high/low trend chart
- Animated SVG weather icons and a background that follows the conditions
- °C/°F toggle, favorites and recent searches (saved in `localStorage`)
- Loading spinner and friendly errors for unknown cities, network failures and rate limits

## API
**Open-Meteo** (no key needed) by default. To use **OpenWeatherMap** instead, paste a free key into `config.js`.

## Tech used
HTML5, CSS3 (Flexbox, Grid, animations), JavaScript ES6+, Fetch API, async/await, Geolocation API.

## Run it
Open `index.html` in a browser (internet connection required).

## Files
```
index.html   layout, header and footer
style.css    gradients, layout, animations
app.js       API calls, autocomplete, rendering, errors
config.js    optional OpenWeatherMap key
```
