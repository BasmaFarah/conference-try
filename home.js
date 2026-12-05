/**
 * AstroTech – Home page scripts (main.js)
 * Load jQuery first, then this file, e.g.:
 *   <script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
 *   <script src="assets/js/main.js" defer></script>
 *
 * Every module checks that its elements exist, so the same file can be
 * safely included on other pages of the site.
 */
(function (window, document, $) {
  'use strict';

  if (typeof $ === 'undefined') {
    console.error('[AstroTech] jQuery is not loaded. Include it before main.js.');
    return;
  }

  /* ======================================================================
     Configuration
     ====================================================================== */
  const CONFIG = {
    // Fallback used when the countdown has no (or an invalid) target date.
    // PHP can override it by printing the database date in data-countdown-target.
    defaultTargetDate: '2027-03-18T09:00:00+01:00',

    // Must match the desktop breakpoint of the navigation in the CSS.
    desktopBreakpoint: 1100,

    menuAnimationMs: 220,
    scrollAnimationMs: 650,

    // Elements animated by the scroll-reveal effect.
    revealSelector: '.presentation__block, .topic-card, .team-card, .timeline__item, .info-card, .track__panel, .speaker-card',
    revealDurationMs: 600,
    revealStaggerMs: 90
  };

  /* ======================================================================
     Utilities
     ====================================================================== */
  const prefersReducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pad = (value) => String(value).padStart(2, '0');

  const plural = (value, word) => `${value} ${word}${value === 1 ? '' : 's'}`;

  /** Parses a date string and returns a timestamp, or null if it is invalid. */
  const parseTimestamp = (value) => {
    if (!value) return null;
    const time = Date.parse(String(value).trim());
    return Number.isNaN(time) ? null : time;
  };

  /** Height of the sticky header, used as a scroll offset. */
  const getHeaderHeight = () => $('#site-header').outerHeight() || 0;

  /** Returns true when the link points to the page that is currently open. */
  const isSamePageLink = (anchor) => {
    if (anchor.hostname !== window.location.hostname) return false;
    const normalize = (path) => path.replace(/index\.html$/i, '').replace(/\/+$/, '');
    return normalize(anchor.pathname) === normalize(window.location.pathname);
  };

  /** Returns the in-page element targeted by a link (e.g. "#team"), or null. */
  const getHashTarget = (anchor) => {
    if (!anchor.hash || anchor.hash.length < 2 || !isSamePageLink(anchor)) return null;
    try {
      return document.getElementById(decodeURIComponent(anchor.hash.slice(1)));
    } catch (error) {
      return null;
    }
  };

  /* ======================================================================
     1. Countdown timer
     Reads: data-countdown-target (or data-target-date) on #countdown.
     Optional: data-countdown-end, data-countdown-finished-message,
               data-countdown-ended-message.
     ====================================================================== */
  const Countdown = {
    timerId: null,

    init() {
      const $root = $('#countdown');
      if (!$root.length) return;

      const rawTarget = $root.attr('data-countdown-target') || $root.attr('data-target-date') || '';
      let target = parseTimestamp(rawTarget);

      if (target === null) {
        if (rawTarget) {
          console.warn(`[AstroTech] Invalid countdown date "${rawTarget}". Using the default date.`);
        }
        target = parseTimestamp(CONFIG.defaultTargetDate);
      }

      const end = parseTimestamp($root.attr('data-countdown-end'));

      this.$root = $root;
      this.target = target;
      this.end = end;
      this.$title = $root.find('.countdown__title');
      this.$grid = $root.find('.countdown__grid');
      this.$status = $root.find('#countdown-status');
      this.lastAnnouncedHour = null;
      this.units = {
        days: $root.find('[data-unit="days"]'),
        hours: $root.find('[data-unit="hours"]'),
        minutes: $root.find('[data-unit="minutes"]'),
        seconds: $root.find('[data-unit="seconds"]')
      };

      this.tick();
      this.timerId = window.setInterval(() => this.tick(), 1000);
    },

    tick() {
      const now = Date.now();
      const diff = this.target - now;

      if (diff <= 0) {
        this.showFinished(now);
        return;
      }

      const totalSeconds = Math.floor(diff / 1000);
      const parts = {
        days: Math.floor(totalSeconds / 86400),
        hours: Math.floor((totalSeconds % 86400) / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60
      };

      Object.keys(parts).forEach((unit) => {
        const text = pad(parts[unit]);
        if (this.units[unit].length && this.units[unit].text() !== text) {
          this.units[unit].text(text);
        }
      });

      // Screen readers: announce the remaining time only when the hour changes,
      // so the live region is not constantly interrupting.
      const hourKey = Math.floor(totalSeconds / 3600);
      if (hourKey !== this.lastAnnouncedHour) {
        this.lastAnnouncedHour = hourKey;
        this.$status.text(
          `Time remaining before launch: ${plural(parts.days, 'day')}, ` +
          `${plural(parts.hours, 'hour')} and ${plural(parts.minutes, 'minute')}.`
        );
      }
    },

    showFinished(now) {
      window.clearInterval(this.timerId);
      this.timerId = null;

      const hasEnded = this.end !== null && now >= this.end;
      const message = hasEnded
        ? (this.$root.attr('data-countdown-ended-message') || 'The event has ended. Thank you for joining us!')
        : (this.$root.attr('data-countdown-finished-message') || 'Event started – Live now!');

      Object.values(this.units).forEach(($unit) => $unit.text('00'));

      this.$root.addClass('is-finished').toggleClass('is-ended', hasEnded);
      this.$title.text(hasEnded ? 'Event ended' : 'Live now');

      // The CSS sets display:grid on the grid, so the hidden attribute alone would not hide it.
      this.$grid.css('display', 'none');

      if (!this.$root.find('.countdown__finished').length) {
        $('<p>', { class: 'countdown__finished', text: message }).appendTo(this.$root);
      }
      this.$status.text(message);
    }
  };

  /* ======================================================================
     2. Mobile navigation toggle
     Uses: #nav-toggle (aria-expanded / aria-controls) and #main-nav (.is-open)
     ====================================================================== */
  const MobileNav = {
    ready: false,

    init() {
      this.$toggle = $('#nav-toggle');
      this.$nav = $('#main-nav');
      if (!this.$toggle.length || !this.$nav.length) return;

      this.ready = true;
      this.mediaQuery = window.matchMedia(`(min-width: ${CONFIG.desktopBreakpoint}px)`);

      this.$toggle.on('click.astrotechNav', () => (this.isOpen() ? this.close() : this.open()));

      // Close when a link inside the menu is clicked.
      this.$nav.on('click.astrotechNav', 'a', () => this.close());

      // Close when clicking outside the header.
      $(document).on('click.astrotechNav', (event) => {
        if (!this.isOpen()) return;
        if ($(event.target).closest('#main-nav, #nav-toggle').length) return;
        this.close();
      });

      // Close with the Escape key and give focus back to the toggle button.
      $(document).on('keydown.astrotechNav', (event) => {
        if (event.key === 'Escape' && this.isOpen()) {
          this.close();
          this.$toggle.trigger('focus');
        }
      });

      // Reset when the viewport crosses the desktop breakpoint.
      const onChange = () => this.reset();
      if (this.mediaQuery.addEventListener) {
        this.mediaQuery.addEventListener('change', onChange);
      } else if (this.mediaQuery.addListener) {
        this.mediaQuery.addListener(onChange); // Older Safari
      }
      $(window).on('resize.astrotechNav', () => {
        if (this.mediaQuery.matches && this.isOpen()) this.reset();
      });

      this.reset();
    },

    isOpen() {
      return this.ready && this.$toggle.attr('aria-expanded') === 'true';
    },

    duration() {
      return prefersReducedMotion() ? 0 : CONFIG.menuAnimationMs;
    },

    setState(isOpen) {
      this.$toggle
        .attr('aria-expanded', String(isOpen))
        .attr('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
      this.$nav.attr('data-nav-state', isOpen ? 'open' : 'closed');
    },

    open() {
      if (!this.ready || this.isOpen() || this.mediaQuery.matches) return;
      this.setState(true);
      this.$nav
        .stop(true, true)
        .hide()
        .addClass('is-open')
        .slideDown(this.duration(), () => this.$nav.css('display', ''));
    },

    close() {
      if (!this.ready || !this.isOpen()) return;
      this.setState(false);
      this.$nav.stop(true, true).slideUp(this.duration(), () => {
        this.$nav.removeClass('is-open').css('display', '');
      });
    },

    /** Returns the menu to its default state and removes inline styles left by jQuery. */
    reset() {
      if (!this.ready) return;
      this.$nav.stop(true, true).removeClass('is-open').css('display', '');
      this.setState(false);
    }
  };

  /* ======================================================================
     3a. Smooth scrolling to in-page anchors
     ====================================================================== */
  const SmoothScroll = {
    init() {
      $(document).on('click.astrotechScroll', 'a[href*="#"]', (event) => {
        if (event.isDefaultPrevented()) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.which > 1) return;

        const target = getHashTarget(event.currentTarget);
        if (!target) return;

        event.preventDefault();
        this.scrollTo(target, event.currentTarget.hash);
      });
    },

    scrollTo(target, hash) {
      const top = Math.max(
        0,
        Math.round(target.getBoundingClientRect().top + window.pageYOffset - getHeaderHeight())
      );

      const finish = () => {
        // Keep the URL shareable and move keyboard focus to the target section.
        if (window.history && window.history.pushState && window.location.hash !== hash) {
          window.history.pushState(null, '', hash);
        }
        if (target.tagName !== 'BODY') {
          if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
        }
      };

      if (prefersReducedMotion()) {
        window.scrollTo(0, top);
        finish();
        return;
      }

      // The CSS may set scroll-behavior:smooth; disable it while jQuery animates the scroll.
      const root = document.documentElement;
      const $scroller = $('html, body');
      root.style.scrollBehavior = 'auto';

      // Let the user interrupt the animation by scrolling manually.
      $(window).one('wheel.astrotechScroll touchstart.astrotechScroll', () => $scroller.stop(true));

      $scroller
        .stop(true)
        .animate({ scrollTop: top }, CONFIG.scrollAnimationMs, 'swing')
        .promise()
        .always(() => {
          root.style.scrollBehavior = '';
          $(window).off('wheel.astrotechScroll touchstart.astrotechScroll');
          finish();
        });
    }
  };

  /* ======================================================================
     3b. Scrolled header + active section highlighting
     ====================================================================== */
  const ScrollEffects = {
    init() {
      this.$header = $('#site-header');
      this.items = [];

      // Navigation links that point to a section of this page.
      $('#main-nav a[href*="#"]').each((_, link) => {
        const target = getHashTarget(link);
        if (target) this.items.push({ $link: $(link), target });
      });

      if (!this.$header.length && !this.items.length) return;

      let ticking = false;
      const onScroll = () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
          ticking = false;
          this.update();
        });
      };

      $(window).on('scroll.astrotechEffects resize.astrotechEffects', onScroll);
      this.update();
    },

    update() {
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

      // Subtle shadow/blur enhancement once the page has been scrolled.
      this.$header.toggleClass('is-scrolled', scrollTop > 10);

      if (this.items.length) this.highlightActiveSection(scrollTop);
    },

    highlightActiveSection(scrollTop) {
      const line = getHeaderHeight() + Math.min(window.innerHeight * 0.25, 160);
      const atBottom = window.innerHeight + scrollTop >= document.documentElement.scrollHeight - 2;

      let active = null;
      this.items.forEach((item) => {
        if (item.target.getBoundingClientRect().top <= line) active = item;
      });
      if (atBottom) active = this.items[this.items.length - 1];

      this.items.forEach((item) => {
        const isActive = item === active;
        item.$link.toggleClass('is-active', isActive);
        if (isActive) {
          item.$link.attr('aria-current', 'location');
        } else if (item.$link.attr('aria-current') === 'location') {
          item.$link.removeAttr('aria-current');
        }
      });
    }
  };

  /* ======================================================================
     4a. Scroll-reveal animation (IntersectionObserver)
     Adds .js-reveal, then .is-revealed. Both classes are removed after the
     animation so the normal card hover styles keep working.
     ====================================================================== */
  const Reveal = {
    observer: null,

    init() {
      if (!('IntersectionObserver' in window) || prefersReducedMotion()) return;

      this.observer = new IntersectionObserver((entries) => this.onIntersect(entries), {
        threshold: 0.15,
        rootMargin: '0px 0px -40px 0px'
      });

      this.observeWithin(document);
    },

    /** Registers every matching element inside root (also used for dynamic content). */
    observeWithin(root) {
      if (!this.observer || !root) return;

      const nodes = [];
      if (root.nodeType === 1 && root.matches(CONFIG.revealSelector)) nodes.push(root);
      if (root.querySelectorAll) nodes.push(...root.querySelectorAll(CONFIG.revealSelector));

      nodes.forEach((el) => {
        if (el.dataset.revealBound) return;
        el.dataset.revealBound = 'true';

        // Small stagger between cards that share the same parent.
        const siblings = el.parentElement
          ? Array.from(el.parentElement.children).filter((child) => child.matches(CONFIG.revealSelector))
          : [el];
        const index = Math.max(0, siblings.indexOf(el));

        el.style.transitionDelay = `${Math.min(index, 5) * CONFIG.revealStaggerMs}ms`;
        el.classList.add('js-reveal');
        this.observer.observe(el);
      });
    },

    onIntersect(entries) {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        const el = entry.target;
        this.observer.unobserve(el);
        el.classList.add('is-revealed');

        const delay = parseInt(el.style.transitionDelay, 10) || 0;
        window.setTimeout(() => {
          el.classList.remove('js-reveal', 'is-revealed');
          el.style.transitionDelay = '';
        }, CONFIG.revealDurationMs + delay + 100);
      });
    }
  };

  /* ======================================================================
     4b. Organizer photos: fallback avatar with initials
     ====================================================================== */
  const Avatars = {
    selector: '.team-card__photo, .speaker-card__photo',

    init() {
      // "error" events do not bubble, so listen during the capture phase.
      // This also covers photos injected later from the database.
      document.addEventListener(
        'error',
        (event) => {
          const img = event.target;
          if (img instanceof HTMLImageElement && img.matches(this.selector)) {
            this.applyFallback(img);
          }
        },
        true
      );

      this.processWithin(document);
    },
applyFallback(img) {
      if (img.dataset.fallbackApplied === 'true') return;
      img.dataset.fallbackApplied = 'true';

      const card = img.closest('.team-card, .speaker-card');
      const nameEl = card ? card.querySelector('[data-field="name"]') : null;
      img.src = this.buildInitialsAvatar(nameEl ? nameEl.textContent : '');
    },
    processWithin(root) {
      if (!root) return;

      const images = [];
      if (root.nodeType === 1 && root.matches(this.selector)) images.push(root);
      if (root.querySelectorAll) images.push(...root.querySelectorAll(this.selector));

      images.forEach((img) => {
        // Image already failed before this script ran (SVG files may report a width of 0, so skip them).
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src') && !/\.svg(\?|$)/i.test(img.src)) {
          this.applyFallback(img);
          return;
        }
        this.upgradePhoto(img);
      });
    },

    /**
     * The markup shows a placeholder first and keeps the real photo URL in data-photo-src.
     * Preload it and swap it in only if it exists; otherwise the placeholder stays.
     */
    upgradePhoto(img) {
      const photoUrl = img.getAttribute('data-photo-src');
      if (!photoUrl || img.dataset.photoState) return;

      img.dataset.photoState = 'loading';
      const probe = new Image();
      probe.onload = () => {
        img.src = photoUrl;
        img.dataset.photoState = 'loaded';
      };
      probe.onerror = () => {
        img.dataset.photoState = 'missing';
      };
      probe.src = photoUrl;
    },

    applyFallback(img) {
      if (img.dataset.fallbackApplied === 'true') return; // Prevents an endless error loop.
      img.dataset.fallbackApplied = 'true';

      const card = img.closest('.team-card');
      const nameEl = card ? card.querySelector('[data-field="name"]') : null;
      img.src = this.buildInitialsAvatar(nameEl ? nameEl.textContent : '');
    },

    buildInitialsAvatar(name) {
      const initials = String(name || '')
        .trim()
        .split(/\s+/)
        .map((word) => (word.match(/[\p{L}\p{N}]/u) || [''])[0])
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'AT';

      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<rect width="200" height="200" fill="#1B1640"/>' +
        '<circle cx="100" cy="100" r="94" fill="none" stroke="#49358B" stroke-width="4"/>' +
        '<text x="100" y="100" text-anchor="middle" dominant-baseline="central" ' +
        'font-family="Arial, Helvetica, sans-serif" font-size="72" font-weight="700" fill="#67D5FF">' +
        initials +
        '</text></svg>';

      return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
    }
  };

  /* ======================================================================
     4c. Dynamic content (committee members / topics loaded later by PHP or AJAX)
     ====================================================================== */
  const DynamicContent = {
    init() {
      const containers = document.querySelectorAll('#team-list, #topic-list');
      if (!containers.length || !('MutationObserver' in window)) return;

      const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === 1) this.refresh(node);
          });
        });
      });

      containers.forEach((container) => observer.observe(container, { childList: true }));
    },

    refresh(root) {
      Reveal.observeWithin(root);
      Avatars.processWithin(root);
    }
  };

  /* ======================================================================
     4d. Committee cards: downward hover expansion + 3D click flip
     ====================================================================== */
  const TeamCards = {
    cardSelector: '.team-card',

    init() {
      if (!$(this.cardSelector).length) return;

      const $doc = $(document);

      $doc.on('mouseenter.astrotechTeam focusin.astrotechTeam', this.cardSelector, (event) => {
        const $card = $(event.currentTarget);
        $card.addClass('is-hovered');
        this.syncHeight($card, true);
      });

      $doc.on('mouseleave.astrotechTeam focusout.astrotechTeam', this.cardSelector, (event) => {
        const $card = $(event.currentTarget);
        if (event.type === 'focusout' && $card[0].contains(event.relatedTarget)) return;

        $card.removeClass('is-hovered');
        if (!$card.hasClass('is-flipped')) {
          $card[0].style.removeProperty('--card-height');
        } else {
          this.syncHeight($card, true);
        }
      });

      $doc.on('click.astrotechTeam', this.cardSelector, (event) => {
        if ($(event.target).closest('a').length) return;

        const $card = $(event.currentTarget);
        const willFlip = !$card.hasClass('is-flipped');

        $(`${this.cardSelector}.is-flipped`).not($card).each((_, other) => {
          const $other = $(other);
          $other.removeClass('is-flipped is-hovered').attr('aria-pressed', 'false');
          other.style.removeProperty('--card-height');
        });

        this.syncHeight($card, true);
        $card.toggleClass('is-flipped', willFlip).attr('aria-pressed', String(willFlip));
      });

      $doc.on('keydown.astrotechTeam', this.cardSelector, (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          $(event.currentTarget).trigger('click');
        }
      });

      $(window).on('resize.astrotechTeam', () => {
        $(`${this.cardSelector}.is-flipped, ${this.cardSelector}.is-hovered`).each((_, card) => {
          this.syncHeight($(card), true);
        });
      });
    },

    syncHeight($card, expandedFront) {
      const $front = $card.find('.team-card__front');
      const $back = $card.find('.team-card__back');
      if (!$front.length || !$back.length) return;

      const wasHovered = $card.hasClass('is-hovered');
      if (expandedFront) $card.addClass('is-hovered');

      const frontHeight = $front[0].scrollHeight;

      const prevDisplay = $back.css('display');
      const prevPosition = $back.css('position');
      $back.css({ position: 'static', display: 'flex' });
      const backHeight = $back[0].scrollHeight;
      $back.css({ position: prevPosition, display: prevDisplay });

      if (!wasHovered && !expandedFront) $card.removeClass('is-hovered');

      const maxHeight = Math.max(frontHeight, backHeight);
      if (maxHeight > 0) {
        $card[0].style.setProperty('--card-height', `${maxHeight}px`);
      }
    }
  };

  /* ======================================================================
     Initialization
     ====================================================================== */
  const safeInit = (name, module) => {
    try {
      module.init();
    } catch (error) {
      console.error(`[AstroTech] Failed to initialize "${name}":`, error);
    }
  };

  $(document).ready(() => {
    safeInit('countdown', Countdown);
    safeInit('mobile navigation', MobileNav);
    safeInit('smooth scroll', SmoothScroll);
    safeInit('scroll effects', ScrollEffects);
    safeInit('scroll reveal', Reveal);
    safeInit('avatars', Avatars);
    safeInit('dynamic content', DynamicContent);
    safeInit('team cards', TeamCards);
  });

  // Small public API: call AstroTech.refresh(element) after injecting new cards manually.
  window.AstroTech = window.AstroTech || {};
  window.AstroTech.refresh = (root) => DynamicContent.refresh(root || document);
})(window, document, window.jQuery);


