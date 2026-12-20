/* =========================================================
   Skycheck - Live Weather Dashboard - app.js

   How it works:
   1. The user types a city and presses Search.
   2. findCity()   asks the Geocoding API for the city's latitude and longitude.
   3. getWeather() asks the Forecast API for the weather at that place.
   4. render functions build the cards on the page.
   Every step shows a clear state: loading, empty, error or success.
   ========================================================= */

/* ---------- 1. SETTINGS (all API addresses in one place) ---------- */

const API = {
  geocoding: "https://geocoding-api.open-meteo.com/v1/search",
  forecast: "https://api.open-meteo.com/v1/forecast",
};

const STORAGE_KEY = "skycheck.lastCity"; // where the last city is remembered
const DEBOUNCE_MS = 500;                 // wait time after the user stops typing

/* ---------- 2. PAGE ELEMENTS ---------- */

const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const hint = document.getElementById("hint");
const quick = document.getElementById("quick");
const statusBox = document.getElementById("status");
const welcome = document.getElementById("welcome");
const results = document.getElementById("results");
const currentBox = document.getElementById("current");
const forecastBox = document.getElementById("forecast");

let isLoading = false; // true while a search is running

/* ---------- 3. WEATHER CODES AND ICONS ---------- */

// Open-Meteo sends a number (WMO weather code). This table turns it into
// a text label and an icon name. The labels have no emoji.
const WEATHER_CODES = {
  0:  { label: "Clear sky", icon: "sun" },
  1:  { label: "Mostly clear", icon: "sun" },
  2:  { label: "Partly cloudy", icon: "partly" },
  3:  { label: "Overcast", icon: "cloud" },
  45: { label: "Fog", icon: "fog" },
  48: { label: "Freezing fog", icon: "fog" },
  51: { label: "Light drizzle", icon: "rain" },
  53: { label: "Drizzle", icon: "rain" },
  55: { label: "Heavy drizzle", icon: "rain" },
  56: { label: "Freezing drizzle", icon: "rain" },
  57: { label: "Freezing drizzle", icon: "rain" },
  61: { label: "Light rain", icon: "rain" },
  63: { label: "Rain", icon: "rain" },
  65: { label: "Heavy rain", icon: "rain" },
  66: { label: "Freezing rain", icon: "rain" },
  67: { label: "Freezing rain", icon: "rain" },
  71: { label: "Light snow", icon: "snow" },
  73: { label: "Snow", icon: "snow" },
  75: { label: "Heavy snow", icon: "snow" },
  77: { label: "Snow grains", icon: "snow" },
  80: { label: "Light showers", icon: "rain" },
  81: { label: "Showers", icon: "rain" },
  82: { label: "Heavy showers", icon: "rain" },
  85: { label: "Snow showers", icon: "snow" },
  86: { label: "Heavy snow showers", icon: "snow" },
  95: { label: "Thunderstorm", icon: "storm" },
  96: { label: "Thunderstorm with hail", icon: "storm" },
  99: { label: "Thunderstorm with hail", icon: "storm" },
};

function describeWeather(code) {
  return WEATHER_CODES[code] || { label: "Unknown", icon: "cloud" };
}

// Simple SVG pictures, written by us (they contain no user text).
const CLOUD =
  '<g fill="#9fb3d1"><circle cx="24" cy="32" r="9"/><circle cx="36" cy="26" r="12"/>' +
  '<circle cx="46" cy="33" r="8"/><rect x="24" y="32" width="22" height="9"/></g>';

const ICONS = {
  sun:
    '<circle cx="32" cy="32" r="12" fill="#f5b301"/>' +
    '<g stroke="#f5b301" stroke-width="4" stroke-linecap="round">' +
    '<line x1="32" y1="6" x2="32" y2="13"/><line x1="32" y1="51" x2="32" y2="58"/>' +
    '<line x1="6" y1="32" x2="13" y2="32"/><line x1="51" y1="32" x2="58" y2="32"/>' +
    '<line x1="13.6" y1="13.6" x2="18.5" y2="18.5"/><line x1="45.5" y1="45.5" x2="50.4" y2="50.4"/>' +
    '<line x1="13.6" y1="50.4" x2="18.5" y2="45.5"/><line x1="45.5" y1="18.5" x2="50.4" y2="13.6"/></g>',
  partly:
    '<circle cx="24" cy="22" r="10" fill="#f5b301"/>' +
    '<g transform="translate(6 10)">' + CLOUD + "</g>",
  cloud:
    '<g transform="translate(0 6)">' + CLOUD + "</g>",
  rain:
    '<g transform="translate(0 -4)">' + CLOUD + "</g>" +
    '<g stroke="#3b8cff" stroke-width="3.5" stroke-linecap="round">' +
    '<line x1="26" y1="44" x2="23" y2="53"/><line x1="36" y1="44" x2="33" y2="53"/>' +
    '<line x1="46" y1="44" x2="43" y2="53"/></g>',
  snow:
    '<g transform="translate(0 -4)">' + CLOUD + "</g>" +
    '<g fill="#5aa9ff"><circle cx="26" cy="48" r="3"/><circle cx="36" cy="54" r="3"/>' +
    '<circle cx="46" cy="48" r="3"/></g>',
  storm:
    '<g transform="translate(0 -6)">' + CLOUD + "</g>" +
    '<polygon points="35,38 26,52 33,52 30,62 43,46 36,46 39,38" fill="#f5b301"/>',
  fog:
    '<g transform="translate(0 -6)">' + CLOUD + "</g>" +
    '<g stroke="#9fb3d1" stroke-width="3.5" stroke-linecap="round">' +
    '<line x1="14" y1="46" x2="50" y2="46"/><line x1="20" y1="53" x2="56" y2="53"/>' +
    '<line x1="14" y1="60" x2="44" y2="60"/></g>',
};

