# Open-Meteo: confirm non-commercial use

**To:** info@open-meteo.com
**Subject:** Free API use by xcwax, an open-source ski wax app: is this non-commercial?

---

Hello Open-Meteo team,

I've built xcwax, a free, open-source web app that recommends cross-country ski wax from the local weather: [deployed URL], code at https://github.com/Hengsthuaba/xcwax (MIT).

Before announcing it, I'd like to confirm that it fits the free API's non-commercial terms:

- **No income at all:** no ads, no subscriptions, no paid features, no tip jar. It's a hobby project.
- **No server of ours:** the app is a static site on GitHub Pages. Each skier's browser calls your forecast, geocoding and elevation APIs directly, so requests come from many different IP addresses, not one.
- **Light use:** forecasts are cached on the device for 60 minutes and only refetched on opening a place or on manual refresh, so a skier makes a handful of calls a day. Each forecast call asks for 21 past days and 3 forecast days of hourly data at the trail elevation.
- **Attribution:** "Weather data by Open-Meteo.com (CC BY 4.0), adjusted to trail elevation" with links is shown next to every weather display, and on the About page.
- **Privacy:** coordinates are rounded to 4 decimals, and the privacy page names Open-Meteo as a recipient, with a link to your terms.

Could you confirm that this counts as non-commercial use? If you'd rather we did something differently (for example a different attribution wording, or an identifying parameter on requests), I'm happy to change it.

Thank you for Open-Meteo. It made this project possible.

Best regards,
[Your name]
[Contact email]

---

**Answer:** _(date, summary)_
