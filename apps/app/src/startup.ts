// The API, Angular and the translation bundles may all be unavailable here.
const copy = {
  ru: {
    slow: 'Renwu загружается дольше обычного',
    failed: 'Не удалось открыть Renwu',
    hint: 'Проверьте подключение к сети и попробуйте ещё раз.',
    retry: 'Перезагрузить страницу',
  },
  en: {
    slow: 'Renwu is taking longer than usual',
    failed: 'Could not open Renwu',
    hint: 'Check your connection and try again.',
    retry: 'Reload page',
  },
  zh: {
    slow: 'Renwu 加载时间比平时长',
    failed: '无法打开 Renwu',
    hint: '请检查网络连接，然后重试。',
    retry: '重新加载页面',
  },
};

function showStartupStatus(status: 'failed' | 'slow') {
  const host = document.querySelector('.preloader:not(.fade-out)');
  if (!host) return;
  const language = navigator.language.split('-')[0];
  const lang = language === 'ru' || language === 'zh' ? language : 'en';
  const strings = copy[lang];
  const panel = document.createElement('section');
  panel.lang = lang;
  panel.className = 'startup-status';
  panel.setAttribute('role', status === 'failed' ? 'alert' : 'status');
  const logo = document.createElement('img');
  logo.src = 'assets/icons/icon-transparent.png';
  logo.alt = '';
  const heading = document.createElement('h1');
  heading.textContent = strings[status];
  const description = document.createElement('p');
  description.textContent = strings.hint;
  const retry = document.createElement('a');
  retry.href = window.location.href;
  retry.textContent = strings.retry;
  // A link to a URL with a fragment would otherwise just scroll to the anchor.
  retry.addEventListener('click', (event) => {
    event.preventDefault();
    window.location.reload();
  });
  panel.append(logo, heading, description, retry);
  host.replaceChildren(panel);
  if (status === 'failed') retry.focus();
}

export async function watchStartup(startup: Promise<unknown>): Promise<void> {
  const slow = window.setTimeout(() => showStartupStatus('slow'), 15000);
  try {
    await startup;
  } catch (error) {
    console.error(error);
    showStartupStatus('failed');
  } finally {
    window.clearTimeout(slow);
  }
}
