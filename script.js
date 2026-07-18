(function () {
  'use strict';

  var root = document.documentElement;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var darkPreference = window.matchMedia('(prefers-color-scheme: dark)');
  var themeStorageKey = 'trajectory-site-theme';
  var themeMode = readTheme();
  var resolvedTheme = resolveTheme(themeMode);

  function all(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function readTheme() {
    try {
      var value = localStorage.getItem(themeStorageKey);
      return value === 'light' || value === 'dark' || value === 'auto' ? value : 'auto';
    } catch (_) {
      return 'auto';
    }
  }

  function resolveTheme(mode) {
    return mode === 'auto' ? (darkPreference.matches ? 'dark' : 'light') : mode;
  }

  function callDemo(frame, method, argument) {
    if (!frame || !frame.contentWindow) return;
    try {
      var controller = frame.contentWindow.__trajectoryDemoControl;
      if (controller && typeof controller[method] === 'function') {
        controller[method](argument);
        return;
      }
    } catch (_) {
      /* The postMessage fallback also works if a host changes the origin. */
    }
    var type = method === 'setTheme' ? 'trajectory-demo-theme' :
      method === 'stop' ? 'trajectory-demo-pause' : 'trajectory-demo-replay';
    frame.contentWindow.postMessage({ type: type, theme: argument, scene: argument }, '*');
  }

  function swapThemeImages(theme) {
    all('img[data-theme-src-light][data-theme-src-dark]').forEach(function (image) {
      var next = image.getAttribute('data-theme-src-' + theme);
      if (next && image.getAttribute('src') !== next) image.setAttribute('src', next);
    });
  }

  function updateTourTheme(theme) {
    var video = document.querySelector('[data-tour-video]');
    if (!video || video.getAttribute('data-loaded-theme') === theme) return;
    var wasPaused = video.paused;
    var previousTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    all('[data-tour-source]', video).forEach(function (source) {
      var extension = source.getAttribute('data-tour-source');
      source.setAttribute('src', './assets/demo/trajectory-visualizer-tour-' + theme + '.' + extension);
    });
    video.setAttribute('poster', './assets/shots/views-overview-' + theme + '.png');
    video.setAttribute('data-loaded-theme', theme);
    video.load();
    video.addEventListener('loadedmetadata', function restoreTour() {
      video.removeEventListener('loadedmetadata', restoreTour);
      if (previousTime > 0 && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(previousTime, Math.max(0, video.duration - 0.1));
      }
      if (!wasPaused) video.play().catch(function () {});
    });
  }

  function applyTheme(mode, save) {
    themeMode = mode === 'light' || mode === 'dark' ? mode : 'auto';
    resolvedTheme = resolveTheme(themeMode);
    root.setAttribute('data-theme', themeMode);
    root.setAttribute('data-resolved-theme', resolvedTheme);
    all('[data-theme-choice]').forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-theme-choice') === themeMode ? 'true' : 'false');
    });
    if (save) {
      try { localStorage.setItem(themeStorageKey, themeMode); } catch (_) {}
    }
    swapThemeImages(resolvedTheme);
    updateTourTheme(resolvedTheme);
    all('[data-demo-theme-frame]').forEach(function (frame) {
      if (frame.getAttribute('src')) callDemo(frame, 'setTheme', resolvedTheme);
    });
  }

  all('[data-theme-choice]').forEach(function (button) {
    button.addEventListener('click', function () {
      applyTheme(button.getAttribute('data-theme-choice'), true);
    });
  });

  function handleSystemThemeChange() {
    if (themeMode === 'auto') applyTheme('auto', false);
  }
  if (darkPreference.addEventListener) darkPreference.addEventListener('change', handleSystemThemeChange);
  else if (darkPreference.addListener) darkPreference.addListener(handleSystemThemeChange);

  var siteNav = document.querySelector('[data-site-nav]');
  function updateNav() {
    if (siteNav) siteNav.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  updateNav();
  window.addEventListener('scroll', updateNav, { passive: true });

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  var finder = document.querySelector('[data-finder-demo]');
  var finderMode = 'time';
  var finderTimer = 0;
  var finderVisible = true;
  var finderCaptions = {
    time: 'Find the exact session by date, time, title, or path.',
    path: 'Switch to project path when the folder is the cue you remember.'
  };

  function setFinderMode(mode) {
    finderMode = mode === 'path' ? 'path' : 'time';
    all('[data-finder-mode]', finder).forEach(function (button) {
      button.classList.toggle('is-active', button.getAttribute('data-finder-mode') === finderMode);
    });
    all('[data-finder-tree]', finder).forEach(function (tree) {
      tree.classList.toggle('is-active', tree.getAttribute('data-finder-tree') === finderMode);
    });
    var caption = finder && finder.querySelector('[data-finder-caption]');
    if (caption) caption.textContent = finderCaptions[finderMode];
  }

  function scheduleFinder() {
    window.clearTimeout(finderTimer);
    if (!finder || reducedMotion.matches || !finderVisible) return;
    finderTimer = window.setTimeout(function () {
      setFinderMode(finderMode === 'time' ? 'path' : 'time');
      scheduleFinder();
    }, 3400);
  }

  if (finder) {
    all('[data-finder-mode]', finder).forEach(function (button) {
      button.addEventListener('click', function () {
        setFinderMode(button.getAttribute('data-finder-mode'));
        scheduleFinder();
      });
    });
    finder.addEventListener('mouseenter', function () { window.clearTimeout(finderTimer); });
    finder.addEventListener('mouseleave', scheduleFinder);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        finderVisible = entries[0] && entries[0].isIntersecting;
        scheduleFinder();
      }, { threshold: 0.12 }).observe(finder);
    }
    setFinderMode('time');
    scheduleFinder();
  }

  all('.recover-mode').forEach(function (switcher) {
    var buttons = all('button', switcher);
    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        buttons.forEach(function (candidate) { candidate.classList.toggle('is-active', candidate === button); });
        var demo = switcher.closest('[data-live-demo]');
        var caption = demo && demo.querySelector('[data-demo-caption]');
        if (caption) caption.textContent = button.textContent.trim() === 'Path'
          ? 'Browse by project path when you remember the repository first.'
          : 'Browse by date and time when you remember when the work happened.';
      });
    });
  });

  var liveDemos = all('[data-live-demo]');

  function loadDemo(demo, autoplay) {
    var frame = demo.querySelector('iframe[data-demo-src]');
    if (!frame) return;
    var source = frame.getAttribute('data-demo-src');
    if (!source) return;
    if (!frame.getAttribute('src')) {
      var url = new URL(source, window.location.href);
      url.searchParams.set('theme', resolvedTheme);
      url.searchParams.set('autoplay', autoplay && !reducedMotion.matches ? '1' : '0');
      frame.setAttribute('src', url.href);
      frame.addEventListener('load', function () {
        callDemo(frame, 'setTheme', resolvedTheme);
        if (demo.classList.contains('is-visible') && !reducedMotion.matches) {
          callDemo(frame, 'start', demo.getAttribute('data-scene'));
        }
      });
    } else if (autoplay && !reducedMotion.matches) {
      callDemo(frame, 'start', demo.getAttribute('data-scene'));
    }
  }

  liveDemos.forEach(function (demo) {
    var replay = demo.querySelector('[data-demo-replay]');
    if (replay) replay.addEventListener('click', function () {
      var frame = demo.querySelector('iframe[data-demo-src]');
      loadDemo(demo, false);
      callDemo(frame, 'start', demo.getAttribute('data-scene'));
    });
  });

  if ('IntersectionObserver' in window) {
    var demoObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var demo = entry.target;
        var frame = demo.querySelector('iframe[data-demo-src]');
        demo.classList.toggle('is-visible', entry.isIntersecting);
        if (entry.isIntersecting) loadDemo(demo, true);
        else if (frame && frame.getAttribute('src')) callDemo(frame, 'stop');
      });
    }, { rootMargin: '220px 0px 220px', threshold: 0.08 });
    liveDemos.forEach(function (demo) { demoObserver.observe(demo); });
  } else {
    liveDemos.forEach(function (demo) { loadDemo(demo, true); });
  }

  window.addEventListener('message', function (event) {
    var data = event.data || {};
    if (data.type !== 'trajectory-demo-caption') return;
    liveDemos.forEach(function (demo) {
      var frame = demo.querySelector('iframe');
      if (!frame || frame.contentWindow !== event.source) return;
      var caption = demo.querySelector('[data-demo-caption]');
      if (caption && data.caption) caption.textContent = data.caption;
      demo.setAttribute('data-demo-step', data.step || '');
    });
  });

  var tourPlayer = document.querySelector('[data-tour-player]');
  var tourVideo = document.querySelector('[data-tour-video]');
  var tourToggle = document.querySelector('[data-tour-toggle]');
  var tourReplay = document.querySelector('[data-tour-replay]');
  var tourProgress = document.querySelector('[data-tour-progress]');
  var tourTime = document.querySelector('[data-tour-time]');
  var tourCaption = document.querySelector('[data-tour-caption]');
  var tourPoster = document.querySelector('[data-tour-poster]');
  var tourChapters = [
    { start: 0, caption: 'Find sessions by exact time, title, or project path.' },
    { start: 7, caption: 'Open one Turn: prompt and Final Response appear first.' },
    { start: 20, caption: 'Reveal Agent process, tool input, raw JSON, and tool result.' },
    { start: 31, caption: 'Jump from the Timeline call to complete, paged API evidence.' },
    { start: 40, caption: 'Move one window through context, compaction, tools, and phases.' },
    { start: 50, caption: 'Finish with your local Runtime Rank, Calendar, and habits.' }
  ];

  function formatTime(seconds) {
    var value = Math.max(0, Math.floor(seconds || 0));
    return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  }

  function currentChapter(time) {
    var index = 0;
    tourChapters.forEach(function (chapter, candidate) {
      if (time >= chapter.start) index = candidate;
    });
    return index;
  }

  function updateTour() {
    if (!tourVideo) return;
    var time = Number.isFinite(tourVideo.currentTime) ? tourVideo.currentTime : 0;
    var duration = Number.isFinite(tourVideo.duration) && tourVideo.duration > 0 ? tourVideo.duration : 55;
    var chapter = currentChapter(time);
    if (tourProgress) tourProgress.style.width = Math.min(100, (time / duration) * 100) + '%';
    if (tourTime) tourTime.textContent = formatTime(time);
    if (tourCaption) tourCaption.textContent = tourChapters[chapter].caption;
    all('[data-tour-seek]').forEach(function (button, index) {
      var item = button.closest('li');
      if (item) item.classList.toggle('is-active', index === chapter);
    });
  }

  function setTourPlaying(playing) {
    if (tourPlayer) tourPlayer.classList.toggle('is-playing', playing);
    if (tourToggle) {
      tourToggle.setAttribute('aria-label', playing ? 'Pause full product tour' : 'Play full product tour');
      var icon = tourToggle.querySelector('span');
      if (icon) icon.textContent = playing ? 'Ⅱ' : '▶';
    }
  }

  function playTour() {
    if (!tourVideo) return;
    if (tourVideo.ended) tourVideo.currentTime = 0;
    tourVideo.play().then(function () { setTourPlaying(true); }).catch(function () { setTourPlaying(false); });
  }

  if (tourVideo) {
    tourVideo.addEventListener('timeupdate', updateTour);
    tourVideo.addEventListener('play', function () { setTourPlaying(true); });
    tourVideo.addEventListener('pause', function () { setTourPlaying(false); });
    tourVideo.addEventListener('ended', function () { setTourPlaying(false); updateTour(); });
    tourVideo.addEventListener('canplay', function () {
      tourVideo.hidden = false;
      if (tourPoster) tourPoster.hidden = true;
    });
    tourVideo.addEventListener('error', function () {
      tourVideo.hidden = true;
      if (tourPoster) tourPoster.hidden = false;
    }, true);
    tourVideo.addEventListener('click', function () {
      if (tourVideo.paused) playTour(); else tourVideo.pause();
    });
  }
  if (tourToggle) tourToggle.addEventListener('click', function () {
    if (!tourVideo) return;
    if (tourVideo.paused) playTour(); else tourVideo.pause();
  });
  if (tourReplay) tourReplay.addEventListener('click', function () {
    if (!tourVideo) return;
    tourVideo.currentTime = 0;
    playTour();
  });
  all('[data-tour-seek]').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!tourVideo) return;
      tourVideo.currentTime = Number(button.getAttribute('data-tour-seek')) || 0;
      updateTour();
      playTour();
    });
  });

  var lightbox = document.querySelector('[data-lightbox-dialog]');
  var lightboxImage = document.querySelector('[data-lightbox-image]');
  var lightboxTitle = document.getElementById('lightbox-title');
  function closeLightbox() {
    if (!lightbox) return;
    if (typeof lightbox.close === 'function' && lightbox.open) lightbox.close();
    else lightbox.removeAttribute('open');
  }
  all('[data-lightbox]').forEach(function (button) {
    button.addEventListener('click', function () {
      if (!lightbox || !lightboxImage) return;
      var source = button.getAttribute('data-theme-src-' + resolvedTheme);
      var nested = button.querySelector('img');
      if (!source && nested) source = nested.getAttribute('src');
      var label = button.getAttribute('data-lightbox-alt') || (nested && nested.getAttribute('alt')) || 'Product view';
      lightboxImage.setAttribute('src', source || '');
      lightboxImage.setAttribute('alt', label);
      if (lightboxTitle) lightboxTitle.textContent = label;
      if (typeof lightbox.showModal === 'function') lightbox.showModal();
      else lightbox.setAttribute('open', '');
    });
  });
  var lightboxClose = document.querySelector('[data-lightbox-close]');
  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightbox) lightbox.addEventListener('click', function (event) {
    if (event.target === lightbox) closeLightbox();
  });

  function handleReducedMotion() {
    if (reducedMotion.matches) {
      window.clearTimeout(finderTimer);
      liveDemos.forEach(function (demo) {
        var frame = demo.querySelector('iframe');
        if (frame && frame.getAttribute('src')) callDemo(frame, 'stop');
      });
    } else {
      scheduleFinder();
    }
  }
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', handleReducedMotion);
  else if (reducedMotion.addListener) reducedMotion.addListener(handleReducedMotion);

  applyTheme(themeMode, false);
  updateTour();
})();
