(function (root) {
  'use strict';

  var STORAGE_KEY = 'goedgestemd-theme';

  /**
   * Modular theme definitions.
   * Forkers can tweak colors or add a new object here; the theme dots update automatically.
   */
  var THEMES = [
    {
      id: 'salie',
      label: 'Salie',
      swatch: '#CCDAD1',
      vars: {
        '--bg': '#CCDAD1',
        '--text': '#38302E',
        '--muted': '#6F6866',
        '--accent': '#4C7766',
        '--accent-rgb': '76, 119, 102',
        '--axis': 'rgba(120, 133, 133, 0.55)',
        '--tick': 'rgba(120, 133, 133, 0.65)',
        '--surface': 'rgba(255, 255, 255, 0.42)',
        '--surface-hover': 'rgba(255, 255, 255, 0.62)',
        '--surface-border': 'rgba(120, 133, 133, 0.30)',
        '--detected-bg': 'rgba(156, 174, 169, 0.55)',
        '--locked-bg': 'rgba(56, 48, 46, 0.84)',
        '--locked-text': '#E4EDE7',
        '--needle-border': '#E4EDE7',
        '--mist-1': 'rgba(240, 246, 242, 0.72)',
        '--mist-2': 'rgba(156, 174, 169, 0.58)',
        '--mist-2-tuned': 'rgba(156, 174, 169, 0.78)',
        '--mist-3': 'rgba(226, 236, 230, 0.65)',
        '--wave-1': 'rgba(120, 133, 133, 0.20)',
        '--wave-2': 'rgba(255, 255, 255, 0.36)',
        '--wave-2-tuned': 'rgba(76, 119, 102, 0.38)',
        '--wave-3': 'rgba(111, 104, 102, 0.14)'
      }
    },
    {
      id: 'warm-hout',
      label: 'Warm Hout',
      swatch: '#EFE4D4',
      vars: {
        '--bg': '#EFE4D4',
        '--text': '#3B281E',
        '--muted': '#7D6354',
        '--accent': '#B8623B',
        '--accent-rgb': '184, 98, 59',
        '--axis': 'rgba(125, 99, 84, 0.45)',
        '--tick': 'rgba(125, 99, 84, 0.55)',
        '--surface': 'rgba(255, 251, 245, 0.52)',
        '--surface-hover': 'rgba(255, 251, 245, 0.76)',
        '--surface-border': 'rgba(125, 99, 84, 0.26)',
        '--detected-bg': 'rgba(214, 175, 142, 0.45)',
        '--locked-bg': 'rgba(59, 40, 30, 0.88)',
        '--locked-text': '#FAF4EC',
        '--needle-border': '#FAF4EC',
        '--mist-1': 'rgba(255, 250, 242, 0.78)',
        '--mist-2': 'rgba(219, 181, 148, 0.46)',
        '--mist-2-tuned': 'rgba(219, 181, 148, 0.68)',
        '--mist-3': 'rgba(244, 229, 210, 0.7)',
        '--wave-1': 'rgba(125, 99, 84, 0.18)',
        '--wave-2': 'rgba(255, 250, 242, 0.52)',
        '--wave-2-tuned': 'rgba(184, 98, 59, 0.36)',
        '--wave-3': 'rgba(168, 124, 96, 0.16)'
      }
    },
    {
      id: 'nacht',
      label: 'Nacht',
      swatch: '#1B201E',
      vars: {
        '--bg': '#1B201E',
        '--text': '#E6ECE8',
        '--muted': '#8E9D96',
        '--accent': '#7CC2A6',
        '--accent-rgb': '124, 194, 166',
        '--axis': 'rgba(142, 157, 150, 0.38)',
        '--tick': 'rgba(142, 157, 150, 0.48)',
        '--surface': 'rgba(255, 255, 255, 0.07)',
        '--surface-hover': 'rgba(255, 255, 255, 0.13)',
        '--surface-border': 'rgba(142, 157, 150, 0.24)',
        '--detected-bg': 'rgba(124, 194, 166, 0.22)',
        '--locked-bg': '#E6ECE8',
        '--locked-text': '#1B201E',
        '--needle-border': '#1B201E',
        '--mist-1': 'rgba(62, 92, 80, 0.28)',
        '--mist-2': 'rgba(124, 194, 166, 0.16)',
        '--mist-2-tuned': 'rgba(124, 194, 166, 0.28)',
        '--mist-3': 'rgba(42, 52, 49, 0.48)',
        '--wave-1': 'rgba(142, 157, 150, 0.16)',
        '--wave-2': 'rgba(124, 194, 166, 0.20)',
        '--wave-2-tuned': 'rgba(124, 194, 166, 0.46)',
        '--wave-3': 'rgba(230, 236, 232, 0.09)'
      }
    }
  ];

  function getSavedThemeId() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (_) {
      return null;
    }
  }

  function saveThemeId(id) {
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch (_) {}
  }

  function findTheme(id) {
    return THEMES.find(function (t) { return t.id === id; }) || THEMES[0];
  }

  function applyTheme(id, persist) {
    var theme = findTheme(id);
    var docEl = document.documentElement;
    var keys = Object.keys(theme.vars);

    for (var i = 0; i < keys.length; i++) {
      docEl.style.setProperty(keys[i], theme.vars[keys[i]]);
    }
    docEl.dataset.theme = theme.id;
    docEl.style.backgroundColor = theme.vars['--bg'];

    // Recreate theme-color meta tag so browsers (including iOS Safari) re-evaluate it
    var oldMeta = document.querySelector('meta[name="theme-color"]');
    if (oldMeta && oldMeta.parentNode) {
      oldMeta.parentNode.removeChild(oldMeta);
    }
    var newMeta = document.createElement('meta');
    newMeta.name = 'theme-color';
    newMeta.content = theme.vars['--bg'];
    document.head.appendChild(newMeta);

    if (persist) {
      saveThemeId(theme.id);
    }
    return theme.id;
  }

  // Apply immediately in <head> so there is no flash of default colors
  var activeId = applyTheme(getSavedThemeId(), false);

  root.GoedGestemdThemes = {
    themes: THEMES,
    getActiveId: function () { return activeId; },
    apply: function (id) {
      activeId = applyTheme(id, true);
      return activeId;
    }
  };
})(typeof window !== 'undefined' ? window : this);
