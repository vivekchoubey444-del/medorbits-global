(() => {
  "use strict";

  // ===========================================================================
  // MEDORBITS GLOBAL | LIVE NOTIFICATION TICKER
  // ===========================================================================

  const CONFIG = Object.freeze({
    feedUrl: "/assets/data/live-notifications.json",
    fallbackUrl: "/notifications.html",
    rotationMs: 6500,
    refreshMs: 300000,
    requestTimeoutMs: 15000,
    maxNotifications: 100
  });

  const elements = {
    text: document.getElementById("moNotificationText"),
    link: document.getElementById("moNotificationLink"),
    pause: document.getElementById("moNotificationPause"),
    ticker: document.getElementById("moNotification")
  };

  if (
    !elements.text ||
    !elements.link ||
    !elements.pause ||
    !elements.ticker
  ) {
    return;
  }

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let notifications = [];
  let currentIndex = 0;

  let rotationTimer = null;
  let refreshTimer = null;

  let paused = reducedMotion.matches;
  let pageVisible = document.visibilityState === "visible";
  let loading = false;
  let destroyed = false;
  let requestController = null;

  // ===========================================================================
  // URL VALIDATION
  // ===========================================================================

  function safeUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
      return CONFIG.fallbackUrl;
    }

    try {
      const url = new URL(value.trim(), window.location.origin);

      if (!["http:", "https:"].includes(url.protocol)) {
        return CONFIG.fallbackUrl;
      }

      // External links must use HTTPS.
      if (
        url.origin !== window.location.origin &&
        url.protocol !== "https:"
      ) {
        return CONFIG.fallbackUrl;
      }

      return url.href;
    } catch {
      return CONFIG.fallbackUrl;
    }
  }

  // ===========================================================================
  // DATE VALIDATION
  // ===========================================================================

  function parseDate(value) {
    if (
      typeof value !== "string" &&
      typeof value !== "number"
    ) {
      return null;
    }

    if (value === "") return null;

    const timestamp = new Date(value);

    return Number.isNaN(timestamp.getTime())
      ? null
      : timestamp;
  }

  function isCurrent(item, now) {
    if (!item || item.active === false) {
      return false;
    }

    const publishAt = parseDate(item.publishAt);
    const expiresAt = parseDate(item.expiresAt);

    if (publishAt && publishAt > now) {
      return false;
    }

    if (expiresAt && expiresAt < now) {
      return false;
    }

    return true;
  }

  // ===========================================================================
  // FEED NORMALIZATION
  // ===========================================================================

  function normalizeFeed(data) {
    const source = Array.isArray(data)
      ? data
      : data && Array.isArray(data.notifications)
        ? data.notifications
        : [];

    const now = new Date();

    return source
      .filter((item) => {
        return (
          item &&
          typeof item.title === "string" &&
          item.title.trim().length > 0 &&
          isCurrent(item, now)
        );
      })
      .slice(0, CONFIG.maxNotifications)
      .map((item) => {
        const priority = Number(item.priority);

        return {
          title: item.title.trim(),
          url: safeUrl(item.url || item.link),
          priority: Number.isFinite(priority) ? priority : 0,
          publishAt: parseDate(item.publishAt)?.getTime() || 0
        };
      })
      .sort((a, b) => {
        return (
          b.priority - a.priority ||
          b.publishAt - a.publishAt
        );
      });
  }

  // ===========================================================================
  // NOTIFICATION DISPLAY
  // ===========================================================================

  function showNotification(index) {
    if (!notifications.length) {
      currentIndex = 0;

      elements.text.textContent =
        "View the latest MedOrbits announcements and updates.";

      elements.link.href = CONFIG.fallbackUrl;

      elements.link.setAttribute(
        "aria-label",
        "View all MedOrbits updates"
      );

      return;
    }

    currentIndex =
      ((index % notifications.length) + notifications.length) %
      notifications.length;

    const item = notifications[currentIndex];

    elements.text.textContent = item.title;
    elements.link.href = item.url;

    elements.link.setAttribute(
      "aria-label",
      `${item.title} -- open announcement`
    );
  }

  // ===========================================================================
  // ROTATION MANAGEMENT
  // ===========================================================================

  function stopRotation() {
    if (rotationTimer !== null) {
      window.clearTimeout(rotationTimer);
    }

    rotationTimer = null;
  }

  function scheduleRotation() {
    stopRotation();

    if (
      destroyed ||
      paused ||
      reducedMotion.matches ||
      !pageVisible ||
      notifications.length < 2
    ) {
      return;
    }

    rotationTimer = window.setTimeout(() => {
      rotationTimer = null;

      if (
        destroyed ||
        paused ||
        reducedMotion.matches ||
        !pageVisible
      ) {
        return;
      }

      showNotification(currentIndex + 1);
      scheduleRotation();
    }, CONFIG.rotationMs);
  }

  // ===========================================================================
  // PAUSE BUTTON
  // ===========================================================================

  function updatePauseButton() {
    elements.pause.textContent = paused
      ? "Resume updates"
      : "Pause updates";

    elements.pause.setAttribute(
      "aria-pressed",
      String(paused)
    );

    elements.pause.setAttribute(
      "aria-label",
      paused
        ? "Resume notification updates"
        : "Pause notification updates"
    );
  }

  function togglePause() {
    if (destroyed) return;

    paused = !paused;

    updatePauseButton();

    if (paused) {
      stopRotation();
    } else {
      scheduleRotation();
    }
  }

  // ===========================================================================
  // FEED LOADING
  // ===========================================================================

  async function loadFeed() {
    if (
      destroyed ||
      loading ||
      !pageVisible
    ) {
      return;
    }

    loading = true;

    const previousTitle = notifications[currentIndex]?.title || null;

    requestController = new AbortController();

    const timeout = window.setTimeout(() => {
      requestController?.abort();
    }, CONFIG.requestTimeoutMs);

    try {
      const response = await fetch(CONFIG.feedUrl, {
        method: "GET",
        cache: "no-cache",
        credentials: "same-origin",
        headers: {
          Accept: "application/json"
        },
        signal: requestController.signal
      });

      if (!response.ok) {
        throw new Error(
          `Notification feed returned HTTP ${response.status}`
        );
      }

      const data = await response.json();

      if (destroyed) return;

      const updatedNotifications = normalizeFeed(data);

      // Preserve the displayed notification if it still exists.
      const previousIndex = previousTitle
        ? updatedNotifications.findIndex(
            (item) => item.title === previousTitle
          )
        : -1;

      notifications = updatedNotifications;

      showNotification(
        previousIndex >= 0 ? previousIndex : 0
      );

      scheduleRotation();
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }

      console.warn(
        "[MedOrbits notifications] Feed loading failed.",
        error
      );

      // Keep the last successfully loaded notifications.
      if (!notifications.length) {
        showNotification(0);
      }

      stopRotation();
    } finally {
      window.clearTimeout(timeout);
      requestController = null;
      loading = false;
    }
  }

  // ===========================================================================
  // PAGE VISIBILITY
  // ===========================================================================

  function handleVisibilityChange() {
    pageVisible = document.visibilityState === "visible";

    if (pageVisible) {
      loadFeed();
      scheduleRotation();
    } else {
      stopRotation();

      if (requestController) {
        requestController.abort();
      }
    }
  }

  // ===========================================================================
  // REDUCED MOTION PREFERENCE
  // ===========================================================================

  function handleMotionChange(event) {
    if (event.matches) {
      paused = true;
      stopRotation();
    }

    updatePauseButton();

    if (!event.matches) {
      scheduleRotation();
    }
  }

  // ===========================================================================
  // CLEANUP
  // ===========================================================================

  function cleanup() {
    if (destroyed) return;

    destroyed = true;

    stopRotation();

    if (refreshTimer !== null) {
      window.clearInterval(refreshTimer);
      refreshTimer = null;
    }

    if (requestController) {
      requestController.abort();
      requestController = null;
    }

    document.removeEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    elements.pause.removeEventListener(
      "click",
      togglePause
    );

    if (reducedMotion.removeEventListener) {
      reducedMotion.removeEventListener(
        "change",
        handleMotionChange
      );
    } else if (reducedMotion.removeListener) {
      reducedMotion.removeListener(handleMotionChange);
    }
  }

  // ===========================================================================
  // INITIALIZATION
  // ===========================================================================

  elements.pause.addEventListener(
    "click",
    togglePause
  );

  document.addEventListener(
    "visibilitychange",
    handleVisibilityChange
  );

  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener(
      "change",
      handleMotionChange
    );
  } else if (reducedMotion.addListener) {
    reducedMotion.addListener(handleMotionChange);
  }

  window.addEventListener(
    "pagehide",
    cleanup,
    { once: true }
  );

  updatePauseButton();

  showNotification(0);

  loadFeed();

  refreshTimer = window.setInterval(() => {
    loadFeed();
  }, CONFIG.refreshMs);

})();
