const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../app-core.js");

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function sendHarness() {
  let input = "hello";
  const shown = [];
  const failures = [];
  const save = deferred();
  const send = core.createTextSendController({
    getInput: () => input,
    setInput: value => { input = value; },
    getChatId: () => "topic",
    createId: () => "message-1",
    now: () => "2026-11-13T12:00:00.000Z",
    persist: () => save.promise,
    onSaved: message => shown.push(message),
    onFailure: error => failures.push(error)
  });
  return { send, save, shown, failures, getInput: () => input, setInput: value => { input = value; } };
}

test("the composer keeps the text and nothing is shown until the server saves it", async () => {
  const harness = sendHarness();
  const sending = harness.send();
  assert.equal(harness.getInput(), "hello");
  assert.equal(harness.shown.length, 0);
  harness.save.resolve();
  assert.equal(await sending, true);
  assert.equal(harness.getInput(), "");
  assert.equal(harness.shown.length, 1);
});

test("double Enter while saving sends only once", async () => {
  const harness = sendHarness();
  const first = harness.send();
  const second = await harness.send();
  assert.equal(second, false);
  harness.save.resolve();
  assert.equal(await first, true);
  assert.equal(harness.shown.length, 1);
});

test("a failed save leaves the text in the composer and shows nothing", async () => {
  const harness = sendHarness();
  const sending = harness.send();
  harness.save.reject(new Error("server unreachable"));
  assert.equal(await sending, false);
  assert.equal(harness.getInput(), "hello");
  assert.equal(harness.shown.length, 0);
  assert.equal(harness.failures.length, 1);
});

test("text typed during a slow save survives completion", async () => {
  const harness = sendHarness();
  const sending = harness.send();
  harness.setInput("typed while saving");
  harness.save.resolve();
  assert.equal(await sending, true);
  assert.equal(harness.getInput(), "typed while saving");
});

test("text appended during a slow save stays after the sent part is removed", async () => {
  const harness = sendHarness();
  const sending = harness.send();
  harness.setInput("hello\nmore");
  harness.save.resolve();
  assert.equal(await sending, true);
  assert.equal(harness.getInput(), "more");
});

test("pinned chats stay above unpinned chats while each group follows latest activity", () => {
  const chats = [
    { id: "old-pinned", createdAt: "2026-11-10T10:00:00.000Z", pinnedAt: "2026-11-14T10:00:00.000Z" },
    { id: "recent", createdAt: "2026-11-13T10:00:00.000Z" },
    { id: "recent-pinned", createdAt: "2026-11-11T10:00:00.000Z", pinnedAt: "2026-11-12T10:00:00.000Z" },
    { id: "quiet", createdAt: "2026-11-09T10:00:00.000Z" }
  ];
  const messages = [
    { id: "m1", chatId: "old-pinned", createdAt: "2026-11-12T12:00:00.000Z" },
    { id: "m2", chatId: "recent-pinned", createdAt: "2026-11-14T12:00:00.000Z" },
    { id: "m3", chatId: "recent", createdAt: "2026-11-14T13:00:00.000Z" }
  ];
  assert.deepEqual(core.sortChatsByPinAndActivity(chats, messages).map(chat => chat.id), [
    "recent-pinned", "old-pinned", "recent", "quiet"
  ]);
});

test("global messages are chronological and group only uninterrupted chat runs", () => {
  const chats = [{ id: "nba" }, { id: "ai" }];
  const messages = [
    { id: "m4", chatId: "nba", createdAt: "2026-11-14T12:04:00.000Z" },
    { id: "m2", chatId: "nba", createdAt: "2026-11-14T12:02:00.000Z" },
    { id: "m3", chatId: "ai", createdAt: "2026-11-14T12:03:00.000Z" },
    { id: "m1", chatId: "nba", createdAt: "2026-11-14T12:01:00.000Z" }
  ];
  assert.deepEqual(core.groupGlobalMessages(chats, messages).map(group => ({
    chatId: group.chatId,
    messageIds: group.messages.map(message => message.id)
  })), [
    { chatId: "nba", messageIds: ["m1", "m2"] },
    { chatId: "ai", messageIds: ["m3"] },
    { chatId: "nba", messageIds: ["m4"] }
  ]);
});

test("global messages exclude records whose chat is no longer active", () => {
  const groups = core.groupGlobalMessages([{ id: "active" }], [
    { id: "live", chatId: "active", createdAt: "2026-11-14T12:00:00.000Z" },
    { id: "deleted", chatId: "trashed-chat", createdAt: "2026-11-14T12:01:00.000Z" }
  ]);
  assert.deepEqual(groups.map(group => group.messages.map(message => message.id)), [["live"]]);
});

test("global messages exclude every run from hidden chats without changing chronology", () => {
  const chats = [{ id: "nba" }, { id: "ai" }, { id: "soccer" }];
  const messages = [
    { id: "m4", chatId: "nba", createdAt: "2026-11-14T12:04:00.000Z" },
    { id: "m2", chatId: "ai", createdAt: "2026-11-14T12:02:00.000Z" },
    { id: "m3", chatId: "soccer", createdAt: "2026-11-14T12:03:00.000Z" },
    { id: "m1", chatId: "nba", createdAt: "2026-11-14T12:01:00.000Z" }
  ];
  const groups = core.groupGlobalMessages(chats, messages, new Set(["nba"]));
  assert.deepEqual(groups.map(group => ({
    chatId: group.chatId,
    messageIds: group.messages.map(message => message.id)
  })), [
    { chatId: "ai", messageIds: ["m2"] },
    { chatId: "soccer", messageIds: ["m3"] }
  ]);
});

test("pinning and unpinning update the chat merge timestamp", () => {
  const chat = { id: "topic", createdAt: "2026-11-10T10:00:00.000Z" };
  core.setChatPinned(chat, true, "2026-11-14T10:00:00.000Z");
  assert.equal(chat.pinnedAt, "2026-11-14T10:00:00.000Z");
  assert.equal(chat.updatedAt, "2026-11-14T10:00:00.000Z");
  core.setChatPinned(chat, false, "2026-11-14T11:00:00.000Z");
  assert.equal(chat.pinnedAt, undefined);
  assert.equal(chat.updatedAt, "2026-11-14T11:00:00.000Z");
});

test("chat notes normalize line endings, clear cleanly, and update merge metadata", () => {
  const chat = { id: "topic", createdAt: "2026-11-10T10:00:00.000Z" };
  core.setChatNote(chat, "Plan\r\n- Ship split view", "2026-11-14T12:00:00.000Z");
  assert.equal(chat.note, "Plan\n- Ship split view");
  assert.equal(chat.noteUpdatedAt, "2026-11-14T12:00:00.000Z");
  assert.equal(chat.updatedAt, "2026-11-14T12:00:00.000Z");
  core.setChatNote(chat, "   ", "2026-11-14T13:00:00.000Z");
  assert.equal(chat.note, undefined);
  assert.equal(chat.updatedAt, "2026-11-14T13:00:00.000Z");
});

test("split view chooses a different available chat and repairs stale choices", () => {
  const chats = [{ id: "nba" }, { id: "ai" }, { id: "soccer" }];
  assert.equal(core.resolveSplitChatId(chats, "nba", "soccer"), "soccer");
  assert.equal(core.resolveSplitChatId(chats, "nba", "missing"), "ai");
  assert.equal(core.resolveSplitChatId([{ id: "nba" }], "nba", "ai"), null);
});

