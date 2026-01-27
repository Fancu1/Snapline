(() => {
  let activeJobId = null;
  let initialScrollY = 0;
  let hiddenElements = [];

  function measurePageHeight() {
    const doc = document.documentElement;
    const body = document.body;
    if (!doc && !body) {
      return 0;
    }
    const heights = [
      doc ? doc.scrollHeight : 0,
      doc ? doc.offsetHeight : 0,
      doc ? doc.clientHeight : 0,
      body ? body.scrollHeight : 0,
      body ? body.offsetHeight : 0,
      body ? body.clientHeight : 0
    ];
    return Math.max(...heights);
  }

  function getMetrics() {
    return {
      totalHeight: measurePageHeight(),
      viewportWidth: window.innerWidth || document.documentElement.clientWidth || 0,
      viewportHeight: window.innerHeight || document.documentElement.clientHeight || 0,
      devicePixelRatio: window.devicePixelRatio || 1,
      scrollY: window.scrollY || window.pageYOffset || 0
    };
  }

  function hideFixedElements() {
    const elements = Array.from(document.querySelectorAll("*"));
    const hidden = [];
    for (const el of elements) {
      if (el.tagName === "HTML" || el.tagName === "BODY") {
        continue;
      }
      const style = window.getComputedStyle(el);
      if (style.position !== "fixed" && style.position !== "sticky") {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      hidden.push({
        element: el,
        visibility: el.style.visibility,
        pointerEvents: el.style.pointerEvents
      });
      el.style.visibility = "hidden";
      el.style.pointerEvents = "none";
    }
    return hidden;
  }

  function restoreHiddenElements() {
    for (const item of hiddenElements) {
      if (!item.element || !item.element.isConnected) {
        continue;
      }
      item.element.style.visibility = item.visibility;
      item.element.style.pointerEvents = item.pointerEvents;
    }
    hiddenElements = [];
  }

  function ensureActiveJob(jobId) {
    if (activeJobId && activeJobId !== jobId) {
      return false;
    }
    if (!activeJobId) {
      activeJobId = jobId;
    }
    return true;
  }

  function waitForScroll(position, delayMs) {
    return new Promise((resolve) => {
      let attempts = 0;
      const attemptScroll = () => {
        window.scrollTo(0, position);
        requestAnimationFrame(() => {
          const current = window.scrollY || window.pageYOffset || 0;
          const diff = Math.abs(current - position);
          if (diff <= 2) {
            window.setTimeout(() => {
              resolve({ ok: true, scrollY: current, totalHeight: measurePageHeight() });
            }, delayMs);
            return;
          }
          attempts += 1;
          if (attempts >= 5) {
            resolve({ ok: false, error: "USER_SCROLLED", scrollY: current });
            return;
          }
          attemptScroll();
        });
      };
      attemptScroll();
    });
  }

  async function handleInit(message, sendResponse) {
    if (!ensureActiveJob(message.jobId)) {
      sendResponse({ ok: false, error: "CAPTURE_IN_PROGRESS" });
      return;
    }
    initialScrollY = window.scrollY || window.pageYOffset || 0;
    if (message.hideFixedElements) {
      hiddenElements = hideFixedElements();
    }
    const metrics = getMetrics();
    if (!Number.isFinite(metrics.totalHeight) || metrics.totalHeight <= 0) {
      sendResponse({ ok: false, error: "MEASURE_FAILED" });
      return;
    }
    sendResponse({ ok: true, metrics });
  }

  async function handleScroll(message, sendResponse) {
    if (!ensureActiveJob(message.jobId)) {
      sendResponse({ ok: false, error: "CAPTURE_IN_PROGRESS" });
      return;
    }
    const result = await waitForScroll(message.position, message.delayMs);
    if (!result.ok) {
      sendResponse({ ok: false, error: result.error });
      return;
    }
    sendResponse({ ok: true, metrics: { totalHeight: result.totalHeight, scrollY: result.scrollY } });
  }

  function handleRestore(message, sendResponse) {
    if (activeJobId && message.jobId && activeJobId !== message.jobId) {
      sendResponse({ ok: false, error: "CAPTURE_IN_PROGRESS" });
      return;
    }
    window.scrollTo(0, initialScrollY);
    restoreHiddenElements();
    activeJobId = null;
    sendResponse({ ok: true });
  }

  function handleMetrics(message, sendResponse) {
    if (!ensureActiveJob(message.jobId)) {
      sendResponse({ ok: false, error: "CAPTURE_IN_PROGRESS" });
      return;
    }
    sendResponse({ ok: true, metrics: getMetrics() });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) {
      sendResponse({ ok: false, error: "UNKNOWN_MESSAGE" });
      return false;
    }
    if (message.type === "CAPTURE_PING") {
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "CAPTURE_INIT") {
      handleInit(message, sendResponse);
      return true;
    }
    if (message.type === "CAPTURE_SCROLL") {
      handleScroll(message, sendResponse);
      return true;
    }
    if (message.type === "CAPTURE_RESTORE") {
      handleRestore(message, sendResponse);
      return false;
    }
    if (message.type === "CAPTURE_METRICS") {
      handleMetrics(message, sendResponse);
      return false;
    }
    sendResponse({ ok: false, error: "UNKNOWN_MESSAGE" });
    return false;
  });
})();
