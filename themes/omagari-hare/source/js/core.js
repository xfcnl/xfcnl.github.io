/* ========================================
   Blue Archive Blog — Core JS
   功能：动态fetch、移动端菜单、友链表单、侧边栏B站动态、认证状态
   ======================================== */

// ---- Auth 状态检查与渲染 ----
(function () {
  var API_BASE = window.XF_LOGIN_API || 'https://api.xfchannel.top';
  var AUTH_STORAGE_KEY = 'xf_login_auth';
  var AUTH_TTL = 5 * 60 * 1000; // 5 分钟缓存

  function getStoredAuth() {
    try {
      var data = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
      if (data && data.expires && Date.now() < data.expires) {
        return data.user;
      }
    } catch (e) {}
    return null;
  }

  function setStoredAuth(user) {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
        user: user,
        expires: Date.now() + AUTH_TTL
      }));
    } catch (e) {}
  }

  function clearStoredAuth() {
    try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch (e) {}
  }

  var checkVersion = 0;
  var outsideClick;
  function renderAuth(user) {
    var desktopEl = document.getElementById('navAuthDesktop');
    var mobileEl = document.getElementById('navAuthMobile');
    if (!desktopEl && !mobileEl) return;

    var html = '';
    if (user) {
      var avatar = user.avatar_url || user.avatarUrl || 'https://cdn.jsdelivr.net/gh/xfcnl/ba-assets@main/avatar/default.jpg';
      var name = user.display_name || user.displayName || user.username || '用户';
      html = '\
        <div class="ba-auth-user" data-auth-user>\
          <img src="' + avatar + '" alt="' + name + '" class="ba-auth-avatar" />\
          <span class="ba-auth-name">' + name + '</span>\
          <i class="fas fa-chevron-down ba-auth-chevron"></i>\
          <div class="ba-auth-dropdown" data-auth-dropdown>\
            <a href="https://auth.xfchannel.top/" class="ba-auth-dropdown-item" target="_blank" rel="noopener"><i class="fas fa-user"></i> 个人主页</a>\
            <a href="https://auth.xfchannel.top/settings" class="ba-auth-dropdown-item" target="_blank" rel="noopener"><i class="fas fa-cog"></i> 设置</a>\
            <hr class="ba-auth-divider" />\
            <button class="ba-auth-dropdown-item ba-auth-logout" data-auth-logout><i class="fas fa-sign-out-alt"></i> 退出登录</button>\
          </div>\
        </div>';
    } else {
      html = '\
        <div class="ba-auth-guest">\
          <a href="https://auth.xfchannel.top/login" class="ba-auth-btn ba-auth-login" target="_blank" rel="noopener"><i class="fas fa-sign-in-alt"></i> 登录</a>\
          <a href="https://auth.xfchannel.top/register" class="ba-auth-btn ba-auth-register" target="_blank" rel="noopener"><i class="fas fa-user-plus"></i> 注册</a>\
        </div>';
    }

    if (outsideClick) {
      document.removeEventListener('click', outsideClick);
      outsideClick = null;
    }
    if (desktopEl) desktopEl.innerHTML = html;
    if (mobileEl) mobileEl.innerHTML = html;

    // 不设置 inline display，交由 CSS 媒体查询控制：
    // - .ba-nav-auth-desktop 桌面端显示，移动端隐藏
    // - .ba-nav-auth-mobile 默认隐藏，仅在 .ba-nav-links.show 时显示

    // 绑定下拉菜单事件（桌面端和移动端各自绑定）
    bindDropdownEvents(desktopEl, true);   // 桌面端：absolute 定位 + 动画
    bindDropdownEvents(mobileEl, false);   // 移动端：static 定位 + .show class
  }

  function bindDropdownEvents(container, isDesktop) {
    if (!container) return;
    var userEl = container.querySelector('[data-auth-user]');
    var dropdown = container.querySelector('[data-auth-dropdown]');
    var logoutBtn = container.querySelector('[data-auth-logout]');
    if (!userEl || !dropdown) return;

    var isOpen = false;

    if (isDesktop) {
      // 桌面端：absolute 定位 + opacity/transform 动画
      function openDropdown() {
        dropdown.style.display = 'block';
        dropdown.style.pointerEvents = 'auto';
        requestAnimationFrame(function() {
          dropdown.style.opacity = '1';
          dropdown.style.transform = 'translateY(0)';
        });
        isOpen = true;
      }
      function closeDropdown() {
        dropdown.style.opacity = '0';
        dropdown.style.transform = 'translateY(-10px)';
        dropdown.style.pointerEvents = 'none';
        setTimeout(function() { dropdown.style.display = 'none'; }, 200);
        isOpen = false;
      }
      function toggleDropdown() { isOpen ? closeDropdown() : openDropdown(); }

      userEl.addEventListener('click', function(e) {
        if (!e.target.closest('.ba-auth-dropdown')) toggleDropdown();
      });

      outsideClick = function(e) {
        if (isOpen && !userEl.contains(e.target)) closeDropdown();
      };
      document.addEventListener('click', outsideClick);
    } else {
      // 移动端：static 定位 + .show class 切换
      function toggleDropdown() {
        isOpen = !isOpen;
        dropdown.classList.toggle('show', isOpen);
        var chevron = userEl.querySelector('.ba-auth-chevron');
        if (chevron) chevron.style.transform = isOpen ? 'rotate(180deg)' : '';
      }

      userEl.addEventListener('click', function(e) {
        if (!e.target.closest('.ba-auth-dropdown')) toggleDropdown();
      });

      // 移动端不需要点击外部关闭，因为下拉菜单在抽屉内部
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', function() {
        ++checkVersion;
        clearStoredAuth();
        // 调用登出 API
        fetch(API_BASE + '/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(function() {});
        renderAuth(null);
      });
    }
  }

  async function checkAuth() {
    var version = ++checkVersion;
    // 先用缓存渲染
    var cached = getStoredAuth();
    if (cached) renderAuth(cached);

    // 再请求 API 验证
    try {
      var res = await fetch(API_BASE + '/api/auth/me', {
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      });
      if (version !== checkVersion) return;
      if (res.ok) {
        var data = await res.json();
        if (version !== checkVersion) return;
        if (data.success && data.data && data.data.user) {
          setStoredAuth(data.data.user);
          renderAuth(data.data.user);
        } else {
          clearStoredAuth();
          renderAuth(null);
        }
      } else if (res.status === 401) {
        clearStoredAuth();
        renderAuth(null);
      } else {
        throw new Error('HTTP ' + res.status);
      }
    } catch (e) {
      if (version !== checkVersion) return;
      console.warn('[auth] 检查登录状态失败:', e);
      if (!cached) renderAuth(null);
    }
  }

  // 页面加载时检查
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAuth);
  } else {
    checkAuth();
  }

  // 登录页在新标签页打开，返回主站时合并可见性、焦点及历史恢复事件。
  var refreshTimer;
  function refreshOnReturn() {
    if (document.hidden) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(checkAuth, 100);
  }
  document.addEventListener('visibilitychange', refreshOnReturn);
  window.addEventListener('focus', refreshOnReturn);
  window.addEventListener('pageshow', function(e) {
    if (e.persisted) refreshOnReturn();
  });

  // 暴露给全局，供其他脚本调用刷新
  window.xfLoginRefresh = checkAuth;
})();