test("manual chat order persists within pin groups without crossing the boundary", () => {
  const chats = [
    { id: "p1", pinnedAt: "pin", createdAt: "2026-11-10" },
    { id: "p2", pinnedAt: "pin", createdAt: "2026-11-11" },
    { id: "a", createdAt: "2026-11-12" },
    { id: "b", createdAt: "2026-11-13" },
    { id: "c", createdAt: "2026-11-14" }
  ];
  assert.equal(core.reorderChat(chats, [], "a", "c", "before", "now").length, 3);
  assert.deepEqual(core.sortChatsByPinAndActivity(chats, []).map(chat => chat.id), ["p2", "p1", "a", "c", "b"]);
  assert.deepEqual(core.reorderChat(chats, [], "a", "p1", "before", "later"), []);
  assert.equal(core.moveChatByOffset(chats, [], "b", -1, "later").length > 0, true);
  assert.deepEqual(core.sortChatsByPinAndActivity(chats, []).map(chat => chat.id), ["p2", "p1", "a", "b", "c"]);
});

test("new unranked chats appear first inside an already manually ordered group", () => {
  const chats = [
    { id: "a", orderIndex: 0, createdAt: "2026-11-12" },
    { id: "b", orderIndex: 1, createdAt: "2026-11-13" },
    { id: "new", createdAt: "2026-11-14" }
  ];
  assert.deepEqual(core.sortChatsByPinAndActivity(chats, []).map(chat => chat.id), ["new", "a", "b"]);
});

test("message stars and pins update merge metadata and can be removed independently", () => {
  const message = { id: "m1", createdAt: "2026-11-14T10:00:00.000Z" };
  core.setMessageFlag(message, "starredAt", true, "2026-11-14T11:00:00.000Z");
  core.setMessageFlag(message, "pinnedAt", true, "2026-11-14T12:00:00.000Z");
  assert.equal(message.starredAt, "2026-11-14T11:00:00.000Z");
  assert.equal(message.pinnedAt, "2026-11-14T12:00:00.000Z");
  assert.equal(message.updatedAt, "2026-11-14T12:00:00.000Z");
  core.setMessageFlag(message, "starredAt", false, "2026-11-14T13:00:00.000Z");
  assert.equal(message.starredAt, undefined);
  assert.equal(message.pinnedAt, "2026-11-14T12:00:00.000Z");
  assert.equal(core.setMessageFlag(message, "unsupported", true, "later"), null);
});

test("message retrieval filters combine query, type, links, and inclusive dates", () => {
  const text = { id: "text", text: "Launch notes https://example.com", createdAt: "2026-11-14T10:00:00.000Z" };
  const image = { id: "image", type: "image", caption: "Launch board", createdAt: "2026-11-13T10:00:00.000Z" };
  assert.equal(core.messageMatchesFilters(text, { query: "launch", type: "link", dateFrom: "2026-11-14", dateTo: "2026-11-14" }), true);
  assert.equal(core.messageMatchesFilters(text, { type: "image" }), false);
  assert.equal(core.messageMatchesFilters(image, { query: "launch", type: "image", dateFrom: "2026-11-13", dateTo: "2026-11-13" }), true);
  assert.equal(core.messageMatchesFilters(image, { type: "image", dateFrom: "2026-11-14" }), false);
});

test("SC-51: a chat's day turns at 06:00; the betting day still turns at 05:00", () => {
  assert.equal(core.chatDayOf(new Date(2026, 11, 18, 23, 58)), "2026-12-18");
  assert.equal(core.chatDayOf(new Date(2026, 11, 19, 0, 4)), "2026-12-18");
  assert.equal(core.chatDayOf(new Date(2026, 11, 19, 5, 59, 59, 999)), "2026-12-18");
  assert.equal(core.chatDayOf(new Date(2026, 11, 19, 6, 0)), "2026-12-19");
  assert.equal(core.chatDayOf(new Date(2027, 0, 1, 1, 0)), "2026-12-31");
  assert.equal(core.chatDayOf(new Date(2027, 2, 1, 1, 0).toISOString()), "2027-02-28");
  assert.equal(core.chatDayOf("not a date"), "");
  assert.equal(core.rambleDayOf(new Date(2026, 11, 19, 5, 30)), "2026-12-19");
  assert.equal(core.rambleDayOf(new Date(2026, 11, 19, 4, 59)), "2026-12-18");
  // "Sent 31 Dec": the same day, and no year while the chat's year has not turned.
  const newYear = new Date(2027, 0, 1, 1, 0);
  assert.equal(core.sentDayText(newYear.toISOString(), newYear), "31 Dec");
  assert.equal(core.sentDayText(newYear.toISOString(), new Date(2027, 0, 1, 7, 0)), "31 Dec 2026");
  // The date filter finds a message under the day its line shows.
  const night = { id: "night", text: "Night note", createdAt: new Date(2026, 11, 19, 0, 4).toISOString() };
  assert.equal(core.messageMatchesFilters(night, { dateFrom: "2026-12-18", dateTo: "2026-12-18" }), true);
  assert.equal(core.messageMatchesFilters(night, { dateFrom: "2026-12-19" }), false);
});

test("date filtering uses the same day shown in the conversation", () => {
  const message = { id: "late", text: "Late note", createdAt: "2026-11-09T02:30:00.000Z" };
  const localDay = core.chatDayOf(message.createdAt);
  assert.equal(core.messageMatchesFilters(message, { dateFrom: localDay, dateTo: localDay }), true);
});

test("fenced code parsing preserves prose, language, code, and unterminated text", () => {
  assert.deepEqual(core.parseFencedCode("Before\n```js\nconst x = 1;\n```\nAfter"), [
    { type: "text", text: "Before\n" },
    { type: "code", language: "js", code: "const x = 1;" },
    { type: "text", text: "\nAfter" }
  ]);
  assert.deepEqual(core.parseFencedCode("```not closed"), [{ type: "text", text: "```not closed" }]);
});

test("message tags normalize and participate in retrieval filters", () => {
  assert.deepEqual(core.normalizeMessageTags(" Work, #ideas, work, , very-long-tag-name-that-is-truncated "), ["Work", "ideas", "very-long-tag-name-that-"]);
  const message = { text: "note", tags: ["Work"], createdAt: "2026-11-14" };
  assert.equal(core.messageMatchesFilters(message, { tag: "work" }), true);
  assert.equal(core.messageMatchesFilters(message, { tag: "personal" }), false);
});

test("message duplication preserves reusable content but clears history and transient markers", () => {
  const original = { id: "old", chatId: "a", text: "reuse", title: "Template", tags: ["work"], createdAt: "old", editedAt: "edit", updatedAt: "update", movedAt: "move", editHistory: [{}], starredAt: "star", pinnedAt: "pin", replyToId: "reply", replyPreview: "preview" };
  assert.deepEqual(core.duplicateMessage(original, "new", "now"), {
    id: "new", chatId: "a", text: "reuse", title: "Template", tags: ["work"], createdAt: "now", editedAt: null
  });
});

test("Undo restores a deleted message and removes its Trash record", () => {
  const message = { id: "m1", chatId: "topic", text: "keep", createdAt: "2026-11-13T12:00:00.000Z" };
  const state = { messages: [message], trash: [], deletedMessageIds: [] };
  const token = core.moveMessagesToTrash(state, [message.id], "2026-11-13T12:01:00.000Z");
  assert.equal(state.messages.length, 0);
  assert.equal(state.trash[0].entityId, message.id);
  const restored = core.undoMessagesToTrash(state, token);
  assert.deepEqual(restored, [message]);
  assert.deepEqual(state.messages, [message]);
  assert.equal(state.trash.length, 0);
  assert.equal(state.deletedMessageIds.includes(message.id), false);
});

