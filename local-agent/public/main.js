'use strict';

/**
 * MEDORBITS GLOBAL -- LOCAL AGENT DASHBOARD
 * Security-hardened frontend controller.
 *
 * API: /api/agent
 * Mode: Restricted / Read-only
 */

(() => {
  const API = '/api/agent';

  const CONFIG = Object.freeze({
    requestTimeout: 20000,
    pollInterval: 4000,
    maxResponseBytes: 1024 * 1024,
    maxTasks: 500,
    maxTaskIdLength: 128,
    maxOutputLength: 50000,
    maxMessageLength: 1000
  });

  const ENDPOINTS = new Set([
    '/status',
    '/tasks',
    '/config',
    '/cancel'
  ]);

  const METHODS = new Set(['GET', 'POST']);

  const TASK_TYPES = new Set([
    'validate',
    'audit',
    'check',
    'catalog'
  ]);

  const TASK_STATUSES = new Set([
    'queued',
    'running',
    'completed',
    'failed',
    'cancelled'
  ]);

  const $ = (id) => document.getElementById(id);

  const state = {
    tasks: [],
    config: null,
    status: null,
    filter: 'all',
    refreshPromise: null,
    pollTimer: null,
    toastTimer: null,
    activeSubmissions: new Set(),
    activeCancellations: new Set(),
    initialized: false,
    disposed: false
  };

  function clean(value, max = 500) {
    return String(value ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .slice(0, max);
  }

  function isObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return prototype === Object.prototype || prototype === null;
  }

  function isValidTaskId(value) {
    return (
      typeof value === 'string' &&
      value.length > 0 &&
      value.length <= CONFIG.maxTaskIdLength &&
      /^[a-zA-Z0-9._:-]+$/.test(value)
    );
  }

  function normalizeStatus(value) {
    const status = String(value || '').toLowerCase();

    return TASK_STATUSES.has(status) ? status : 'unknown';
  }

  function normalizeCount(value) {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
      return 0;
    }

    return Math.floor(number);
  }

  function formatDate(value) {
    if (!value) return '--';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? '--'
      : date.toLocaleString();
  }

  function displayValue(value, max = CONFIG.maxMessageLength) {
    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'string') {
      return clean(value, max);
    }

    try {
      return clean(JSON.stringify(value, null, 2), max);
    } catch {
      return '[Value unavailable]';
    }
  }

  function safeError(error) {
    if (error?.name === 'AbortError') {
      return 'The request timed out.';
    }

    return clean(
      error?.message || 'An unexpected error occurred.',
      240
    );
  }

  function setText(id, value, max = 1000) {
    const element = $(id);

    if (element) {
      element.textContent = clean(value, max);
    }
  }

  function toast(message, kind = 'info') {
    const element = $('toast');

    if (!element) return;

    element.textContent = clean(message, 240);
    element.dataset.kind = kind;
    element.classList.add('show');

    if (state.toastTimer) {
      window.clearTimeout(state.toastTimer);
    }

    state.toastTimer = window.setTimeout(() => {
      element.classList.remove('show');
      state.toastTimer = null;
    }, 3600);
  }

  function getCsrfToken() {
    const meta = document.querySelector(
      'meta[name="csrf-token"]'
    );

    return meta?.content || '';
  }

  async function readResponse(response) {
    const contentType = response.headers.get('content-type') || '';

    if (!contentType.toLowerCase().includes('application/json')) {
      throw new Error(
        `Unexpected API response (${response.status}).`
      );
    }

    const contentLength = Number(
      response.headers.get('content-length') || 0
    );

    if (
      Number.isFinite(contentLength) &&
      contentLength > CONFIG.maxResponseBytes
    ) {
      throw new Error('API response exceeded the size limit.');
    }

    const reader = response.body?.getReader();

    if (!reader) {
      throw new Error('API response body is unavailable.');
    }

    const chunks = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        totalBytes += value.byteLength;

        if (totalBytes > CONFIG.maxResponseBytes) {
          await reader.cancel();
          throw new Error('API response exceeded the size limit.');
        }

        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const buffer = new Uint8Array(totalBytes);
    let offset = 0;

    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }

    let payload;

    try {
      payload = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(buffer)
      );
    } catch {
      throw new Error('API returned invalid JSON.');
    }

    if (!isObject(payload)) {
      throw new Error('API returned an invalid response object.');
    }

    if (!response.ok) {
      const message = payload.error || payload.message;

      throw new Error(
        clean(message || `API request failed (${response.status}).`, 240)
      );
    }

    return payload;
  }

  async function request(path, options = {}) {
    if (!ENDPOINTS.has(path)) {
      throw new Error('API endpoint is not permitted.');
    }

    const method = options.method || 'GET';

    if (!METHODS.has(method)) {
      throw new Error('Unsupported API method.');
    }

    if (state.disposed) {
      throw new Error('Dashboard is no longer active.');
    }

    const controller = new AbortController();

    const timeout = window.setTimeout(() => {
      controller.abort();
    }, CONFIG.requestTimeout);

    let body;

    if (options.body !== undefined) {
      try {
        body = JSON.stringify(options.body);
      } catch {
        window.clearTimeout(timeout);
        throw new Error('Request data could not be serialized.');
      }
    }

    const headers = {
      Accept: 'application/json'
    };

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (method === 'POST') {
      const csrfToken = getCsrfToken();

      if (!csrfToken) {
        window.clearTimeout(timeout);
        throw new Error('Security token is unavailable.');
      }

      headers['X-CSRF-Token'] = csrfToken;
    }

    try {
      const response = await fetch(`${API}${path}`, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers,
        body,
        signal: controller.signal
      });

      return await readResponse(response);

    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('The request timed out.');
      }

      if (error instanceof TypeError) {
        throw new Error('Unable to connect to the agent API.');
      }

      throw error;

    } finally {
      window.clearTimeout(timeout);
    }
  }

  function setConnection(online, label) {
    const element = $('connection');

    if (element) {
      element.classList.toggle('online', online);
      element.classList.toggle('offline', !online);

      const span = element.querySelector('span');

      if (span) {
        span.textContent = label ||
          (online ? 'API connected' : 'API offline');
      }
    }

    setText('apiHealth', online ? 'Connected' : 'Unavailable');
  }

  function renderStatus(status) {
    if (!isObject(status)) {
      throw new Error('Invalid status response.');
    }

    state.status = status;

    const repository = clean(
      status.repository || 'Not configured',
      300
    );

    const nodeVersion = clean(status.nodeVersion || '--', 100);

    setText('repoName', `Repository: ${repository}`);
    setText('modeLabel', `Mode: ${status.mode || 'unknown'}`);
    setText('runtimeLabel', `Node: ${nodeVersion}`);

    setText(
      'activeMetric',
      normalizeCount(status.activeTasks).toLocaleString()
    );

    setText(
      'completedMetric',
      normalizeCount(status.completedTasks).toLocaleString()
    );

    setText(
      'failedMetric',
      normalizeCount(status.failedTasks).toLocaleString()
    );

    setText(
      'totalMetric',
      normalizeCount(status.totalTasks).toLocaleString()
    );

    setText(
      'repositoryHealth',
      status.repositoryConfigured === true
        ? repository
        : 'Not configured'
    );

    setText(
      'executionMode',
      status.readOnly === true ? 'Read-only' : 'Restricted'
    );

    setText(
      'pythonHealth',
      status.pythonExecutable || 'Not reported'
    );

    setText(
      'nodeHealth',
      nodeVersion === '--' ? 'Not reported' : nodeVersion
    );

    const pill = $('healthPill');

    if (pill) {
      const online = String(status.status || '').toLowerCase() === 'online';

      pill.textContent = online
        ? 'Operational'
        : clean(status.status || 'Unavailable', 80);

      pill.className = `status-pill ${online ? 'good' : 'pending'}`;
    }
  }

  function renderConfig(config) {
    if (!isObject(config)) {
      throw new Error('Invalid configuration response.');
    }

    state.config = config;

    const container = $('capabilities');

    if (!container) return;

    container.replaceChildren();

    const features = isObject(config.features)
      ? config.features
      : {};

    const entries = Object.entries(features).slice(0, 100);

    if (!entries.length) {
      const message = document.createElement('p');

      message.className = 'muted';
      message.textContent = 'No capability metadata returned.';

      container.appendChild(message);
      return;
    }

    for (const [key, enabled] of entries) {
      const row = document.createElement('div');
      row.className = 'cap-row';

      const label = document.createElement('span');

      label.textContent = clean(
        key.replace(/([A-Z])/g, ' $1')
          .replace(/^./, (character) => character.toUpperCase()),
        100
      );

      const value = document.createElement('b');
      const active = enabled === true;

      value.className = active ? 'yes' : 'no';
      value.textContent = active ? 'Enabled' : 'Disabled';

      row.append(label, value);
      container.appendChild(row);
    }
  }

  function createCell(value, className = '') {
    const cell = document.createElement('td');

    if (className) {
      cell.className = className;
    }

    cell.textContent = clean(value, 1000);

    return cell;
  }

  function statusBadge(status) {
    const value = normalizeStatus(status);
    const badge = document.createElement('span');

    badge.className = `task-status ${value}`;
    badge.textContent = value;

    return badge;
  }

  function createActionButton(label, className, taskId) {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.dataset.id = taskId;

    return button;
  }

  function renderEmptyTasks(message) {
    const tbody = $('taskRows');

    if (!tbody) return;

    const row = document.createElement('tr');
    const cell = document.createElement('td');

    cell.colSpan = 6;
    cell.className = 'empty-state';
    cell.textContent = message;

    row.appendChild(cell);
    tbody.replaceChildren(row);
  }

  function renderTasks(tasks) {
    if (!Array.isArray(tasks)) {
      throw new Error('Invalid task list.');
    }

    state.tasks = tasks
      .filter((task) => isObject(task))
      .slice(0, CONFIG.maxTasks);

    const shown = state.filter === 'all'
      ? state.tasks
      : state.tasks.filter(
          (task) => normalizeStatus(task.status) === state.filter
        );

    setText(
      'historyCount',
      `${shown.length} task${shown.length === 1 ? '' : 's'}`
    );

    if (!shown.length) {
      renderEmptyTasks(
        'No tasks in this view. Run an operation above to get started.'
      );

      return;
    }

    const tbody = $('taskRows');

    if (!tbody) return;

    const fragment = document.createDocumentFragment();

    for (const task of shown) {
      const row = document.createElement('tr');

      const taskCell = document.createElement('td');
      const title = document.createElement('b');

      title.textContent = clean(
        task.label || task.type || 'Repository task',
        150
      );

      const description = document.createElement('small');

      description.textContent = clean(task.description || '', 200);

      taskCell.append(title, description);

      const id = isValidTaskId(task.id) ? task.id : '';

      const idCell = document.createElement('td');
      const code = document.createElement('code');

      code.textContent = id || 'Invalid task ID';
      idCell.appendChild(code);

      const createdCell = createCell(formatDate(task.createdAt));

      const statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge(task.status));

      const result = task.message ||
        (normalizeStatus(task.status) === 'completed'
          ? 'Completed successfully'
          : 'Awaiting result');

      const resultCell = createCell(
        displayValue(result, 180),
        'result-cell'
      );

      const actionCell = document.createElement('td');
      const actions = document.createElement('div');

      actions.className = 'row-actions';

      if (id) {
        actions.appendChild(
          createActionButton('View', 'mini-button view-task', id)
        );

        if (['queued', 'running'].includes(normalizeStatus(task.status))) {
          actions.appendChild(
            createActionButton('Cancel', 'mini-button danger cancel-task', id)
          );
        }
      }

      actionCell.appendChild(actions);

      row.append(
        taskCell,
        idCell,
        createdCell,
        statusCell,
        resultCell,
        actionCell
      );

      fragment.appendChild(row);
    }

    tbody.replaceChildren(fragment);
  }

  function normalizeTaskResponse(payload) {
    if (Array.isArray(payload.tasks)) {
      return payload.tasks;
    }

    throw new Error('Task API did not return a task array.');
  }

  async function refresh(silent = false) {
    if (state.refreshPromise) {
      return state.refreshPromise;
    }

    state.refreshPromise = (async () => {
      try {
        const [status, tasks, config] = await Promise.all([
          request('/status'),
          request('/tasks'),
          state.config
            ? Promise.resolve(state.config)
            : request('/config')
        ]);

        if (state.disposed) return false;

        renderStatus(status);
        renderTasks(normalizeTaskResponse(tasks));
        renderConfig(config);

        setConnection(true);

        return true;

      } catch (error) {
        if (!state.disposed) {
          setConnection(false, 'API disconnected');

          if (!silent) {
            toast(safeError(error), 'error');
          }
        }

        return false;

      } finally {
        state.refreshPromise = null;
      }
    })();

    return state.refreshPromise;
  }

  async function runTask(type, button) {
    if (!TASK_TYPES.has(type)) {
      toast('Operation is not in the approved task allowlist.', 'error');
      return;
    }

    if (state.activeSubmissions.has(type)) {
      toast('This operation is already being submitted.', 'info');
      return;
    }

    state.activeSubmissions.add(type);

    const originalText = button?.textContent || 'Run';

    if (button) {
      button.disabled = true;
      button.textContent = 'Queueing…';
    }

    try {
      const result = await request('/tasks', {
        method: 'POST',
        body: {
          type,
          readOnly: true
        }
      });

      toast(
        result.message || 'Task submitted to the agent.',
        'success'
      );

      await refresh(true);

    } catch (error) {
      toast(safeError(error), 'error');

    } finally {
      state.activeSubmissions.delete(type);

      if (button && button.isConnected) {
        button.disabled = false;
        button.textContent = originalText;
      }
    }
  }

  async function cancelTask(taskId) {
    if (!isValidTaskId(taskId)) {
      toast('Invalid task identifier.', 'error');
      return;
    }

    if (state.activeCancellations.has(taskId)) {
      return;
    }

    const task = state.tasks.find((item) => item.id === taskId);

    if (!task) {
      toast('Task not found.', 'error');
      return;
    }

    if (!['queued', 'running'].includes(normalizeStatus(task.status))) {
      toast('This task can no longer be cancelled.', 'info');
      return;
    }

    if (!window.confirm('Cancel this queued or running task?')) {
      return;
    }

    state.activeCancellations.add(taskId);

    try {
      const result = await request('/cancel', {
        method: 'POST',
        body: { taskId }
      });

      toast(
        result.message || 'Cancellation requested.',
        'success'
      );

      await refresh(true);

    } catch (error) {
      toast(safeError(error), 'error');

    } finally {
      state.activeCancellations.delete(taskId);
    }
  }

  function showTask(id) {
    if (!isValidTaskId(id)) return;

    const task = state.tasks.find((item) => item.id === id);

    if (!task) return;

    setText(
      'dialogTitle',
      task.label || task.type || 'Task details'
    );

    setText(
      'dialogMeta',
      `${id} · ${normalizeStatus(task.status)} · Created ${formatDate(task.createdAt)}` +
      (task.completedAt
        ? ` · Finished ${formatDate(task.completedAt)}`
        : '')
    );

    const output = [
      task.message
        ? displayValue(task.message, CONFIG.maxMessageLength)
        : '',
      task.output !== undefined
        ? displayValue(task.output, CONFIG.maxOutputLength)
        : 'No output was returned by this task.',
      task.exitCode !== null && task.exitCode !== undefined
        ? `Exit code: ${clean(task.exitCode, 30)}`
        : ''
    ].filter(Boolean).join('\n\n');

    setText('dialogOutput', output, CONFIG.maxOutputLength);

    const dialog = $('taskDialog');

    if (!dialog) return;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeDialog() {
    const dialog = $('taskDialog');

    if (!dialog) return;

    if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  function toggleCapabilities() {
    const container = $('capabilities');
    const button = $('configBtn');

    if (!container || !button) return;

    container.hidden = !container.hidden;

    button.textContent = container.hidden
      ? 'View enabled capabilities'
      : 'Hide enabled capabilities';

    button.setAttribute('aria-expanded', String(!container.hidden));
  }

  function bind() {
    document.querySelectorAll('.run-task').forEach((button) => {
      button.addEventListener('click', () => {
        runTask(button.dataset.task, button);
      });
    });

    $('refreshBtn')?.addEventListener('click', () => refresh(false));

    $('configBtn')?.addEventListener('click', toggleCapabilities);

    $('clearFilterBtn')?.addEventListener('click', () => {
      state.filter = 'all';
      renderTasks(state.tasks);
    });

    $('closeDialog')?.addEventListener('click', closeDialog);
    $('dialogDone')?.addEventListener('click', closeDialog);

    $('copyOutput')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(
          $('dialogOutput')?.textContent || ''
        );

        toast('Task output copied.', 'success');

      } catch {
        toast('Clipboard access is unavailable.', 'error');
      }
    });

    $('taskRows')?.addEventListener('click', (event) => {
      const button = event.target.closest('button');

      if (!button) return;

      const id = button.dataset.id;

      if (button.classList.contains('view-task')) {
        showTask(id);
      }

      if (button.classList.contains('cancel-task')) {
        cancelTask(id);
      }
    });

    $('taskDialog')?.addEventListener('click', (event) => {
      if (event.target === $('taskDialog')) {
        closeDialog();
      }
    });

    $('taskDialog')?.addEventListener('cancel', closeDialog);
  }

  function startPolling() {
    stopPolling();

    state.pollTimer = window.setInterval(() => {
      if (
        !state.disposed &&
        document.visibilityState === 'visible'
      ) {
        refresh(true);
      }
    }, CONFIG.pollInterval);
  }

  function stopPolling() {
    if (state.pollTimer) {
      window.clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  function initialize() {
    if (state.initialized) return;

    state.initialized = true;

    bind();
    refresh(false);
    startPolling();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refresh(true);
      }
    });

    window.addEventListener('pagehide', () => {
      state.disposed = true;

      stopPolling();

      if (state.toastTimer) {
        window.clearTimeout(state.toastTimer);
        state.toastTimer = null;
      }
    }, { once: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      initialize,
      { once: true }
    );
  } else {
    initialize();
  }
})();