/* ======================================================================
   Gallery filter (gallery.html)
   Hooks: [data-gallery-filter], #gallery-list > .gallery-item[data-category],
          #gallery-count, #gallery-empty
   ====================================================================== */
const GalleryFilter = {
  init() {
    this.$list = $('#gallery-list');
    if (!this.$list.length) return;

    this.$chips = $('[data-gallery-filter]');
    this.$count = $('#gallery-count');
    this.$empty = $('#gallery-empty');

    this.$chips.on('click.astrotechGallery', (event) => {
      const category = $(event.currentTarget).attr('data-gallery-filter');
      this.$chips.each((_, chip) => {
        const isActive = chip === event.currentTarget;
        $(chip).toggleClass('is-active', isActive).attr('aria-pressed', String(isActive));
      });
      this.apply(category);
    });
  },

  apply(category) {
    let visible = 0;
    this.$list.children('.gallery-item').each((_, item) => {
      const matches = category === 'all' || item.getAttribute('data-category') === category;
      item.hidden = !matches;
      if (matches) visible += 1;
    });
    this.$count.text(`${plural(visible, 'photo')} shown`);
    this.$empty.prop('hidden', visible > 0);
  }
};

/* ======================================================================
   Lightbox (gallery.html)
   Hooks: a[data-lightbox] (href = full image, data-caption), <dialog id="lightbox">
   ====================================================================== */