test("moveMessages moves the requested records once and preserves identity and creation dates", () => {
  const first = { id: "m1", chatId: "from", text: "first", createdAt: "2026-11-13T12:00:00.000Z" };
  const second = { id: "m2", chatId: "from", text: "second", createdAt: "2026-11-13T12:01:00.000Z" };
  const state = { chats: [{ id: "from" }, { id: "to" }], messages: [first, second] };
  const moved = core.moveMessages(state, [first.id, first.id, "missing"], "to", "2026-11-13T12:02:00.000Z");
  assert.deepEqual(moved, [first]);
  assert.equal(first.id, "m1");
  assert.equal(first.createdAt, "2026-11-13T12:00:00.000Z");
  assert.equal(first.chatId, "to");
  assert.equal(first.movedAt, "2026-11-13T12:02:00.000Z");
  assert.equal(second.chatId, "from");
  assert.deepEqual(core.moveMessages(state, [first.id], "to", "later"), []);
});

test("moveMessages rejects an unavailable destination without changing messages", () => {
  const message = { id: "m1", chatId: "from", createdAt: "2026-11-13T12:00:00.000Z" };
  const state = { chats: [{ id: "from" }], messages: [message] };
  assert.deepEqual(core.moveMessages(state, [message.id], "missing", "2026-11-13T12:01:00.000Z"), []);
  assert.equal(message.chatId, "from");
  assert.equal(message.movedAt, undefined);
});

test("reply keeps a preview when its original is permanently deleted", () => {
  const reply = { id: "r1", chatId: "topic", text: "response", replyToId: "m1", replyPreview: "original text" };
  const state = { messages: [reply], trash: [] };
  assert.deepEqual(core.resolveReply(state, reply), {
    id: "m1", chatId: null, text: "original text", status: "deleted"
  });
});

test("reply resolution follows an edited, moved, or trashed original", () => {
  const reply = { id: "r1", chatId: "topic", text: "response", replyToId: "m1", replyPreview: "old text" };
  const original = { id: "m1", chatId: "topic", text: "edited text", editedAt: "2026-11-13T12:01:00.000Z" };
  const state = { messages: [original, reply], trash: [] };
  assert.equal(core.resolveReply(state, reply).text, "edited text");
  original.chatId = "elsewhere";
  assert.equal(core.resolveReply(state, reply).status, "moved");
  state.messages = [reply];
  state.trash = [{ entityType: "message", entityId: "m1", payload: { message: original } }];
  assert.deepEqual(core.resolveReply(state, reply), {
    id: "m1", chatId: "elsewhere", text: "edited text", status: "trashed"
  });
});

test("copy selected returns clean message text in chronological order", () => {
  const messages = [
    { id: "later", createdAt: "2026-11-13T12:02:00.000Z", type: "file", fileName: "notes.pdf" },
    { id: "first", createdAt: "2026-11-13T12:00:00.000Z", text: "First line" },
    { id: "middle", createdAt: "2026-11-13T12:01:00.000Z", text: "Second line" }
  ];
  assert.equal(core.copySelectedText(messages, ["later", "first", "middle"]), "First line\n\nSecond line\n\nnotes.pdf");
});

test("message copy text preserves newlines and links without changing attachment semantics", () => {
  assert.equal(core.messagePlainText({ text: "First line\nSecond line\nhttps://example.com/path?q=1" }), "First line\nSecond line\nhttps://example.com/path?q=1");
  assert.equal(core.messagePlainText({ type: "image", imageName: "photo.png", caption: "Image caption" }), "Image caption");
  assert.equal(core.messagePlainText({ type: "file", fileName: "notes.pdf" }), "notes.pdf");
  assert.equal(core.messagePlainText({ type: "sticker" }, "Thumbs up"), "Thumbs up");
});

test("sections sit between messages by time and survive message changes", () => {
  const at = minute => `2026-12-07T10:${String(minute).padStart(2, "0")}:00.000Z`;
  const messages = [1, 2, 3, 4].map(n => ({ id: `m${n}`, chatId: "c", text: `text ${n}`, createdAt: at(n) }));
  const chat = { id: "c", name: "Chat" };

  // At the end: after every existing message.
  assert.deepEqual(core.addSection(chat, { id: "end", name: "  Sent   to  work ", at: at(9) }, at(9)), { id: "end", name: "Sent to work", at: at(9) });
  // Before an existing message: directly above it.
  core.addSection(chat, { id: "mid", name: "", at: core.sectionTimeBefore(messages[2]) }, at(10));
  assert.equal(chat.updatedAt, at(10));
  const order = () => core.buildTimeline(messages, chat.sections).map(item => item.type === "section" ? `[${item.section.id}]` : item.message.id);
  assert.deepEqual(order(), ["m1", "m2", "[mid]", "m3", "m4", "[end]"]);

  // Everything below a divider stops at the next divider.
  assert.deepEqual(core.messagesBelowSection(messages, chat.sections, "mid").map(message => message.id), ["m3", "m4"]);
  assert.equal(core.sectionCopyText(messages, chat.sections, "mid"), "text 3\n\ntext 4");
  assert.equal(core.sectionCopyText(messages, chat.sections, "end"), "", "nothing below the last divider yet");
  // A later message lands below the last divider.
  messages.push({ id: "m5", chatId: "c", text: "text 5", createdAt: at(12) });
  assert.equal(core.sectionCopyText(messages, chat.sections, "end"), "text 5");
  assert.equal(core.sectionCopyText(messages, chat.sections, "missing"), "");

  // Deleting the message a divider was created above leaves the divider and the other messages alone.
  const without = messages.filter(message => message.id !== "m3");
  assert.deepEqual(core.buildTimeline(without, chat.sections).map(item => item.type === "section" ? `[${item.section.id}]` : item.message.id), ["m1", "m2", "[mid]", "m4", "[end]", "m5"]);

  // Rename and delete change only the chat's section list.
  const snapshot = JSON.stringify(messages);
  assert.equal(core.renameSection(chat, "mid", "Ideas", at(13)).name, "Ideas");
  assert.equal(core.renameSection(chat, "missing", "x", at(13)), null);
  assert.deepEqual(core.removeSection(chat, "mid", at(14)), { id: "mid", name: "Ideas", at: core.sectionTimeBefore(messages[2]) });
  assert.deepEqual(chat.sections.map(section => section.id), ["end"]);
  core.removeSection(chat, "end", at(15));
  assert.equal("sections" in chat, false, "a chat without dividers carries no section list");
  assert.equal(JSON.stringify(messages), snapshot, "messages are untouched");
  assert.deepEqual(core.buildTimeline(messages, undefined).map(item => item.type), ["message", "message", "message", "message", "message"]);
});

