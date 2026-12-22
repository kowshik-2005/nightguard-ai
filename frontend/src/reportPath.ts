// The browser and loopback bridge must accept only the backend's sealed GET cursors.
export const reportPage = /^\/v1\/(?:reports\/\d{4}-\d{2}-\d{2}|schedules\/[a-f0-9-]{36}\/briefing)\?after=(?:0|[1-9]\d{0,3})&digest=[a-f0-9]{64}$/;
