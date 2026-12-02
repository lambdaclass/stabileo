### Fixed
#### Loading a basic example no longer leaves a timer running outside the app (2026-12-02)

The zoom-to-fit after a basic example loads is now a request in the store that the app
window schedules and cancels itself. The view still frames the example 50 ms after it
loads, on the same tab and load. Code that loads an example without the app on screen,
like the unit tests, no longer leaves a timer that later reaches for a missing window.
