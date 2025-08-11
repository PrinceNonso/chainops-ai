// background.js
// Minimal service worker placeholder for MV3.
// We can extend this later for notifications, alarms, or long-running background tasks.
self.addEventListener('install', () => {
  self.skipWaiting();

});

chrome.runtime.onInstalled.addListener(() => {
  console.log('Crestal Network Demo extension installed.');
});
