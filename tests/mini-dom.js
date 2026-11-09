"use strict";

// Minimal DOM fixture for content.js. This is not a browser, not jsdom, and not YouTube.
// It implements the element, query, and mutation surface that content.js calls.
// Selector support is only tag, #id, .class, [attr], [attr="value"], and descendants.
// There is no layout, no CSS cascade, and no closed shadow root.
// Mutation records are delivered immediately for childList and href only.

function parseCompound(compound) {
  if (compound === "*") {
    return { all: true };
  }
  const out = { tag: "", id: "", className: "", attr: "", attrValue: null, attrPresent: false };
  let index = 0;
  if (compound[0] !== "#" && compound[0] !== "." && compound[0] !== "[") {
    const match = /^[a-zA-Z][\w-]*/.exec(compound);
    if (!match) {
      throw new Error("bad selector " + compound);
    }
    out.tag = match[0].toLowerCase();
    index = match[0].length;
  }
  while (index < compound.length) {
    if (compound[index] === "#") {
      const match = /^#([\w-]+)/.exec(compound.slice(index));
      out.id = match[1];
      index += match[0].length;
    } else if (compound[index] === ".") {
      const match = /^\.([\w-]+)/.exec(compound.slice(index));
      out.className = match[1];
      index += match[0].length;
    } else if (compound[index] === "[") {
      const match = /^\[([\w-]+)(?:="([^"]*)")?\]/.exec(compound.slice(index));
      out.attr = match[1];
      if (match[2] !== undefined) {
        out.attrValue = match[2];
      } else {
        out.attrPresent = true;
      }
      index += match[0].length;
    } else {
      throw new Error("bad selector " + compound);
    }
  }
  return out;
}

function matchCompound(el, compound) {
  if (compound.all) {
    return true;
  }
  if (compound.tag && el.tagName.toLowerCase() !== compound.tag) {
    return false;
  }
  if (compound.id && el.id !== compound.id) {
    return false;
  }
  if (compound.className && !el.classList.contains(compound.className)) {
    return false;
  }
  if (compound.attr) {
    if (!el.hasAttribute(compound.attr)) {
      return false;
    }
    if (compound.attrValue != null && el.getAttribute(compound.attr) !== compound.attrValue) {
      return false;
    }
  }
  return true;
}

