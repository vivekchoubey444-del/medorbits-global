
'use strict';

(() => {
  const API = '/api/agent';

  const REQUEST_TIMEOUT_MS = 20000;
  const POLL_INTERVAL_MS = 4000;
  const MAX_RESPONSE_BYTES = 1024 * 1024;
  const MAX_TASKS = 500;
  const MAX_TASK_ID_LENGTH = 128;

  const $ = (id) => document.getElementById(id);

  const state = {
    tasks: [],
    config: null,
    status: null,
    filter: 'all',
    polling: false,
    refreshPromise: null,
    toastTimer: null,
    pollTimer: null,
    activeSubmissions: new Set()
  };

  const ALLOWED_ENDPOINTS = new Set([
    '/status',
    '/tasks',
    '/config',
    '/cancel'
  ]);

  const VALID_TASK_STATUSES = new Set([
    'queued',
    'running',
    'completed',
    'failed',
    'cancelled'
  ]);

  const VALID_TASK_TYPES = new Set([
    'validate',
    'audit',
    'check',
    'catalog'
  ]);

  function escapeText(value, max = 500) {
    return String(value ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .slice(0, max);
  }

  function safeError(error) {
    return escapeText(error?.message || 'An unexpected error occurred.', 240);
  }

  function displayValue(value, max = 10000) {
    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'string') {
      return escapeText(value, max);
    }

    try {
      return escapeText(JSON.stringify(value, null, 2), max);
    } catch {
      return '[Value could not be displayed]';
    }
  }

  function dateText(value) {
    if (!value) return '--';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '--';
    }

    return date.toLocaleString();
  }

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return prototype === Object.prototype || prototype === null;
  }

  function validTaskId(value) {
    return (
      typeof value === 'string' &&
      value.length > 0 &&
      value.length <= MAX_TASK_ID_LENGTH &&
      /^[a-zA-Z0-9._:-]+$/.test(value)
    );
  }

  function normalizeStatus(value) {
    const status = String(value || 'unknown').toLowerCase();

    return VALID_TASK_STATUSES.has(status) ? status : 'unknown';
  }

  function normalizeCount(value) {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
      return 0;
    }

    return Math.floor(number);
  }

  function setText(id, value) {
    const element = $(id);

    if (element) {
      element.textContent = escapeText(value, 1000);
    }
  }

  function toast(message, kind = 'info') {
    const element = $('toast');

    if (!element) return;

    element.textContent = escapeText(message, 240);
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

  async function request(path, options = {}) {
    if (!ALLOWED_ENDPOINTS.has(path)) {
      throw new Error('This API endpoint is not permitted.');
    }

    const method = options.method || 'GET';

    if (!['GET', 'POST'].includes(method)) {
      throw new Error('Unsupported API method.');
    }

    const controller = new AbortController();

    const timeout = window.setTimeout(() => {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    let body;

    if (options.body !== undefined) {
      try {
        body = JSON.stringify(options.body);
      } catch {
        window.clearTimeout(timeout);
        throw new Error('Request data could not be serialized.');
      }
    }

    try {
      const response = await fetch(`${API}${path}`, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          ...(body !== undefined
            ? { 'Content-Type': 'application/json' }
            : {})
        },
        body,
        signal: controller.signal
      });

      const contentType = response.headers.get('content-type') || '';

      if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(
          response.ok
            ? 'The API returned an unexpected response format.'
            : `API request failed (${response.status}).`
        );
      }

      const contentLength = Number(
        response.headers.get('content-length') || 0
      );

      if (contentLength > MAX_RESPONSE_BYTES) {
        throw new Error('The API response exceeded the permitted size.');
      }

      const responseText = await response.text();

      if (responseText.length > MAX_RESPONSE_BYTES) {
        throw new Error('The API response exceeded the permitted size.');
      }

      let payload;

      try {
        payload = JSON.parse(responseText);
      } catch {
        throw new Error('The API returned invalid JSON.');
      }

      if (!response.ok) {
        const message = isPlainObject(payload)
          ? payload.error || payload.message
          : null;

        throw new Error(
          escapeText(message || `API request failed (${response.status}).`, 240)
        );
      }

      if (!isPlainObject(payload)) {
        throw new Error('The API returned an invalid response object.');
      }

      return payload;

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
      element.className = `connection ${online ? 'online' : 'offline'}`;

      const labelElement = element.querySelector('span');

      if (labelElement) {
        labelElement.textContent =
          label || (online ? 'API connected' : 'API offline');
      }
    }

    setText('apiHealth', online ? 'Connected' : 'Unavailable');
  }

  function renderStatus(status) {
    if (!isPlainObject(status)) {
      throw new Error('The status API returned invalid data.');
    }

    state.status = status;

    const repository = escapeText(status.repository || 'not configured', 300);
    const mode = escapeText(status.mode || 'unknown', 100);
    const nodeVersion = escapeText(status.nodeVersion || '--', 100);

    setText('repoName', `Repository: ${repository}`);
    setText('modeLabel', `Mode: ${mode}`);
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
      status.repositoryConfigured
        ? repository
        : 'Not configured'
    );

    setText(
      'executionMode',
      status.readOnly === true
        ? 'Read-only'
        : 'Restricted'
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
        : escapeText(status.status || 'Unavailable', 80);

      pill.className = `status-pill ${online ? 'good' : 'pending'}`;
    }
  }

  function renderConfig(config) {
    if (!isPlainObject(config)) {
      throw new Error('The configuration API returned invalid data.');
    }

    state.config = config;

    const container = $('capabilities');

    if (!container) return;

    container.replaceChildren();

    const features = isPlainObject(config.features)
      ? config.features
      : {};

    const entries = Object.entries(features).slice(0, 100);

    if (entries.length === 0) {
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

      label.textContent = escapeText(
        key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        100
      );

      const value = document.createElement('b');
      const isEnabled = enabled === true;

      value.className = isEnabled ? 'yes' : 'no';
      value.textContent = isEnabled ? 'Enabled' : 'Disabled';

      row.append(label, value);
      container.appendChild(row);
    }
  }

  function statusBadge(status) {
    const value = normalizeStatus(status);

    const badge = document.createElement('span');

    badge.className = `task-status ${value}`;
    badge.textContent = value;

    return badge;
  }

  function createCell(value, className = '') {
    const cell = document.createElement('td');

    if (className) {
      cell.className = className;
    }

    cell.textContent = escapeText(value, 1000);

    return cell;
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
      throw new Error('The task API returned an invalid task list.');
    }

    state.tasks = tasks
      .filter((task) => isPlainObject(task))
      .slice(0, MAX_TASKS);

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

      title.textContent = escapeText(
        task.label || task.type || 'Repository task',
        150
      );

      const description = document.createElement('small');

      description.textContent = escapeText(task.description || '', 200);

      taskCell.append(title, description);

      const id = validTaskId(task.id) ? task.id : '';

      const idCell = document.createElement('td');
      const code = document.createElement('code');

      code.textContent = id || 'Invalid task ID';
      idCell.appendChild(code);

      const createdCell = createCell(dateText(task.createdAt));

      const statusCell = document.createElement('td');
      statusCell.appendChild(statusBadge(task.status));

      const result = task.message ||
        (normalizeStatus(task.status) === 'completed'
          ? 'Completed successfully'
          : 'Awaiting result');

      const resultCell = createCell(displayValue(result, 180), 'result-cell');

      const actionCell = document.createElement('td');
      const actions = document.createElement('div');

      actions.className = 'row-actions';

      if (id) {
        actions.appendChild(
          createActionButton('View', 'mini-button view-task', id)
        );

        const status = normalizeStatus(task.status);

        if (status === 'queued' || status === 'running') {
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

    if (Array.isArray(payload)) {
      return payload;
    }

    throw new Error('The task API did not return a task array.');
  }

  async function refresh(silent = false) {
    if (state.refreshPromise) {
      return state.refreshPromise;
    }

    state.polling = true;

    state.refreshPromise = (async () => {
      try {
        const [status, tasks, config] = await Promise.all([
          request('/status'),
          request('/tasks'),
          state.config
            ? Promise.resolve(state.config)
            : request('/config')
        ]);

        renderStatus(status);
        renderTasks(normalizeTaskResponse(tasks));
        renderConfig(config);

        setConnection(true);

        return true;

      } catch (error) {
        setConnection(false, 'API disconnected');

        if (!silent) {
          toast(safeError(error), 'error');
        }

        return false;

      } finally {
        state.polling = false;
        state.refreshPromise = null;
      }
    })();

    return state.refreshPromise;
  }

  async function runTask(type, button) {
    if (!VALID_TASK_TYPES.has(type)) {
      toast('This task is not in the approved frontend allowlist.', 'error');
      return;
    }

    if (state.activeSubmissions.has(type)) {
      toast('This operation is already being submitted.', 'info');
      return;
    }

    state.activeSubmissions.add(type);

    let originalText = '';

    if (button) {
      button.disabled = true;
      originalText = button.textContent;
      button.textContent = 'Queueing…';
    }

    try {
      const result = await request('/tasks', {
        method: 'POST',
        body: {
          type,
          task: type,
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

      if (button) {
        button.disabled = false;
        button.textContent = originalText || 'Run';
      }
    }
  }

  async function cancelTask(taskId) {
    if (!validTaskId(taskId)) {
      toast('Invalid task identifier.', 'error');
      return;
    }

    const task = state.tasks.find((item) => item.id === taskId);

    if (!task) {
      toast('The requested task was not found.', 'error');
      return;
    }

    const status = normalizeStatus(task.status);

    if (!['queued', 'running'].includes(status)) {
      toast('This task can no longer be cancelled.', 'info');
      return;
    }

    if (!window.confirm('Cancel this queued or running task?')) {
      return;
    }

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
    }
  }

  function showTask(id) {
    if (!validTaskId(id)) return;

    const task = state.tasks.find((item) => item.id === id);

    if (!task) return;

    setText(
      'dialogTitle',
      task.label || task.type || 'Task details'
    );

    setText(
      'dialogMeta',
      `${task.id} · ${normalizeStatus(task.status)} · Created ${dateText(task.createdAt)}` +
      (task.completedAt
        ? ` · Finished ${dateText(task.completedAt)}`
        : '')
    );

    const output = [
      task.message ? displayValue(task.message, 10000) : '',
      task.output !== undefined
        ? displayValue(task.output, 50000)
        : 'No output was returned by this task.',
      task.exitCode !== null && task.exitCode !== undefined
        ? `Exit code: ${escapeText(task.exitCode, 30)}`
        : ''
    ].filter(Boolean).join('\n\n');

    setText('dialogOutput', output);

    const dialog = $('taskDialog');

    if (!dialog) return;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        dialog.showModal();
      }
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

    button.setAttribute(
      'aria-expanded',
      String(!container.hidden)
    );
  }

  function bind() {
    document.querySelectorAll('.run-task').forEach((button) => {
      button.addEventListener('click', () => {
        runTask(button.dataset.task, button);
      });
    });

    $('refreshBtn')?.addEventListener('click', () => {
      refresh(false);
    });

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
        toast(
          'Clipboard access is unavailable in this browser.',
          'error'
        );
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

    $('taskDialog')?.addEventListener('cancel', () => {
      closeDialog();
    });
  }

  function startPolling() {
    if (state.pollTimer) {
      window.clearInterval(state.pollTimer);
    }

    state.pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refresh(true);
      }
    }, POLL_INTERVAL_MS);
  }

  function initialize() {
    bind();
    refresh(false);
    startPolling();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refresh(true);
      }
    });

    window.addEventListener('pagehide', () => {
      if (state.pollTimer) {
        window.clearInterval(state.pollTimer);
        state.pollTimer = null;
      }

      if (state.toastTimer) {
        window.clearTimeout(state.toastTimer);
        state.toastTimer = null;
      }
    }, { once: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }

})();