/* ---------- 4. SMALL HELPERS ---------- */

// Creates an element, adds a class and (optionally) text.
// textContent is used for text, so it can never run HTML or scripts.
function createEl(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

// Creates a weather icon element from the ICONS table above
function createIcon(iconName) {
  const span = createEl("span", "icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = '<svg viewBox="0 0 64 64">' + ICONS[iconName] + "</svg>";
  return span;
}

// Rounds a temperature, e.g. 27.4 -> "27°"
function formatTemp(value) {
  return Math.round(value) + "°";
}

// Debounce: runs the function only after the user has stopped typing
function debounce(callback, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(function () {
      callback(...args);
    }, delay);
  };
}

/* ---------- 5. INPUT VALIDATION ---------- */

// Returns an error message, or "" when the name is fine
function validateCity(name) {
  const text = name.trim();

  if (text === "") {
    return "Type a city name to search.";
  }
  if (text.length < 2) {
    return "Type at least 2 letters.";
  }
  if (text.length > 60) {
    return "That name is too long. Use 60 characters or fewer.";
  }
  // Letters (any language), accents, spaces, dots, apostrophes and hyphens only
  if (!/^[\p{L}\p{M}\s.'-]+$/u.test(text)) {
    return "Use letters only. Numbers and symbols are not allowed.";
  }
  return "";
}

/* ---------- 6. STATE MESSAGES (loading / error) ---------- */

function setStatus(type, message) {
  statusBox.textContent = "";
  statusBox.className = "status status-" + type;

  if (type === "loading") {
    statusBox.appendChild(createEl("span", "spinner"));
  }
  statusBox.appendChild(createEl("span", "", message));
  statusBox.hidden = false;
}

function clearStatus() {
  statusBox.hidden = true;
  statusBox.textContent = "";
}

// Disables the button while a search is running
function setLoading(loading) {
  isLoading = loading;
  searchBtn.disabled = loading;
  searchBtn.textContent = loading ? "Searching..." : "Search";
}

/* ---------- 7. DATA FUNCTIONS (talk to the API) ---------- */

// Downloads JSON. Always checks response.ok before reading the data.
async function fetchJson(url, failMessage) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(failMessage);
  }
  return response.json();
}

// Turns a city name into { name, region, country, lat, lon }
async function findCity(name) {
  // encodeURIComponent makes user text safe to put inside a URL
  const url = API.geocoding + "?count=1&language=en&format=json&name=" + encodeURIComponent(name);
  const data = await fetchJson(url, "The search service is not responding. Please try again.");

  if (!data.results || data.results.length === 0) {
    throw new Error('City not found. Check the spelling of "' + name + '" and try again.');
  }

  const place = data.results[0];
  return {
    name: place.name,
    region: place.admin1,
    country: place.country,
    lat: place.latitude,
    lon: place.longitude,
  };
}

// Gets current weather and a 5-day forecast for a place
async function getWeather(lat, lon) {
  const url =
    API.forecast +
    "?latitude=" + lat +
    "&longitude=" + lon +
    "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
    "&forecast_days=5&timezone=auto";

  const data = await fetchJson(url, "Could not load the forecast. Please try again.");

  if (!data.current || !data.daily) {
    throw new Error("The weather data was incomplete. Please try again.");
  }
  return data;
}

/* ---------- 8. RENDER FUNCTIONS (build the page) ---------- */

// Creates one small box such as "Humidity 62%"
function createStat(label, value) {
  const box = createEl("div", "stat");
  box.appendChild(createEl("dt", "", label));
  box.appendChild(createEl("dd", "", value));
  return box;
}