test("section copy uses the same plain text as copying selected messages", () => {
  const messages = [
    { id: "a", chatId: "c", text: "note", createdAt: "2026-12-07T10:01:00.000Z" },
    { id: "b", chatId: "c", type: "image", imageName: "shot.png", caption: "", createdAt: "2026-12-07T10:02:00.000Z" },
    { id: "c", chatId: "c", type: "file", fileName: "plan.pdf", caption: "the plan", createdAt: "2026-12-07T10:03:00.000Z" }
  ];
  const sections = [{ id: "s", name: "", at: "2026-12-07T10:00:00.000Z" }, { id: "broken" }, null];
  assert.deepEqual(core.chatSections({ sections }).map(section => section.id), ["s"], "malformed dividers are ignored");
  assert.equal(core.sectionCopyText(messages, sections, "s"), core.copySelectedText(messages, ["a", "b", "c"]));
  assert.equal(core.sectionCopyText(messages, sections, "s"), "note\n\nshot.png\n\nthe plan");
});

test("attachment batch creates image and file messages with one reply binding", () => {
  let nextId = 0;
  const image = { name: "shot.png", type: "image/png", size: 12 };
  const file = { name: "notes.pdf", type: "application/pdf", size: 34 };
  const batch = core.createAttachmentBatch([image, file], {
    chatId: "topic",
    caption: "context",
    reply: { replyToId: "original", replyPreview: "quoted" },
    createId: () => `id-${++nextId}`,
    now: () => Date.parse("2026-11-13T12:00:00.000Z")
  });
  assert.deepEqual(batch.attachments.map(record => ({ id: record.id, name: record.name })), [
    { id: "id-1", name: "shot.png" },
    { id: "id-2", name: "notes.pdf" }
  ]);
  assert.deepEqual(batch.messages[0], {
    id: "id-3", chatId: "topic", caption: "context", createdAt: "2026-11-13T12:00:00.000Z", editedAt: null,
    replyToId: "original", replyPreview: "quoted", type: "image", imageId: "id-1", imageName: "shot.png", imageType: "image/png"
  });
  assert.deepEqual(batch.messages[1], {
    id: "id-4", chatId: "topic", caption: "", createdAt: "2026-11-13T12:00:00.001Z", editedAt: null,
    type: "file", attachmentId: "id-2", fileName: "notes.pdf", fileType: "application/pdf", fileSize: 34
  });
});

test("SC-30 batches: pictures sent together are one item, a reply to an older batch starts a new item, files use their label", () => {
  const at = ms => new Date(Date.UTC(2026, 0, 1) + ms).toISOString();
  const messages = [
    { id: "d1", type: "divider", createdAt: at(0) },
    { id: "x", text: "first batch item", createdAt: at(1000) },
    { id: "d2", type: "divider", createdAt: at(2000) },
    // One send of three pictures: the caption is on the first, each is 1 ms after the one before.
    { id: "p1", type: "image", imageId: "i1", caption: "three shots", createdAt: at(3000) },
    { id: "p2", type: "image", imageId: "i2", caption: "", createdAt: at(3001) },
    { id: "p3", type: "image", imageId: "i3", caption: "", createdAt: at(3002) },
    // A picture sent on its own a moment later is a new item.
    { id: "p4", type: "image", imageId: "i4", caption: "", createdAt: at(9000) },
    { id: "r", text: "about the first batch", replyToId: "x", createdAt: at(10000) },
    { id: "f", type: "file", attachmentId: "a", fileName: "notes.txt", caption: "", createdAt: at(11000) },
    { id: "s", text: "   ", createdAt: at(12000) }
  ];
  const { numbers, batches } = core.batchNumbers(messages);
  assert.deepEqual(["p1", "p2", "p3", "p4", "r", "f"].map(id => [numbers.get(id).item, numbers.get(id).img]), [[1, 1], [1, 2], [1, 3], [2, 4], [3, null], [4, null]]);
  assert.equal(numbers.has("d1"), false);
  assert.deepEqual({ items: batches.get("d2").items, images: batches.get("d2").images }, { items: 5, images: 4 });
  assert.equal(core.batchCopyText(messages, "d2"), "new feature backlog batch\n\n1. three shots (img 1, img 2, img 3)\n2. (img 4)\n3. about the first batch\n4. notes.txt\n5.");
  assert.deepEqual(core.batchImages(messages, "d2").map(item => item.img), [1, 2, 3, 4]);
  assert.equal(core.batchCopyText(messages, "missing"), "");
  assert.equal(core.messagePlainText({ type: "divider" }), "");
  assert.equal(core.looksLikeDashDivider({ text: "----------" }), true);
  assert.equal(core.looksLikeDashDivider({ text: "— — —" }), false);
  assert.equal(core.looksLikeDashDivider({ text: "--" }), false);
  assert.equal(core.looksLikeDashDivider({ text: "-- note" }), false);
  // SC-49: what is sent as a divider when typed: only "-", 3 or more, spaces around ignored.
  for (const text of ["---", "-".repeat(40), "  -------  ", "---\n"]) assert.equal(core.isDashDividerText(text), true, JSON.stringify(text));
  for (const text of ["--", "--- x", "x ---", "- - -", "———", "___", "===", "", "-- -"]) assert.equal(core.isDashDividerText(text), false, JSON.stringify(text));
});

test("SC-50 fitTextAtWord: the whole text when it fits, else the longest whole-word start with …", () => {
  const upTo = length => text => text.length <= length;
  assert.equal(core.fitTextAtWord("short one", upTo(20)), "short one");
  assert.equal(core.fitTextAtWord("ok i have an idea instead of this library", upTo(20)), "ok i have an idea…");
  assert.equal(core.fitTextAtWord("one,  two\n three four", upTo(9)), "one, two…", "spaces and line breaks count as one space; no comma before …");
  assert.equal(core.fitTextAtWord("abcdefghijklmnopqrstuvwxyz more", upTo(10)), "abcdefghi…", "a first word too long for the room is cut where it must");
  assert.equal(core.fitTextAtWord("", upTo(5)), "");
  let calls = 0;
  core.fitTextAtWord(Array.from({ length: 500 }, (_, index) => `word${index}`).join(" "), text => { calls += 1; return text.length <= 300; });
  assert.ok(calls < 15, `a few tries, not one per word (${calls})`);
});

test("SC-31 project chips: the copied line starts with the item's projects; choices put the last used first", () => {
  const at = ms => new Date(Date.UTC(2026, 11, 14, 0, 0, 0, ms)).toISOString();
  const messages = [
    { id: "d", type: "divider", createdAt: at(0) },
    { id: "a", text: "one", project: "Gauntlet", projectAt: at(50), createdAt: at(10) },
    { id: "b", text: "two", createdAt: at(20) },
    { id: "c", text: "three", project: "FootyKit", projectAt: at(90), createdAt: at(30) },
    { id: "r", text: "more", replyToId: "c", project: "FootyKit", projectAt: at(60), createdAt: at(40) },
    { id: "s", text: "again", replyToId: "a", project: "SelfChat", projectAt: at(70), createdAt: at(45) }
  ];
  assert.equal(core.batchCopyText(messages, "d"), "new feature backlog batch\n\n1. [Gauntlet] [SelfChat] one again\n2. two\n3. [FootyKit] three more");
  assert.equal(core.lastUsedProject(messages), "FootyKit");
  assert.deepEqual(core.projectChoices([], messages), ["FootyKit", "BetTracker", "BacklogKit", "CalendarKit", "Gauntlet", "StatMuse Builder", "SelfChat", "RotationKit", "other"]);
  assert.deepEqual(core.projectChoices(["Mine"], messages), ["FootyKit", "Mine", "SelfChat", "Gauntlet"]);
  assert.deepEqual(core.parseProjectList(" A ,b\n\nB\n[c]"), ["A", "b", "c"]);
  assert.deepEqual(core.parseProjectList("  \n"), [...core.DEFAULT_PROJECTS]);
  const message = { id: "m", text: "x" };
  assert.equal(core.setMessageProject(message, "  Gauntlet ", "t1"), true);
  assert.deepEqual(message, { id: "m", text: "x", project: "Gauntlet", projectAt: "t1" });
  assert.equal(core.setMessageProject(message, "Gauntlet", "t2"), false, "the same project changes nothing");
  assert.equal(core.setMessageProject(message, "", "t3"), true);
  assert.deepEqual(message, { id: "m", text: "x" });
});

