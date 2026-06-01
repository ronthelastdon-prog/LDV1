/**
 * Time utility anchored strictly to Eastern Standard Time (EST / EDT)
 * "No local browser time. No UTC display. All logic must use EST."
 */

export function getCurrentESTDate(): Date {
  // Translate current system time to New York/EST timezone Date object
  const nyString = new Date().toLocaleString("en-US", { timeZone: "America/New_York" });
  return new Date(nyString);
}

export function formatESTTime(dateInput: Date | number): string {
  const date = typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  return date.toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }) + " EST";
}

export function formatESTDate(dateInput: Date | number): string {
  const date = typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  return date.toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function formatESTDateTime(dateInput: Date | number): string {
  const date = typeof dateInput === "number" ? new Date(dateInput) : dateInput;
  return date.toLocaleString("en-US", {
    timeZone: "America/New_York",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }) + " EST";
}

/**
 * Returns the current trading day key.
 * Trading Day runs 20:00 EST through 19:59 EST.
 * If current time is >= 20:00 EST, it belongs to the *next* trading day.
 */
export function getESTTradingDay(date: Date): string {
  const estHours = date.getHours();
  const temp = new Date(date.getTime());
  
  if (estHours >= 20) {
    // Current date's 20:00 belongs to tomorrow's trading day session
    temp.setDate(temp.getDate() + 1);
  }
  return formatESTDate(temp);
}

/**
 * Check if an hourly candle has rolled over in EST.
 */
export function getESTCurrentH1Start(date: Date): Date {
  const h1 = new Date(date.getTime());
  h1.setMinutes(0, 0, 0);
  return h1;
}

/**
 * Check if H4 candle has rolled over in EST.
 * H4 boundaries: 00:00, 04:00, 08:00, 12:00, 16:00, 20:00
 */
export function getESTCurrentH4Start(date: Date): Date {
  const h4 = new Date(date.getTime());
  const hours = h4.getHours();
  const h4StartHour = Math.floor(hours / 4) * 4;
  h4.setHours(h4StartHour, 0, 0, 0);
  return h4;
}
