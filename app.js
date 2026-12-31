/* 星得斯 · 1520 邀请函 H5 —— 行为层（由小程序 pages/index/index 复刻） */
(function () {
  'use strict';

  var POSTERS = window.__POSTERS__ || [];
  var TOTAL = POSTERS.length;

  var deck = document.getElementById('deck');
  var cover = document.getElementById('cover');
  var pagePill = document.getElementById('pagePill');
  var pageNow = document.getElementById('pageNow');
  var brandPill = document.getElementById('brandPill');
  var musicPill = document.getElementById('musicPill');
  var musicLabel = document.getElementById('musicLabel');
  var hint = document.getElementById('hint');
  var veil = document.getElementById('veil');
  var openBtn = document.getElementById('openBtn');
  var toast = document.getElementById('toast');
  var audio = document.getElementById('bgm');

  var slideEls = Array.prototype.slice.call(document.querySelectorAll('.deck-item'));
  var frameEls = Array.prototype.slice.call(document.querySelectorAll('.poster-frame'));
  var slideSections = Array.prototype.slice.call(document.querySelectorAll('.slide'));

  var state = {
    current: 0,
    showCover: true,
    isPlaying: false,
    userPaused: false,
    flipTimer: null,
    veilTimer: null,
    toastTimer: null,
    raf: false
  };

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /* ---------------- 提示条 ---------------- */
  function showToast(msg, ms) {
    if (!toast) { return; }
    toast.textContent = msg;
    toast.classList.add('is-on');
    if (state.toastTimer) { clearTimeout(state.toastTimer); }
    state.toastTimer = setTimeout(function () {
      toast.classList.remove('is-on');
      state.toastTimer = null;
    }, ms || 2600);
  }

  /* ---------------- 海报框尺寸：与小程序 onPosterLoad 相同的 86% 规则 ---------------- */
  function layoutFrame(frame) {
    if (!frame || frame.classList.contains('is-policy')) { return; }
    var img = frame.querySelector('.poster');
    var stage = frame.parentElement;
    if (!img || !stage) { return; }
    var iw = img.naturalWidth || 0;
    var ih = img.naturalHeight || 0;
    if (!iw || !ih) { return; }
    var rect = stage.getBoundingClientRect();
    var sw = rect.width;
    var sh = rect.height;
    if (!sw || !sh) { return; }
    var fitRatio = frame.classList.contains('is-ticket') ? 0.94 : 0.86;
    var scale = Math.min((sw * fitRatio) / iw, (sh * fitRatio) / ih);
    var maxW = sw * 0.96;
    var maxH = sh * 0.96;
    if (iw * scale > maxW) { scale = maxW / iw; }
    if (ih * scale > maxH) { scale = maxH / ih; }
    var w = Math.max(1, Math.round(iw * scale));
    var h = Math.max(1, Math.round(ih * scale));
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
  }

  function layoutAll() {
    for (var i = 0; i < frameEls.length; i++) { layoutFrame(frameEls[i]); }
  }

  frameEls.forEach(function (frame) {
    var img = frame.querySelector('.poster');
    if (!img) { return; }
    img.addEventListener('load', function () { layoutFrame(frame); });
    if (img.complete && img.naturalWidth) { layoutFrame(frame); }
  });

  /* 仅在需要时加载当前页与相邻页的图片；首屏只加载第 1 页与封面酒瓶 */
  function loadPosterAt(index) {
    if (index < 0 || index >= frameEls.length) { return; }
    var img = frameEls[index].querySelector('.poster');
    if (!img) { return; }
    var src = img.getAttribute('data-src');
    if (src && !img.getAttribute('src')) {
      img.setAttribute('src', src);
      img.removeAttribute('data-src');
    }
  }

  function ensureLoaded(index) {
    loadPosterAt(index - 1);
    loadPosterAt(index);
    loadPosterAt(index + 1);
  }

  /* 进入后按顺序在后台预取余下页面：先保证首屏轻量，再避免快速翻页时出现空白 */
  var prefetchTimer = null;
  function schedulePrefetchRest() {
    if (prefetchTimer) { clearTimeout(prefetchTimer); }
    var next = 0;
    function tick() {
      while (next < frameEls.length && frameEls[next].querySelector('.poster').getAttribute('src')) {
        next++;
      }
      if (next >= frameEls.length) { prefetchTimer = null; return; }
      var img = frameEls[next].querySelector('.poster');
      var index = next;
      next++;
      var settled = false;
      function proceed() {
        if (settled) { return; }
        settled = true;
        img.removeEventListener('load', proceed);
        img.removeEventListener('error', proceed);
        if (prefetchTimer) { clearTimeout(prefetchTimer); }
        prefetchTimer = setTimeout(tick, 90);
      }
      img.addEventListener('load', proceed);
      img.addEventListener('error', proceed);
      loadPosterAt(index);
      if (img.complete) { proceed(); return; }
      /* 单张慢或失败不阻塞后续页面 */
      prefetchTimer = setTimeout(proceed, 8000);
    }
    prefetchTimer = setTimeout(tick, 500);
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) { clearTimeout(resizeTimer); }
    resizeTimer = setTimeout(layoutAll, 120);
  });
  window.addEventListener('orientationchange', function () {
    setTimeout(layoutAll, 260);
  });

  /* ---------------- 翻页光带 / 摇摆暂停 ---------------- */
  function playFlip(slideIndex) {
    if (veil) {
      veil.classList.remove('is-on');
      /* 强制重排，保证动画可重播 */
      void veil.offsetWidth;
      veil.classList.add('is-on');
      if (state.veilTimer) { clearTimeout(state.veilTimer); }
      state.veilTimer = setTimeout(function () {
        veil.classList.remove('is-on');
        state.veilTimer = null;
      }, 820);
    }
    var target = slideSections[slideIndex];
    if (target) {
      for (var i = 0; i < slideSections.length; i++) { slideSections[i].classList.remove('is-flipping'); }
      target.classList.add('is-flipping');
      if (state.flipTimer) { clearTimeout(state.flipTimer); }
      state.flipTimer = setTimeout(function () {
        target.classList.remove('is-flipping');
        state.flipTimer = null;
      }, 760);
    }
  }

  /* ---------------- 视图状态 ---------------- */
  function updateHint() {
    if (!hint) { return; }
    var show = !state.showCover && state.current === 0 && TOTAL > 1;
    hint.classList.toggle('h5-hidden', !show);
  }

  function updatePageUI() {
    if (pageNow) { pageNow.textContent = TOTAL ? pad2(state.current + 1) : '00'; }
    if (pagePill) { pagePill.classList.toggle('h5-hidden', state.showCover); }
  }

  function setCover(show) {
    state.showCover = !!show;
    if (cover) { cover.classList.toggle('is-hidden', !state.showCover); }
    updatePageUI();
    updateHint();
  }

  function setSlide(index, withFlip) {
    var safe = Math.max(0, Math.min(TOTAL - 1, Number(index) || 0));
    ensureLoaded(safe);
    if (safe === state.current) { return; }
    state.current = safe;
    updatePageUI();
    updateHint();
    if (withFlip !== false) { playFlip(safe); }
  }

  /* ---------------- 滚动监听（scroll-snap 整屏翻页） ---------------- */
  function onDeckScroll() {
    if (state.raf) { return; }
    state.raf = true;
    window.requestAnimationFrame(function () {
      state.raf = false;
      var h = deck.clientHeight || 1;
      var idx = Math.round(deck.scrollTop / h);
      ensureLoaded(Math.max(0, Math.min(TOTAL - 1, idx)));
      if (idx !== state.current) { setSlide(idx, true); }
    });
  }
  if (deck) { deck.addEventListener('scroll', onDeckScroll, { passive: true }); }

  /* ---------------- 背景音乐 ---------------- */
  function setPlayingUI(playing) {
    state.isPlaying = !!playing;
    if (musicPill) { musicPill.classList.toggle('is-playing', state.isPlaying); }
    if (musicLabel) { musicLabel.textContent = state.isPlaying ? '播放中' : '音乐'; }
    if (musicPill) { musicPill.setAttribute('aria-label', state.isPlaying ? '暂停背景音乐' : '播放背景音乐'); }
  }

  function initAudio() {
    if (!audio) { return; }
    audio.loop = true;
    audio.preload = 'auto';
    try { audio.volume = typeof window.__MUSIC_VOLUME__ === 'number' ? window.__MUSIC_VOLUME__ : 0.15; } catch (e) {}
    audio.addEventListener('playing', function () { setPlayingUI(true); });
    audio.addEventListener('pause', function () { setPlayingUI(false); });
    audio.addEventListener('ended', function () { setPlayingUI(false); });
  }

  function tryPlay() {
    if (!audio || state.userPaused) { return; }
    var p;
    try { p = audio.play(); } catch (e) { return; }
    if (p && typeof p.catch === 'function') { p.catch(function () { /* 等待用户手势后再播 */ }); }
  }

  function toggleMusic(event) {
    if (event) { event.stopPropagation(); }
    if (!audio) { return; }
    if (audio.paused) {
      state.userPaused = false;
      tryPlay();
    } else {
      state.userPaused = true;
      audio.pause();
    }
  }

  /* 首次任意触摸/点击时，如果还没有播放且不是用户主动暂停，就补一次 play()（浏览器自动播放策略兜底） */
  function firstGesturePlay() {
    if (audio && audio.paused && !state.userPaused) { tryPlay(); }
  }
  document.addEventListener('touchstart', firstGesturePlay, { passive: true });
  document.addEventListener('click', firstGesturePlay, true);

  /* 微信内置浏览器：WeixinJSBridge 就绪后再尝试一次自动播放 */
  function onBridgeReady() { tryPlay(); }
  document.addEventListener('WeixinJSBridgeReady', onBridgeReady, false);

  /* ---------------- 交互 ---------------- */
  function openInvite() {
    if (!state.showCover) { return; }
    setCover(false);
    ensureLoaded(0);
    ensureLoaded(1);
    schedulePrefetchRest();
    if (state.current !== 0) {
      state.current = 0;
      updatePageUI();
    }
    playFlip(0);
    state.userPaused = false;
    tryPlay();
  }

  function backToCover() {
    if (state.showCover) { return; }
    if (deck) { deck.scrollTop = 0; }
    state.current = 0;
    setCover(true);
    playFlip(0);
  }

  if (openBtn) {
    openBtn.addEventListener('click', function (event) {
      if (event) { event.stopPropagation(); }
      openInvite();
    });
    openBtn.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openInvite();
      }
    });
  }

  if (brandPill) {
    brandPill.addEventListener('click', function (event) {
      if (event) { event.stopPropagation(); }
      backToCover();
    });
  }

  if (musicPill) {
    musicPill.addEventListener('click', function (event) {
      event.stopPropagation();
      toggleMusic(event);
    });
  }

  /* ---------------- 微信内置浏览器：尽力隐藏底部工具栏与右上角菜单 ---------------- */
  function hideWeChatChrome() {
    try {
      if (window.WeixinJSBridge && typeof window.WeixinJSBridge.call === 'function') {
        window.WeixinJSBridge.call('hideToolbar');
        window.WeixinJSBridge.call('hideOptionMenu');
      }
    } catch (e) {}
  }
  if (window.WeixinJSBridge) { hideWeChatChrome(); }
  document.addEventListener('WeixinJSBridgeReady', hideWeChatChrome);

  /* ---------------- 启动 ---------------- */
  initAudio();
  setCover(true);          /* 初始：显示邀请函封面 */
  updatePageUI();
  layoutAll();
  ensureLoaded(0);
  window.addEventListener('load', function () {
    layoutAll();
    if (window.__MUSIC_AUTOPLAY__ !== false) { tryPlay(); }
  });
  /* 部分移动端浏览器 load 前图片已就绪，再补一次布局 */
  setTimeout(layoutAll, 300);
})();