// ---- 原有功能代码 ----
(function () {
  // ---- Service Worker 注册（静态资源缓存） ----
  // if ("serviceWorker" in navigator) {
  //   window.addEventListener("load", function () {
  //     navigator.serviceWorker.register("/sw.js").catch(function () {});
  //   });
  // }

  // ---- Hero 标题终端打字效果（供 PJAX 重新调用）----
  window.initTypewriter = function () {
    var typewriterEl = document.querySelector('.hero-title.typewriter');
    if (!typewriterEl) return;
    var fullText = typewriterEl.textContent.trim();
    var typeSpeed = 180;
    var deleteSpeed = 90;
    var holdMs = 3000;
    var typedLen = 0;

    function typeTick() {
      if (typedLen < fullText.length) {
        typedLen++;
        typewriterEl.textContent = fullText.slice(0, typedLen);
        setTimeout(typeTick, typeSpeed);
      } else {
        setTimeout(deleteTick, holdMs);
      }
    }

    function deleteTick() {
      if (typedLen > 0) {
        typedLen--;
        typewriterEl.textContent = fullText.slice(0, typedLen);
        setTimeout(deleteTick, deleteSpeed);
      } else {
        setTimeout(typeTick, 400);
      }
    }

    typewriterEl.textContent = '';
    setTimeout(typeTick, 400);
  };

  // 首次加载
  window.initTypewriter();

  // ---- Nav Toggle (移动端汉堡菜单) ----
  var navToggle = document.getElementById("navToggle");
  var navLinks = document.getElementById("navLinks");
  if (navToggle && navLinks) {
    navToggle.addEventListener("click", function () {
      var expanded = this.getAttribute("aria-expanded") === "true";
      this.setAttribute("aria-expanded", !expanded);
      this.classList.toggle("active");
      navLinks.classList.toggle("show");

      // 切换 body 滚动
      if (!expanded) {
        document.body.style.overflow = "hidden";
      } else {
        document.body.style.overflow = "";
      }
    });

    // 点击页面其他地方关闭
    document.addEventListener("click", function (e) {
      if (!navToggle.contains(e.target) && !navLinks.contains(e.target)) {
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.classList.remove("active");
        navLinks.classList.remove("show");
        document.body.style.overflow = "";
      }
    });
  }

  // ---- 侧边栏 B站动态 加载（供 PJAX 重新调用）----
  window.initSidebarDynamics = function () {
    var sidebarDyn = document.getElementById('sidebarDynamics');
    var dynamicUrl = window.BA_CONFIG && window.BA_CONFIG.dynamicUrl;
    var sidebarCount = (window.BA_CONFIG && window.BA_CONFIG.sidebarCount) || 2;
    if (!sidebarDyn || !dynamicUrl) return;

    function decodeDynamicJson(buf) {
      var text = new TextDecoder('utf-8').decode(buf);
      if (text.indexOf('\ufffd') !== -1) {
        text = new TextDecoder('gbk').decode(buf);
      }
      return JSON.parse(text);
    }

    sidebarDyn.innerHTML = '<p class="ba-text-muted">加载中...</p>';
    var dynAbort = new AbortController();
    var dynTimer = setTimeout(function () { dynAbort.abort(); }, 8000);
    fetch(dynamicUrl, { signal: dynAbort.signal })
      .then(function (r) { return r.arrayBuffer(); })
      .then(function (buf) {
        clearTimeout(dynTimer);
        var data = decodeDynamicJson(buf);
        if (!data.dynamics || !data.dynamics.length) {
          sidebarDyn.innerHTML = '<p class="ba-text-muted">暂无动态~</p>';
          return;
        }
        var html = '';
        var items = data.dynamics.slice(0, sidebarCount);
        items.forEach(function (d) {
          var typeClass = d.type === '置顶' ? 'ba-dyn-pin' : d.type === '视频' ? 'ba-dyn-video' : d.type === '转发' ? 'ba-dyn-repost' : 'ba-dyn-normal';
          html += '<div class="sidebar-dyn-pill" style="padding:.5rem .75rem;margin-bottom:.5rem;border-radius:6px;background:var(--ba-glass-bg);font-size:.78rem;line-height:1.4;border-left:3px solid var(--ba-primary)">' + '<span class="' + typeClass + '" style="font-size:.65rem;display:inline-block;margin-bottom:.2rem">' + d.type + '</span>' + '<p style="color:var(--ba-text-secondary);word-break:break-all">' + d.content + '</p>' + '<span style="font-size:.7rem;color:var(--ba-text-muted)">' + d.time + '</span>' + '</div>';
        });
        sidebarDyn.innerHTML = html;
      })
      .catch(function (err) {
        console.error('[dynamics] 侧边栏动态加载失败：', err);
        sidebarDyn.innerHTML = '<p class="ba-text-muted">加载失败</p>';
      });
  };

  // 首次加载
  window.initSidebarDynamics();

  // ---- 文章页 Hero 随机背景（供 PJAX 重新调用）----
  window.initHeroPostBg = function () {
    var heroBg = document.querySelector('.hero-post .hero-bg');
    if (!heroBg) return;

    var isMobile = window.matchMedia('(max-width: 768px)').matches;
    var folder = isMobile ? 'mb' : 'pc';
    var apiUrl = 'https://api.github.com/repos/xfcnl/ba-assets/contents/img/' + folder;
    var rawBase = 'https://assets.raw.xfchannel.top/img/' + folder + '/';
    var cacheKey = 'ba-assets-' + folder + '-list';
    var ttl = 6 * 60 * 60 * 1000;

    function applyBg(names) {
      if (!names || !names.length) return;
      var name = names[Math.floor(Math.random() * names.length)];
      var url = rawBase + encodeURIComponent(name);
      heroBg.style.backgroundImage = 'url("' + url + '")';
    }

    try {
      var cached = JSON.parse(localStorage.getItem(cacheKey));
      if (cached && cached.time && Date.now() - cached.time < ttl && cached.names && cached.names.length) {
        applyBg(cached.names);
        return;
      }
    } catch (e) {}

    fetch(apiUrl)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!Array.isArray(data)) return;
        var names = data.filter(function (f) { return f.type === 'file'; }).map(function (f) { return f.name; });
        if (!names.length) return;
        try { localStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), names: names })); } catch (e) {}
        applyBg(names);
      })
      .catch(function () {});
  };

  // 首次加载（仅文章页）
  if (document.body.classList.contains('ba-post-page')) {
    window.initHeroPostBg();
  }

  // ---- 返回顶部 ----
  (function () {
    var btn = document.createElement("button");
    btn.id = "ba-back-top";
    btn.innerHTML = '<i class="fas fa-chevron-up"></i>';
    btn.style.cssText =
      "position:fixed;bottom:2rem;right:2rem;z-index:999;" +
      "width:40px;height:40px;border-radius:50%;" +
      "background:var(--ba-primary);color:#fff;border:none;" +
      "font-size:1.1rem;cursor:pointer;opacity:0;" +
      "pointer-events:none;transition:all .3s ease;box-shadow:0 4px 12px rgba(210,224,4,.5);display:none";
    document.body.appendChild(btn);

    var timer;
    window.addEventListener("scroll", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var st = window.scrollY || document.documentElement.scrollTop;
        if (st > 500) {
          btn.style.display = "block";
          requestAnimationFrame(function () {
            btn.style.opacity = "1";
            btn.style.pointerEvents = "auto";
          });
        } else {
          btn.style.opacity = "0";
          btn.style.pointerEvents = "none";
          setTimeout(function () {
            if (btn.style.opacity === "0") btn.style.display = "none";
          }, 300);
        }
      }, 100);
    });
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  })();

  // ---- 哔哩哔哩小图标替换 B站为品牌色 ----
  document.querySelectorAll(".fa-bilibili").forEach(function (el) {
    el.style.color = "var(--ba-primary)";
  });

  // ---- 暴露搜索初始化供 PJAX 调用 ----
  window.initSearch = function () {
    var searchInput = document.getElementById('searchInput');
    var searchResults = document.getElementById('searchResults');
    var searchBtn = document.querySelector('.search-btn');
    if (!searchInput || !searchResults || !searchBtn) return;
    // 防止重复绑定
    if (searchBtn.dataset.pjaxBound) return;
    searchBtn.dataset.pjaxBound = 'true';

    var searchIndex = null;

    function loadSearchIndex(cb) {
      if (searchIndex) {
        cb(searchIndex);
        return;
      }
      fetch('/search.json')
        .then(function (r) { return r.json(); })
        .then(function (data) {
          searchIndex = data.posts || [];
          cb(searchIndex);
        })
        .catch(function () {
          searchResults.innerHTML = '<p class="ba-text-muted">搜索数据加载失败~</p>';
        });
    }

    function stripHtml(html) {
      var div = document.createElement('div');
      div.innerHTML = html || '';
      return (div.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function doSearch() {
      var rawKeyword = searchInput.value.trim();
      var keyword = rawKeyword.toLowerCase();
      try {
        var newUrl = window.location.pathname + (rawKeyword ? '?q=' + encodeURIComponent(rawKeyword) : '');
        if (window.location.search !== (rawKeyword ? '?q=' + encodeURIComponent(rawKeyword) : '')) {
          history.replaceState(null, '', newUrl);
        }
      } catch (e) {}
      if (!keyword) {
        searchResults.innerHTML = '<p class="ba-text-muted">请先输入关键词讷~</p>';
        return;
      }
      loadSearchIndex(function (posts) {
        posts.forEach(function (p) { if (!p._text) p._text = stripHtml(p.content); });
        var hits = [];
        posts.forEach(function (p) {
          var titleHit = p.title && p.title.toLowerCase().indexOf(keyword) !== -1;
          var contentHit = p._text && p._text.toLowerCase().indexOf(keyword) !== -1;
          if (titleHit || contentHit) hits.push({ post: p, titleHit: titleHit });
        });
        hits.sort(function (a, b) { return a.titleHit !== b.titleHit ? (a.titleHit ? -1 : 1) : 0; });
        if (!hits.length) {
          searchResults.innerHTML = '<p class="ba-text-muted">没有找到包含「' + escapeHtml(keyword) + '」的文章~</p>';
          return;
        }
        searchResults.innerHTML = '<p class="ba-search-count">共找到 ' + hits.length + ' 篇文章</p>';
        var list = document.createElement('div');
        hits.forEach(function (h) {
          var item = document.createElement('div');
          item.className = 'ba-search-item';
          var header = document.createElement('div');
          header.className = 'ba-search-item-head';
          var a = document.createElement('a');
          a.className = 'ba-search-title';
          a.href = h.post.url;
          a.textContent = h.post.title || '无标题';
          var type = document.createElement('span');
          type.className = 'ba-search-type';
          type.textContent = h.post.type || '';
          header.appendChild(a);
          header.appendChild(type);
          item.appendChild(header);
          var meta = document.createElement('div');
          meta.className = 'ba-search-meta';
          meta.textContent = h.post.date || '';
          item.appendChild(meta);
          var text = h.post._text;
          var idx = text.toLowerCase().indexOf(keyword);
          var start = Math.max(0, idx - 20);
          var end = Math.min(text.length, idx + keyword.length + 40);
          var snippet = (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : '');
          var snip = document.createElement('div');
          snip.className = 'ba-search-snippet';
          snip.textContent = snippet;
          item.appendChild(snip);
          list.appendChild(item);
        });
        searchResults.appendChild(list);
      });
    }

    searchBtn.addEventListener('click', doSearch);
    searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });

    var urlParam = new URLSearchParams(window.location.search).get('q');
    if (urlParam) {
      searchInput.value = urlParam;
      doSearch();
    }
  };

  // ---- 站内搜索 (search.json 全文检索) ----
  var searchInput = document.getElementById("searchInput");
  var searchResults = document.getElementById("searchResults");
  var searchBtn = document.querySelector(".search-btn");
  if (searchInput && searchResults && searchBtn) {
    var searchIndex = null;

    function loadSearchIndex(cb) {
      if (searchIndex) {
        cb(searchIndex);
        return;
      }
      fetch("/search.json")
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          searchIndex = data.posts || [];
          cb(searchIndex);
        })
        .catch(function () {
          searchResults.innerHTML = '<p class="ba-text-muted">搜索数据加载失败~</p>';
        });
    }

    function stripHtml(html) {
      var div = document.createElement("div");
      div.innerHTML = html || "";
      return (div.textContent || "").replace(/\s+/g, " ").trim();
    }

    function escapeHtml(s) {
      return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }

    function doSearch() {
      var rawKeyword = searchInput.value.trim();
      var keyword = rawKeyword.toLowerCase();
      // URL 同步 ?q= 参数（不刷新页面），与导航栏搜索框跳转行为一致，方便分享链接
      try {
        var newUrl =
          window.location.pathname +
          (rawKeyword ? "?q=" + encodeURIComponent(rawKeyword) : "");
        if (window.location.search !==
          (rawKeyword ? "?q=" + encodeURIComponent(rawKeyword) : "")) {
          history.replaceState(null, "", newUrl);
        }
      } catch (e) {}
      if (!keyword) {
        searchResults.innerHTML = '<p class="ba-text-muted">请先输入关键词讷~</p>';
        return;
      }
      loadSearchIndex(function (posts) {
        posts.forEach(function (p) {
          if (!p._text) p._text = stripHtml(p.content);
        });

        var hits = [];
        posts.forEach(function (p) {
          var titleHit =
            p.title && p.title.toLowerCase().indexOf(keyword) !== -1;
          var contentHit =
            p._text && p._text.toLowerCase().indexOf(keyword) !== -1;
          if (titleHit || contentHit) hits.push({ post: p, titleHit: titleHit });
        });

        hits.sort(function (a, b) {
          if (a.titleHit !== b.titleHit) return a.titleHit ? -1 : 1;
          return 0;
        });

        if (!hits.length) {
          searchResults.innerHTML =
            '<p class="ba-text-muted">没有找到包含「' +
            escapeHtml(keyword) +
            '」的文章~</p>';
          return;
        }

        searchResults.innerHTML =
          '<p class="ba-search-count">共找到 ' + hits.length + ' 篇文章</p>';
        var list = document.createElement("div");
        hits.forEach(function (h) {
          var item = document.createElement("div");
          item.className = "ba-search-item";

          var header = document.createElement("div");
          header.className = "ba-search-item-head";
          var a = document.createElement("a");
          a.className = "ba-search-title";
          a.href = h.post.url;
          a.textContent = h.post.title || "无标题";
          var type = document.createElement("span");
          type.className = "ba-search-type";
          type.textContent = h.post.type || "";
          header.appendChild(a);
          header.appendChild(type);
          item.appendChild(header);

          var meta = document.createElement("div");
          meta.className = "ba-search-meta";
          meta.textContent = h.post.date || "";
          item.appendChild(meta);

          var text = h.post._text;
          var idx = text.toLowerCase().indexOf(keyword);
          var start = Math.max(0, idx - 20);
          var end = Math.min(text.length, idx + keyword.length + 40);
          var snippet =
            (start > 0 ? "..." : "") +
            text.slice(start, end) +
            (end < text.length ? "..." : "");
          var snip = document.createElement("div");
          snip.className = "ba-search-snippet";
          snip.textContent = snippet;
          item.appendChild(snip);

          list.appendChild(item);
        });
        searchResults.appendChild(list);
      });
    }

    searchBtn.addEventListener("click", doSearch);
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") doSearch();
    });

    // 从 URL ?q= 参数自动填充并搜索（导航栏搜索框跳转带参）
    var urlParam = new URLSearchParams(window.location.search).get("q");
    if (urlParam) {
      searchInput.value = urlParam;
      doSearch();
    }
  }

  // ---- Nav active state (根据当前 URL 高亮导航) ----
  var path = window.location.pathname.replace(/\/$/, "");
  document
    .querySelectorAll(".ba-nav-links .ba-nav-link")
    .forEach(function (link) {
      var href = link.getAttribute("href");
      if (href === "/" && (path === "" || path === "/")) {
        link.style.color = "var(--ba-primary-hover) !important";
      } else if (href !== "/" && path.startsWith(href)) {
        link.style.color = "var(--ba-primary-hover) !important";
        link.style.background = "var(--ba-glass-bg)";
      }
    });

  // ---- 暴露文章页功能初始化供 PJAX 调用 ----
  window.initPostFeatures = function () {
    // 代码高亮
    if (window.hljs) {
      document.querySelectorAll('pre code').forEach(function (block) {
        hljs.highlightElement(block);
      });
    }
    // 图片灯箱等其他文章页功能可在此扩展
  };

  // 首次加载时初始化文章页功能
  if (document.body.classList.contains('ba-post-page')) {
    window.initPostFeatures();
  }
})();