test("SC-32 kind chips: Build → Idea → Question → Build; the copied line has the kind after the project; Build writes nothing", () => {
  const at = ms => new Date(Date.UTC(2026, 11, 14, 0, 0, 0, ms)).toISOString();
  const messages = [
    { id: "d", type: "divider", createdAt: at(0) },
    { id: "a", text: "one", kind: "idea", createdAt: at(10) },
    { id: "b", text: "two", kind: "build", createdAt: at(20) },
    { id: "c", text: "three", project: "Gauntlet", projectAt: at(50), kind: "question", createdAt: at(30) },
    { id: "r", text: "more", replyToId: "a", kind: "question", createdAt: at(40) },
    { id: "x", text: "four", kind: "nonsense", createdAt: at(45) }
  ];
  assert.equal(core.batchCopyText(messages, "d"), "new feature backlog batch\n\n1. [idea] [question] one more\n2. two\n3. [Gauntlet] [question] three\n4. four");
  assert.deepEqual(core.ITEM_KINDS, ["build", "idea", "question"]);
  assert.equal(core.nextKind(undefined), "idea");
  assert.equal(core.nextKind("idea"), "question");
  assert.equal(core.nextKind("question"), "build");
  assert.equal(core.normalizeKind(" Question "), "question");
  assert.equal(core.normalizeKind("other"), "build");
  const message = { id: "m", text: "x" };
  assert.equal(core.setMessageKind(message, "idea"), true);
  assert.deepEqual(message, { id: "m", text: "x", kind: "idea" });
  assert.equal(core.setMessageKind(message, "idea"), false, "the same kind changes nothing");
  assert.equal(core.setMessageKind(message, "build"), true);
  assert.deepEqual(message, { id: "m", text: "x" }, "Build is stored as no field");
  assert.equal(core.setMessageKind(message, "build"), false);
});

test("SC-33 receipts: only the RECEIPT block is read, in odd formats too; items with no line are not accounted for", () => {
  const full = [
    "| # | What | Became |",
    "|---|---|---|",
    "| 1 | alpha | BT-88 |",
    "",
    "Here is the receipt:",
    "```",
    "RECEIPT 2026-12-10",
    "1 → bettracker BT-88",
    "2 → calendarkit I-11",
    "3 → not recorded: question",
    "4 → calendarkit CK-55, footykit FK-113, gauntlet GT-41",
    "5 → not recorded: duplicate of 2",
    "```",
    "Anything else?"
  ].join("\r\n");
  const receipt = core.parseReceipt(full);
  assert.equal(receipt.day, "2026-12-10");
  assert.deepEqual([...receipt.items], [
    [1, "bettracker BT-88"], [2, "calendarkit I-11"], [3, "not recorded: question"],
    [4, "calendarkit CK-55, footykit FK-113, gauntlet GT-41"], [5, "not recorded: duplicate of 2"]
  ]);
  // Odd formats: bold head, bullets, "->", "=>", blank lines in the block, "repo/ID", "not recorded" with a dash.
  const odd = core.parseReceipt("**RECEIPT 2026-12-11**\n\n- 1 -> bettracker BT-90\n* 2 => calendarkit/CK-56\n\n3 → not recorded — question.\n4) → gauntlet GT-42\nThe end 5 → nothing");
  assert.equal(odd.day, "2026-12-11");
  assert.deepEqual([...odd.items], [[1, "bettracker BT-90"], [2, "calendarkit CK-56"], [3, "not recorded: question"], [4, "gauntlet GT-42"]], "reading stops at the first line that is not an item");
  // The block run into one line (text selected from a rendered page).
  assert.deepEqual([...core.parseReceipt("RECEIPT 2026-12-12 1 → bettracker BT-1 2 → not recorded: question 3 → footykit FK-9, gauntlet GT-2").items],
    [[1, "bettracker BT-1"], [2, "not recorded: question"], [3, "footykit FK-9, gauntlet GT-2"]]);
  // The last block wins when two were pasted; an empty right side is no line.
  assert.deepEqual([...core.parseReceipt("RECEIPT 2026-12-01\n1 → a A-1\n\nRECEIPT 2026-12-02\n1 → b B-2\n2 → ").items], [[1, "b B-2"]]);
  // Not receipts: nothing, a numbered batch copy, a head with no lines, lines with no head.
  for (const text of ["", "hello", "1. one\n2. two", "RECEIPT 2026-12-10", "RECEIPT\n1 → a A-1", "1 → bettracker BT-1"]) assert.equal(core.parseReceipt(text), null, text);

  assert.deepEqual(core.receiptTags("calendarkit CK-55, footykit FK-113").map(tag => [tag.text, tag.title, tag.recorded]), [["CK-55", "calendarkit CK-55", true], ["FK-113", "footykit FK-113", true]]);
  assert.deepEqual(core.receiptTags("not recorded: question").map(tag => [tag.text, tag.recorded]), [["question", false]]);
  assert.deepEqual(core.receiptTags(undefined), []);

  // Apply to a 5-item batch: a reply joins item 1 and gets no tag of its own; item 3 has no line.
  const at = ms => new Date(Date.UTC(2026, 11, 14, 0, 0, 0, ms)).toISOString();
  const messages = [
    { id: "old", text: "before", createdAt: at(0) },
    { id: "d", type: "divider", createdAt: at(1) },
    { id: "a", text: "one", createdAt: at(10) },
    { id: "b", text: "two", createdAt: at(20) },
    { id: "c", text: "three", became: "stale X-1", createdAt: at(30) },
    { id: "r", text: "more", replyToId: "a", became: "stale X-2", createdAt: at(35) },
    { id: "e", text: "four", createdAt: at(40) },
    { id: "f", text: "five", createdAt: at(50) }
  ];
  assert.equal(core.batchReceiptStatus(messages, "d"), null, "no receipt read yet");
  const missing3 = core.parseReceipt("RECEIPT 2026-12-10\n1 → bettracker BT-88\n2 → calendarkit I-11\n4 → not recorded: question\n5 → gauntlet GT-41\n9 → bettracker BT-99");
  const result = core.applyReceipt(messages, "d", missing3);
  assert.deepEqual(result.missing, [3]);
  assert.deepEqual(result.extra, [9]);
  assert.equal(result.items, 5);
  assert.deepEqual(messages.map(message => message.became), [undefined, undefined, "bettracker BT-88", "calendarkit I-11", undefined, undefined, "not recorded: question", "gauntlet GT-41"]);
  assert.equal("became" in messages[4], false, "a stale tag is removed, not left empty");
  assert.equal(messages[1].receiptDay, "2026-12-10");
  assert.deepEqual(core.batchReceiptStatus(messages, "d"), { day: "2026-12-10", items: 5, accounted: 4, missing: [3] });
  assert.equal(core.receiptStatusText(core.batchReceiptStatus(messages, "d")), "5 sent · 4 accounted for · 3 not accounted for");
  // The same receipt again changes nothing; a newer one replaces every tag.
  assert.deepEqual(core.applyReceipt(messages, "d", missing3).changedIds, []);
  const newer = core.parseReceipt("RECEIPT 2026-12-11\n1 → footykit FK-1\n2 → footykit FK-2\n3 → footykit FK-3\n4 → footykit FK-4\n5 → footykit FK-5");
  assert.deepEqual(core.applyReceipt(messages, "d", newer).missing, []);
  assert.deepEqual(messages.map(message => message.became), [undefined, undefined, "footykit FK-1", "footykit FK-2", "footykit FK-3", undefined, "footykit FK-4", "footykit FK-5"]);
  assert.equal(core.receiptStatusText(core.batchReceiptStatus(messages, "d")), "5 sent · 5 accounted for");
  // An item written after the receipt is not accounted for until a newer receipt is read.
  messages.push({ id: "g", text: "six", createdAt: at(60) });
  assert.equal(core.receiptStatusText(core.batchReceiptStatus(messages, "d")), "6 sent · 5 accounted for · 6 not accounted for");
  assert.equal(core.applyReceipt(messages, "nope", newer), null);
});

