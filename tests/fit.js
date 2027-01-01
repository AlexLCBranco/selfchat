"use strict";
// SC-65: what does not fit in the window as it is now. Runs in the page; returns a list of problems in words:
// sideways scroll, text over other text or over a control, text cut with no "…", and controls that are outside
// the window or covered. `root` limits the check to an open dialog, menu or picker.

function findProblems({ root, sideways, cutOk, overOk, cornerOk }) {
  const out = new Set();
  const top = document.querySelector(root);
  if (!top) return [`${root} is missing`];
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const name = element => {
    const own = item => item.id ? `#${item.id}` : `${item.tagName.toLowerCase()}${[...item.classList].map(value => `.${value}`).join("")}`;
    const message = element.closest("[data-message-id]");
    return `${own(element)}${message && message !== element ? ` of ${message.dataset.messageId}` : ""}`;
  };
  const shown = element => element.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true });
  if (document.documentElement.scrollWidth > width) out.add(`the page is ${document.documentElement.scrollWidth}px wide in ${width}px`);

  const all = [top, ...top.querySelectorAll("*")].filter(shown);
  const styles = new Map();
  const styleOf = element => styles.get(element) || (styles.set(element, getComputedStyle(element)), styles.get(element));
  for (const element of all) {
    if (["auto", "scroll"].includes(styleOf(element).overflowX) && element.scrollWidth > element.clientWidth + 1 && !element.matches(sideways) && element.tagName !== "TEXTAREA") out.add(`${name(element)} scrolls sideways (${element.scrollWidth}px in ${element.clientWidth}px)`);
  }

  // The part of a box that is really seen, and whether something cut its sides.
  const seen = (box, element, own) => {
    const rect = { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    let cutBy = null;
    for (let item = own ? element : element.parentElement; item && item !== document.body; item = item.parentElement) {
      const style = styleOf(item);
      if (style.overflowX === "visible" && style.overflowY === "visible") { if (style.position === "fixed") break; continue; }
      if (style.overflowX === "clip" || style.display === "inline") continue;
      const edge = item.getBoundingClientRect();
      if (style.overflowX === "hidden" && style.textOverflow !== "ellipsis" && !item.matches(cutOk) && (rect.left < edge.left - 1.5 || rect.right > edge.right + 1.5)) cutBy = item;
      rect.left = Math.max(rect.left, edge.left); rect.right = Math.min(rect.right, edge.right);
      rect.top = Math.max(rect.top, edge.top); rect.bottom = Math.min(rect.bottom, edge.bottom);
      if (style.position === "fixed") break;
    }
    return { ...rect, cutBy };
  };
  // Rows scrolled under a heading that stays on top are not over it.
  const pinned = element => { for (let item = element; item && item !== top; item = item.parentElement) if (styleOf(item).position === "sticky") return item; return null; };
  const big = rect => rect.right - rect.left > 2 && rect.bottom - rect.top > 2;
  const boxes = [];
  const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const element = node.parentElement;
    if (!node.data.trim() || !shown(element) || element.closest("option, script, style, svg")) continue;
    if (element.tagName === "TEXTAREA") continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const line of range.getClientRects()) {
      const rect = seen(line, element, true);
      if (rect.cutBy) out.add(`"${node.data.trim().slice(0, 30)}" is cut by ${name(rect.cutBy)}`);
      // Letters are lower than their line: two lines of one text may touch.
      const slack = (line.bottom - line.top) * .15;
      const box = { corner: Boolean(element.closest(cornerOk)), left: rect.left + .5, right: rect.right - .5, top: Math.max(rect.top, line.top + slack), bottom: Math.min(rect.bottom, line.bottom - slack), element, text: node.data.trim().slice(0, 30) };
      if (!big(box)) continue;
      if (box.left < -1 || box.right > width + 1) out.add(`"${box.text}" is outside the window`);
      boxes.push(box);
    }
  }
  const controls = all.filter(element => element.matches("button, input, select, textarea, a[href], [role=checkbox]") && styleOf(element).pointerEvents !== "none" && !element.matches("input[type=file]"));
  for (const element of controls) {
    if (element.matches("a")) continue;
    const box = { ...seen(element.getBoundingClientRect(), element, false), element, control: true, text: name(element) };
    if (big(box)) boxes.push(box);
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i], b = boxes[j];
      if (a.element === b.element || a.element.contains(b.element) || b.element.contains(a.element)) continue;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 2 || Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 2) continue;
      if (a.element.closest(overOk) || b.element.closest(overOk)) continue;
      if ((a.control || a.corner) && (b.control || b.corner) && (a.element.closest(cornerOk) || b.element.closest(cornerOk))) continue;
      // On a touch screen the row's menu button is a big unseen square; its sign is clear of the text.
      if (matchMedia("(hover: none)").matches && (a.element.matches(".chat-row-menu-button") || b.element.matches(".chat-row-menu-button"))) continue;
      if (pinned(a.element) !== pinned(b.element)) continue;
      out.add(`"${a.text}" (${name(a.element)}) is over "${b.text}" (${name(b.element)})`);
    }
  }

  // Every control can be brought into view, and a click on its middle lands on it.
  const places = all.filter(element => element.scrollTop || element.scrollLeft).map(element => [element, element.scrollTop, element.scrollLeft]);
  for (const element of controls) {
    if (element.disabled) continue;
    element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    const box = element.getClientRects()[0];
    if (!box || !box.width) continue;
    if (box.left < -1 || box.right > width + 1 || box.top < -1 || (box.bottom > height + 1 && box.height < height / 2)) { out.add(`${name(element)} is outside the window (${[box.left, box.top, box.right, box.bottom].map(Math.round)})`); continue; }
    const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
    if (!hit || !(element.contains(hit) || hit.contains(element) && hit.matches("label, a, button") || hit.closest(overOk))) out.add(`${name(element)} is covered by ${hit ? name(hit) : "nothing"}`);
  }
  for (const element of all) if (element.scrollTop || element.scrollLeft) element.scrollTo({ top: 0, left: 0, behavior: "instant" });
  places.forEach(([element, y, x]) => element.scrollTo({ top: y, left: x, behavior: "instant" }));
  return [...out];
}

// Rows made to scroll sideways, text cut on purpose (a long message folded, code), and the arrows that lie over a
// row's ends (SC-47).
const SIDEWAYS = ".ramble-row, .image-preview-list, pre";
const CUT_OK = ".message-long .message-content, pre, .chat-avatar, .chat-row-avatar";
const OVER_OK = ".ramble-arrow";
// Small buttons that sit on the corner of a bigger one on purpose: a chat row's menu, × on a picture to send.
const CORNER_OK = ".chat-row-menu-button, [data-remove-pending-image]";

function fit(page, root = "#app") {
  return page.evaluate(findProblems, { root, sideways: SIDEWAYS, cutOk: CUT_OK, overOk: OVER_OK, cornerOk: CORNER_OK });
}

module.exports = { fit };
