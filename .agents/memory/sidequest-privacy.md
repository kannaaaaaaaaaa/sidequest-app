---
name: SideQuest privacy rule
description: Hard privacy requirement — no device GPS, no location permissions, ever
---

**Rule:** The SideQuest app must NEVER request or read device GPS location. This is a hard, non-negotiable privacy requirement from the product owner.

**Why:** Stated explicitly in the Phase 1 spec as a hard privacy requirement.

**How to apply:** Location is always captured as free-text city/region entry (stored as `home_location` text on the User record). Never call expo-location APIs, never add location permissions to app.json, never use `navigator.geolocation`. The location screen shows static city suggestions as tappable pills — no autocomplete calling an external geocoding API.