const Lightbox = {
  index: 0,
  links: [],

  init() {
    this.dialog = document.getElementById('lightbox');
    if (!this.dialog || typeof this.dialog.showModal !== 'function') return;

    this.image = document.getElementById('lightbox-image');
    this.caption = document.getElementById('lightbox-caption');

    $(document).on('click.astrotechLightbox', 'a[data-lightbox]', (event) => {
      event.preventDefault();
      this.opener = event.currentTarget;
      this.links = $('#gallery-list .gallery-item:not([hidden]) a[data-lightbox]').get();
      this.show(Math.max(0, this.links.indexOf(event.currentTarget)));
      this.dialog.showModal();
    });

    $('#lightbox-close').on('click', () => this.dialog.close());
    $('#lightbox-prev').on('click', () => this.show(this.index - 1));
    $('#lightbox-next').on('click', () => this.show(this.index + 1));

    // Click on the backdrop closes the dialog
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close();
    });

    // Return focus to the thumbnail that opened the preview
    this.dialog.addEventListener('close', () => {
      if (this.opener) this.opener.focus();
    });

    this.dialog.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') this.show(this.index - 1);
      if (event.key === 'ArrowRight') this.show(this.index + 1);
    });
  },

  show(index) {
    if (!this.links.length) return;
    this.index = (index + this.links.length) % this.links.length;

    const link = this.links[this.index];
    const thumb = link.querySelector('img');
    this.image.src = link.getAttribute('href');
    this.image.alt = thumb ? thumb.alt : '';

    // If the full-size file is missing, fall back to the thumbnail
    this.image.onerror = () => {
      this.image.onerror = null;
      if (thumb) this.image.src = thumb.currentSrc || thumb.src;
    };

    this.caption.textContent = link.getAttribute('data-caption') || '';
  }
};