test("SC-58 receipt notes: everything after the first \" | \" is the item's note, kept as typed; a newer receipt replaces or clears it", () => {
  const receipt = core.parseReceipt([
    "RECEIPT 2026-12-24",
    "1 → bettracker BT-205 | Option A: a header line per rung",
    "2 → calendarkit CK-55, footykit FK-113",
    "3 → gauntlet GT-41, gauntlet GT-42 | first, second: 3 → 4 rungs, 5 → gauntlet GT-9 | and `code`",
    "- 4 → not recorded: question | waits; for you.",
    "5 → selfchat SC-1 |",
    "**6 → selfchat SC-2 | bold line**",
    `7 → selfchat SC-3 | ${"😀".repeat(250)}`
  ].join("\n"));
  assert.deepEqual([...receipt.items], [
    [1, "bettracker BT-205"], [2, "calendarkit CK-55, footykit FK-113"], [3, "gauntlet GT-41, gauntlet GT-42"],
    [4, "not recorded: question"], [5, "selfchat SC-1"], [6, "selfchat SC-2"], [7, "selfchat SC-3"]
  ]);
  assert.deepEqual([...receipt.notes], [
    [1, "Option A: a header line per rung"], [3, "first, second: 3 → 4 rungs, 5 → gauntlet GT-9 | and `code`"],
    [4, "waits; for you."], [6, "bold line"], [7, "😀".repeat(200)]
  ]);
  // The block run into one line: a note ends where the next item starts, not at any arrow.
  const run = core.parseReceipt("RECEIPT 2026-12-24 1 → bettracker BT-1 | from 3 → 4 rungs, not 5 2 → not recorded: question | ask, later 3 → footykit FK-9 4 → gauntlet GT-2 | last");
  assert.deepEqual([...run.items], [[1, "bettracker BT-1"], [2, "not recorded: question"], [3, "footykit FK-9"], [4, "gauntlet GT-2"]]);
  assert.deepEqual([...run.notes], [[1, "from 3 → 4 rungs, not 5"], [2, "ask, later"], [4, "last"]]);

  const at = ms => new Date(Date.UTC(2026, 11, 24, 0, 0, 0, ms)).toISOString();
  const messages = [
    { id: "d", type: "divider", createdAt: at(1) },
    { id: "a", text: "one", createdAt: at(10) },
    { id: "b", text: "two", createdAt: at(20) },
    { id: "r", text: "more", replyToId: "a", createdAt: at(30) }
  ];
  const notes = () => messages.map(message => message.becameNote);
  const noted = core.parseReceipt("RECEIPT 2026-12-24\n1 → bettracker BT-1 | first note\n2 → bettracker BT-2 | second note\n9 → bettracker BT-9 | no such item");
  assert.deepEqual(core.applyReceipt(messages, "d", noted).extra, [9]);
  assert.deepEqual(notes(), [undefined, "first note", "second note", undefined]);
  assert.equal(core.receiptStatusText(core.batchReceiptStatus(messages, "d")), "2 sent · 2 accounted for");
  assert.deepEqual(core.applyReceipt(messages, "d", noted).changedIds, []);
  // Same tags, same day: only the notes differ.
  assert.deepEqual(core.applyReceipt(messages, "d", core.parseReceipt("RECEIPT 2026-12-24\n1 → bettracker BT-1 | new note\n2 → bettracker BT-2")).changedIds, ["a", "b"]);
  assert.deepEqual(notes(), [undefined, "new note", undefined, undefined]);
  assert.equal("becameNote" in messages[2], false, "a dropped note is removed, not left empty");
  core.applyReceipt(messages, "d", core.parseReceipt("RECEIPT 2026-12-25\n2 → bettracker BT-2"));
  assert.equal("becameNote" in messages[1], false, "an item with no line loses its note too");
});

