/* ========================================
   Blue Archive Blog — PJAX 无刷新导航
   保持音乐播放器、Header、Sidebar、Footer 不刷新
   仅替换 .page-main 内容区
   ======================================== */

(function () {
  'use strict';

  // ========== 配置 ==========
  var SELECTORS = {
    // 持久化容器（不参与替换，但可能需要更新内部状态）
    persistent: [
      '.ba-navbar',
      '.ba-footer',
      '#player-container', // 音乐播放器容器（由 meting-js 生成）
      'meting-js',         // meting-js 标签本身
      'script[src*="APlayer"]',
      'script[src*="Meting"]',
      'link[href*="APlayer"]'
    ],
    // 主内容替换区域（包含 hero banner + page-with-sidebar）
    mainContent: '#pjax-container',
    // 需要更新的 meta 标签
    metaTags: [
      'title',
      'meta[name="description"]',
      'meta[property="og:title"]',
      'meta[property="og:description"]',
      'meta[property="og:url"]',
      'meta[property="og:image"]',
      'link[rel="canonical"]'
    ],
    // 需要排除的链接（不触发 PJAX）
    excludeSelectors: [
      'a[target="_blank"]',
      'a[href^="mailto:"]',
      'a[href^="tel:"]',
      'a[href^="javascript:"]',
      'a[download]',
      'a.no-pjax',
      '.ba-nav-link[target="_blank"]', // 副站链接
      'a[href*="github.com"]',
      'a[href*="bilibili.com"]',
      'a[href*="youtube.com"]'
    ]
  };

  // ========== 状态 ==========
  var state = {
    isTransitioning: false,
    currentUrl: window.location.href,
    scrollPos: 0,
    apPlayer: null // APlayer 实例引用
  };

  // ========== 工具函数 ==========
  function matchesSelector(el, selectors) {
    if (!el) return false;
    return selectors.some(function (sel) {
      try {
        return el.matches(sel);
      } catch (e) {
        return false;
      }
    });
  }

  function closestMatch(el, selectors) {
    while (el && el !== document.body) {
      if (matchesSelector(el, selectors)) return el;
      el = el.parentElement;
    }
    return null;
  }

  function parseHTML(html) {
    var parser = new DOMParser();
    return parser.parseFromString(html, 'text/html');
  }

  function getMainContent(doc) {
    var main = doc.querySelector(SELECTORS.mainContent);
    return main ? main.innerHTML : '';
  }

  function getTitle(doc) {
    var titleEl = doc.querySelector('title');
    return titleEl ? titleEl.textContent : '';
  }

  function updateMetaTags(doc) {
    SELECTORS.metaTags.forEach(function (selector) {
      var newEl = doc.querySelector(selector);
      var oldEl = document.querySelector(selector);
      if (newEl && oldEl) {
        // 处理不同属性
        if (selector === 'title') {
          document.title = newEl.textContent;
        } else if (newEl.hasAttribute('property')) {
          oldEl.setAttribute('content', newEl.getAttribute('content'));
        } else if (newEl.hasAttribute('name')) {
          oldEl.setAttribute('content', newEl.getAttribute('content'));
        } else if (newEl.hasAttribute('href')) {
          oldEl.setAttribute('href', newEl.getAttribute('href'));
        }
      } else if (newEl && !oldEl) {
        // 新增的 meta 标签（如 canonical）
        var clone = newEl.cloneNode(true);
        document.head.appendChild(clone);
      }
    });
  }

  function updateBodyClass(doc) {
    var newBodyClass = doc.body.className;
    document.body.className = newBodyClass;
  }

  // ========== APlayer / Meting 保护 ==========
  function saveAPlayerReference() {
    // meting-js 创建的 APlayer 实例通常挂在 window.aplayers 数组中
    if (window.aplayers && window.aplayers.length) {
      state.apPlayer = window.aplayers[0];
      // 确保播放器容器不被移动
      var container = document.querySelector('.aplayer.aplayer-fixed');
      if (container && !container.id) {
        container.id = 'player-container';
      }
    }
  }

  function restoreAPlayer() {
    // APlayer 固定模式下会自动附加到 body，通常不需要特殊恢复
    // 但如果 DOM 被破坏，尝试重新初始化
    if (window.aplayers && window.aplayers.length) {
      window.aplayers.forEach(function (ap) {
        if (ap.container && !document.body.contains(ap.container)) {
          document.body.appendChild(ap.container);
        }
      });
    }
  }

  // ========== 组件重新初始化 ==========
  function reinitComponents() {
    // 1. 恢复 APlayer
    restoreAPlayer();

    // 2. 重新初始化搜索（如果在搜索页）
    if (typeof window.initSearch === 'function') {
      window.initSearch();
    }

    // 3. 重新初始化 B站动态（侧边栏）
    if (typeof window.initSidebarDynamics === 'function') {
      window.initSidebarDynamics();
    }

    // 4. 重新初始化认证状态
    if (typeof window.xfLoginRefresh === 'function') {
      window.xfLoginRefresh();
    }

    // 5. 重新初始化文章页特有功能（代码高亮、图片灯箱等）
    if (typeof window.initPostFeatures === 'function') {
      window.initPostFeatures();
    }

    // 6. 重新初始化 Hero 打字机效果（首页/列表页）
    if (typeof window.initTypewriter === 'function') {
      window.initTypewriter();
    }

    // 7. 重新初始化文章页 Hero 随机背景
    if (typeof window.initHeroPostBg === 'function') {
      window.initHeroPostBg();
    }

    // 8. 重新初始化 Giscus 评论
    reinitGiscus();

    // 9. 重新绑定导航高亮
    updateNavActive();

    // 10. 触发自定义事件，供其他脚本监听
    document.dispatchEvent(new CustomEvent('pjax:complete', { detail: { url: state.currentUrl } }));
  }

  // ========== Giscus 评论重新初始化 ==========
  function reinitGiscus() {
    var giscusContainer = document.querySelector('.ba-giscus');
    if (!giscusContainer) return;

    // 移除旧的 iframe（如果存在）
    var oldIframe = giscusContainer.querySelector('iframe');
    if (oldIframe) {
      oldIframe.remove();
    }
    // 移除旧的 script 标签（如果存在）
    var oldScript = giscusContainer.querySelector('script[src*="giscus"]');
    if (oldScript) {
      oldScript.remove();
    }

    // 重新创建 giscus script 标签
    var script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.setAttribute('data-repo', 'xfcnl/xfcnl.github.io');
    script.setAttribute('data-repo-id', 'R_kgDORKpEPA');
    script.setAttribute('data-category', 'General');
    script.setAttribute('data-category-id', 'DIC_kwDORKpEPM4C3Lg_');
    script.setAttribute('data-mapping', 'og:title');
    script.setAttribute('data-strict', '0');
    script.setAttribute('data-reactions-enabled', '1');
    script.setAttribute('data-emit-metadata', '0');
    script.setAttribute('data-input-position', 'top');
    script.setAttribute('data-theme', 'dark_high_contrast');
    script.setAttribute('data-lang', 'zh-CN');
    script.setAttribute('data-loading', 'lazy');
    script.setAttribute('crossorigin', 'anonymous');
    script.async = true;
    giscusContainer.appendChild(script);

    // 监听 iframe 加载完成后移除内联 height，允许 CSS 控制自适应高度
    var observer = new MutationObserver(function () {
      var iframe = giscusContainer.querySelector('.giscus-frame');
      if (iframe && iframe.style.height) {
        iframe.style.height = ''; // 清除内联 height，由 min-height + 内容撑开
        observer.disconnect();
      }
    });
    observer.observe(giscusContainer, { childList: true, subtree: true });
    // 5 秒后自动断开，防止内存泄漏
    setTimeout(function () { observer.disconnect(); }, 5000);
  }

  function updateNavActive() {
    var path = window.location.pathname.replace(/\/$/, '');
    document.querySelectorAll('.ba-nav-links .ba-nav-link').forEach(function (link) {
      var href = link.getAttribute('href');
      link.style.color = '';
      link.style.background = '';
      if (href === '/' && (path === '' || path === '/')) {
        link.style.color = 'var(--ba-primary-hover)';
      } else if (href !== '/' && path.startsWith(href)) {
        link.style.color = 'var(--ba-primary-hover)';
        link.style.background = 'var(--ba-glass-bg)';
      }
    });
  }

  // ========== 滚动位置管理 ==========
  function saveScrollPos() {
    state.scrollPos = window.scrollY || document.documentElement.scrollTop;
  }

  function restoreScrollPos() {
    window.scrollTo(0, state.scrollPos);
  }

  function scrollToTop() {
    window.scrollTo(0, 0);
  }

  // ========== UI 辅助函数 ==========
  function closeMobileMenu() {
    var navToggle = document.getElementById('navToggle');
    var navLinks = document.getElementById('navLinks');
    if (navToggle && navLinks && navLinks.classList.contains('show')) {
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.classList.remove('active');
      navLinks.classList.remove('show');
      document.body.style.overflow = '';
    }
  }

  function clearNavSearch() {
    var searchInput = document.querySelector('.ba-nav-search-input');
    if (searchInput) {
      searchInput.value = '';
    }
  }

  // ========== 进度条 / 加载指示器 ==========
  var progressBar = null;

  function createProgressBar() {
    if (progressBar) return progressBar;
    progressBar = document.createElement('div');
    progressBar.id = 'pjax-progress';
    progressBar.style.cssText =
      'position:fixed;top:0;left:0;height:3px;background:var(--ba-primary);' +
      'z-index:9999;width:0%;transition:width 0.2s ease,opacity 0.3s ease;' +
      'opacity:0;pointer-events:none;box-shadow:0 0 10px var(--ba-primary);';
    document.body.appendChild(progressBar);
    return progressBar;
  }

  function showProgress(percent) {
    var bar = createProgressBar();
    bar.style.opacity = '1';
    bar.style.width = percent + '%';
  }

  function hideProgress() {
    if (progressBar) {
      progressBar.style.width = '100%';
      setTimeout(function () {
        progressBar.style.opacity = '0';
        progressBar.style.width = '0%';
      }, 300);
    }
  }

  // ========== 核心 PJAX 逻辑 ==========
  function fetchPage(url, options) {
    options = options || {};
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.setRequestHeader('X-PJAX', 'true');
      xhr.setRequestHeader('X-PJAX-Container', SELECTORS.mainContent.replace('.', ''));

      xhr.onprogress = function (e) {
        if (e.lengthComputable) {
          showProgress((e.loaded / e.total) * 100);
        } else {
          showProgress(50); // 不可知长度时显示 50%
        }
      };

      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(xhr.responseText);
        } else {
          reject(new Error('HTTP ' + xhr.status));
        }
      };

      xhr.onerror = function () {
        reject(new Error('Network error'));
      };

      xhr.send();
    });
  }

  function doPjax(url, options) {
    options = options || {};
    if (state.isTransitioning) return Promise.reject(new Error('Already transitioning'));
    if (url === state.currentUrl && !options.force) return Promise.resolve();

    state.isTransitioning = true;
    saveAPlayerReference(); // 保存播放器引用
    saveScrollPos();

    return fetchPage(url)
      .then(function (html) {
        var doc = parseHTML(html);

        // 更新 title 和 meta
        document.title = getTitle(doc);
        updateMetaTags(doc);
        updateBodyClass(doc);

        // 替换主内容区
        var mainContent = document.querySelector(SELECTORS.mainContent);
        var newContent = getMainContent(doc);
        if (mainContent && newContent) {
          mainContent.innerHTML = newContent;
        }

        // 更新 URL
        if (!options.replace) {
          history.pushState({ pjax: true, url: url }, '', url);
        } else {
          history.replaceState({ pjax: true, url: url }, '', url);
        }
        state.currentUrl = url;

        // 关闭移动端菜单（如果打开）
        closeMobileMenu();

        // 清除导航栏搜索输入
        clearNavSearch();

        // 重新初始化组件
        reinitComponents();

        // 滚动处理
        if (options.scrollToTop !== false) {
          scrollToTop();
        } else {
          restoreScrollPos();
        }

        hideProgress();
        state.isTransitioning = false;
        return true;
      })
      .catch(function (err) {
        console.error('[PJAX] 导航失败:', err);
        hideProgress();
        state.isTransitioning = false;
        // 降级：普通跳转
        window.location.href = url;
        return false;
      });
  }

  // ========== 事件绑定 ==========
  function shouldHandleLink(link) {
    if (!link || link.tagName !== 'A') return false;
    var href = link.getAttribute('href');
    if (!href) return false;

    // 排除外部链接、锚点、特殊协议
    if (href.startsWith('#')) return false;
    if (href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return false;
    if (link.hasAttribute('target') && link.target === '_blank') return false;
    if (link.hasAttribute('download')) return false;
    if (matchesSelector(link, SELECTORS.excludeSelectors)) return false;

    // 只处理同源链接
    try {
      var linkUrl = new URL(href, window.location.origin);
      var currentUrl = new URL(window.location.href);
      if (linkUrl.origin !== currentUrl.origin) return false;
    } catch (e) {
      return false;
    }

    return true;
  }

  function onLinkClick(e) {
    var link = closestMatch(e.target, ['a']);
    if (!link || !shouldHandleLink(link)) return;

    // 中键、Ctrl/Cmd+点击、Shift+点击 -> 让浏览器默认处理
    if (e.which === 2 || e.metaKey || e.ctrlKey || e.shiftKey) return;

    e.preventDefault();
    doPjax(link.href);
  }

  function onPopState(e) {
    if (e.state && e.state.pjax) {
      state.isTransitioning = true;
      saveAPlayerReference();
      fetchPage(e.state.url)
        .then(function (html) {
          var doc = parseHTML(html);
          document.title = getTitle(doc);
          updateMetaTags(doc);
          updateBodyClass(doc);

          var mainContent = document.querySelector(SELECTORS.mainContent);
          var newContent = getMainContent(doc);
          if (mainContent && newContent) {
            mainContent.innerHTML = newContent;
          }

          state.currentUrl = e.state.url;
          reinitComponents();
          restoreScrollPos();
          hideProgress();
          state.isTransitioning = false;
        })
        .catch(function () {
          window.location.href = e.state.url;
        });
    }
  }

  // ========== 初始化 ==========
  function init() {
    // 保存初始 APlayer 引用
    saveAPlayerReference();

    // 绑定链接点击（事件委托）
    document.addEventListener('click', onLinkClick, true);

    // 监听浏览器前进/后退
    window.addEventListener('popstate', onPopState);

    // 标记初始状态
    history.replaceState({ pjax: true, url: state.currentUrl }, '', state.currentUrl);

    console.log('[PJAX] 初始化完成，音乐播放器将持久化运行 ♪');
  }

  // DOM 就绪后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ========== 暴露全局 API ==========
  window.pjax = {
    navigate: doPjax,
    refresh: function () {
      return doPjax(state.currentUrl, { force: true, replace: true });
    },
    getState: function () {
      return state;
    }
  };
})();