function renderCurrent(city, weather) {
  const current = weather.current;
  const daily = weather.daily;
  const info = describeWeather(current.weather_code);

  currentBox.textContent = ""; // clear the old content

  // Left side: place, time, temperature, condition
  const main = createEl("div", "current-main");
  main.appendChild(createEl("h2", "place", city.name));
  main.appendChild(createEl("p", "place-sub", [city.region, city.country].filter(Boolean).join(", ")));

  // current.time is written in the city's own time zone, so we show it as it is
  const localTime = new Date(current.time).toLocaleString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  });
  main.appendChild(createEl("p", "local-time", "Local time: " + localTime));

  const tempRow = createEl("div", "temp-row");
  tempRow.appendChild(createIcon(info.icon));
  tempRow.appendChild(createEl("p", "temp", formatTemp(current.temperature_2m) + "C"));
  main.appendChild(tempRow);
  main.appendChild(createEl("p", "condition", info.label));

  // Right side: extra details
  const stats = createEl("dl", "stats");
  stats.appendChild(createStat("Humidity", Math.round(current.relative_humidity_2m) + "%"));
  stats.appendChild(createStat("Wind", Math.round(current.wind_speed_10m) + " km/h"));
  stats.appendChild(createStat("High today", formatTemp(daily.temperature_2m_max[0]) + "C"));
  stats.appendChild(createStat("Low today", formatTemp(daily.temperature_2m_min[0]) + "C"));

  currentBox.appendChild(main);
  currentBox.appendChild(stats);
}

function renderForecast(weather) {
  const daily = weather.daily;
  forecastBox.textContent = "";

  daily.time.forEach(function (dateText, index) {
    const info = describeWeather(daily.weather_code[index]);

    // "T00:00:00" makes the browser read the date as local time,
    // so the day name never shifts because of time zones.
    const date = new Date(dateText + "T00:00:00");
    const dayName = index === 0 ? "Today" : date.toLocaleDateString(undefined, { weekday: "short" });
    const dayDate = date.toLocaleDateString(undefined, { day: "numeric", month: "short" });

    const card = createEl("article", "day-card");
    card.appendChild(createEl("p", "day-name", dayName));
    card.appendChild(createEl("p", "day-date", dayDate));
    card.appendChild(createIcon(info.icon));
    card.appendChild(createEl("p", "day-condition", info.label));
    card.appendChild(createEl("p", "day-hi", "High " + formatTemp(daily.temperature_2m_max[index])));
    card.appendChild(createEl("p", "day-lo", "Low " + formatTemp(daily.temperature_2m_min[index])));
    forecastBox.appendChild(card);
  });
}

/* ---------- 9. REMEMBER THE LAST CITY ---------- */

function saveLastCity(name) {
  try {
    localStorage.setItem(STORAGE_KEY, name);
  } catch (error) {
    console.warn("Could not save the last city:", error);
  }
}

function loadLastCity() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch (error) {
    return "";
  }
}

/* ---------- 10. THE MAIN SEARCH ---------- */

async function searchCity(rawName) {
  if (isLoading) {
    return; // ignore clicks while a search is already running
  }

  // 1) Validate the input
  const problem = validateCity(rawName);
  hint.textContent = "";
  cityInput.removeAttribute("aria-invalid");

  if (problem) {
    setStatus("error", problem);
    cityInput.setAttribute("aria-invalid", "true");
    cityInput.focus();
    return;
  }

  // 2) Show the loading state
  welcome.hidden = true;
  results.hidden = true;
  setStatus("loading", "Loading the weather...");
  setLoading(true);

  // 3) Fetch the data and show it
  try {
    const city = await findCity(rawName.trim());
    const weather = await getWeather(city.lat, city.lon);

    renderCurrent(city, weather);
    renderForecast(weather);

    clearStatus();
    results.hidden = false;
    saveLastCity(city.name);
  } catch (error) {
    // A TypeError from fetch() means the request never reached the server
    if (error instanceof TypeError) {
      setStatus("error", "Network problem. Check your internet connection and try again.");
    } else {
      setStatus("error", error.message);
    }
  } finally {
    setLoading(false); // runs after success AND after errors
  }
}

/* ---------- 11. EVENT LISTENERS ---------- */

// Submit the form (Search button or Enter key)
searchForm.addEventListener("submit", function (event) {
  event.preventDefault();
  searchCity(cityInput.value);
});

// Quick-pick buttons (event delegation: one listener for all buttons)
quick.addEventListener("click", function (event) {
  const chip = event.target.closest(".chip");
  if (chip) {
    cityInput.value = chip.dataset.city;
    searchCity(chip.dataset.city);
  }
});

// Debounced hint: checks the text only after the user stops typing.
// It does NOT call the API, so we never send a request on every key press.
const showTypingHint = debounce(function () {
  const text = cityInput.value;
  const problem = text.trim() === "" ? "" : validateCity(text);
  hint.textContent = problem;

  if (problem) {
    cityInput.setAttribute("aria-invalid", "true");
  } else {
    cityInput.removeAttribute("aria-invalid");
  }
}, DEBOUNCE_MS);

cityInput.addEventListener("input", showTypingHint);

/* ---------- 12. START THE APP ---------- */

function init() {
  const lastCity = loadLastCity();
  if (lastCity) {
    cityInput.value = lastCity;
    searchCity(lastCity); // show the last city straight away
  }
  // Otherwise the friendly empty state (welcome) stays visible
}

init();
