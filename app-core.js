(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SelfChatAppCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  // The text stays in the composer until the server has saved the message to disk.
  // Only then is the sent text removed from the composer and the message shown.
  function createTextSendController(options) {
    let sending = false;
    return async function sendText() {
      if (sending) return false;
      const raw = options.getInput();
      const text = raw.trim();
      if (!text) return false;

      sending = true;
      const message = {
        id: options.createId(),
        chatId: options.getChatId(),
        text,
        createdAt: options.now(),
        editedAt: null,
        ...(options.getExtra?.() || {})
      };
      try {
        await options.persist(message, "");
      } catch (error) {
        options.onFailure?.(error, message);
        return false;
      } finally {
        sending = false;
      }
      const current = options.getInput();
      options.setInput(current === raw ? "" : current.startsWith(raw) ? current.slice(raw.length).replace(/^\n+/, "") : current);
      options.onSaved?.(message);
      return true;
    };
  }

  function sortChatsByPinAndActivity(chats, messages) {
    const activity = new Map((chats || []).map(chat => [chat.id, chat.createdAt || ""]));
    (messages || []).forEach(message => {
      const current = activity.get(message.chatId) || "";
      if ((message.createdAt || "") > current) activity.set(message.chatId, message.createdAt || "");
    });
    return [...(chats || [])].sort((a, b) => {
      const pinDifference = Number(Boolean(b.pinnedAt)) - Number(Boolean(a.pinnedAt));
      if (pinDifference) return pinDifference;
      const aOrder = Number.isFinite(a.orderIndex) ? a.orderIndex : null;
      const bOrder = Number.isFinite(b.orderIndex) ? b.orderIndex : null;
      if (aOrder !== null || bOrder !== null) {
        if (aOrder === null && bOrder !== null) return -1;
        if (aOrder !== null && bOrder === null) return 1;
        if (aOrder !== bOrder) return aOrder - bOrder;
      }
      return String(activity.get(b.id) || "").localeCompare(String(activity.get(a.id) || ""))
        || String(a.id || "").localeCompare(String(b.id || ""));
    });
  }

  function groupGlobalMessages(chats, messages, hiddenChatIds = []) {
    const activeChatIds = new Set((chats || []).map(chat => chat?.id).filter(Boolean));
    const hidden = hiddenChatIds instanceof Set ? hiddenChatIds : new Set(hiddenChatIds || []);
    const ordered = (messages || [])
      .filter(message => message?.id && activeChatIds.has(message.chatId) && !hidden.has(message.chatId))
      .slice()
      .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
        || String(a.id).localeCompare(String(b.id)));
    return ordered.reduce((groups, message) => {
      const current = groups.at(-1);
      if (current?.chatId === message.chatId) current.messages.push(message);
      else groups.push({ chatId: message.chatId, messages: [message] });
      return groups;
    }, []);
  }

  function assignChatOrder(group, updatedAt) {
    const changed = [];
    group.forEach((chat, index) => {
      if (chat.orderIndex === index) return;
      chat.orderIndex = index;
      chat.updatedAt = updatedAt;
      changed.push(chat);
    });
    return changed;
  }

  function reorderChat(chats, messages, chatId, targetId, placement, updatedAt) {
    if (!chatId || !targetId || chatId === targetId) return [];
    const ordered = sortChatsByPinAndActivity(chats, messages);
    const moving = ordered.find(chat => chat.id === chatId);
    const target = ordered.find(chat => chat.id === targetId);
    if (!moving || !target || Boolean(moving.pinnedAt) !== Boolean(target.pinnedAt)) return [];
    const group = ordered.filter(chat => Boolean(chat.pinnedAt) === Boolean(moving.pinnedAt));
    group.splice(group.findIndex(chat => chat.id === moving.id), 1);
    const targetIndex = group.findIndex(chat => chat.id === target.id);
    group.splice(targetIndex + (placement === "after" ? 1 : 0), 0, moving);
    return assignChatOrder(group, updatedAt);
  }

  function moveChatByOffset(chats, messages, chatId, offset, updatedAt) {
    const ordered = sortChatsByPinAndActivity(chats, messages);
    const moving = ordered.find(chat => chat.id === chatId);
    if (!moving || !offset) return [];
    const group = ordered.filter(chat => Boolean(chat.pinnedAt) === Boolean(moving.pinnedAt));
    const from = group.findIndex(chat => chat.id === chatId);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= group.length) return [];
    [group[from], group[to]] = [group[to], group[from]];
    return assignChatOrder(group, updatedAt);
  }

  function setChatPinned(chat, pinned, updatedAt) {
    if (!chat) return null;
    if (pinned) chat.pinnedAt = updatedAt;
    else delete chat.pinnedAt;
    delete chat.orderIndex;
    chat.updatedAt = updatedAt;
    return chat;
  }

  function setMessageFlag(message, field, enabled, updatedAt) {
    if (!message || !["starredAt", "pinnedAt"].includes(field)) return null;
    if (enabled) message[field] = updatedAt;
    else delete message[field];
    message.updatedAt = updatedAt;
    return message;
  }

  // SC-51: a chat's day turns at 06:00 local time, as calendarkit's does: at 02:00 it is still the
  // day before. The one rule for every day line, day word and date filter; the Bets chat's betting
  // day is another one (rambleDayOf). Local clock hours, not "minus 6 hours", so a clock change
  // never moves the turn. Returns "YYYY-MM-DD", or "" for a time that cannot be read.
  const CHAT_DAY_START_HOUR = 6;
  function chatDayOf(value = new Date()) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getHours() < CHAT_DAY_START_HOUR ? 1 : 0), 12);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  }

  // The same day as a date at noon, to write it out.
  const chatDayDate = value => new Date(`${chatDayOf(value)}T12:00:00`);

  function messageMatchesFilters(message, filters = {}, labelForMessage = messagePlainText) {
    const query = String(filters.query || "").trim().toLocaleLowerCase();
    const label = String(labelForMessage(message) || "");
    const type = filters.type || "all";
    const hasLink = /https?:\/\/[^\s<>]+/i.test(label);
    const typeMatches = type === "all"
      || (type === "text" && !["image", "file", "sticker"].includes(message?.type))
      || type === message?.type
      || (type === "link" && hasLink);
    const day = chatDayOf(message?.createdAt || "");
    const afterStart = !filters.dateFrom || day >= filters.dateFrom;
    const beforeEnd = !filters.dateTo || day <= filters.dateTo;
    const tagMatches = !filters.tag || (message?.tags || []).some(tag => String(tag).toLocaleLowerCase() === String(filters.tag).toLocaleLowerCase());
    return typeMatches && tagMatches && afterStart && beforeEnd && (!query || label.toLocaleLowerCase().includes(query));
  }

  function normalizeMessageTags(value) {
    const seen = new Set();
    return (Array.isArray(value) ? value : String(value || "").split(","))
      .map(tag => String(tag).trim().replace(/^#/, "").slice(0, 24))
      .filter(tag => {
        const key = tag.toLocaleLowerCase();
        if (!tag || seen.has(key) || seen.size >= 10) return false;
        seen.add(key);
        return true;
      });
  }

  function setChatNote(chat, value, updatedAt) {
    if (!chat || !updatedAt) return null;
    const note = String(value || "").replace(/\r\n?/g, "\n").slice(0, 10000);
    if (note.trim()) chat.note = note;
    else delete chat.note;
    chat.noteUpdatedAt = updatedAt;
    chat.updatedAt = updatedAt;
    return chat;
  }

  function resolveSplitChatId(chats, activeChatId, requestedChatId) {
    const candidates = (Array.isArray(chats) ? chats : []).filter(chat => chat?.id && chat.id !== activeChatId);
    return candidates.some(chat => chat.id === requestedChatId) ? requestedChatId : candidates[0]?.id || null;
  }

  function duplicateMessage(message, id, createdAt) {
    if (!message || !id || !createdAt) return null;
    const copy = JSON.parse(JSON.stringify(message));
    Object.assign(copy, { id, createdAt, editedAt: null });
    ["updatedAt", "movedAt", "editHistory", "starredAt", "pinnedAt", "replyToId", "replyPreview", "doneAt", "doneBefore", "snoozedUntil"].forEach(field => delete copy[field]);
    return copy;
  }

  function parseFencedCode(value) {
    const text = String(value || "");
    const parts = [];
    const pattern = /```([^\n`]*)\n?([\s\S]*?)```/g;
    let cursor = 0;
    for (const match of text.matchAll(pattern)) {
      if (match.index > cursor) parts.push({ type: "text", text: text.slice(cursor, match.index) });
      parts.push({ type: "code", language: match[1].trim().slice(0, 40), code: match[2].replace(/\n$/, "") });
      cursor = match.index + match[0].length;
    }
    if (cursor < text.length) parts.push({ type: "text", text: text.slice(cursor) });
    return parts.length ? parts : [{ type: "text", text }];
  }

  function moveMessagesToTrash(state, messageIds, deletedAt) {
    const ids = new Set(messageIds);
    const messages = state.messages.filter(message => ids.has(message.id));
    if (!messages.length) return null;
    const previousTrash = state.trash.filter(item => ids.has(item.entityId));
    const previousDeletedIds = state.deletedMessageIds.filter(id => ids.has(id));

    state.trash = state.trash.filter(item => !ids.has(item.entityId));
    messages.forEach(message => state.trash.push({
      id: `message:${message.id}`,
      entityType: "message",
      entityId: message.id,
      deletedAt,
      payload: { message: structuredClone(message), originalChatId: message.chatId }
    }));
    state.messages = state.messages.filter(message => !ids.has(message.id));
    state.deletedMessageIds = [...new Set([...state.deletedMessageIds, ...messages.map(message => message.id)])];
    return { messages: structuredClone(messages), previousTrash: structuredClone(previousTrash), previousDeletedIds };
  }

  function moveMessages(state, messageIds, targetChatId, movedAt) {
    const ids = new Set(messageIds || []);
    if (!ids.size || !state.chats?.some(chat => chat.id === targetChatId)) return [];
    const moving = (state.messages || []).filter(message => ids.has(message.id) && message.chatId !== targetChatId);
    moving.forEach(message => {
      message.chatId = targetChatId;
      message.movedAt = movedAt;
    });
    return moving;
  }

  function undoMessagesToTrash(state, token) {
    if (!token?.messages?.length) return [];
    const ids = new Set(token.messages.map(message => message.id));
    state.trash = state.trash.filter(item => !ids.has(item.entityId));
    state.trash.push(...structuredClone(token.previousTrash || []));
    const existingIds = new Set(state.messages.map(message => message.id));
    const restored = token.messages.filter(message => !existingIds.has(message.id));
    state.messages.push(...structuredClone(restored));
    state.deletedMessageIds = state.deletedMessageIds.filter(id => !ids.has(id));
    state.deletedMessageIds.push(...(token.previousDeletedIds || []).filter(id => !state.deletedMessageIds.includes(id)));
    return restored;
  }

  // SC-50: the longest start of the text that fits (fits(candidate) says whether it does), cut
  // after a whole word and ended with "…". The whole text when it fits. Only a first word too long
  // to fit on its own is cut inside the word. Whitespace runs count as one space.
  function fitTextAtWord(text, fits) {
    const full = String(text ?? "").replace(/\s+/g, " ").trim();
    if (!full || fits(full)) return full;
    const ends = [];
    for (let index = full.indexOf(" "); index > 0; index = full.indexOf(" ", index + 1)) ends.push(index);
    const atWord = count => `${full.slice(0, ends[count - 1]).replace(/[\s.,;:!?…-]+$/, "")}…`;
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fits(atWord(mid))) low = mid;
      else high = mid - 1;
    }
    if (low > 0) return atWord(low);
    // Not even the first word fits: cut it where it must.
    let chars = 0;
    let most = ends.length ? ends[0] : full.length;
    while (chars < most) {
      const mid = Math.ceil((chars + most) / 2);
      if (fits(`${full.slice(0, mid)}…`)) chars = mid;
      else most = mid - 1;
    }
    return `${full.slice(0, Math.max(1, chars))}…`;
  }

  function messagePlainText(message, stickerLabel = "Sticker") {
    if (!message) return "";
    if (message.type === "image") return message.caption || (messageImages(message).length > 1 ? `${messageImages(message).length} pictures` : message.imageName || "Image");
    if (message.type === "file") return message.caption || message.fileName || "File";
    if (message.type === "sticker") return stickerLabel;
    if (message.type === "divider") return "";
    return message.text || "";
  }

  // SC-40: the pictures of an image message, in order. A message with several pictures lists them
  // in `images` (the first is also its `imageId`, so older copies of the app still show one);
  // an older message has only `imageId`.
  function messageImages(message) {
    if (message?.type !== "image") return [];
    const list = Array.isArray(message.images) ? message.images.filter(image => image && typeof image.imageId === "string" && image.imageId) : [];
    if (list.length) return list.map(image => ({ imageId: image.imageId, imageName: image.imageName || "", imageType: image.imageType || "" }));
    return message.imageId ? [{ imageId: message.imageId, imageName: message.imageName || "", imageType: message.imageType || "" }] : [];
  }

  function copySelectedText(messages, selectedIds, labelForMessage = messagePlainText) {
    const ids = selectedIds instanceof Set ? selectedIds : new Set(selectedIds || []);
    return [...(messages || [])]
      .filter(message => ids.has(message.id))
      .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.id).localeCompare(String(b.id)))
      .map(message => labelForMessage(message))
      .filter(Boolean)
      .join("\n\n");
  }

  // Named timeline sections (SC-18). A section is a divider stored on its chat as { id, name, at }.
  // It sits before every message created after `at`, so deleting or moving messages never disturbs it.
  function chatSections(chat) {
    return (Array.isArray(chat?.sections) ? chat.sections : [])
      .filter(section => section && typeof section.id === "string" && Number.isFinite(Date.parse(section.at)))
      .slice()
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id));
  }

  function normalizeSectionName(value) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, 60);
  }

  function addSection(chat, section, updatedAt) {
    if (!chat || !section?.id || !Number.isFinite(Date.parse(section.at)) || !updatedAt) return null;
    const added = { id: section.id, name: normalizeSectionName(section.name), at: new Date(Date.parse(section.at)).toISOString() };
    chat.sections = [...chatSections(chat).filter(item => item.id !== added.id), added];
    chat.updatedAt = updatedAt;
    return added;
  }

  function renameSection(chat, sectionId, name, updatedAt) {
    const section = chatSections(chat).find(item => item.id === sectionId);
    if (!section || !updatedAt) return null;
    chat.sections = chatSections(chat).map(item => item.id === sectionId ? { ...item, name: normalizeSectionName(name) } : item);
    chat.updatedAt = updatedAt;
    return chat.sections.find(item => item.id === sectionId);
  }

  function removeSection(chat, sectionId, updatedAt) {
    const section = chatSections(chat).find(item => item.id === sectionId);
    if (!section || !updatedAt) return null;
    const rest = chatSections(chat).filter(item => item.id !== sectionId);
    if (rest.length) chat.sections = rest; else delete chat.sections;
    chat.updatedAt = updatedAt;
    return section;
  }

  // The moment just before a message, so a section created there lands directly above it.
  function sectionTimeBefore(message) {
    const time = Date.parse(message?.createdAt);
    return Number.isFinite(time) ? new Date(time - 1).toISOString() : null;
  }

  // Messages (already in timeline order) with the chat's sections placed between them.
  function buildTimeline(messages, sections) {
    const dividers = chatSections({ sections });
    const items = [];
    let next = 0;
    (messages || []).forEach(message => {
      const time = Date.parse(message.createdAt);
      while (next < dividers.length && Date.parse(dividers[next].at) < time) items.push({ type: "section", section: dividers[next++] });
      items.push({ type: "message", message });
    });
    while (next < dividers.length) items.push({ type: "section", section: dividers[next++] });
    return items;
  }

  // Everything under one divider: up to the next divider or the end of the chat.
  function messagesBelowSection(messages, sections, sectionId) {
    const items = buildTimeline(messages, sections);
    const start = items.findIndex(item => item.type === "section" && item.section.id === sectionId);
    if (start < 0) return [];
    const below = [];
    for (let index = start + 1; index < items.length && items[index].type === "message"; index += 1) below.push(items[index].message);
    return below;
  }

  function sectionCopyText(messages, sections, sectionId, labelForMessage = messagePlainText) {
    return messagesBelowSection(messages, sections, sectionId).map(message => labelForMessage(message)).filter(Boolean).join("\n\n");
  }

  function resolveReply(state, message, labelForMessage = messagePlainText) {
    if (!message?.replyToId) return null;
    const live = state.messages?.find(item => item.id === message.replyToId);
    if (live) return {
      id: live.id,
      chatId: live.chatId,
      text: labelForMessage(live),
      status: live.chatId === message.chatId ? "available" : "moved"
    };
    const trashed = state.trash?.find(item => item.entityType === "message" && item.entityId === message.replyToId)?.payload?.message;
    if (trashed) return { id: trashed.id, chatId: trashed.chatId, text: labelForMessage(trashed), status: "trashed" };
    return {
      id: message.replyToId,
      chatId: null,
      text: message.replyPreview || "Original message",
      status: "deleted"
    };
  }

  // SC-30: batch dividers are messages of type "divider". Every message after one is numbered as
  // an item, restarting at the next divider; pictures are counted on their own (img 1, img 2, ...).
  // A reply to an item of the same batch, and the extra pictures of one send (no caption, sent
  // within a few ms of the previous attachment), share that item's number. Nothing is stored.
  const DASH_LINE = /^\s*[-‐‑‒–—―_=]{3,}\s*$/;
  function isBatchDivider(message) {
    return message?.type === "divider";
  }
  function looksLikeDashDivider(message) {
    return Boolean(message) && !message.type && DASH_LINE.test(String(message.text || ""));
  }
  // SC-49: a typed message that is only 3 or more "-" (spaces around them ignored) is sent as a divider.
  function isDashDividerText(text) {
    return /^\s*-{3,}\s*$/.test(String(text ?? ""));
  }
  function isAttachment(message) {
    return message?.type === "image" || message?.type === "file";
  }
  function batchNumbers(messages) {
    const numbers = new Map();
    const batches = new Map();
    let batch = null;
    let previous = null;
    (messages || []).forEach(message => {
      if (isBatchDivider(message)) {
        batch = { dividerId: message.id, items: 0, images: 0, itemIds: [] };
        batches.set(message.id, batch);
        previous = null;
        return;
      }
      if (!batch) return;
      const repliedTo = message.replyToId ? numbers.get(message.replyToId) : null;
      const sameSend = !repliedTo && previous && isAttachment(message) && isAttachment(previous) && !message.caption && !message.replyToId
        && Date.parse(message.createdAt) - Date.parse(previous.createdAt) <= 5;
      const shared = repliedTo?.dividerId === batch.dividerId ? repliedTo : sameSend ? numbers.get(previous.id) : null;
      const item = shared ? shared.item : ++batch.items;
      const imgs = messageImages(message).map(() => ++batch.images);
      const img = imgs.length ? imgs[0] : null;
      numbers.set(message.id, { item, img, imgs, dividerId: batch.dividerId, joined: Boolean(shared) });
      batch.itemIds.push(message.id);
      previous = message;
    });
    return { numbers, batches };
  }

  // The text pasted into Claude chat: the heading (SC-63), an empty line, then one numbered line per
  // item; a picture's caption is followed by "(img N)"; joined messages follow on the same line.
  const BATCH_COPY_HEADING = "new feature backlog batch";
  function batchCopyText(messages, dividerId, labelForMessage = messagePlainText) {
    const { numbers, batches } = batchNumbers(messages);
    const batch = batches.get(dividerId);
    if (!batch?.items) return "";
    const byId = new Map((messages || []).map(message => [message.id, message]));
    const items = new Map();
    batch.itemIds.forEach(id => {
      const message = byId.get(id);
      const { item, img, imgs } = numbers.get(id);
      if (!items.has(item)) items.set(item, { parts: [], imgs: [] });
      const entry = items.get(item);
      if (img) {
        // Pictures sent together collect into one "(img 1, img 2)" after the caption.
        const caption = String(message.caption || "").trim();
        if (caption || !entry.pendingImgs) {
          entry.pendingImgs = [];
          entry.parts.push({ caption, imgs: entry.pendingImgs });
        }
        imgs.forEach(number => entry.pendingImgs.push(`img ${number}`));
        return;
      }
      entry.pendingImgs = null;
      const text = String(message.type ? labelForMessage(message) : message.text || "").trim();
      if (text) entry.parts.push({ text });
    });
    // SC-31: the item's project chips (each message of the item may carry one) start the line.
    const projects = new Map();
    batch.itemIds.forEach(id => {
      const project = normalizeProjectName(byId.get(id)?.project);
      if (!project) return;
      const item = numbers.get(id).item;
      if (!projects.has(item)) projects.set(item, []);
      if (!projects.get(item).includes(project)) projects.get(item).push(project);
    });
    // SC-32: then the item's kind ("[idea]", "[question]"); Build is the start value and writes nothing.
    const kinds = new Map();
    batch.itemIds.forEach(id => {
      const kind = normalizeKind(byId.get(id)?.kind);
      if (kind === "build") return;
      const item = numbers.get(id).item;
      if (!kinds.has(item)) kinds.set(item, []);
      if (!kinds.get(item).includes(kind)) kinds.get(item).push(kind);
    });
    const list = [...items.entries()].map(([item, entry]) => `${item}. ${[
      ...(projects.get(item) || []).map(project => `[${project}]`),
      ...(kinds.get(item) || []).map(kind => `[${kind}]`),
      ...entry.parts.map(part => part.imgs
        ? [part.caption, `(${part.imgs.join(", ")})`].filter(Boolean).join(" ")
        : part.text)
    ].join(" ")}`.trimEnd()).join("\n");
    return `${BATCH_COPY_HEADING}\n\n${list}`;
  }

  // SC-66: a copied batch's own folder, "2027-01-01 1719" (local time); "(2)", "(3)"… when that
  // minute already has one. `attempt` counts from 1.
  function batchFolderName(date, attempt = 1) {
    const two = value => String(value).padStart(2, "0");
    const name = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}${two(date.getMinutes())}`;
    return attempt > 1 ? `${name} (${attempt})` : name;
  }

  // "img 3.png": the number in the copied list, with the picture's own file type.
  function batchPictureFileName(img, imageName, type) {
    const extension = String(imageName || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || String(type || "image/png").split("/")[1] || "png";
    return `img ${img}.${extension.toLowerCase()}`;
  }

  // SC-31: one project chip per message. The list of projects is the owner's (editable in
  // Settings); the project last set on any message is offered first, then the list, then any
  // other project already used in these messages (so a project added on another device shows).
  const DEFAULT_PROJECTS = Object.freeze(["BetTracker", "BacklogKit", "FootyKit", "CalendarKit", "Gauntlet", "StatMuse Builder", "SelfChat", "RotationKit", "other"]);
  const MAX_PROJECTS = 30;
  function normalizeProjectName(value) {
    return String(value || "").replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  }
  function uniqueProjects(values) {
    const seen = new Set();
    const result = [];
    (values || []).forEach(value => {
      const name = normalizeProjectName(value);
      if (!name || seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      result.push(name);
    });
    return result;
  }
  // The Settings text: one project per line (commas also separate). Empty means the default list.
  function parseProjectList(text) {
    const list = uniqueProjects(String(text || "").split(/[\n,]/)).slice(0, MAX_PROJECTS);
    return list.length ? list : [...DEFAULT_PROJECTS];
  }
  function lastUsedProject(messages) {
    let last = null;
    (messages || []).forEach(message => {
      const project = normalizeProjectName(message?.project);
      if (!project) return;
      const at = String(message.projectAt || "");
      if (!last || at > last.at) last = { project, at };
    });
    return last?.project || "";
  }
  function projectChoices(list, messages) {
    const used = (messages || []).filter(message => normalizeProjectName(message?.project))
      .sort((a, b) => String(b.projectAt || "").localeCompare(String(a.projectAt || "")))
      .map(message => message.project);
    return uniqueProjects([lastUsedProject(messages), ...(list && list.length ? list : DEFAULT_PROJECTS), ...used]);
  }
  // Sets (or with an empty name clears) a message's project; returns whether anything changed.
  function setMessageProject(message, project, now) {
    if (!message) return false;
    const name = normalizeProjectName(project);
    if (name === normalizeProjectName(message.project)) return false;
    if (name) {
      message.project = name;
      message.projectAt = now;
    } else {
      delete message.project;
      delete message.projectAt;
    }
    return true;
  }

  // SC-32: one kind per batch item. Build is the start value: it is never stored (no field).
  // One tap on the chip moves to the next kind: build → idea → question → build.
  const ITEM_KINDS = Object.freeze(["build", "idea", "question"]);
  function normalizeKind(value) {
    const kind = String(value || "").trim().toLowerCase();
    return ITEM_KINDS.includes(kind) ? kind : "build";
  }
  function nextKind(value) {
    return ITEM_KINDS[(ITEM_KINDS.indexOf(normalizeKind(value)) + 1) % ITEM_KINDS.length];
  }
  // Sets a message's kind (Build removes the field); returns whether anything changed.
  function setMessageKind(message, kind) {
    if (!message) return false;
    const next = normalizeKind(kind);
    if (next === normalizeKind(message.kind) && (next !== "build" || !("kind" in message))) return false;
    if (next === "build") delete message.kind;
    else message.kind = next;
    return true;
  }

  // SC-33: the receipt Claude chat sends back for a batch. It ends with a plain block:
  //   RECEIPT 2026-12-10
  //   1 → bettracker BT-88
  //   14 → calendarkit CK-55, footykit FK-113, gauntlet GT-41
  //   4 → not recorded: question
  //   7 → bettracker BT-205 | Option A: a header line per rung
  // Everything after the first " | " of a line is its note (SC-58), kept as typed.
  // Only that block is read; anything else pasted with it (the table above it) is ignored.
  // Tolerated: Markdown code fences, bullets, bold, "->" or "=>" for the arrow, blank lines in the
  // block, "\r\n", and the whole block run into one line (text selected from a rendered page).
  const RECEIPT_HEAD = /^RECEIPT\s*[:–—-]?\s*(\d{4}-\d{2}-\d{2})\b\s*(.*)$/i;
  const RECEIPT_ARROW = "(?:→|⟶|➔|➜|⇒|-+>|=+>|–>|—>)";
  const RECEIPT_ITEM = new RegExp(`^(\\d{1,4})\\s*[.)]?\\s*${RECEIPT_ARROW}\\s*(.*)$`);
  const RECEIPT_SPLIT = new RegExp(`\\s+(?=\\d{1,4}\\s*[.)]?\\s*${RECEIPT_ARROW}\\s)`);
  function cleanReceiptLine(line) {
    return String(line || "").replace(/[  ]/g, " ").trim()
      .replace(/^(?:>\s*)+/, "").replace(/^(?:[-*•+]\s+)/, "")
      .replace(/^(?:\*\*|__|`)+|(?:\*\*|__|`)+$/g, "").trim();
  }
  // In a block run into one line a note ends where the next item starts: a number, an arrow, and
  // then a backlog ID or "not recorded" (so "3 → 4 rungs" in a note stays text).
  const RECEIPT_NOTE = /\s\|(?:\s|$)/;
  const RECEIPT_NOTE_LENGTH = 200;
  const RECEIPT_NEXT = new RegExp(`(?:^|\\s)\\s*(?=\\d{1,4}\\s*[.)]?\\s*${RECEIPT_ARROW}\\s*(?:not\\s+recorded\\b|(?:[\\w.-]+\\s*[\\s/:]\\s*)?[A-Za-z]+-\\d))`, "i");
  // A line with a note keeps the marks at its end (they are the note's), unless they wrap the line.
  function receiptLine(line) {
    const open = String(line || "").trim().replace(/^(?:>\s*)+/, "").replace(/^(?:[-*•+]\s+)/, "");
    return RECEIPT_NOTE.test(open) && !/^(?:\*\*|__|`)/.test(open) ? open : cleanReceiptLine(line);
  }
  // One line of the block → [{ text: "7 → bettracker BT-205", note }], more than one when run together.
  function receiptPieces(line, oneLine) {
    const pieces = [];
    let left = line;
    while (left) {
      const bar = left.search(RECEIPT_NOTE);
      const items = (bar < 0 ? left : left.slice(0, bar)).split(RECEIPT_SPLIT).map(text => ({ text: cleanReceiptLine(text), note: "" }));
      pieces.push(...items);
      if (bar < 0) break;
      const rest = left.slice(bar + 2);
      const next = oneLine ? rest.search(RECEIPT_NEXT) : -1;
      items.at(-1).note = Array.from((next < 0 ? rest : rest.slice(0, next)).trim()).slice(0, RECEIPT_NOTE_LENGTH).join("");
      left = next < 0 ? "" : rest.slice(next).trim();
    }
    return pieces;
  }
  // The right side of one line, as stored on the message: "calendarkit CK-55, footykit FK-113"
  // or "not recorded: question".
  function normalizeReceiptOutcome(value) {
    const text = cleanReceiptLine(value).replace(/\s+/g, " ").replace(/[.;]+$/, "").trim();
    if (!text) return "";
    const skipped = text.match(/^not\s+recorded\b\s*[:,–—-]?\s*(.*)$/i);
    if (skipped) return skipped[1].trim() ? `not recorded: ${skipped[1].trim()}` : "not recorded";
    return text.split(/\s*[,;]\s*/).map(part => part.replace(/^(.*?)\s*[/:]\s*([A-Za-z]+-\d+\w*)$/, "$1 $2").trim()).filter(Boolean).join(", ");
  }
  // The tags drawn for a stored outcome: one per backlog ID (the repo in its title), or the reason.
  function receiptTags(value) {
    const text = normalizeReceiptOutcome(value);
    if (!text) return [];
    if (/^not recorded\b/.test(text)) {
      const reason = text.replace(/^not recorded:?\s*/, "");
      return [{ text: reason || "not recorded", title: text, recorded: false }];
    }
    return text.split(", ").map(part => {
      const words = part.split(" ");
      const id = words.pop();
      return { text: id, title: part, repo: words.join(" "), recorded: true };
    });
  }
  // → { day, items: Map(item number → outcome), notes: Map(item number → note) }, or null when the text holds no receipt block.
  function parseReceipt(text) {
    const lines = String(text || "").split(/\r\n|\r|\n/).map(receiptLine);
    let start = -1;
    lines.forEach((line, index) => { if (RECEIPT_HEAD.test(line)) start = index; });
    if (start < 0) return null;
    const [, day, rest] = lines[start].match(RECEIPT_HEAD);
    const items = new Map();
    const notes = new Map();
    const body = [rest, ...lines.slice(start + 1)];
    for (let index = 0; index < body.length; index += 1) {
      const line = body[index];
      if (!line || /^(?:`{3,}|~{3,})\w*$/.test(line)) continue;
      const pieces = receiptPieces(line, index === 0);
      if (!RECEIPT_ITEM.test(pieces[0].text)) {
        if (index === 0) continue;
        break;
      }
      pieces.forEach(({ text: piece, note }) => {
        const match = piece.match(RECEIPT_ITEM);
        if (!match) return;
        const outcome = normalizeReceiptOutcome(match[2]);
        if (!outcome) return;
        items.set(Number(match[1]), outcome);
        if (note) notes.set(Number(match[1]), note);
        else notes.delete(Number(match[1]));
      });
    }
    return items.size ? { day, items, notes } : null;
  }

  // The first message of each item carries the item's outcome as `became` and the line's note as
  // `becameNote`; the batch's divider remembers the receipt's day. A newer receipt replaces every
  // tag and note of the batch: an item with no line loses its tag, a line with no note the note. Returns null for an unknown divider.
  function applyReceipt(messages, dividerId, receipt) {
    const { numbers, batches } = batchNumbers(messages);
    const batch = batches.get(dividerId);
    const divider = (messages || []).find(message => message.id === dividerId);
    if (!batch || !divider || !receipt) return null;
    const byId = new Map(messages.map(message => [message.id, message]));
    const heads = new Map();
    batch.itemIds.forEach(id => { const { item } = numbers.get(id); if (!heads.has(item)) heads.set(item, id); });
    const changedIds = [];
    batch.itemIds.forEach(id => {
      const message = byId.get(id);
      const { item } = numbers.get(id);
      const head = heads.get(item) === id;
      const next = { became: head && receipt.items.get(item) || "", becameNote: head && receipt.notes?.get(item) || "" };
      const changed = Object.keys(next).filter(key => (message[key] || "") !== next[key]);
      changed.forEach(key => {
        if (next[key]) message[key] = next[key];
        else delete message[key];
      });
      if (changed.length) changedIds.push(id);
    });
    if (divider.receiptDay !== receipt.day) {
      divider.receiptDay = receipt.day;
      changedIds.push(dividerId);
    }
    return {
      changedIds,
      items: batch.items,
      missing: [...heads.keys()].filter(item => !receipt.items.has(item)),
      extra: [...receipt.items.keys()].filter(item => !heads.has(item)).sort((a, b) => a - b)
    };
  }

  // What the divider says once a receipt was read: "22 sent · 21 accounted for", and the item
  // numbers with no outcome (a line missing from the receipt, or an item written after it).
  function batchReceiptStatus(messages, dividerId) {
    const divider = (messages || []).find(message => message.id === dividerId);
    if (!divider?.receiptDay) return null;
    const { numbers, batches } = batchNumbers(messages);
    const batch = batches.get(dividerId);
    if (!batch) return null;
    const byId = new Map(messages.map(message => [message.id, message]));
    const accounted = new Set();
    batch.itemIds.forEach(id => { if (normalizeReceiptOutcome(byId.get(id)?.became)) accounted.add(numbers.get(id).item); });
    const missing = [];
    for (let item = 1; item <= batch.items; item += 1) if (!accounted.has(item)) missing.push(item);
    return { day: divider.receiptDay, items: batch.items, accounted: accounted.size, missing };
  }
  // With `sent` (SC-34) the divider already says "Sent 14 Dec" and how many items are new since:
  // the receipt part then drops "N sent", and items new since the send are not listed again.
  function receiptStatusText(status, sent = null) {
    if (!status) return "";
    const newItems = new Set(sent?.newItems || []);
    const missing = status.missing.filter(item => !newItems.has(item));
    const parts = sent?.sentAt ? [`${status.accounted} accounted for`] : [`${status.items} sent`, `${status.accounted} accounted for`];
    if (missing.length) parts.push(`${missing.join(", ")} not accounted for`);
    return parts.join(" · ");
  }

  // SC-34: "Copy batch" stores the time on the divider as `sentAt`. Items whose first message was
  // written after it are "new since sent". Null for an unknown divider.
  function batchSentStatus(messages, dividerId) {
    const divider = (messages || []).find(message => message.id === dividerId);
    const { numbers, batches } = batchNumbers(messages);
    const batch = batches.get(dividerId);
    if (!divider || !batch) return null;
    const sentMs = Date.parse(divider.sentAt || "");
    if (!Number.isFinite(sentMs)) return { sentAt: null, items: batch.items, newItems: [] };
    const byId = new Map(messages.map(message => [message.id, message]));
    const firstWritten = new Map();
    batch.itemIds.forEach(id => {
      const { item } = numbers.get(id);
      if (!firstWritten.has(item)) firstWritten.set(item, Date.parse(byId.get(id)?.createdAt || ""));
    });
    const newItems = [...firstWritten].filter(([, at]) => at > sentMs).map(([item]) => item);
    return { sentAt: divider.sentAt, items: batch.items, newItems };
  }
  // "14 Dec" (the chat's day, chatDayOf), with the year when it is not this year.
  function sentDayText(sentAt, now = new Date()) {
    const date = chatDayDate(sentAt);
    if (Number.isNaN(date.getTime())) return "";
    const options = { day: "numeric", month: "short" };
    if (date.getFullYear() !== chatDayDate(now).getFullYear()) options.year = "numeric";
    return date.toLocaleDateString("en-GB", options);
  }
  // Sets or clears `sentAt` on the divider; returns whether it changed.
  function setBatchSent(divider, sentAt) {
    if (!divider) return false;
    const value = sentAt || null;
    if ((divider.sentAt || null) === value) return false;
    if (value) divider.sentAt = value;
    else delete divider.sentAt;
    return true;
  }

  // The batch's pictures in order, each with its number (several per message since SC-40).
  function batchImages(messages, dividerId) {
    const { numbers } = batchNumbers(messages);
    return (messages || []).filter(message => message.type === "image" && numbers.get(message.id)?.dividerId === dividerId)
      .flatMap(message => messageImages(message).map((image, index) => ({ message, image, img: numbers.get(message.id).imgs[index] })));
  }

  // SC-40: every picture of one send (pasted, dropped or picked together) is ONE message, with the
  // caption, the reply and the sticker (SC-41); it is stored with all its pictures in one change, so
  // it is all or nothing. Other files are one message each, after it.
  function createAttachmentBatch(files, options) {
    const createdAt = Number(options.now());
    const attachments = [];
    const messages = [];
    const list = [...(files || [])].filter(Boolean).map((file, index) => ({
      file, index, id: options.createId(), name: file.name || `Pasted file ${index + 1}`, isImage: String(file.type || "").startsWith("image/")
    }));
    list.forEach(entry => attachments.push({ id: entry.id, blob: entry.file, name: entry.name }));
    const pictures = list.filter(entry => entry.isImage);
    const others = list.filter(entry => !entry.isImage);
    let order = 0;
    const common = () => {
      const first = order === 0;
      const value = {
        id: options.createId(),
        chatId: options.chatId,
        caption: first ? options.caption || "" : "",
        createdAt: new Date(createdAt + order).toISOString(),
        editedAt: null,
        ...(first ? options.reply || {} : {})
      };
      order += 1;
      return value;
    };
    if (pictures.length) {
      const images = pictures.map(entry => ({ imageId: entry.id, imageName: entry.name, imageType: entry.file.type }));
      const message = { ...common(), type: "image", imageId: images[0].imageId, imageName: images[0].imageName, imageType: images[0].imageType };
      if (images.length > 1) message.images = images;
      // SC-41: a sticker picked while pictures wait in the tray sits on their message.
      if (options.stickerId) message.stickerId = String(options.stickerId);
      messages.push(message);
    }
    others.forEach(entry => {
      messages.push({ ...common(), type: "file", attachmentId: entry.id, fileName: entry.name, fileType: entry.file.type || "application/octet-stream", fileSize: Number(entry.file.size) || 0 });
    });
    return { attachments, messages };
  }

  // SC-35: does this text look like a password or key? Runs on the device only, before a message,
  // caption or edit is saved; it never changes the text. Two kinds of match:
  // - a known key shape anywhere in the text (GitHub, GitLab, OpenAI/Anthropic, Stripe, AWS, Google,
  //   Slack, npm, Hugging Face, a JWT, a private key block);
  // - a long word of letters and digits that keep switching (Cloudflare and most other tokens have no
  //   prefix). Links, e-mail addresses, hashtags, file names, UUIDs, git/sha hashes and numbers are not
  //   such words. A message that is only that word may be shorter than a word inside a sentence.
  const SECRET_SHAPES = [
    { kind: "github", pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}/g },
    { kind: "github", pattern: /\bgithub_pat_[A-Za-z0-9_]{50,}/g },
    { kind: "gitlab", pattern: /\bglpat-[A-Za-z0-9_-]{20,}/g },
    { kind: "openai", pattern: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{32,}/g },
    { kind: "stripe", pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g },
    { kind: "stripe", pattern: /\bwhsec_[A-Za-z0-9]{24,}/g },
    { kind: "aws", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
    { kind: "google", pattern: /\bAIza[0-9A-Za-z_-]{35}/g },
    { kind: "slack", pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g },
    { kind: "npm", pattern: /\bnpm_[A-Za-z0-9]{36,}/g },
    { kind: "huggingface", pattern: /\bhf_[A-Za-z0-9]{30,}/g },
    { kind: "jwt", pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
    { kind: "private-key", pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/g }
  ];
  const SECRET_WORD_MIN = 16;
  const SECRET_ONLY_WORD_MIN = 12;
  const SECRET_RANDOM_MIN = 5;

  function letterDigitSwitches(word) {
    let switches = 0;
    let last = "";
    for (const char of word) {
      const kind = /[0-9]/.test(char) ? "d" : /[A-Za-z]/.test(char) ? "l" : "";
      if (!kind) continue;
      if (last && kind !== last) switches += 1;
      last = kind;
    }
    return switches;
  }

  // Letter pieces of one or two letters, cutting at every case change the way camelCase is cut:
  // "getUserById" has one (By), a random token has many.
  function shortCaseFragments(word) {
    return (word.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|[A-Z]/g) || []).filter(piece => piece.length <= 2).length;
  }

  // Letter/digit switches plus short case pieces: 5 or more in about 96% of random 16-character
  // tokens and every random 40-character one, and in almost no name or word ("LeBronJames2026" 2,
  // "iPhone15ProMaxCase" 3, "Summer2026Blue7" 3).
  // A long word in mixed case with few vowels is random letters too (names and camelCase words have
  // about a third vowels, random letters about a fifth).
  function looksRandom(word) {
    if (letterDigitSwitches(word) + shortCaseFragments(word) >= SECRET_RANDOM_MIN) return true;
    const letters = (word.match(/[A-Za-z]/g) || []).length;
    const vowels = (word.match(/[aeiouAEIOU]/g) || []).length;
    return word.length >= 24 && /[a-z]/.test(word) && /[A-Z]/.test(word) && vowels / letters < 0.25;
  }

  function isOrdinaryWord(word) {
    return /:\/\//.test(word) || /^www\./i.test(word) || /data:|base64,/i.test(word)
      || /^[#@]/.test(word)
      || /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(word)
      || /^[\w-]+(?:\.[\w-]+)+\//.test(word)
      || /[/\\]/.test(word) && word.split(/[/\\]/).every(part => part.length < SECRET_WORD_MIN || isOrdinaryWord(part) || !looksRandom(part))
      || /^[\w.-]+\.[A-Za-z][A-Za-z0-9]{0,4}$/.test(word) && !/^[\w-]+$/.test(word)
      || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(word)
      || /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(word)
      || /^sha(?:1|256|384|512)-/i.test(word)
      || word.split(/[-_.]+/).every(part => /^(?:[A-Za-z]*|[0-9]*)$/.test(part) || part.length <= 4)
      || (word.match(/[A-Za-z]+/g) || []).every(run => run.length >= 3 && /^(?:[a-z]+|[A-Z]+|[A-Z][a-z]+)$/.test(run))
      || (word.match(/[A-Za-z]/g) || []).length < 4;
  }

  // The parts of `text` that look like a password or key, each once, in order.
  function findSecrets(text) {
    const value = String(text || "");
    const found = [];
    const add = (kind, match) => { if (!found.some(item => item.match === match)) found.push({ kind, match }); };
    SECRET_SHAPES.forEach(({ kind, pattern }) => {
      for (const match of value.matchAll(pattern)) add(kind, match[0]);
    });
    const words = value.split(/\s+/).filter(Boolean);
    const onlyWord = words.length === 1;
    words.forEach(raw => {
      const word = raw.replace(/^[("'`[{<]+|[)"'`\]}>.,;:!?]+$/g, "");
      if (isOrdinaryWord(word)) return;
      word.split("=").forEach(part => {
        const clean = part.replace(/^[("'`[{<]+|[)"'`\]}>.,;:!?]+$/g, "");
        const min = onlyWord && !word.includes("=") ? SECRET_ONLY_WORD_MIN : SECRET_WORD_MIN;
        if (clean.length < min || isOrdinaryWord(clean)) return;
        if (!looksRandom(clean)) return;
        if (found.some(item => item.match.includes(clean) || clean.includes(item.match))) return;
        add("token", clean);
      });
    });
    return found;
  }

  // Whether saving `text` (replacing `previousText`, for an edit) should ask first: only for a
  // password- or key-like part that the previous text did not already have.
  function needsSecretWarning(text, previousText = "") {
    const before = new Set(findSecrets(previousText).map(item => item.match));
    return findSecrets(text).some(item => !before.has(item.match));
  }

  // Drafts are saved to the cloud as you type. A draft that has a password- or key-like part its
  // stored draft did not have stays on this device: the stored draft is kept (or none), so "Don't
  // save" also means not saved as a draft. Returns the drafts to save (the same object when none).
  function draftsWithoutSecrets(drafts, storedDrafts) {
    const stored = storedDrafts || {};
    let out = drafts;
    Object.entries(drafts || {}).forEach(([chatId, text]) => {
      if (typeof text !== "string" || text === (stored[chatId] || "") || !needsSecretWarning(text, stored[chatId] || "")) return;
      if (out === drafts) out = { ...drafts };
      if (stored[chatId]) out[chatId] = stored[chatId];
      else delete out[chatId];
    });
    return out;
  }

  const SECRET_WARNING = Object.freeze({
    title: "This looks like a password or key",
    message: "Save it as a message?",
    confirmLabel: "Save anyway",
    cancelLabel: "Don't save"
  });

  // ---- SC-39: rambles. The Bets chat ties a message to one of the day's games, or to one bet ----
  // A message's tie is an optional `ramble` field: { date, game, gameName } for a game, plus
  // { bet, betText } for a bet. The words shown are stored with the ids, so a tag still reads right
  // after the bet is deleted in bettracker. The list of a day's games and bets comes from
  // bettracker (BT-105) through SelfChat's own server.
  const RAMBLE_DAY_START_HOUR = 5;
  const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
  const cleanText = (value, max) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

  // The betting day ends at 05:00, as in bettracker: at 02:00 it is still the day before.
  function rambleDayOf(now = new Date()) {
    const day = new Date(new Date(now).getTime() - RAMBLE_DAY_START_HOUR * 3600000);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  }

  // The list as bettracker sends it, keeping only what the chips show (never trusted as-is).
  function normalizeRambleList(value) {
    if (!value || typeof value !== "object" || !DAY_PATTERN.test(value.date || "") || !Array.isArray(value.games)) return null;
    const games = value.games.map(game => {
      const key = cleanText(game?.key, 300);
      if (!key) return null;
      const bets = (Array.isArray(game.bets) ? game.bets : []).map(bet => {
        const id = cleanText(bet?.id, 200);
        return id ? { id, kind: bet.kind === "dutch" ? "dutch" : "bet", text: cleanText(bet.text, 200) || "Bet", odds: cleanText(bet.odds, 20), settled: bet.settled === true } : null;
      }).filter(Boolean);
      // SC-43 (bettracker BT-113): hasBet false = a game from the NBA schedule nobody bet on. An
      // older feed has no hasBet: every game it lists has a bet.
      return { key, sport: cleanText(game.sport, 40), name: cleanText(game.name, 120) || key, hasBet: game.hasBet !== false, bets };
    }).filter(Boolean);
    // Games with a bet first, then the rest, each group in the feed's order (the rest by tip-off).
    const ordered = [...games.filter(game => game.hasBet), ...games.filter(game => !game.hasBet)];
    // SC-60 (bettracker BT-263): the ladders alive and the ones that ended that day. An older feed has
    // none, and the list then has no `ladders` at all.
    const ladders = Array.isArray(value.ladders) ? { ladders: value.ladders.map(normalizeLadder).filter(Boolean) } : {};
    const schedule = value.nbaSchedule === "ok" || value.nbaSchedule === "missing" ? { nbaSchedule: value.nbaSchedule } : {};
    return { date: value.date, games: ordered, ...schedule, ...ladders };
  }

  // ---- SC-60: the Ladders chat ties a message to a bettracker ladder: `ramble` is then
  // { ladder, ladderName, board }, with no day (a ladder runs over several). The name is the one it
  // had when the message was sent; `board` is its whiteboard address, as the feed gives it.
  const LADDER_STATES = ["waiting", "alive", "dead", "cashed", "over"];
  const LADDERS_PAGE = "https://gauntlet-home.vercel.app/bets/ladders";

  // Only an https address is ever opened.
  function cleanHttps(value) {
    if (typeof value !== "string" || value.length > 500) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function normalizeLadder(value) {
    const id = cleanText(value?.id, 200);
    if (!id) return null;
    const board = cleanHttps(value.board);
    return {
      id,
      name: cleanText(value.name, 200) || "Ladder",
      status: LADDER_STATES.includes(value.status) ? value.status : "alive",
      rung: Number.isInteger(value.rung) && value.rung > 0 ? value.rung : 1,
      ...(board ? { board } : {})
    };
  }

  function normalizeLadderTie(value) {
    if (!value || typeof value !== "object") return null;
    const ladder = cleanText(value.ladder, 200);
    if (!ladder) return null;
    const board = cleanHttps(value.board);
    return { ladder, ladderName: cleanText(value.ladderName, 200) || "Ladder", ...(board ? { board } : {}) };
  }

  // The field a new message gets for the ladder that is on.
  function ladderFieldFor(ladder) {
    return ladder ? normalizeLadderTie({ ladder: ladder.id, ladderName: ladder.name, board: ladder.board }) : null;
  }

  // What a ladder's chip says after its name: "rung 2", and how it stands unless it is simply alive.
  function ladderRungText(ladder) {
    return `rung ${ladder.rung}${ladder.status === "alive" ? "" : ` · ${ladder.status}`}`;
  }

  function isLadderOver(ladder) {
    return ["dead", "cashed", "over"].includes(ladder?.status);
  }

  // The ladder on bettracker's Ladders page, selected there.
  function ladderPageUrl(id) {
    return `${LADDERS_PAGE}?sel=${encodeURIComponent(`rollover:${id}`)}`;
  }

  function normalizeRamble(value) {
    if (!value || typeof value !== "object" || !DAY_PATTERN.test(value.date || "")) return null;
    const game = cleanText(value.game, 300);
    if (!game) return null;
    const bet = cleanText(value.bet, 200);
    return { date: value.date, game, gameName: cleanText(value.gameName, 120) || game, ...(bet ? { bet, betText: cleanText(value.betText, 200) || "Bet" } : {}) };
  }

  // The field a new message gets for the chips that are on: a game, or one of its bets.
  function rambleFieldFor(date, game, bet = null) {
    if (!game) return null;
    return normalizeRamble({ date, game: game.key, gameName: game.name, ...(bet ? { bet: bet.id, betText: bet.text } : {}) });
  }

  function rambleTagText(ramble) {
    const ladder = normalizeLadderTie(ramble);
    if (ladder) return ladder.ladderName;
    const tie = normalizeRamble(ramble);
    if (!tie) return "";
    return tie.bet ? tie.betText : tie.gameName;
  }

  // ?ramble=bet:<id> or ?ramble=game:<YYYY-MM-DD>:<game key> (bettracker BT-105 writes these), or
  // ?ramble=ladder:<id> (BT-263).
  function parseRambleAddress(value) {
    const text = String(value || "").trim();
    if (text.startsWith("ladder:")) {
      const ladder = text.slice(7).trim();
      return ladder && ladder.length <= 200 ? { kind: "ladder", ladder } : null;
    }
    if (text.startsWith("bet:")) {
      const bet = text.slice(4).trim();
      return bet && bet.length <= 200 ? { kind: "bet", bet } : null;
    }
    const match = /^game:(\d{4}-\d{2}-\d{2}):(.+)$/s.exec(text);
    return match ? { kind: "game", date: match[1], game: match[2] } : null;
  }

  const gameId = (date, game) => `${date}\n${game}`;

  // The games a bet belongs to: where its messages were tied, and where the day's list puts it.
  function rambleBetGames(messages, betId, lists = []) {
    const games = new Map();
    (messages || []).forEach(message => {
      const tie = normalizeRamble(message?.ramble);
      if (tie?.bet === betId) games.set(gameId(tie.date, tie.game), { date: tie.date, game: tie.game, gameName: tie.gameName });
    });
    (lists || []).filter(Boolean).forEach(list => list.games.forEach(game => {
      if (game.bets.some(bet => bet.id === betId)) games.set(gameId(list.date, game.key), { date: list.date, game: game.key, gameName: game.name });
    }));
    return [...games.values()];
  }

  // Which messages a view shows: "own" (tied to the game, or to the bet), "game" (a bet's view
  // also shows its game's own messages, marked as the game's), or false.
  function rambleViewMatcher(view, messages, lists = []) {
    if (view?.kind === "ladder") return message => normalizeLadderTie(message?.ramble)?.ladder === view.ladder ? "own" : false;
    if (view?.kind === "game") return message => {
      const tie = normalizeRamble(message?.ramble);
      return tie && tie.date === view.date && tie.game === view.game ? "own" : false;
    };
    if (view?.kind === "bet") {
      const games = new Set(rambleBetGames(messages, view.bet, lists).map(game => gameId(game.date, game.game)));
      return message => {
        const tie = normalizeRamble(message?.ramble);
        if (!tie) return false;
        if (tie.bet === view.bet) return "own";
        return !tie.bet && games.has(gameId(tie.date, tie.game)) ? "game" : false;
      };
    }
    return () => false;
  }

  // The view's heading: the bet's or game's words, from its messages or the list.
  function rambleViewTitle(view, messages, lists = []) {
    if (view?.kind === "ladder") {
      // A ladder's name grows with its rungs: the newest list says it best, then its last message.
      const newest = (lists || []).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
      for (const list of newest) {
        const ladder = (list.ladders || []).find(item => item.id === view.ladder);
        if (ladder) return ladder.name;
      }
      const last = (messages || []).filter(message => normalizeLadderTie(message?.ramble)?.ladder === view.ladder)
        .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || ""))).pop();
      return last ? normalizeLadderTie(last.ramble).ladderName : "Ladder";
    }
    if (view?.kind === "bet") {
      const tie = (messages || []).map(message => normalizeRamble(message?.ramble)).find(item => item?.bet === view.bet);
      if (tie) return tie.betText;
      for (const list of (lists || []).filter(Boolean)) for (const game of list.games) {
        const bet = game.bets.find(item => item.id === view.bet);
        if (bet) return bet.text;
      }
      return "Bet";
    }
    if (view?.kind === "game") {
      const tie = (messages || []).map(message => normalizeRamble(message?.ramble)).find(item => item && item.date === view.date && item.game === view.game);
      if (tie) return tie.gameName;
      const game = (lists || []).filter(list => list?.date === view.date).flatMap(list => list.games).find(item => item.key === view.game);
      return game?.name || view.game;
    }
    return "";
  }

  // SC-46: changes a sent message's tie: a game, a bet of a game, a ladder, or none (null). Returns whether
  // anything changed. Only the `ramble` field is touched (no "edited" mark: the words are the same).
  function setMessageRamble(message, ramble) {
    if (!message || typeof message !== "object") return false;
    const next = ramble ? normalizeLadderTie(ramble) || normalizeRamble(ramble) : null;
    if (ramble && !next) return false;
    const had = Object.prototype.hasOwnProperty.call(message, "ramble");
    if (!next) {
      if (!had) return false;
      delete message.ramble;
      return true;
    }
    if (had && JSON.stringify(message.ramble) === JSON.stringify(next)) return false;
    message.ramble = next;
    return true;
  }

  // ---- SC-42: chat powers. A power is a set of features one chat at a time has. Each is one entry
  // here: the chat field that holds it, the menu words and the toast name. A new power is one more
  // entry; the menu, the toggle and the checks all read this list.
  // `adopt` (optional) picks a chat for the power while no chat has the field at all (true or
  // false): it is how the update gave the power to the chat already using it, without writing
  // anything. Once the owner turns the power on or off anywhere, the field decides alone.
  // `bar` (optional): powers that use the same bar above the typing box. A chat has one of them at
  // most: getting one takes the other off that chat.
  const CHAT_POWERS = [
    { key: "bets", field: "bets", name: "Bets chat", make: "Make Bets chat", unmake: "Not the Bets chat", bar: "ramble" },
    { key: "ladders", field: "ladders", name: "Ladders chat", make: "Make Ladders chat", unmake: "Not the Ladders chat", bar: "ramble" },
    { key: "backlog", field: "backlog", name: "Backlog chat", make: "Make Backlog chat", unmake: "Not the Backlog chat", adopt: chatWithMostDividers },
    { key: "todo", field: "todo", name: "To-do chat", make: "Make To-do chat", unmake: "Not the To-do chat" }
  ];
  function chatPower(key) {
    return CHAT_POWERS.find(power => power.key === key) || null;
  }
  // The chat holding the most batch dividers (a tie goes to the one with the latest divider).
  function chatWithMostDividers(chats, messages) {
    const known = new Set((chats || []).map(chat => chat.id));
    const tally = new Map();
    (messages || []).forEach(message => {
      if (!isBatchDivider(message) || !known.has(message.chatId)) return;
      const entry = tally.get(message.chatId) || { count: 0, last: "" };
      entry.count += 1;
      if (String(message.createdAt || "") > entry.last) entry.last = String(message.createdAt || "");
      tally.set(message.chatId, entry);
    });
    let best = null;
    tally.forEach((entry, chatId) => {
      if (!best || entry.count > best.count || (entry.count === best.count && entry.last > best.last)) best = { chatId, ...entry };
    });
    return best?.chatId || null;
  }
  // The id of the chat with the power, or null.
  function powerChatId(key, chats, messages) {
    const power = chatPower(key);
    if (!power) return null;
    const list = chats || [];
    const marked = list.find(chat => chat[power.field] === true);
    if (marked) return marked.id;
    if (!power.adopt || list.some(chat => typeof chat[power.field] === "boolean")) return null;
    return power.adopt(list, messages);
  }
  // Turns the power on for one chat (and off for every other) or off for it. Changes the chat
  // records in place and returns the chats changed, or null for an unknown power or chat.
  // Turning off writes `false` for a power that adopts, so the adopted chat is not picked again.
  function setChatPower(key, chats, chatId, on, now = new Date().toISOString(), messages = []) {
    const power = chatPower(key);
    const chat = (chats || []).find(item => item.id === chatId);
    if (!power || !chat) return null;
    const changed = [];
    const off = item => {
      if (power.adopt) item[power.field] = false;
      else delete item[power.field];
      item.updatedAt = now;
      changed.push(item);
    };
    if (on) {
      chats.forEach(item => { if (item.id !== chatId && item[power.field] === true) off(item); });
      if (power.bar) CHAT_POWERS.forEach(other => { if (other !== power && other.bar === power.bar) delete chat[other.field]; });
      if (chat[power.field] !== true) {
        chat[power.field] = true;
        chat.updatedAt = now;
        changed.push(chat);
      }
    } else if (powerChatId(key, chats, messages) === chatId) off(chat);
    return changed;
  }

  // ---- SC-53: the To-do chat. Every message is a to-do except dividers, stickers and replies. The
  // tick is one field, `doneAt` (when it was ticked); no field means open.
  function isTodo(message) {
    return Boolean(message) && message.type !== "divider" && message.type !== "sticker" && !message.replyToId;
  }
  // SC-54: a ticked repeating to-do is open again from its next day on; nothing is written for that.
  function isTodoDone(message, now = new Date()) {
    return isTodo(message) && Boolean(message.doneAt) && !(message.repeat && chatDayOf(now) >= nextRepeatDay(message));
  }
  function isTodoOpen(message, now = new Date()) {
    return isTodo(message) && !isTodoDone(message, now);
  }

  // ---- SC-54: times. A to-do's time is read from its text, unless `remindAt` is set (a time chosen
  // by hand; "" when the time was removed). `snoozedUntil` stands before both until the next tick.
  // `repeat` is { every: "day" | "week", from: "YYYY-MM-DD" }.
  const dayPlus = (day, count) => {
    const date = new Date(`${day}T12:00:00`);
    date.setDate(date.getDate() + count);
    return chatDayOf(date);
  };
  // The first day after the tick on which a repeating to-do is open again.
  function nextRepeatDay(message) {
    const doneDay = chatDayOf(message.doneAt);
    if (message.repeat?.every !== "week") return dayPlus(doneDay, 1);
    let day = dayPlus(message.repeat.from || doneDay, 7);
    while (day <= doneDay) day = dayPlus(day, 7);
    return day;
  }
  // A clock time on a chat day (which runs from 06:00 to 06:00).
  function atOnChatDay(day, hours, minutes) {
    const date = new Date(`${day}T12:00:00`);
    if (hours < CHAT_DAY_START_HOUR) date.setDate(date.getDate() + 1);
    date.setHours(hours, minutes, 0, 0);
    return date;
  }

  const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MONTH_WORDS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  // The time written in a text ("at 4ish pm", "tomorrow", "friday 10am", "in 2 hours", "25 dec"), as
  // an ISO time, or null. Read as from when it was written. A day without a time is 09:00.
  function readTodoTime(value, writtenAt) {
    const written = new Date(writtenAt);
    if (Number.isNaN(written.getTime())) return null;
    const text = String(value || "").slice(0, 2000).toLowerCase().replace(/```[\s\S]*?```/g, " ").replace(/https?:\/\/\S+/g, " ");
    if (/\b(yesterday|ago|last (?:night|week|month|(?:mon|tues|wednes|thurs|fri|satur|sun)day))\b/.test(text)) return null;
    const today = chatDayOf(written);
    let offset = null;
    const after = text.match(/\bin (an?|half an|\d{1,3}) ?(minutes?|mins?|hours?|hrs?|h|days?|weeks?)\b/);
    if (after) {
      const count = after[1] === "half an" ? 0.5 : /^an?$/.test(after[1]) ? 1 : Number(after[1]);
      if (/^(m|h)/.test(after[2])) return new Date(written.getTime() + count * (after[2][0] === "m" ? 60000 : 3600000)).toISOString();
      offset = Math.ceil(count) * (after[2][0] === "w" ? 7 : 1);
    }

    const tonight = /\btonight\b/.test(text);
    const part = tonight ? "evening" : text.match(/\b(?:this|tomorrow|tmrw|tmr|day|in the|at) (morning|afternoon|evening|night)\b/)?.[1] || null;
    let hours = null;
    let minutes = 0;
    let unsure = false; // no am or pm: "at 7" may be 19:00
    const meridiem = text.match(/(?<![\d.:])(\d{1,2})(?:[:.](\d{2}))?\s*(?:ish)?\s*([ap])\.?m\b/);
    const clock = text.match(/(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/);
    const plain = text.match(/(?:\b(?:at|by|around)|@) ?(\d{1,2})(?!\d)(?:ish| ?o'?clock|(?=\s*(?:$|[.,;!?)\n]|today|tonight|tomorrow|tmrw|tmr|(?:on|this|in the) |(?:mon|tue|wed|thu|fri|sat|sun))))/);
    if (meridiem && Number(meridiem[1]) >= 1 && Number(meridiem[1]) <= 12 && Number(meridiem[2] || 0) < 60) {
      hours = Number(meridiem[1]) % 12 + (meridiem[3] === "p" ? 12 : 0);
      minutes = Number(meridiem[2] || 0);
    } else if (clock) {
      hours = Number(clock[1]);
      minutes = Number(clock[2]);
      unsure = hours > 0 && hours < 12 && !clock[1].startsWith("0");
    } else if (plain && Number(plain[1]) >= 1 && Number(plain[1]) <= 23) {
      hours = Number(plain[1]);
      if (hours <= 6 && part !== "morning") hours += 12;
      unsure = hours < 12;
    } else if (/\b(?:noon|midday)\b/.test(text)) hours = 12;
    else if (/\bat midnight\b/.test(text)) hours = 24;
    if (hours !== null && unsure && part && part !== "morning") hours += 12;
    if (part || !unsure) unsure = false;
    const hasTime = hours !== null;

    const weekday = text.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|tues?|wed|thur?s?|fri)\b/)
      || text.match(/\b(?:on|this|next|by|until) (mon|sat|sun)\b/);
    const date = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTH_WORDS})\\b`))
      || (found => found && [found[0], found[2], found[1]])(text.match(new RegExp(`\\b(${MONTH_WORDS.replace("|may", "")}) (\\d{1,2})(?:st|nd|rd|th)?\\b`)));
    let explicitToday = false;
    if (offset === null) {
      if (/\b(?:tomorrow|tmrw|tmr)\b/.test(text)) offset = 1;
      else if (tonight || /\btoday\b/.test(text) || (part && /\bthis (?:morning|afternoon|evening)\b/.test(text))) {
        if (!hasTime && !part) return null; // "today" alone names no time
        offset = 0;
        explicitToday = true;
      } else if (date && Number(date[1]) >= 1 && Number(date[1]) <= 31) {
        const start = new Date(`${today}T12:00:00`);
        const month = MONTHS.indexOf(date[2].slice(0, 3));
        let target = new Date(start.getFullYear(), month, Number(date[1]), 12);
        if (target < start) target = new Date(start.getFullYear() + 1, month, Number(date[1]), 12);
        if (target.getMonth() === month) offset = Math.round((target - start) / 86400000);
      } else if (weekday) {
        offset = (WEEKDAYS.indexOf(weekday[1].slice(0, 3)) - new Date(`${today}T12:00:00`).getDay() + 7) % 7;
        if (offset === 0 && !(hasTime && new Date(`${today}T12:00:00`).setHours(hours, minutes, 0, 0) > written.getTime())) offset = 7;
      } else if (/\bnext week\b/.test(text)) offset = 7;
    }
    if (offset === null && !hasTime) return null;
    if (!hasTime) hours = part ? { morning: 9, afternoon: 15, evening: 20, night: 20 }[part] : 9;
    const make = (dayOffset, hour) => {
      const result = new Date(`${today}T12:00:00`);
      if (offset === null) result.setFullYear(written.getFullYear(), written.getMonth(), written.getDate());
      result.setDate(result.getDate() + dayOffset);
      result.setHours(hour, minutes, 0, 0);
      return result;
    };
    let result = make(offset || 0, hours);
    if (tonight && hours < CHAT_DAY_START_HOUR) result = make(1, hours);
    if ((offset === null || explicitToday) && unsure && result <= written) result = make(offset || 0, hours + 12);
    if (offset === null && result <= written) result = make(1, hours);
    return result.toISOString();
  }

  // When a to-do is due (ISO), or null.
  function todoDueAt(message) {
    if (!isTodo(message)) return null;
    if (message.snoozedUntil) return message.snoozedUntil;
    const base = typeof message.remindAt === "string" ? message.remindAt : readTodoTime(message.text ?? message.caption, message.createdAt);
    if (!base || Number.isNaN(Date.parse(base))) return null;
    if (!message.repeat || !message.doneAt) return base;
    const time = new Date(base);
    const next = atOnChatDay(nextRepeatDay(message), time.getHours(), time.getMinutes());
    return next > time ? next.toISOString() : base;
  }
  function isTodoDue(message, now = new Date()) {
    if (!isTodoOpen(message, now)) return false;
    const due = todoDueAt(message);
    return Boolean(due) && Date.parse(due) <= new Date(now).getTime();
  }

  // What the phone should ring for: each to-do with a time that is still to come (or came in the
  // last day and is not ticked), soonest first. A ticked repeating to-do rings at its next time.
  function todoReminders(messages, now = new Date(), limit = 100) {
    const oldest = new Date(now).getTime() - 24 * 3600000;
    return (messages || []).flatMap(message => {
      if (!isTodoOpen(message, now) && !(isTodo(message) && message.repeat)) return [];
      const at = todoDueAt(message);
      if (!at || Date.parse(at) <= oldest) return [];
      const text = String(message.text ?? message.caption ?? "").replace(/\s+/g, " ").trim();
      return [{ id: message.id, at, text: text.length > 120 ? `${text.slice(0, 119)}…` : text || "A to-do is due" }];
    }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, limit);
  }

  // The fields each action sets (null removes one).
  function todoTickFields(message, now = new Date()) {
    if (isTodoDone(message, now)) return { doneAt: message.doneBefore || null, doneBefore: null };
    return { doneAt: new Date(now).toISOString(), doneBefore: message.repeat && message.doneAt || null, snoozedUntil: null };
  }
  function todoSnoozeFields(choice, now = new Date()) {
    const at = new Date(now);
    at.setSeconds(0, 0); // due at the minute its chip shows
    if (choice === "later") {
      // Three hours on, but not into the night: 23:00 at the latest, or an hour on when that is near.
      const later = new Date(at.getTime() + 3 * 3600000);
      const evening = atOnChatDay(chatDayOf(at), 23, 0);
      if (later <= evening) return { snoozedUntil: later.toISOString() };
      return { snoozedUntil: (evening - at >= 3600000 ? evening : new Date(at.getTime() + 3600000)).toISOString() };
    }
    return { snoozedUntil: atOnChatDay(dayPlus(chatDayOf(at), choice === "week" ? 7 : 1), 9, 0).toISOString() };
  }
  // Starting, changing or ending a repeat starts from the to-do as it is now (open, with its time).
  function todoRepeatFields(message, every, now = new Date()) {
    const due = todoDueAt(message);
    const fields = { repeat: every ? { every, from: chatDayOf(due || now) } : null, doneAt: null, doneBefore: null };
    if (message.repeat && due && !message.snoozedUntil) fields.remindAt = due;
    return fields;
  }

  // The order the To-do chat is drawn in, as a list of blocks:
  //   { type: "day", day, at }          a day line
  //   { type: "fold", day, messages }   that day's ticked to-dos ("Done · 4")
  //   { type: "open", count }           the "Open" heading
  //   { type: "message", message, moved }   moved: drawn away from its own day
  //   { type: "section", section }
  // A to-do whose time has come is at the top of "Open", whatever its day (SC-54).
  // First the days before the newest message's day (ticked to-dos, and what is no to-do), then
  // "Open" with every open to-do from those days, oldest first, then the newest day itself, whose
  // open to-dos end the list. Only the drawing order: no message is changed.
  function todoLayout(messages, sections = [], now = new Date()) {
    const list = messages || [];
    const days = new Map();
    const dayEntry = (day, at) => {
      if (!days.has(day)) days.set(day, { day, at, done: [], rest: [] });
      return days.get(day);
    };
    const newestDay = list.reduce((latest, message) => {
      const day = chatDayOf(message.createdAt);
      return day > latest ? day : latest;
    }, "");
    const moved = [];
    const due = [];
    let openCount = 0;
    buildTimeline(list, sections).forEach(item => {
      const at = item.type === "section" ? item.section.at : item.message.createdAt;
      const day = chatDayOf(at);
      if (item.type === "section") return void dayEntry(day, at).rest.push({ type: "section", section: item.section });
      const { message } = item;
      if (isTodoOpen(message, now)) {
        openCount += 1;
        if (isTodoDue(message, now)) return void due.push(message);
        if (day < newestDay) return void moved.push(message);
      }
      const entry = dayEntry(day, at);
      if (isTodoDone(message, now)) entry.done.push(message);
      else entry.rest.push({ type: "message", message, moved: false });
    });
    const blocks = [];
    const dueTime = new Map(due.map(message => [message, Date.parse(todoDueAt(message))]));
    due.sort((a, b) => dueTime.get(a) - dueTime.get(b));
    const openBlocks = openCount ? [{ type: "open", count: openCount }, ...[...due, ...moved].map(message => ({ type: "message", message, moved: true }))] : [];
    let openPlaced = false;
    [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).forEach(entry => {
      if (!openPlaced && entry.day >= newestDay) {
        blocks.push(...openBlocks);
        openPlaced = true;
      }
      blocks.push({ type: "day", day: entry.day, at: entry.at });
      if (entry.done.length) blocks.push({ type: "fold", day: entry.day, messages: entry.done });
      blocks.push(...entry.rest);
    });
    if (!openPlaced) blocks.push(...openBlocks);
    return blocks;
  }

  // ---- Queued edits (SC-53): a few fields of a message changed on this device and not stored yet.
  // An edit is { set: { field: value or null } }; null removes the field.
  function applyFields(message, set) {
    Object.entries(set || {}).forEach(([field, value]) => {
      if (value === null) delete message[field];
      else message[field] = value;
    });
    return message;
  }
  // `shown` as it would be without the queued fields: those come from `base` (the stored message),
  // in the stored order, so an unchanged message compares equal to the stored one.
  function withoutFields(shown, base, set) {
    const fields = new Set(Object.keys(set || {}));
    const result = {};
    Object.keys(base).forEach(key => {
      if (fields.has(key)) result[key] = base[key];
      else if (key in shown) result[key] = shown[key];
    });
    Object.keys(shown).forEach(key => { if (!(key in base) && !fields.has(key)) result[key] = shown[key]; });
    return result;
  }

  return { readTodoTime, todoReminders, todoDueAt, isTodoDue, todoTickFields, todoSnoozeFields, todoRepeatFields, isTodo, isTodoDone, isTodoOpen, todoLayout, applyFields, withoutFields, CHAT_POWERS, chatPower, chatWithMostDividers, powerChatId, setChatPower, CHAT_DAY_START_HOUR, chatDayOf, chatDayDate, RAMBLE_DAY_START_HOUR, rambleDayOf, normalizeRambleList, normalizeRamble, normalizeLadderTie, ladderFieldFor, ladderRungText, isLadderOver, ladderPageUrl, rambleFieldFor, rambleTagText, parseRambleAddress, rambleBetGames, rambleViewMatcher, rambleViewTitle, setMessageRamble, findSecrets, needsSecretWarning, draftsWithoutSecrets, SECRET_WARNING, isBatchDivider, looksLikeDashDivider, isDashDividerText, batchNumbers, batchCopyText, batchFolderName, batchPictureFileName, batchImages, DEFAULT_PROJECTS, normalizeProjectName, parseProjectList, lastUsedProject, projectChoices, setMessageProject, ITEM_KINDS, normalizeKind, nextKind, setMessageKind, parseReceipt, normalizeReceiptOutcome, receiptTags, applyReceipt, batchReceiptStatus, receiptStatusText, batchSentStatus, sentDayText, setBatchSent, createTextSendController, sortChatsByPinAndActivity, groupGlobalMessages, reorderChat, moveChatByOffset, setChatPinned, setMessageFlag, messageMatchesFilters, normalizeMessageTags, setChatNote, resolveSplitChatId, duplicateMessage, parseFencedCode, moveMessages, moveMessagesToTrash, undoMessagesToTrash, messagePlainText, copySelectedText, chatSections, normalizeSectionName, addSection, renameSection, removeSection, sectionTimeBefore, buildTimeline, messagesBelowSection, sectionCopyText, resolveReply, createAttachmentBatch, messageImages, fitTextAtWord };
});
