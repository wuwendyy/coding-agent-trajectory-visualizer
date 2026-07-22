(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var codexMode = params.get('provider') === 'codex';
  var pageKind = window.__trajectoryDemo && window.__trajectoryDemo.kind || 'trajectory';
  var activeRun = 0;
  var timers = [];
  var preparingState = false;
  var cursor = document.createElement('div');
  cursor.className = 'trajectory-demo-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML = '<span></span>';
  document.body.appendChild(cursor);

  var style = document.createElement('style');
  style.textContent = [
    'html{scroll-behavior:smooth}',
    'body.trajectory-demo-running{scroll-behavior:smooth}',
    '.trajectory-demo-cursor{position:fixed;z-index:2147483000;left:24px;top:24px;width:22px;height:22px;pointer-events:none;opacity:0;transform:translate(-3px,-2px);transition:left .42s cubic-bezier(.2,.8,.2,1),top .42s cubic-bezier(.2,.8,.2,1),opacity .18s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.28))}',
    '.trajectory-demo-cursor::before{content:"";display:block;width:0;height:0;border-left:8px solid #fff;border-top:13px solid transparent;border-bottom:4px solid transparent;transform:rotate(-34deg);filter:drop-shadow(0 0 1px #172033)}',
    '.trajectory-demo-cursor span{position:absolute;left:8px;top:10px;width:9px;height:9px;border-radius:50%;border:2px solid rgba(91,141,239,.92);opacity:0;transform:scale(.4)}',
    '.trajectory-demo-cursor.is-visible{opacity:1}',
    '.trajectory-demo-cursor.is-clicking span{animation:trajectoryDemoClick .42s ease-out}',
    '@keyframes trajectoryDemoClick{0%{opacity:.95;transform:scale(.25)}100%{opacity:0;transform:scale(2.5)}}',
    '.trajectory-demo-target{outline:2px solid color-mix(in srgb,var(--blue) 68%,transparent)!important;outline-offset:3px!important;transition:outline-color .2s}',
    'html[data-demo-provider="codex"] .agent-source-logo{display:inline-block!important;flex:0 0 15px!important;width:15px!important;height:15px!important;background:currentColor!important;-webkit-mask:url("../../codex.svg") center/contain no-repeat!important;mask:url("../../codex.svg") center/contain no-repeat!important}',
    'html[data-demo-provider="codex"] .agent-source-logo svg{display:none!important}',
    '@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.trajectory-demo-cursor{display:none}}'
  ].join('');
  document.head.appendChild(style);

  function applyProviderIdentity(root) {
    if (!codexMode || !root) return;
    var textNodes = [];
    if (root.nodeType === Node.TEXT_NODE) textNodes.push(root);
    if (root.nodeType === Node.ELEMENT_NODE || root.nodeType === Node.DOCUMENT_NODE) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var current;
      while ((current = walker.nextNode())) textNodes.push(current);
      var identityRoot = root.nodeType === Node.ELEMENT_NODE ? root : document.documentElement;
      if (identityRoot.matches && identityRoot.matches('.agent-source-logo')) {
        identityRoot.setAttribute('title', 'Codex');
        identityRoot.setAttribute('aria-label', 'Codex');
      }
      identityRoot.querySelectorAll('.agent-source-logo').forEach(function (logo) {
        logo.setAttribute('title', 'Codex');
        logo.setAttribute('aria-label', 'Codex');
      });
    }
    textNodes.forEach(function (node) {
      var value = node.nodeValue || '';
      var next = value
        .replace(/Claude Code/g, 'Codex')
        .replace(/claude-(?:sonnet|opus)-[a-z0-9.-]+/gi, 'gpt-5.3-codex');
      if (next !== value) node.nodeValue = next;
    });
  }

  if (codexMode) {
    document.documentElement.setAttribute('data-demo-provider', 'codex');
    applyProviderIdentity(document.documentElement);
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        record.addedNodes.forEach(applyProviderIdentity);
      });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  function sleep(ms, run) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { resolve(run === activeRun); }, ms);
      timers.push(timer);
    });
  }

  function query(selector, root) { return (root || document).querySelector(selector); }
  function queryAll(selector, root) { return Array.from((root || document).querySelectorAll(selector)); }
  function byText(selector, text, root) {
    var needle = String(text).toLowerCase();
    return queryAll(selector, root).find(function (element) { return (element.textContent || '').toLowerCase().includes(needle); }) || null;
  }

  async function waitFor(getter, timeout) {
    var deadline = Date.now() + (timeout || 5000);
    var value = getter();
    while (!value && Date.now() < deadline) {
      await new Promise(function (resolve) { setTimeout(resolve, 35); });
      value = getter();
    }
    return value;
  }

  function announce(scene, step, caption) {
    document.documentElement.setAttribute('data-demo-scene', scene || '');
    document.documentElement.setAttribute('data-demo-step', step || '');
    window.parent.postMessage({ type: 'trajectory-demo-caption', scene: scene, step: step, caption: caption }, '*');
  }

  function setTheme(theme) {
    var light = theme === 'light';
    document.body.classList.toggle('vscode-light', light);
    document.body.setAttribute('data-vscode-theme', light ? 'light' : 'dark');
    var themeButton = query('#theme-toggle');
    if (themeButton) themeButton.textContent = 'Theme: ' + (light ? 'Light' : 'Dark');
    try { localStorage.setItem('trajTheme', theme); } catch (_) { /* optional */ }
  }

  async function focusElement(element, block) {
    if (!element) return;
    var rect = element.getBoundingClientRect();
    var mode = block || 'center';
    var targetTop = scrollY + rect.top;
    if (mode === 'center') targetTop -= Math.max(0, (innerHeight - rect.height) / 2);
    else if (mode === 'end') targetTop -= Math.max(0, innerHeight - rect.height - 14);
    else targetTop -= 14;
    window.scrollTo({ top: Math.max(0, targetTop), left: scrollX, behavior: preparingState ? 'auto' : 'smooth' });
    await new Promise(function (resolve) { setTimeout(resolve, preparingState ? 45 : 460); });
  }

  async function moveCursor(element) {
    if (!element) return;
    var rect = element.getBoundingClientRect();
    cursor.style.left = Math.max(10, Math.min(innerWidth - 22, rect.left + Math.min(rect.width * 0.72, Math.max(16, rect.width - 18)))) + 'px';
    cursor.style.top = Math.max(10, Math.min(innerHeight - 24, rect.top + Math.min(rect.height * 0.58, Math.max(14, rect.height - 12)))) + 'px';
    cursor.classList.add('is-visible');
    await new Promise(function (resolve) { setTimeout(resolve, 470); });
  }

  async function clickElement(element, options) {
    if (!element) return false;
    options = options || {};
    if (preparingState) {
      if (options.focus !== false) await focusElement(element, options.block || 'center');
      element.click();
      await new Promise(function (resolve) { setTimeout(resolve, 75); });
      return true;
    }
    var clickRun = activeRun;
    if (options.focus !== false) await focusElement(element, options.block || 'center');
    if (clickRun !== activeRun) return false;
    await moveCursor(element);
    if (clickRun !== activeRun) return false;
    element.classList.add('trajectory-demo-target');
    cursor.classList.remove('is-clicking');
    void cursor.offsetWidth;
    cursor.classList.add('is-clicking');
    element.click();
    setTimeout(function () { element.classList.remove('trajectory-demo-target'); }, 620);
    await new Promise(function (resolve) { setTimeout(resolve, options.wait == null ? 520 : options.wait); });
    return true;
  }

  function rhythmCells(grid) {
    var used = grid && query('.vg-rused', grid);
    var template = grid && query('.vg-rempty', grid);
    if (!used || !template) return [];
    var width = Number(template.getAttribute('width')) || 10;
    var height = Number(template.getAttribute('height')) || 20;
    var cells = [];
    var pattern = /M([\d.]+),([\d.]+)H/g;
    var match;
    while ((match = pattern.exec(used.getAttribute('d') || ''))) {
      cells.push({ x: Number(match[1]) - 3 + width / 2, y: Number(match[2]) + height / 2 });
    }
    return cells.sort(function (a, b) { return a.x - b.x || a.y - b.y; });
  }

  async function clickSvgPoint(svg, point, waitMs) {
    if (!svg || !point) return false;
    var rect = svg.getBoundingClientRect();
    var box = svg.viewBox && svg.viewBox.baseVal;
    var viewWidth = box && box.width || Number(svg.getAttribute('width')) || rect.width;
    var viewHeight = box && box.height || Number(svg.getAttribute('height')) || rect.height;
    var clientX = rect.left + (point.x - (box && box.x || 0)) / viewWidth * rect.width;
    var clientY = rect.top + (point.y - (box && box.y || 0)) / viewHeight * rect.height;
    cursor.style.left = Math.max(10, Math.min(innerWidth - 22, clientX)) + 'px';
    cursor.style.top = Math.max(10, Math.min(innerHeight - 24, clientY)) + 'px';
    cursor.classList.add('is-visible');
    await new Promise(function (resolve) { setTimeout(resolve, 470); });
    svg.classList.add('trajectory-demo-target');
    cursor.classList.remove('is-clicking'); void cursor.offsetWidth; cursor.classList.add('is-clicking');
    svg.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: clientX, clientY: clientY, view: window }));
    setTimeout(function () { svg.classList.remove('trajectory-demo-target'); }, 620);
    await new Promise(function (resolve) { setTimeout(resolve, waitMs == null ? 180 : waitMs); });
    return true;
  }

  async function clickTab(tab) {
    var button = query('.tab-btn[data-tab="' + tab + '"]');
    if (!button) return false;
    if (!button.classList.contains('active')) await clickElement(button, { block: 'start', wait: 650 });
    return true;
  }

  async function resetTimeline() {
    await clickTab('timeline');
    var reset = query('#reset-timeline-view');
    if (reset) reset.click();
    window.scrollTo({ top: 0, behavior: 'auto' });
    await new Promise(function (resolve) { setTimeout(resolve, 120); });
  }

  async function openTurn(turnNumber) {
    var turn = query('.turn-event[data-turn="' + turnNumber + '"]');
    if (!turn) return null;
    var steps = query('.turn-steps', turn);
    if (steps && steps.classList.contains('collapsed')) await clickElement(query('.turn-header', turn), { block: 'center', wait: 260 });
    await waitFor(function () { return steps && steps.getAttribute('data-loaded') === '1' && steps.children.length ? steps : null; }, 4000);
    return turn;
  }

  async function openProcess(turn) {
    if (!turn) return null;
    var group = query('.process-group', turn);
    if (!group) return null;
    var content = query(':scope > .collapsible-content', group);
    if (content && content.classList.contains('collapsed')) await clickElement(query('.process-group-header', group), { block: 'center' });
    return group;
  }

  async function expandWork(process) {
    if (!process) return null;
    var expand = query('.pg-work-expand', process);
    if (expand) await clickElement(expand, { block: 'center', wait: 380 });
    return query('.process-work-group', process);
  }

  async function openToolInProcess(process) {
    var work = await expandWork(process);
    var tool = work && query('.tool-use-block', work);
    if (!tool) tool = query('.tool-use-block', process);
    if (!tool) return null;
    var content = query(':scope > .collapsible-content', tool);
    if (content && content.classList.contains('collapsed')) await clickElement(query(':scope > .collapsible-header', tool), { block: 'center' });
    return tool;
  }

  async function openApiCallFromTimeline() {
    await resetTimeline();
    return openPreparedApiCall();
  }

  async function openPreparedApiCall() {
    var turn = await openTurn(3);
    var button = await waitFor(function () { return query('[data-open-api-call="6"]', turn); }, 3000);
    if (button) await clickElement(button, { block: 'center', wait: 850 });
    var call = await waitFor(function () { return query('[data-api-call-index="6"]'); }, 3000);
    await waitFor(function () {
      var body = call && query(':scope > .collapsible-content', call);
      return body && body.getAttribute('data-loaded') === '1' ? body : null;
    }, 4000);
    return call;
  }

  function setRange(input, value) {
    if (!input) return;
    input.value = String(value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function prepareViews() {
    await clickTab('views');
    var root = await waitFor(function () { return query('#vg-root [data-vg="scrub"]') ? query('#vg-root') : null; }, 5000);
    if (!root) root = query('#tab-views');
    return root;
  }

  async function prepareTrajectoryState(state) {
    if (state === 'timeline-collapsed') {
      await resetTimeline();
      var collapsed = query('.turn-event[data-turn="3"]');
      await focusElement(collapsed, 'center');
    } else if (state === 'timeline-expanded') {
      await resetTimeline();
      var expanded = await openTurn(3);
      await focusElement(expanded, 'start');
    } else if (state === 'timeline-process') {
      await resetTimeline();
      var processTurn = await openTurn(3);
      var process = await openProcess(processTurn);
      await focusElement(process, 'start');
    } else if (state === 'timeline-tool') {
      await resetTimeline();
      var toolTurn = await openTurn(3);
      var toolProcess = await openProcess(toolTurn);
      var tool = await openToolInProcess(toolProcess);
      var raw = query('[data-tool-input-view="raw"]', tool);
      if (raw) raw.click();
      await focusElement(tool, 'center');
    } else if (state === 'timeline-api-call') {
      await resetTimeline();
      var apiTurn = await openTurn(3);
      var apiButton = await waitFor(function () { return query('[data-open-api-call="6"]', apiTurn); }, 3000);
      await focusElement(apiButton || apiTurn, 'center');
    } else if (state === 'api-full' || state === 'api-raw' || state === 'api-messages') {
      var call = await openApiCallFromTimeline();
      if (state === 'api-raw') {
        var rawToggle = query('.api-call-viewer [data-tool-input-view="raw"]', call) || query('[data-tool-input-view="raw"]', call);
        if (rawToggle) rawToggle.click();
      }
      if (state === 'api-messages') {
        var messageSummary = byText('.api-call-section-summary', 'Messages Sent', call);
        if (messageSummary && !messageSummary.parentElement.open) messageSummary.click();
        if (messageSummary) await focusElement(messageSummary.parentElement, 'start');
      } else {
        await focusElement(call, 'start');
      }
    } else if (state === 'views-overview' || state === 'views-context' || state === 'views-tool' || state === 'views-phase' || state === 'views-compaction') {
      var root = await prepareViews();
      var scrub = query('[data-vg="scrub"]', root);
      var focusSize = query('[data-vg="focusSize"]', root);
      setRange(scrub, state === 'views-context' ? 16 : Number(scrub && scrub.max || 23));
      setRange(focusSize, state === 'views-overview' ? Number(focusSize && focusSize.max || 6) : (state === 'views-context' || state === 'views-compaction' ? 3 : Number(focusSize && focusSize.max || 6)));
      if (state === 'views-overview') {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        await new Promise(function (resolve) { setTimeout(resolve, 90); });
      } else if (state === 'views-context') {
        var both = query('[data-vg="miniBoth"]', root); if (both) both.click();
        await focusElement(queryAll('.vg-panel', root)[0], 'start');
      } else if (state === 'views-tool') {
        var rhythmJump = query('.vg-rhythm [data-jump]', root); if (rhythmJump) rhythmJump.click();
        await focusElement(queryAll('.vg-panel', root)[1], 'start');
      } else if (state === 'views-phase') {
        var phaseJump = query('.vg-segbar [data-jump]', root); if (phaseJump) phaseJump.click();
        await focusElement(queryAll('.vg-panel', root)[2], 'start');
      } else {
        var compact = await waitFor(function () { return query('[data-vg="compactList"] [data-compaction-id]', root); }, 3000);
        if (compact) compact.click();
        await waitFor(function () { var detail = query('[data-vg="compactDetail"]', root); return detail && !detail.hidden ? detail : null; }, 3000);
        await focusElement(query('[data-vg="compactDetail"]', root), 'center');
      }
    } else if (state === 'harness-overview' || state === 'harness-skills' || state === 'harness-hooks' || state === 'harness-subagents') {
      await clickTab('harness');
      var key = state.replace('harness-', '');
      var subtab = await waitFor(function () { return query('[data-harness-session-view="' + key + '"]'); }, 3000);
      if (subtab) subtab.click();
      var panel = await waitFor(function () { return query('[data-harness-session-panel="' + key + '"].active'); }, 3000);
      await focusElement(panel || query('#tab-harness'), 'start');
    } else if (state === 'memory') {
      await clickTab('memory');
      var memoryGroups = queryAll('#tab-memory details.mem-tree-group');
      memoryGroups.slice(0, 2).forEach(function (group) { group.open = true; });
      var memoryFile = await waitFor(function () { return query('#tab-memory .content-block.mem-item .collapsible-header'); }, 3000);
      if (memoryFile) memoryFile.click();
      await focusElement(query('#tab-memory .memory-tab-toolbar') || query('#tab-memory'), 'start');
    } else if (state === 'replay') {
      await clickTab('replay');
      var replay = await waitFor(function () { return query('#rp-root [data-rp="scrub"]') || query('#rp-root'); }, 4000);
      var replayScrub = query('#rp-root [data-rp="scrub"]');
      if (replayScrub && Number(replayScrub.max) > 1) {
        replayScrub.value = String(Math.max(1, Math.round(Number(replayScrub.max) * 0.58)));
        replayScrub.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await focusElement(replay, 'start');
    } else if (state === 'compare') {
      await clickTab('compare');
      var pickerTrigger = await waitFor(function () { return query('#cmp-picker [data-cmp-picker="toggle"]'); }, 4000);
      if (pickerTrigger) pickerTrigger.click();
      var sessionOption = await waitFor(function () { return query('#cmp-picker [data-cmp-session-index="0"]'); }, 4000);
      if (sessionOption) sessionOption.click();
      var compareScrub = await waitFor(function () { return query('#cmp-root [data-cmp="scrub"]'); }, 4000);
      if (compareScrub) {
        compareScrub.value = '64';
        compareScrub.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await focusElement(query('#tab-compare'), 'start');
    } else if (state === 'system-diff') {
      await clickTab('capture');
      var systemTab = query('[data-capture-view="system-prompt"]'); if (systemTab) systemTab.click();
      await new Promise(function (resolve) { setTimeout(resolve, 180); });
      var checks = queryAll('#tab-system-prompt input[type="checkbox"]');
      if (checks[0]) checks[0].click();
      if (checks[checks.length - 1] && checks[checks.length - 1] !== checks[0]) checks[checks.length - 1].click();
      var compareButton = byText('#tab-system-prompt button', 'Compare'); if (compareButton) compareButton.click();
      await waitFor(function () { return query('.sp-diff-line'); }, 3000);
      await focusElement(query('#tab-system-prompt'), 'start');
    } else if (state === 'tool-schema') {
      await clickTab('capture');
      var schemaTab = query('[data-capture-view="tool-schemas"]'); if (schemaTab) schemaTab.click();
      await new Promise(function (resolve) { setTimeout(resolve, 120); });
      var schemaHeader = query('#tab-tool-schemas .collapsible-header'); if (schemaHeader) schemaHeader.click();
      await focusElement(query('#tab-tool-schemas'), 'start');
    }
  }

  async function prepareDashboardState(state) {
    await waitFor(function () { return query('#runtime-rank') && query('#runtime-rank').children.length ? true : false; }, 4000);
    if (state === 'dashboard-achievements') await focusElement(query('#ach-grid'), 'start');
    else if (state === 'dashboard-calendar') {
      await focusElement(query('#cal-grid'), 'center');
      var cell = query('.cal-cell.cal-active'); if (cell) cell.click();
    } else if (state === 'dashboard-habits') await focusElement(query('#user-cards'), 'start');
    else if (state === 'dashboard-words') await focusElement(query('#word-cloud'), 'center');
    else await focusElement(query('#runtime-rank'), 'center');
  }

  async function prepareHarnessState(state) {
    var view = state.replace('agent-setup-', '').replace(/-open$/, '') || 'memory';
    var tab = query('[data-harness-view="' + view + '"]') || query('[data-harness-view="memory"]');
    if (tab) tab.click();
    var panel = await waitFor(function () { return query('[data-harness-panel="' + view + '"].active'); }, 3000);
    if (state.endsWith('-open') && panel) {
      queryAll('details', panel).slice(0, 4).forEach(function (details) { details.open = true; });
      var header = query('[data-file-preview-trigger]', panel); if (header) header.click();
      await waitFor(function () { return query('.harness-file-preview[data-loaded="1"]', panel); }, 3000);
    }
    await focusElement(panel || query('.harness-library'), 'start');
  }

  async function prepareState(state) {
    cursor.classList.remove('is-visible');
    preparingState = true;
    try {
      if (pageKind === 'trajectory') await prepareTrajectoryState(state);
      else if (pageKind === 'dashboard') await prepareDashboardState(state);
      else await prepareHarnessState(state);
    } finally {
      preparingState = false;
    }
    document.documentElement.setAttribute('data-demo-state-ready', state || 'default');
    window.parent.postMessage({ type: 'trajectory-demo-ready', kind: pageKind, state: state || 'default' }, '*');
  }

  async function timelineLoop(run) {
    var turn = query('.turn-event[data-turn="3"]');
    announce('timeline', 'collapsed', 'Turns stay compact until you need one.');
    await focusElement(turn, 'center'); if (!await sleep(1150, run)) return;
    announce('timeline', 'open-turn', 'Open a Turn to read the prompt and final response first.');
    turn = await openTurn(3); if (!await sleep(1350, run)) return;
    var response = query('.final-response-block', turn) || query('.event-assistant:last-child', turn);
    if (response) await focusElement(response, 'center'); if (!await sleep(1200, run)) return;
    var reader = response && query('[data-reader-open]', response);
    if (reader) {
      announce('timeline', 'full-screen', 'Long responses open in a focused full-screen reader.');
      await clickElement(reader, { block: 'center', wait: 850 });
      if (!await sleep(1100, run)) return;
      var close = query('[data-reader-close]'); if (close) await clickElement(close, { focus: false, wait: 350 });
    }
    if (!await sleep(750, run)) return;
    finish(run, 'timeline', 'Turn reading demo complete.');
  }

  async function processLoop(run) {
    var turn = await openTurn(3);
    announce('process', 'messages', 'Agent process starts in the readable Messages only view.');
    var process = await openProcess(turn); if (!await sleep(1350, run)) return;
    announce('process', 'work', 'Open Work between messages to see the hidden tool sequence.');
    await expandWork(process); if (!await sleep(1100, run)) return;
    announce('process', 'tool', 'Each tool exposes formatted parameters and the recorded result.');
    var tool = await openToolInProcess(process); if (!await sleep(950, run)) return;
    var raw = query('[data-tool-input-view="raw"]', tool);
    if (raw) {
      announce('process', 'raw', 'Switch to Raw input whenever you need the exact JSON.');
      await clickElement(raw, { block: 'center', wait: 650 });
    }
    if (!await sleep(1150, run)) return;
    finish(run, 'process', 'Agent process demo complete.');
  }

  async function apiLoop(run) {
    announce('api', 'timeline-call', 'Every captured Timeline step keeps its session and turn call number.');
    var call = await openPreparedApiCall(); if (!call || !await sleep(1150, run)) return;
    announce('api', 'capture', 'Open in API Capture jumps to the complete, paged request.');
    await focusElement(call, 'start'); if (!await sleep(1250, run)) return;
    var messages = byText('.api-call-section-summary', 'Messages Sent', call);
    if (messages) {
      announce('api', 'messages', 'Prompt assembly, messages, response events, and raw JSON open independently.');
      await clickElement(messages, { block: 'center', wait: 500 });
    }
    if (!await sleep(1150, run)) return;
    var reader = query('.capture-reader-open', call);
    if (reader) {
      announce('api', 'reader', 'Read one long message or field full screen without expanding the whole call.');
      await clickElement(reader, { block: 'center', wait: 700 });
      if (!await sleep(950, run)) return;
      var close = query('[data-reader-close]'); if (close) close.click();
    }
    if (!await sleep(750, run)) return;
    finish(run, 'api', 'API Capture demo complete.');
  }

  async function viewsLoop(run) {
    var root = await prepareViews();
    document.documentElement.setAttribute('data-demo-tool-clicks', '0');
    document.documentElement.setAttribute('data-demo-phase-clicks', '0');
    document.documentElement.setAttribute('data-demo-compaction-opened', 'false');
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    announce('views', 'overview', 'Start at the top: one Overview controls every process lens below.');
    if (!await sleep(520, run)) return;
    var scrub = query('[data-vg="scrub"]', root);
    var focusSize = query('[data-vg="focusSize"]', root);
    var focusMax = Math.max(3, Number(focusSize && focusSize.max || 6));
    announce('views', 'window', 'Shrink the Overview window and every analysis panel follows it.');
    setRange(scrub, Math.max(1, Math.round(Number(scrub && scrub.max || 23) * .72)));
    if (focusSize) {
      await moveCursor(focusSize);
      focusSize.classList.add('trajectory-demo-target');
      cursor.classList.remove('is-clicking'); void cursor.offsetWidth; cursor.classList.add('is-clicking');
      setRange(focusSize, focusMax);
      if (!await sleep(180, run)) return;
      setRange(focusSize, Math.max(4, focusMax - 1));
      if (!await sleep(220, run)) return;
      setRange(focusSize, 3);
      setTimeout(function () { focusSize.classList.remove('trajectory-demo-target'); }, 520);
    }
    if (!await sleep(430, run)) return;
    announce('views', 'both', 'Compare steps driven with context added in the same prompt workload chart.');
    await clickElement(query('[data-vg="miniBoth"]', root), { block: 'center', wait: 260 });
    if (!await sleep(420, run)) return;
    var compact = query('[data-vg="compactList"] [data-compaction-id]', root);
    if (compact) {
      announce('views', 'compaction', 'Open a compaction to read its retained summary.');
      if (await clickElement(compact, { block: 'center', wait: 300 })) document.documentElement.setAttribute('data-demo-compaction-opened', 'true');
      if (!await sleep(430, run)) return;
    }
    var panels = queryAll('.vg-panel', root);
    var toolPanel = panels[1];
    if (toolPanel) {
      announce('views', 'tool-use', 'Click different Tool Use cells to move the shared playhead instantly.');
      await focusElement(toolPanel, 'start');
      var rhythmGrid = query('[data-rhythm-grid]', root);
      var toolCells = rhythmCells(rhythmGrid);
      if (toolCells.length) {
        var toolClicks = 0;
        if (await clickSvgPoint(rhythmGrid, toolCells[0], 180)) toolClicks++;
        if (await clickSvgPoint(rhythmGrid, toolCells[toolCells.length - 1], 180)) toolClicks++;
        document.documentElement.setAttribute('data-demo-tool-clicks', String(toolClicks));
      }
    }
    if (!await sleep(220, run)) return;
    var phasePanel = panels[2];
    if (phasePanel) {
      announce('views', 'phase', 'Click different Phase Map blocks; every panel follows the selected step.');
      await focusElement(phasePanel, 'start');
      var phaseJumps = queryAll('.vg-segbar [data-jump]', root);
      if (phaseJumps.length) {
        var phaseClicks = 0;
        if (await clickElement(phaseJumps[Math.min(phaseJumps.length - 1, 1)], { focus: false, wait: 180 })) phaseClicks++;
        if (await clickElement(phaseJumps[Math.max(0, phaseJumps.length - 2)], { focus: false, wait: 180 })) phaseClicks++;
        document.documentElement.setAttribute('data-demo-phase-clicks', String(phaseClicks));
      }
    }
    if (!await sleep(260, run)) return;
    finish(run, 'views', 'Linked Views demo complete.');
  }

  async function dashboardLoop(run) {
    await waitFor(function () { return query('#runtime-rank') && query('#runtime-rank').children.length ? true : false; }, 4000);
    announce('dashboard', 'rank', 'Runtime Rank grows with the time your coding agents have worked.');
    await focusElement(query('#runtime-rank'), 'center'); if (!await sleep(1200, run)) return;
    announce('dashboard', 'achievements', 'Achievements turn long-term usage patterns into a personal agent recap.');
    await focusElement(query('#ach-grid'), 'start'); if (!await sleep(1250, run)) return;
    announce('dashboard', 'calendar', 'Pick a calendar day to recover every session—and copy its resume args.');
    await focusElement(query('#cal-grid'), 'center');
    var cell = query('.cal-cell.cal-active'); if (cell) await clickElement(cell, { focus: false, wait: 450 });
    if (!await sleep(1200, run)) return;
    announce('dashboard', 'habits', 'Hours, prompt habits, and frequent words reveal how you actually work.');
    await focusElement(query('#user-cards'), 'start');
    if (!await sleep(1300, run)) return;
    finish(run, 'dashboard', 'Dashboard demo complete.');
  }

  async function findSessionLoop(run) {
    /* This scene is rendered by the website shell, not an extension webview. */
    announce('find-session', 'ready', 'Find sessions by time or path, then open the exact title you remember.');
    if (!await sleep(2200, run)) return;
    finish(run, 'find-session', 'Session finder demo complete.');
  }

  function finish(run, scene, caption) {
    if (run !== activeRun) return;
    document.body.classList.remove('trajectory-demo-running');
    document.documentElement.removeAttribute('data-demo-state-ready');
    cursor.classList.remove('is-visible');
    announce(scene, 'complete', caption);
    window.parent.postMessage({ type: 'trajectory-demo-ended', scene: scene }, '*');
  }

  function stop() {
    activeRun++;
    timers.forEach(clearTimeout);
    timers = [];
    var reader = query('#fullscreen-reader');
    if (reader && !reader.hidden) {
      var closeReader = query('.fullscreen-reader-close', reader) || query('[data-reader-close]', reader);
      if (closeReader) closeReader.click();
      else reader.hidden = true;
    }
    document.body.classList.remove('trajectory-demo-running');
    cursor.classList.remove('is-visible');
  }

  async function start(scene) {
    stop();
    var run = activeRun;
    scene = scene || params.get('scene') || (pageKind === 'dashboard' ? 'dashboard' : 'timeline');
    var desiredState = pageKind === 'dashboard' || scene === 'dashboard' ? 'dashboard-overview' : ({
      timeline: 'timeline-collapsed',
      process: 'timeline-process',
      api: 'timeline-api-call',
      views: 'views-overview'
    })[scene];
    if (desiredState && document.documentElement.getAttribute('data-demo-state-ready') !== desiredState) {
      await prepareState(desiredState);
      if (run !== activeRun) return;
    }
    document.body.classList.add('trajectory-demo-running');
    document.documentElement.removeAttribute('data-demo-state-ready');
    if (pageKind === 'dashboard' || scene === 'dashboard') dashboardLoop(run);
    else if (scene === 'process') processLoop(run);
    else if (scene === 'api') apiLoop(run);
    else if (scene === 'views') viewsLoop(run);
    else if (scene === 'find-session') findSessionLoop(run);
    else timelineLoop(run);
  }

  window.__trajectoryDemoControl = { start: start, stop: stop, prepareState: prepareState, setTheme: setTheme };

  window.addEventListener('message', function (event) {
    var data = event.data || {};
    if (data.type === 'trajectory-demo-theme') {
      setTheme(data.theme === 'light' ? 'light' : 'dark');
    } else if (data.type === 'trajectory-demo-replay') {
      start(data.scene || params.get('scene'));
    } else if (data.type === 'trajectory-demo-pause') {
      stop();
    }
  });

  window.addEventListener('load', async function () {
    setTheme(params.get('theme') === 'light' ? 'light' : 'dark');
    document.documentElement.setAttribute('data-demo-ready', pageKind);
    var state = params.get('state');
    if (state) await prepareState(state);
    else if (params.get('autoplay') !== '0' && !matchMedia('(prefers-reduced-motion: reduce)').matches) start(params.get('scene'));
    else window.parent.postMessage({ type: 'trajectory-demo-ready', kind: pageKind, state: 'idle' }, '*');
  }, { once: true });
})();