/* ======================================================================
   Contact form (contact.html)
   Client-side validation only: the server must validate again.
   ====================================================================== */
const ContactForm = {
  init() {
    this.form = document.getElementById('contact-form');
    if (!this.form) return;

    this.status = document.getElementById('form-status');

    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.clearStatus();

      if (!this.validate()) return;

      // Honeypot filled in: pretend success and send nothing
      if ($('#contact-website').val()) {
        this.setStatus('Thank you. Your message has been sent.', true);
        return;
      }

      this.send();
    });

    // Clear an error as soon as the field becomes valid
    $(this.form).on('input change', '.field__control, input[type="checkbox"]', (event) => {
      if (event.target.checkValidity()) this.setError(event.target, '');
    });

    this.form.addEventListener('reset', () => {
      this.clearStatus();
      $(this.form).find('.field__control, input[type="checkbox"]').each((_, field) => this.setError(field, ''));
    });
  },

  validate() {
    let firstInvalid = null;

    $(this.form).find('input, select, textarea').each((_, field) => {
      if (!field.name || field.name === 'website') return;
      if (field.checkValidity()) {
        this.setError(field, '');
        return;
      }
      this.setError(field, this.messageFor(field));
      if (!firstInvalid) firstInvalid = field;
    });

    if (firstInvalid) {
      firstInvalid.focus();
      this.setStatus('Please correct the highlighted fields.', false);
      return false;
    }
    return true;
  },

  messageFor(field) {
    const v = field.validity;
    if (v.valueMissing) return field.type === 'checkbox' ? 'Please confirm to continue.' : 'This field is required.';
    if (v.typeMismatch) return 'Enter a valid email address.';
    if (v.tooShort) return `Enter at least ${field.minLength} characters.`;
    if (v.tooLong) return `Use at most ${field.maxLength} characters.`;
    return 'Please check this field.';
  },

  setError(field, message) {
    const $error = $(`#${field.id}-error`);
    field.setAttribute('aria-invalid', message ? 'true' : 'false');
    if ($error.length) $error.text(message).prop('hidden', !message);
  },

  send() {
    const $submit = $(this.form).find('[type="submit"]').prop('disabled', true);

    $.ajax({
      url: this.form.action,
      method: 'POST',
      data: $(this.form).serialize(),
      dataType: 'json'
    })
      .done(() => {
        this.form.reset();
        this.setStatus('Thank you. Your message has been sent.', true);
      })
      .fail(() => {
        this.setStatus('Your message could not be sent. Please try again or email us directly.', false);
      })
      .always(() => $submit.prop('disabled', false));
  },

  setStatus(message, isSuccess) {
    $(this.status).text(message).toggleClass('is-success', isSuccess).toggleClass('is-error', !isSuccess);
    this.status.focus();
  },

  clearStatus() {
    $(this.status).text('').removeClass('is-success is-error');
  }
};

// In $(document).ready(...), add:
// safeInit('gallery filter', GalleryFilter);
// safeInit('lightbox', Lightbox);
// safeInit('contact form', ContactForm);