test("SC-34 sent state: copy stores sentAt on the divider; items written after it are new since sent; the receipt part says no fact twice", () => {
  const at = minute => new Date(Date.UTC(2026, 11, 14, 10, minute)).toISOString();
  const messages = [
    { id: "d", type: "divider", createdAt: at(0) },
    { id: "a", text: "one", createdAt: at(1) },
    { id: "b", text: "two", createdAt: at(2) }
  ];
  assert.deepEqual(core.batchSentStatus(messages, "d"), { sentAt: null, items: 2, newItems: [] });
  assert.equal(core.batchSentStatus(messages, "nope"), null);
  assert.equal(core.setBatchSent(messages[0], at(3)), true);
  assert.equal(core.setBatchSent(messages[0], at(3)), false, "the same time again changes nothing");
  assert.equal(messages[0].sentAt, at(3));
  // A reply to an item joins it: not a new item. A new item and a picture with it count once.
  messages.push({ id: "c", text: "follow-up", replyToId: "a", createdAt: at(4) });
  messages.push({ id: "e", text: "three", createdAt: at(5) });
  assert.deepEqual(core.batchSentStatus(messages, "d"), { sentAt: at(3), items: 3, newItems: [3] });
  // With a receipt for the sent items: no "N sent", and the new item is not listed as missing.
  core.applyReceipt(messages, "d", core.parseReceipt("RECEIPT 2026-12-14\n1 → selfchat SC-40\n2 → selfchat SC-41"));
  const receipt = core.batchReceiptStatus(messages, "d");
  assert.equal(core.receiptStatusText(receipt), "3 sent · 2 accounted for · 3 not accounted for", "unchanged without a send");
  assert.equal(core.receiptStatusText(receipt, core.batchSentStatus(messages, "d")), "2 accounted for");
  // A sent item with no line is still listed.
  core.applyReceipt(messages, "d", core.parseReceipt("RECEIPT 2026-12-15\n1 → selfchat SC-40"));
  assert.equal(core.receiptStatusText(core.batchReceiptStatus(messages, "d"), core.batchSentStatus(messages, "d")), "1 accounted for · 2 not accounted for");
  assert.equal(core.setBatchSent(messages[0], null), true);
  assert.equal("sentAt" in messages[0], false);
  assert.equal(core.setBatchSent(messages[0], null), false);
  assert.equal(core.sentDayText(at(3), new Date(at(9))), new Date(at(3)).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
  assert.match(core.sentDayText("2025-03-02T12:00:00Z", new Date(at(9))), /^2 Mar 2025$/);
  assert.equal(core.sentDayText("not a date"), "");
});

test("SC-35 secret warning: known key shapes and long mixed words ask; ordinary messages never do", () => {
  const { fake } = require("./fake-keys.js");
  const asks = [
    fake.github(), fake.githubFineGrained(), fake.gitlab(), fake.openai(), fake.anthropic(), fake.stripe(),
    fake.aws(), fake.google(), fake.slack(), fake.npm(), fake.jwt(), fake.cloudflare(), fake.password(),
    `cloudflare token ${fake.cloudflare()}`,
    `CLOUDFLARE_API_TOKEN=${fake.cloudflare()}`,
    `here is the key: "${fake.github()}", keep it safe`,
    `const client = new Client({ apiKey: "${fake.anthropic()}" });\nawait client.send();`,
    `${fake.privateKey()}\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----`,
    `aws ${fake.aws()} secret ${fake.cloudflare()}`
  ];
  asks.forEach(text => assert.ok(core.needsSecretWarning(text), `should ask: ${text}`));
  assert.equal(core.findSecrets(fake.github())[0].kind, "github");
  assert.equal(core.findSecrets(fake.cloudflare())[0].kind, "token");
  assert.equal(core.findSecrets(`aws ${fake.aws()} secret ${fake.cloudflare()}`).length, 2);

  const never = [
    "", "   ", "ok", "LeBron 40 pts 12 reb 9 ast in 38 min, Lakers 118-112 over the Nuggets",
    "Tatum shot 11/24 from the field, 4/10 from three",
    "https://www.nba.com/game/lal-vs-den-0022600412/box-score",
    "https://github.com/AlexLCBranco/selfchat/commit/87d22d9a1c0b3f4e5d6c7b8a9f0e1d2c3b4a5f6e",
    "https://youtu.be/dQw4w9WgXcQ?t=42",
    "https://claude.ai/chat/3f2b9c1e-8d4a-4b7e-9c2f-1a6d5e8b7c40",
    "github.com/AlexLCBranco/calendarkit/pull/55",
    "www.espn.com/soccer/match/_/gameId/704512",
    "#NBAFinals2026GameSevenRecap",
    "#ChampionsLeague2026QuarterFinalSecondLeg2",
    "@AlexLCBranco", "someone.like.me2026@example.com",
    "BT-88", "CK-55, FK-113 and I-11", "SC-35", "v3.10.0", "v3.11.0-rc1",
    "3", "118-112", "+55 11 98765-4321", "2026-12-14T09:30:00.000Z", "1234567890123456789",
    "87d22d9", "87d22d9a1c0b3f4e5d6c7b8a9f0e1d2c3b4a5f6e",
    "sha256 e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "3f2b9c1e-8d4a-4b7e-9c2f-1a6d5e8b7c40",
    "IMG_20261214_153012.jpg", "Screenshot 2026-12-14 at 09.30.12.png",
    "SelfChat backup 2026-12-14 09-30-00.json", "selfchat-backup-2026-12-14.json",
    "C:\\Users\\owner\\Documents\\SelfChat Cloud Copy\\attachments\\a1b2c3d4e5f6.png",
    "src/build-info.ts", "cloud/test/phone.test.mjs",
    "claude-opus-5-5", "gpt-5.5-turbo-2026-11-01", "LeBronJames2026", "Messi10Ronaldo7",
    "```js\nconst total = items.reduce((sum, item) => sum + item.price * 2, 0);\nconsole.log(`total ${total}`);\n```",
    "\"integrity\": \"sha512-oqVuAfXRKap7fdgcCY5uykM6R9GqQ8Kuxy9rx7HNQlGYl1kPzQho1wx4JwY8wC==\"",
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "1. [Gauntlet] [question] should the timer pause on the 2nd half?",
    "Real Madrid 3-1 Barcelona, Vinicius 2 goals 1 assist (23', 67', 81')"
  ];
  never.forEach(text => assert.equal(core.needsSecretWarning(text), false, `should not ask: ${text}`));

  // Word-and-number passwords read like names, so they do not ask (fewer false alarms):
  assert.equal(core.needsSecretWarning("Summer2026Blue7"), false);
  // Random tokens of letters and digits: every 40-character one asks, alone or in a sentence; a
  // 20-character one in a sentence asks almost always (a few read like words).
  const { filler } = require("./fake-keys.js");
  let asked20 = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    assert.ok(core.needsSecretWarning(filler(40, seed)), "40 " + seed);
    assert.ok(core.needsSecretWarning("key " + filler(40, seed + 1000) + " for later"), "40 in a sentence " + seed);
    if (core.needsSecretWarning("key " + filler(20, seed + 2000) + " for later")) asked20 += 1;
  }
  assert.ok(asked20 >= 290, `20-character tokens asked ${asked20}/300`);

  // An edit asks only for a key the message did not already have.
  const withKey = `token ${fake.github()}`;
  assert.equal(core.needsSecretWarning(`${withKey} (old)`, withKey), false);
  assert.equal(core.needsSecretWarning(`${withKey} and ${fake.npm()}`, withKey), true);
  assert.equal(core.needsSecretWarning(withKey, "token"), true);
  assert.deepEqual(core.SECRET_WARNING, {
    title: "This looks like a password or key",
    message: "Save it as a message?",
    confirmLabel: "Save anyway",
    cancelLabel: "Don't save"
  });
});

test("SC-35 drafts: a draft that turns key-like keeps the stored draft (or none); ordinary drafts pass unchanged", () => {
  const { fake } = require("./fake-keys.js");
  const key = fake.github();
  const drafts = { nba: "half typed", soccer: `token ${key}`, ai: `notes ${key} more` };
  const out = core.draftsWithoutSecrets(drafts, { nba: "half", ai: `notes ${key}` });
  assert.deepEqual(out, { nba: "half typed", ai: `notes ${key} more` }, "a new key is not saved; one already stored is not new");
  assert.equal(drafts.soccer, `token ${key}`, "the input is not changed");
  assert.deepEqual(core.draftsWithoutSecrets({ soccer: `token ${key}` }, { soccer: "token" }), { soccer: "token" });
  const plain = { nba: "Lakers 118-112" };
  assert.equal(core.draftsWithoutSecrets(plain, {}), plain, "nothing to change returns the same object");
  assert.deepEqual(core.draftsWithoutSecrets({}, undefined), {});
});

// ---- SC-39: rambles ----

test("SC-39: the betting day ends at 05:00 (local time), as in bettracker", () => {
  assert.equal(core.rambleDayOf(new Date(2026, 11, 15, 2, 0)), "2026-12-14");
  assert.equal(core.rambleDayOf(new Date(2026, 11, 15, 4, 59)), "2026-12-14");
  assert.equal(core.rambleDayOf(new Date(2026, 11, 15, 5, 0)), "2026-12-15");
  assert.equal(core.rambleDayOf(new Date(2027, 0, 1, 1, 0)), "2026-12-31");
});

test("SC-39: the list keeps only what the chips show; anything malformed is dropped", () => {
  const list = core.normalizeRambleList({ date: "2026-12-14", games: [
    { key: "g1", sport: "Basketball", name: "Nuggets  @ Lakers", stake: 9, bets: [{ id: "b1", kind: "dutch", text: "Jokic", odds: "1.9", settled: true, stake: 20, notes: "x" }, { text: "no id" }] },
    { name: "no key" }, null
  ] });
  assert.deepEqual(list, { date: "2026-12-14", games: [{ key: "g1", sport: "Basketball", name: "Nuggets @ Lakers", hasBet: true, bets: [{ id: "b1", kind: "dutch", text: "Jokic", odds: "1.9", settled: true }] }] });
  assert.equal(core.normalizeRambleList({ date: "today", games: [] }), null);
  assert.equal(core.normalizeRambleList(null), null);
});