function createHarness(initialHref) {
  const observers = [];
  let mutationCount = 0;
  const location = { href: initialHref };
  const history = {
    pushState(state, title, url) {
      if (typeof url === "string" && url) {
        location.href = new URL(url, location.href).href;
      }
    },
    replaceState(state, title, url) {
      if (typeof url === "string" && url) {
        location.href = new URL(url, location.href).href;
      }
    }
  };
  const timers = [];
  let nextTimer = 1;
  const storageListeners = [];
  let stored;

  function isUnder(ancestor, node) {
    let current = node;
    while (current) {
      if (current === ancestor) {
        return true;
      }
      current = current.parentNode;
    }
    return false;
  }

  function notify(record, node) {
    mutationCount += 1;
    for (const observer of observers) {
      for (const reg of observer.regs) {
        const options = reg.options || {};
        if (record.type === "childList" && !options.childList) {
          continue;
        }
        if (record.type === "attributes") {
          if (!options.attributes) {
            continue;
          }
          if (options.attributeFilter && options.attributeFilter.indexOf(record.attributeName) === -1) {
            continue;
          }
        }
        const subtree = options.subtree !== false;
        if (subtree ? !isUnder(reg.target, node) : reg.target !== node) {
          continue;
        }
        observer.callback([record]);
        break;
      }
    }
  }

  class MutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.regs = [];
      observers.push(this);
    }

    observe(target, options) {
      const existing = this.regs.find((reg) => reg.target === target);
      if (existing) {
        existing.options = options;
      } else {
        this.regs.push({ target, options });
      }
    }

    disconnect() {
      this.regs = [];
    }
  }

  function makeStyle() {
    return {
      display: "",
      filter: "",
      setProperty(name, value) {
        this[name] = value;
      },
      removeProperty(name) {
        this[name] = "";
      }
    };
  }

  function makeElement(document, tag) {
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      attrs: Object.create(null),
      childNodes: [],
      parentNode: null,
      ownerDocument: document,
      style: makeStyle(),
      shadowRoot: null,
      isConnected: false,
      classList: {
        contains(name) {
          return (el.getAttribute("class") || "").split(/\s+/).includes(name);
        }
      }
    };
    Object.defineProperty(el, "id", {
      get() {
        return el.attrs.id || "";
      },
      set(value) {
        el.setAttribute("id", value);
      }
    });
    Object.defineProperty(el, "parentElement", {
      get() {
        return el.parentNode && el.parentNode.nodeType === 1 ? el.parentNode : null;
      }
    });
    Object.defineProperty(el, "textContent", {
      get() {
        return el.childNodes.map((node) => node.textContent || "").join("");
      },
      set(value) {
        el.childNodes = [{ nodeType: 3, textContent: String(value), parentNode: el }];
      }
    });
    el.getAttribute = (name) => (Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null);
    el.hasAttribute = (name) => Object.prototype.hasOwnProperty.call(el.attrs, name);
    el.setAttribute = (name, value) => {
      const next = String(value);
      const prev = el.attrs[name];
      el.attrs[name] = next;
      if (name === "href" && el.isConnected && prev !== next) {
        notify({
          type: "attributes",
          attributeName: "href",
          target: el,
          addedNodes: [],
          removedNodes: []
        }, el);
      }
    };
    el.removeAttribute = (name) => {
      delete el.attrs[name];
    };
    el.appendChild = (child) => {
      if (child.parentNode && child.parentNode.removeChild) {
        child.parentNode.removeChild(child);
      }
      child.parentNode = el;
      el.childNodes.push(child);
      const connected = el.isConnected === true;
      markConnected(child, connected);
      if (connected && child.nodeType === 1) {
        notify({
          type: "childList",
          target: el,
          addedNodes: [child],
          removedNodes: []
        }, el);
      }
      return child;
    };
    el.removeChild = (child) => {
      const index = el.childNodes.indexOf(child);
      if (index >= 0) {
        el.childNodes.splice(index, 1);
      }
      child.parentNode = null;
      markConnected(child, false);
      return child;
    };
    el.remove = () => {
      if (el.parentNode && el.parentNode.removeChild) {
        el.parentNode.removeChild(el);
      }
    };
    el.querySelectorAll = (selector) => querySelectorAll(el, selector);
    return el;
  }

  function markConnected(node, connected) {
    if (!node || node.nodeType !== 1) {
      return;
    }
    node.isConnected = connected;
    for (const child of node.childNodes) {
      markConnected(child, connected);
    }
  }

  function querySelectorAll(root, selector) {
    const parts = selector.trim().split(/\s+/).filter(Boolean).map(parseCompound);
    let nodes = collect(root, (el) => matchCompound(el, parts[0]));
    for (let index = 1; index < parts.length; index += 1) {
      const next = [];
      for (const node of nodes) {
        next.push(...collect(node, (el) => matchCompound(el, parts[index])));
      }
      nodes = next;
    }
    return nodes;
  }

  function collect(root, predicate) {
    const found = [];
    function walk(node) {
      for (const child of node.childNodes || []) {
        if (child.nodeType !== 1) {
          continue;
        }
        if (predicate(child)) {
          found.push(child);
        }
        walk(child);
      }
    }
    walk(root);
    return found;
  }

  const document = {
    nodeType: 9,
    parentNode: null,
    childNodes: [],
    isConnected: true
  };
  const documentElement = makeElement(document, "html");
  documentElement.isConnected = true;
  documentElement.parentNode = document;
  document.childNodes.push(documentElement);
  document.documentElement = documentElement;
  document.createElement = (tag) => makeElement(document, tag);
  document.getElementById = (id) => {
    const matches = collect(document, (el) => el.id === id);
    return matches[0] || null;
  };
  document.querySelectorAll = (selector) => querySelectorAll(document, selector);
  documentElement.querySelectorAll = (selector) => querySelectorAll(documentElement, selector);

  const sandbox = {
    console,
    URL,
    Map,
    Set,
    Promise,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Error,
    RegExp,
    JSON,
    Math,
    Date,
    parseInt,
    parseFloat,
    isNaN,
    queueMicrotask,
    MutationObserver,
    document,
    location,
    history
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.addEventListener = () => {};
  sandbox.setTimeout = (fn) => {
    const id = nextTimer;
    nextTimer += 1;
    timers.push({ id, fn });
    return id;
  };
  sandbox.clearTimeout = (id) => {
    const index = timers.findIndex((timer) => timer.id === id);
    if (index >= 0) {
      timers.splice(index, 1);
    }
  };
  sandbox.browser = {
    storage: {
      local: {
        get(key, callback) {
          const result = {};
          if (stored !== undefined) {
            result[key] = stored;
          }
          callback(result);
        },
        set(payload, callback) {
          if (payload && Object.prototype.hasOwnProperty.call(payload, "settings")) {
            stored = payload.settings;
          }
          if (callback) {
            callback();
          }
        }
      },
      onChanged: {
        addListener(fn) {
          storageListeners.push(fn);
        }
      }
    },
    runtime: {
      onMessage: {
        addListener() {}
      }
    }
  };

  return {
    sandbox,
    document,
    location,
    history,
    mutationCount() {
      return mutationCount;
    },
    flushTimers() {
      const batch = timers.splice(0, timers.length);
      for (const timer of batch) {
        timer.fn();
      }
    },
    setStored(value) {
      stored = value;
    },
    emitStorage(value) {
      stored = value;
      for (const listener of storageListeners) {
        listener({ settings: { newValue: value } }, "local");
      }
    }
  };
}

module.exports = { createHarness };