test("SC-43: the whole NBA slate: hasBet and nbaSchedule kept; games with a bet first, the rest in the feed's order; an old feed's games all have a bet", () => {
  const list = core.normalizeRambleList({ date: "2026-12-15", nbaSchedule: "ok", games: [
    { key: "a", sport: "NBA", name: "Raptors @ Hornets", hasBet: false, bets: [] },
    { key: "b", sport: "Basketball", name: "Nuggets @ Lakers", hasBet: true, bets: [{ id: "b1", text: "Jokic" }] },
    { key: "c", sport: "NBA", name: "Heat @ Knicks", hasBet: false, bets: [] }
  ] });
  assert.deepEqual(list.games.map(game => [game.key, game.hasBet]), [["b", true], ["a", false], ["c", false]]);
  assert.equal(list.nbaSchedule, "ok");
  assert.equal(core.normalizeRambleList({ date: "2026-12-15", nbaSchedule: "missing", games: [] }).nbaSchedule, "missing");
  assert.equal("nbaSchedule" in core.normalizeRambleList({ date: "2026-12-15", nbaSchedule: "weird", games: [] }), false);
  const old = core.normalizeRambleList({ date: "2026-12-15", games: [{ key: "x", name: "X @ Y", bets: [] }] });
  assert.deepEqual(old, { date: "2026-12-15", games: [{ key: "x", sport: "", name: "X @ Y", hasBet: true, bets: [] }] });
});

test("SC-39: bettracker's addresses: bet:<id> and game:<date>:<game key> (a key may hold colons)", () => {
  assert.deepEqual(core.parseRambleAddress("bet:abc-123"), { kind: "bet", bet: "abc-123" });
  assert.deepEqual(core.parseRambleAddress("game:2026-12-14:nba|nuggets|lakers"), { kind: "game", date: "2026-12-14", game: "nba|nuggets|lakers" });
  assert.deepEqual(core.parseRambleAddress("game:2026-12-14:a:b"), { kind: "game", date: "2026-12-14", game: "a:b" });
  for (const bad of ["", "bet:", "game:2026-12-14", "game:today:x", "match:1", null]) assert.equal(core.parseRambleAddress(bad), null, String(bad));
});

test("SC-39: the tie stores the ids and the words shown; a bet's view shows its game's messages marked as the game's", () => {
  const game = { key: "g1", name: "Nuggets @ Lakers" };
  const gameTie = core.rambleFieldFor("2026-12-14", game);
  const betTie = core.rambleFieldFor("2026-12-14", game, { id: "b1", text: "Jokic 10+ assists" });
  assert.deepEqual(gameTie, { date: "2026-12-14", game: "g1", gameName: "Nuggets @ Lakers" });
  assert.deepEqual(betTie, { date: "2026-12-14", game: "g1", gameName: "Nuggets @ Lakers", bet: "b1", betText: "Jokic 10+ assists" });
  assert.equal(core.rambleTagText(betTie), "Jokic 10+ assists");
  assert.equal(core.rambleFieldFor("2026-12-14", null), null);
  const otherGame = core.rambleFieldFor("2026-12-14", { key: "g2", name: "Celtics @ Warriors" });
  const otherBet = core.rambleFieldFor("2026-12-14", game, { id: "b2", text: "Over 228.5" });
  const messages = [
    ...["g a", "g b", "g c"].map(id => ({ id, ramble: gameTie })),
    ...["b a", "b b"].map(id => ({ id, ramble: betTie })),
    { id: "other game", ramble: otherGame }, { id: "other bet", ramble: otherBet }, { id: "plain" }
  ];
  const betView = core.rambleViewMatcher({ kind: "bet", bet: "b1" }, messages);
  assert.deepEqual(messages.map(message => [message.id, betView(message)]).filter(([, how]) => how), [["g a", "game"], ["g b", "game"], ["g c", "game"], ["b a", "own"], ["b b", "own"]]);
  const gameView = core.rambleViewMatcher({ kind: "game", date: "2026-12-14", game: "g1" }, messages);
  assert.deepEqual(messages.filter(gameView).map(message => message.id), ["g a", "g b", "g c", "b a", "b b", "other bet"]);
  // A bet with no message yet still finds its game in the day's list.
  const list = { date: "2026-12-14", games: [{ key: "g1", name: "Nuggets @ Lakers", bets: [{ id: "b9", text: "New bet" }] }] };
  assert.deepEqual(messages.filter(core.rambleViewMatcher({ kind: "bet", bet: "b9" }, messages, [list])).map(message => message.id), ["g a", "g b", "g c"]);
  assert.equal(core.rambleViewTitle({ kind: "bet", bet: "b9" }, messages, [list]), "New bet");
  assert.equal(core.rambleViewTitle({ kind: "bet", bet: "b1" }, messages, []), "Jokic 10+ assists", "the words come from the message when the bet is gone");
  assert.equal(core.rambleViewTitle({ kind: "game", date: "2026-12-14", game: "g2" }, messages), "Celtics @ Warriors");
});

test("SC-46: a sent message's game or bet changes: game only, bet only, both, none", () => {
  const gameA = { date: "2026-12-17", game: "nba|mavs|suns", gameName: "Mavericks @ Suns" };
  const gameB = { date: "2026-12-17", game: "nba|heat|bulls", gameName: "Heat @ Bulls" };
  const betA = { ...gameA, bet: "b-mavs-ml", betText: "Mavericks ML" };
  const betA2 = { ...gameA, bet: "b-doncic", betText: "Doncic 30+" };
  const betB = { ...gameB, bet: "b-heat", betText: "Heat +4.5" };
  const message = { id: "m1", text: "hello", ramble: { ...betA }, editedAt: null };

  // the game only: from a bet to another game, no bet
  assert.equal(core.setMessageRamble(message, gameB), true);
  assert.deepEqual(message.ramble, gameB);
  // the bet only: same game, a bet added, then another bet of the same game
  assert.equal(core.setMessageRamble(message, betB), true);
  assert.deepEqual(message.ramble, betB);
  message.ramble = { ...betA };
  assert.equal(core.setMessageRamble(message, betA2), true);
  assert.deepEqual(message.ramble, betA2);
  // both: another game and its bet at once
  assert.equal(core.setMessageRamble(message, betB), true);
  assert.deepEqual(message.ramble, betB);
  // the same again changes nothing
  assert.equal(core.setMessageRamble(message, { ...betB }), false);
  // none: the field goes; none again changes nothing
  assert.equal(core.setMessageRamble(message, null), true);
  assert.equal("ramble" in message, false);
  assert.equal(core.setMessageRamble(message, null), false);
  // a message with no tag gets one
  assert.equal(core.setMessageRamble(message, gameA), true);
  assert.deepEqual(message.ramble, gameA);
  // a broken tie is refused and nothing changes; only `ramble` is ever touched
  assert.equal(core.setMessageRamble(message, { date: "someday", game: "x" }), false);
  assert.deepEqual(message.ramble, gameA);
  assert.deepEqual(Object.keys(message).sort(), ["editedAt", "id", "ramble", "text"]);
  assert.equal(message.editedAt, null);
});
