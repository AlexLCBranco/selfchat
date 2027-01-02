const ACTIVE_CHAT_KEY = "selfchat-active-chat-v1";
const SPLIT_VIEW_KEY = "selfchat-split-view-v1";
const GLOBAL_VIEW_KEY = "selfchat-global-view-v1";
const LAST_EXPORT_KEY = "selfchat-last-export-v1";
const MAX_RECOVERY_SNAPSHOTS = 30;
const EMOJIS = ["💬", "🏀", "⚽", "🤖", "💻", "🎬", "🎮", "🎵", "📚", "💡", "🧠", "🔥", "🧾", "👀", "🗑️", "🌍"];
const STICKERS = [
  { id: "thumbs-up", emoji: "👍", label: "Thumbs up", tone: "mint" },
  { id: "laughing", emoji: "😂", label: "Laughing", tone: "yellow" },
  { id: "mind-blown", emoji: "🤯", label: "Mind blown", tone: "purple" },
  { id: "fire", emoji: "🔥", label: "Fire", tone: "orange" },
  { id: "heart", emoji: "❤️", label: "Love it", tone: "pink" },
  { id: "thinking", emoji: "🤔", label: "Thinking", tone: "blue" },
  { id: "eyes", emoji: "👀", label: "Watching", tone: "lime" },
  { id: "crying", emoji: "😭", label: "Crying", tone: "cyan" },
  { id: "celebrate", emoji: "🥳", label: "Celebrate", tone: "purple" },
  { id: "nope", emoji: "🙅", label: "Nope", tone: "pink" },
  { id: "salute", emoji: "🫡", label: "Salute", tone: "blue" },
  { id: "dead", emoji: "💀", label: "I'm dead", tone: "gray" }
];
// Built-in default chats are created by the server only on a verified first run.
const EMPTY_STATE = { chats: [], messages: [], customStickers: [], trash: [], deletedChatIds: [], deletedMessageIds: [], drafts: {} };

const $ = selector => document.querySelector(selector);
const elements = {
  app: $("#app"), storageScreen: $("#storageScreen"), storageScreenTitle: $("#storageScreenTitle"), storageScreenMessage: $("#storageScreenMessage"),
  storageScreenPath: $("#storageScreenPath"), storageRetryButton: $("#storageRetryButton"),
  chatList: $("#chatList"), activeChatAvatar: $("#activeChatAvatar"), activeChatName: $("#activeChatName"), activeChatNameInput: $("#activeChatNameInput"),
  conversationSubtitle: $("#conversationSubtitle"), messageSearchButton: $("#messageSearchButton"), chatMenuButton: $("#chatMenuButton"), keyboardHint: $("#keyboardHint"),
  globalVisibilityButton: $("#globalVisibilityButton"), globalVisibilityDialog: $("#globalVisibilityDialog"), globalVisibilityList: $("#globalVisibilityList"),
  emptyAvatar: $("#emptyAvatar"), emptyTitle: $("#emptyTitle"), emptyDescription: $("#emptyDescription"), emptyHint: $("#emptyHint"), emptyState: $("#emptyState"), messageList: $("#messageList"),
  messageMarquee: $("#messageMarquee"),
  messageStage: $("#messageStage"), composer: $("#composer"), messageInput: $("#messageInput"), sendButton: $("#sendButton"),
  chatNotesButton: $("#chatNotesButton"), chatNotesDialog: $("#chatNotesDialog"), chatNotesForm: $("#chatNotesForm"),
  chatNotesTitle: $("#chatNotesTitle"), chatNotesInput: $("#chatNotesInput"), chatNotesCharacterCount: $("#chatNotesCharacterCount"),
  splitViewButton: $("#splitViewButton"), splitConversation: $("#splitConversation"), splitChatAvatar: $("#splitChatAvatar"),
  splitChatSelect: $("#splitChatSelect"), splitMessageStage: $("#splitMessageStage"), splitMessageList: $("#splitMessageList"),
  splitEmptyState: $("#splitEmptyState"), splitEmptyAvatar: $("#splitEmptyAvatar"), splitEmptyTitle: $("#splitEmptyTitle"),
  imageButton: $("#imageButton"), imageInput: $("#imageInput"), dropOverlay: $("#dropOverlay"),
  imagePreviewTray: $("#imagePreviewTray"), imagePreviewList: $("#imagePreviewList"), imagePreviewTitle: $("#imagePreviewTitle"),
  stickerButton: $("#stickerButton"), dividerButton: $("#dividerButton"), stickerPanel: $("#stickerPanel"), stickerGrid: $("#stickerGrid"),
  stickerDialog: $("#stickerDialog"), stickerForm: $("#stickerForm"), stickerImageInput: $("#stickerImageInput"),
  stickerImageDropzone: $("#stickerImageDropzone"), stickerImagePreview: $("#stickerImagePreview"),
  stickerImagePlaceholder: $("#stickerImagePlaceholder"), stickerImageChange: $("#stickerImageChange"),
  stickerNameInput: $("#stickerNameInput"), saveStickerButton: $("#saveStickerButton"),
  chatFilterInput: $("#chatFilterInput"), messageSearchPanel: $("#messageSearchPanel"), messageSearchInput: $("#messageSearchInput"),
  searchResultCount: $("#searchResultCount"), previousSearchResult: $("#previousSearchResult"), nextSearchResult: $("#nextSearchResult"),
  messageTypeFilter: $("#messageTypeFilter"), messageDateFrom: $("#messageDateFrom"), messageDateTo: $("#messageDateTo"),
  messageTagFilter: $("#messageTagFilter"),
  pinnedMessageBanner: $("#pinnedMessageBanner"), pinnedMessageLabel: $("#pinnedMessageLabel"), pinnedMessageText: $("#pinnedMessageText"),
  pinnedMessageCount: $("#pinnedMessageCount"), starredMessagesDialog: $("#starredMessagesDialog"), starredMessagesList: $("#starredMessagesList"),
  mediaGalleryDialog: $("#mediaGalleryDialog"), mediaGalleryTabs: $("#mediaGalleryTabs"), mediaGalleryContent: $("#mediaGalleryContent"),
  messageTitleDialog: $("#messageTitleDialog"), messageTitleForm: $("#messageTitleForm"), messageTitleInput: $("#messageTitleInput"),
  messageTagsDialog: $("#messageTagsDialog"), messageTagsForm: $("#messageTagsForm"), messageTagsInput: $("#messageTagsInput"),
  selectionBar: $("#selectionBar"), selectionCount: $("#selectionCount"),
  chatDialog: $("#chatDialog"), chatForm: $("#chatForm"), chatNameInput: $("#chatNameInput"),
  emojiPicker: $("#emojiPicker"), optionsDialog: $("#chatOptionsDialog"), optionsChatName: $("#optionsChatName"),
  newChatAvatarInput: $("#newChatAvatarInput"), newChatAvatarPreview: $("#newChatAvatarPreview"),
  removeNewChatAvatarButton: $("#removeNewChatAvatarButton"), avatarDialog: $("#avatarDialog"), avatarForm: $("#avatarForm"),
  avatarEmojiPicker: $("#avatarEmojiPicker"), avatarEditorPreview: $("#avatarEditorPreview"), avatarImageInput: $("#avatarImageInput"),
  removeAvatarImageButton: $("#removeAvatarImageButton"),
  settingsDialog: $("#settingsDialog"), contextMenu: $("#messageContextMenu"), chatContextMenu: $("#chatContextMenu"), toast: $("#toast"), importInput: $("#importInput"),
  recoveryList: $("#recoveryList"), recoveryStatus: $("#recoveryStatus"),
  storageDiagnostics: $("#storageDiagnostics"), recoveryPreviewDialog: $("#recoveryPreviewDialog"), recoveryPreviewSummary: $("#recoveryPreviewSummary"),
  trashDialog: $("#trashDialog"), trashList: $("#trashList"), trashCount: $("#trashCount"),
  moveDialog: $("#moveMessagesDialog"), moveForm: $("#moveMessagesForm"), moveTitle: $("#moveMessagesTitle"), moveDestination: $("#moveDestinationSelect"), confirmMoveButton: $("#confirmMoveButton"),
  stickerPanelTitle: $("#stickerPanelTitle"),
  imageViewerDialog: $("#imageViewerDialog"), imageViewerImage: $("#imageViewerImage"), imageViewerTitle: $("#imageViewerTitle"),
  imageViewerFile: $("#imageViewerFile"), imageViewerTime: $("#imageViewerTime"), imageViewerCaption: $("#imageViewerCaption"),
  dataFolderStatus: $("#dataFolderStatus"), integrityStatus: $("#integrityStatus"), messageCountStatus: $("#messageCountStatus"),
  backupStatus: $("#backupStatus"), dataStatusWarning: $("#dataStatusWarning"), backupFolderButton: $("#backupFolderButton"),
  backupFolderDialog: $("#backupFolderDialog"), backupFolderForm: $("#backupFolderForm"), backupFolderInput: $("#backupFolderInput"), backupFolderError: $("#backupFolderError"),
  offlineAppStatus: $("#offlineAppStatus"), installAppButton: $("#installAppButton"), installAppHelp: $("#installAppHelp"),
  confirmationDialog: $("#confirmationDialog"), confirmationForm: $("#confirmationForm"), confirmationTitle: $("#confirmationTitle"),
  confirmationMessage: $("#confirmationMessage"), confirmActionButton: $("#confirmActionButton"),
  replyComposerPreview: $("#replyComposerPreview"), replyComposerText: $("#replyComposerText")
};

let state = structuredClone(EMPTY_STATE);
let persistedState = structuredClone(EMPTY_STATE);
let serverSeq = 0;
let serverStatus = null;
let serverReachable = true;
let eventSource = null;
let eventsWereLost = false;
let appBlocked = true;
let commitQueue = Promise.resolve();
let seqWaiters = [];
// SC-22c: the same app runs on the PC server (data folder) or on the cloud server. In cloud mode it
// reads the checksum-chained log itself, rebuilds the state, and sends explicit operations.
const CLOUD_MODE = document.documentElement.dataset.backend === "cloud";
const CLOUD_HEAD_KEY = "selfchat-cloud-head";
let serverHash = null;
let cloudRecords = [];
let liveConnection = null;
let cloudBackups = null;
// Messages shown with a clock until the cloud confirms it stored them (spec item 4).
const pendingSends = new Map();
const pendingRecords = new Map();
// SC-53: to-do changes (a tick) made on this device and not stored yet: message id -> { set, at }.
// Kept in localStorage, so they survive a reload with no connection. See "To-do chat" below.
const QUEUED_EDITS_KEY = "selfchat-queued-edits-v1";
const queuedEdits = new Map();
let cloudBehind = false; // the connection was lost (or only the device copy was read): read the log before sending queued edits
const openTodoFolds = new Set(); // the days whose "Done" fold is open
const pendingDeletes = { chats: new Set(), messages: new Set(), customStickers: new Set(), trash: new Set() };
// SC-22d: files of messages still waiting in this device's send queue (attachment id -> file).
const outboxFiles = new Map();
let deviceCopy = false; // the screen shows this device's copy and the cloud has not answered yet
let draftSaveTimer = null;
let selectedEmoji = EMOJIS[0];
let contextMessageId = null;
let contextChatId = null;
let draggingChatId = null;
let suppressChatClick = false;
let selectedMessageIds = new Set();
let selectedImageIds = new Set();
let marqueeSelection = null;
let selectionAnchorMessageId = null;
let messageDrag = null;
let suppressMessageClick = false;
let deferredInstallPrompt = null;
let pendingMoveMessageIds = [];
let imageRenderToken = 0;
const imageUrlCache = new Map();
let stickerGridObjectUrls = [];
let pendingImages = [];
let pendingStickerImage = null;
let pendingStickerUrl = null;
let viewerMessageId = null;
let viewerImageId = null;
let viewerPendingId = null; // SC-57: the viewer shows this waiting file of the tray, not a message's picture
// SC-41: a sticker picked while pictures wait in the tray goes on their message; the sticker panel
// can also be opened for one picture message already sent.
let pendingPictureSticker = null;
let stickerTargetMessageId = null;
let viewerObjectUrl = null;
let viewerLoadToken = 0;
const tabId = uid();
let messageSearchIndex = 0;
let drawnSearch = null; // what the open chat's list was drawn with: { chatId, query, activeMatchId }
// The open chat draws only its newest messages and adds older ones as the list scrolls up (SC-36):
// drawing all of a 2,300-message chat made every key, send and scroll lay out ~40,000 elements.
const MESSAGE_PAGE = 120;
const OLDER_MESSAGE_PAGE = 40; // small pages while scrolling up, so each lays out within a frame or two
const MESSAGE_TARGET_MARGIN = 20;
let messageWindow = null; // { chatId, size, total }: the newest size of the chat's total messages are drawn
// SC-39 rambles (the Bets chat); see the SC-39 section below.
const RAMBLE_LISTS_KEY = "selfchat-ramble-lists-v1"; // the last list fetched for each day (7 days)
const RAMBLE_PICK_KEY = "selfchat-ramble-pick-v1"; // the chips that are on: { date, game: { key, name }, bet: { id, text } | null }
const LADDER_PICK_KEY = "selfchat-ladder-pick-v1"; // SC-60: the ladder that is on: { date, id, name, board }
let rambleView = null; // { chatId, kind: "game", date, game }, { chatId, kind: "bet", bet } or { chatId, kind: "ladder", ladder }
const rambleGameMarks = new Set(); // in a bet's view: the messages that are its game's own
let rambleOpenedChatId = null;
let rambleLoading = false;
let rambleStatus = "";
let rambleListsCache = null;
let rambleRevealPending = false; // SC-47: bring the active chip into view at the next drawing
const rambleScrollbarTimers = new WeakMap();
let retag = null; // SC-46: the open change picker: { ids, firstId, date, draft: { game, bet }, list, loading, status }
let olderCheckQueued = false;
let focusedMessageId = null;
let recoveryPreviewSnapshot = null;
let confirmationResolver = null;
let renamingChatId = null;
let inlineEditingMessageId = null;
let pendingReplyId = null;
let pinnedMessageIndex = 0;
let galleryTab = "image";
const expandedMessageIds = new Set();
let metadataMessageId = null;
let sectionDialogId = null;
let notesChatId = null;
let splitChatId = null;
let globalViewOpen = localStorage.getItem(GLOBAL_VIEW_KEY) === "true";
let hiddenGlobalChatIds = new Set();
let pendingNewChatAvatar = null;
let pendingNewChatAvatarUrl = null;
let avatarDraft = null;
let avatarDraftUrl = null;

// ---- Server-backed storage -------------------------------------------------
// The local SelfChat server is the only writer. The browser keeps no authoritative copy:
// `persistedState` mirrors what the server has acknowledged, `state` is what is on screen.
// A change counts as saved only after the server has written it to disk and replied.

function normalizeState(value) {
  const normalized = SelfChatStorageCore.normalizeState(value, EMPTY_STATE);
  normalized.chats = Array.isArray(normalized.chats) ? normalized.chats : [];
  normalized.messages = Array.isArray(normalized.messages) ? normalized.messages : [];
  normalized.customStickers = normalizeCustomStickers(normalized.customStickers);
  normalized.trash = Array.isArray(normalized.trash) ? normalized.trash : [];
  normalized.deletedChatIds = Array.isArray(normalized.deletedChatIds) ? normalized.deletedChatIds.filter(id => typeof id === "string") : [];
  normalized.deletedMessageIds = Array.isArray(normalized.deletedMessageIds) ? normalized.deletedMessageIds.filter(id => typeof id === "string") : [];
  normalized.drafts = normalized.drafts && typeof normalized.drafts === "object" ? normalized.drafts : {};
  return normalized;
}

function normalizeGlobalHiddenChatIds(value) {
  const activeIds = new Set(state.chats.map(chat => chat.id));
  const candidates = Array.isArray(value) ? value : value instanceof Set ? [...value] : [];
  return new Set(candidates.filter(id => typeof id === "string" && activeIds.has(id)));
}

function rememberActiveChat() {
  if (state.activeChatId) localStorage.setItem(ACTIVE_CHAT_KEY, state.activeChatId);
}

function attachmentIndex() {
  return persistedState.attachments || {};
}

async function api(path, { method = "GET", body, headers = {}, keepalive = false } = {}) {
  const isJson = body !== undefined && !(body instanceof Blob) && typeof body !== "string";
  let response;
  try {
    response = await fetch(path, {
      method,
      cache: "no-store",
      keepalive,
      headers: { ...(method === "GET" ? {} : { "X-SelfChat": "1" }), ...(isJson ? { "Content-Type": "application/json" } : {}), ...headers },
      body: isJson ? JSON.stringify(body) : body
    });
  } catch (_) {
    setServerReachable(false);
    const error = new Error("The SelfChat server is not reachable. Nothing was saved.");
    error.code = "UNREACHABLE";
    throw error;
  }
  setServerReachable(true);
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error?.message || `SelfChat server error ${response.status}`);
    error.status = response.status;
    error.code = data?.error?.code || null;
    throw error;
  }
  return data;
}

// Every cloud call goes through here: a lost connection marks the cloud unreachable, a
// signed-out device goes back to the sign-in page.
async function cloudCall(run) {
  try {
    const result = await run(SelfChatCloud);
    setServerReachable(true);
    return result;
  } catch (error) {
    if (error.code === "UNREACHABLE") setServerReachable(false);
    if (error.code === "LOGIN_REQUIRED") location.reload();
    throw error;
  }
}

// Sends one change as explicit operations and applies the stored record. A big change (a restore)
// goes to the cloud as staged parts; its records then arrive through the log.
async function sendOps(ops, { label = null, keepalive = false, clientId = null, origin = tabId } = {}) {
  if (!CLOUD_MODE) {
    const { record } = await api("/api/commit", { method: "POST", body: { ops, origin: tabId, ...(label ? { label } : {}) }, keepalive });
    acceptRecord(record);
    return record;
  }
  const result = await cloudCall(cloud => cloud.commit(ops, { origin, label, keepalive, ...(clientId ? { clientId } : {}) }));
  if (result.record) {
    acceptRecord(result.record);
    return result.record;
  }
  await waitForSeq(result.seq);
  return { seq: result.seq };
}

function setServerReachable(reachable) {
  if (!reachable) cloudBehind = true;
  if (serverReachable === reachable) return;
  serverReachable = reachable;
  renderDataStatus();
  if (retag) drawRetagPicker();
  updateRetagSelectedButton();
  if (!reachable && !deviceCopy) showToast(CLOUD_MODE ? "No connection — new messages wait on this device and send when it returns; other changes need a connection" : "SelfChat server is not reachable — changes are not being saved", 6000);
  if (reachable && CLOUD_MODE) void runOutbox();
  if (reachable) scheduleQueuedEdits(CLOUD_MODE ? 0 : 1000);
}

// Staged parts of a big change (cloud log, SC-22c) take effect only with their commit record.
// A commit whose parts arrived before this page loaded cannot be applied here: reload instead.
const stagedParts = new Map();
let copyStatusTimer = null;
function recordOps(record) {
  try {
    return SelfChatStoreCore.recordEffect(record, stagedParts);
  } catch (_) {
    location.reload();
    return [];
  }
}

function acceptRecord(record) {
  if (!record || record.seq <= serverSeq) return;
  pendingRecords.set(record.seq, record);
  let remoteChange = false;
  while (pendingRecords.has(serverSeq + 1)) {
    const next = pendingRecords.get(serverSeq + 1);
    pendingRecords.delete(next.seq);
    const ops = recordOps(next);
    SelfChatStoreCore.applyOpsToState(persistedState, ops);
    if (next.origin !== tabId && ops.length) {
      SelfChatStoreCore.applyOpsToState(state, ops);
      remoteChange = true;
    }
    serverSeq = next.seq;
    serverHash = next.hash;
    if (CLOUD_MODE) {
      cloudRecords.push(next);
      localStorage.setItem(CLOUD_HEAD_KEY, JSON.stringify({ seq: next.seq, hash: next.hash }));
      cacheRecords([next]);
      ops.forEach(op => { if (op.op === "put" && op.store === "messages" && pendingSends.has(op.value.id)) markStored(op.value.id); });
    }
    if (serverStatus) {
      serverStatus.seq = serverSeq;
      serverStatus.integrity.records = serverSeq;
    }
  }
  seqWaiters = seqWaiters.filter(waiter => {
    if (serverSeq < waiter.seq) return true;
    waiter.resolve();
    return false;
  });
  if (pendingRecords.size) scheduleGapFill();
  if (remoteChange) {
    applyQueuedEdits();
    scheduleRemoteRender();
  }
  renderDataStatus();
  scheduleReminders();
}

function waitForSeq(seq) {
  if (serverSeq >= seq) return Promise.resolve();
  scheduleGapFill();
  return new Promise(resolve => seqWaiters.push({ seq, resolve }));
}

let gapFillTimer = null;
function scheduleGapFill() {
  if (gapFillTimer) return;
  gapFillTimer = setTimeout(async () => {
    gapFillTimer = null;
    try {
      if (CLOUD_MODE) await syncWithCloud();
      else (await api(`/api/records?after=${serverSeq}`)).records.forEach(acceptRecord);
    } catch (error) {
      if (error.code === "INTEGRITY") showStorageScreen({ title: "The cloud log does not continue this one", message: `${error.message} Nothing has been changed. Reload to read it again; if this stays, your PC copy and second backup still hold everything up to now.`, retry: true });
    }
  }, 400);
}

// Reads what the cloud has beyond this device's copy. The cloud must continue exactly what this
// device has already seen (spec item 11): a shorter or different log blocks the app.
let seenAtStart = null;
let awaitedChat = null;
async function syncWithCloud() {
  // A message can be stored while this answer is on its way, so the answer may be older than what
  // this device holds by now. It must reach what the device held when it asked, and the record it
  // names must be the same one here.
  const askedAt = serverSeq;
  const head = await cloudCall(cloud => cloud.request("/api/head"));
  if (head.seq < askedAt || (head.seq <= serverSeq && head.hash !== cloudRecords[head.seq - 1]?.hash)) {
    const error = new Error(`This device has ${serverSeq} log records; the cloud now has ${head.seq}${head.seq >= serverSeq ? " and they differ" : ""}.`);
    showStorageScreen({ title: "The cloud returned less than this device saw", message: `${error.message} Nothing has been changed and nothing will be shown until this is understood. The PC copy and the second backup keep everything they already have.`, retry: true });
    throw Object.assign(error, { code: "SHORTER" });
  }
  if (head.seq > serverSeq) (await cloudCall(cloud => cloud.readLog({ seq: serverSeq, hash: serverHash, until: head.seq }))).records.forEach(acceptRecord);
  if (seenAtStart && (serverSeq < seenAtStart.seq || cloudRecords[seenAtStart.seq - 1]?.hash !== seenAtStart.hash)) {
    showStorageScreen({ title: "The cloud returned less than this device saw", message: `This device last saw ${seenAtStart.seq} log records; the cloud now has ${serverSeq}${serverSeq >= seenAtStart.seq ? " and they differ" : ""}. Nothing has been changed and nothing will be shown until this is understood. The PC copy and the second backup keep everything they already have.`, retry: true });
    throw Object.assign(new Error("shorter"), { code: "SHORTER" });
  }
  seenAtStart = null;
  if (awaitedChat) {
    const { id, instead } = awaitedChat;
    awaitedChat = null;
    const untouched = elements.messageInput.value === (persistedState.drafts?.[instead] || "") && !pendingImages.length;
    if (untouched && state.activeChatId === instead && state.chats.some(chat => chat.id === id) && !globalViewOpen) void selectChat(id);
  }
  if (deviceCopy) {
    deviceCopy = false;
    renderDataStatus();
  }
  cloudBehind = false;
  void runOutbox();
  scheduleQueuedEdits();
  scheduleReminders();
}

let remoteRenderQueued = false;
function scheduleRemoteRender() {
  if (remoteRenderQueued) return;
  remoteRenderQueued = true;
  requestAnimationFrame(() => {
    remoteRenderQueued = false;
    state = normalizeState(state);
    hiddenGlobalChatIds = normalizeGlobalHiddenChatIds(persistedState.meta?.globalHiddenChatIds || []);
    if (!state.chats.some(chat => chat.id === state.activeChatId)) state.activeChatId = state.chats[0]?.id;
    renderStickerGrid();
    renderChats();
    if (globalViewOpen) renderGlobalConversation({ scroll: false });
    else if (!inlineEditingMessageId) {
      renderMessages({ scroll: "preserve" });
      renderPinnedMessageBanner();
      updateSavedMessageCount();
      updateMediaGalleryCount();
      renderSplitConversation();
    }
    if (elements.trashDialog.open) renderTrash();
  });
}

function connectCloudLive() {
  liveConnection?.close();
  liveConnection = SelfChatCloud.connectLive({
    onSeq: seq => { if (seq > serverSeq) scheduleGapFill(); },
    onState: open => {
      setServerReachable(open);
      if (open) scheduleGapFill();
    }
  });
}

function connectEvents() {
  if (CLOUD_MODE) return connectCloudLive();
  eventSource?.close();
  eventSource = new EventSource(`/api/events?after=${serverSeq}`);
  eventSource.onmessage = event => {
    try { acceptRecord(JSON.parse(event.data)); } catch (_) {}
  };
  eventSource.onerror = () => {
    eventsWereLost = true;
    setServerReachable(false);
  };
  eventSource.onopen = async () => {
    setServerReachable(true);
    if (!eventsWereLost) return;
    eventsWereLost = false;
    const status = await api("/api/status").catch(() => null);
    if (status && (!status.ok || status.seq < serverSeq || status.dataDir !== serverStatus?.dataDir)) location.reload();
    else if (status) { serverStatus = status; renderDataStatus(); }
  };
}

function rollbackToPersisted() {
  const activeChatId = state.activeChatId;
  state = normalizeState(structuredClone(persistedState));
  if (state.chats.some(chat => chat.id === activeChatId)) state.activeChatId = activeChatId;
  // A message still showing its clock stays on screen while its own send is in flight.
  pendingSends.forEach(message => { if (!state.messages.some(item => item.id === message.id)) state.messages.push(structuredClone(message)); });
  applyQueuedEdits();
  Object.values(pendingDeletes).forEach(ids => ids.clear());
  requestAnimationFrame(() => {
    renderStickerGrid();
    render();
  });
}

// Saves the difference between the screen and the server as explicit operations.
// Records that disappeared are deleted only if the calling user action declared them.
function saveState({ deletes = {}, label = null } = {}) {
  Object.entries(deletes).forEach(([store, ids]) => (ids || []).forEach(id => pendingDeletes[store]?.add(id)));
  const run = commitQueue.then(() => commitChanges(label));
  commitQueue = run.catch(() => {});
  return run;
}

async function commitChanges(label) {
  state = normalizeState(state);
  rememberActiveChat();
  let ops;
  try {
    ops = SelfChatStoreCore.operationsForChange(persistedState, withoutSecretDrafts(stateWithoutQueuedSends()), pendingDeletes);
  } catch (error) {
    if (error.code === "QUEUED") showToast(error.message, 6000);
    else console.error(error);
    rollbackToPersisted();
    throw error;
  }
  if (!ops.length) return null;
  try {
    const record = await sendOps(ops, { label });
    ops.filter(op => op.op === "delete").forEach(op => pendingDeletes[op.store]?.delete(op.id));
    return record;
  } catch (error) {
    // SC-56: a draft that could not be saved for want of a connection is still what the box holds.
    // Nothing on screen is wrong, so nothing is redrawn, and the next save takes the draft along.
    if (error.code === "UNREACHABLE" && ops.every(op => op.op === "draft")) throw error;
    rollbackToPersisted();
    throw error;
  }
}

// SC-35: a draft that looks like a password or key is not saved to the cloud; it stays in this
// device's composer (the earlier stored draft, if any, stays stored).
function withoutSecretDrafts(next) {
  const drafts = SelfChatAppCore.draftsWithoutSecrets(next.drafts, persistedState.drafts);
  return drafts === next.drafts ? next : { ...next, drafts };
}

// A message still showing its clock is sent by the send queue, never by an ordinary save; until
// it is stored it cannot be edited, moved or deleted (offline is send-only, spec item 5).
function stateWithoutQueuedSends() {
  const state = stateWithoutQueuedEdits();
  if (!pendingSends.size) return state;
  const stored = new Set((persistedState.messages || []).map(message => message.id));
  for (const [id, queued] of pendingSends) {
    if (stored.has(id)) continue;
    const shown = state.messages.find(message => message.id === id);
    if (!shown || JSON.stringify(shown) !== JSON.stringify(queued)) {
      const error = new Error("That message is still waiting to be stored (clock). Change it once it has its tick.");
      error.code = "QUEUED";
      throw error;
    }
  }
  return { ...state, messages: state.messages.filter(message => !pendingSends.has(message.id) || stored.has(message.id)) };
}

async function persistGlobalVisibility() {
  hiddenGlobalChatIds = normalizeGlobalHiddenChatIds(hiddenGlobalChatIds);
  const value = [...hiddenGlobalChatIds];
  if (JSON.stringify(value) === JSON.stringify(persistedState.meta?.globalHiddenChatIds || [])) return;
  await sendOps([{ op: "meta", key: "globalHiddenChatIds", value }]);
}

function flushDraftsOnExit() {
  clearTimeout(draftSaveTimer);
  if (appBlocked) return;
  let ops = [];
  try { ops = SelfChatStoreCore.operationsForChange(persistedState, normalizeState(state), pendingDeletes).filter(op => op.op === "draft"); } catch (_) {}
  if (!ops.length) return;
  void sendOps(ops, { keepalive: true }).catch(() => {});
}

// Attachments are written and verified on disk before any message refers to them.
async function uploadAttachment(record) {
  const blob = record.blob;
  if (CLOUD_MODE) {
    const existing = attachmentIndex()[record.id];
    if (existing) return existing;
    const file = await cloudCall(cloud => cloud.uploadFile(blob));
    const attachment = { id: record.id, hash: file.hash, name: String(record.name || "").slice(0, 300), type: String(blob?.type || "application/octet-stream").slice(0, 200), size: file.size, addedAt: new Date().toISOString() };
    await sendOps([{ op: "attachment", value: attachment }], { clientId: `attachment:${record.id}` });
    return attachment;
  }
  const params = new URLSearchParams({ id: record.id, name: record.name || "", type: blob?.type || "", origin: tabId });
  const result = await api(`/api/attachments?${params}`, { method: "POST", body: blob, headers: { "Content-Type": blob?.type || "application/octet-stream" } });
  if (result.record) acceptRecord(result.record);
  return result.attachment;
}

async function getImage(id) {
  if (CLOUD_MODE) {
    const queued = outboxFiles.get(id);
    if (queued) return { id, name: queued.name || "Attachment", blob: queued.blob };
    const attachment = attachmentIndex()[id];
    if (!attachment) return null;
    try {
      return { id, name: attachment.name || "Attachment", blob: await cloudFile(attachment.hash, attachment.type) };
    } catch (_) {
      return null;
    }
  }
  const response = await fetch(`/api/attachments/${encodeURIComponent(id)}`);
  if (!response.ok) return null;
  return { id, name: attachmentIndex()[id]?.name || "Attachment", blob: await response.blob() };
}

function getRecoverySnapshots() {
  if (CLOUD_MODE) return Promise.resolve(SelfChatCloud.recoveryPoints(cloudRecords));
  return api("/api/recovery-points").then(result => result.points);
}

function showStorageScreen({ title, message = "", path = "", retry = false }) {
  appBlocked = true;
  closeOpenUi();
  elements.app.inert = true;
  elements.app.hidden = true; // nothing from this device's copy stays on screen behind a blocking error
  elements.storageScreenTitle.textContent = title;
  elements.storageScreenMessage.textContent = message;
  elements.storageScreenMessage.hidden = !message;
  elements.storageScreenPath.textContent = path ? `Data folder: ${path}` : "";
  elements.storageRetryButton.hidden = !retry;
  elements.storageScreen.hidden = false;
}

function hideStorageScreen() {
  elements.storageScreen.hidden = true;
  elements.app.hidden = false;
  elements.app.inert = false;
  appBlocked = false;
}

function closeOpenUi() {
  document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
  elements.dropOverlay.hidden = true;
  closeStickerPanel();
  closeContextMenu();
}

// Loads everything from the server. Never substitutes an empty or default state:
// if the data cannot be read, a blocking screen explains why.
// Cloud mode: reads and verifies the whole log, then rebuilds the state on this device. Never
// shows an empty or shorter state: a log that does not continue what this device saw before is a
// blocking error (spec item 11).
async function loadFromCloud() {
  const seen = (() => { try { return JSON.parse(localStorage.getItem(CLOUD_HEAD_KEY) || "null"); } catch (_) { return null; } })();
  // SC-22d: open at once from this device's copy (offline reading, fast start), then read only the
  // newer records from the cloud. The copy is never a source of truth and is never uploaded.
  const cached = await SelfChatDevice.loadRecords().catch(() => []);
  if (cached.length) {
    showCloudRecords(cached);
    deviceCopy = true;
    cloudBehind = true;
    seenAtStart = seen;
    await restoreOutbox();
    connectEvents();
    hideStorageScreen();
    renderDataStatus();
    // The chats show at once from this device's copy; the cloud is read in the background. If it
    // does not continue what this device saw, the blocking screen replaces everything.
    void syncWithCloud().catch(error => {
      if (error.code === "INTEGRITY") showStorageScreen({ title: "The cloud log does not continue this one", message: `${error.message} Nothing has been changed. Reload to read it again; if this stays, your PC copy and second backup still hold everything up to now.`, retry: true });
      else if (error.code === "UNREACHABLE") showToast("Offline — showing the copy on this device. New messages wait here and send when the connection returns.", 8000);
    });
    void refreshServerStatus().then(() => {
      const warnings = backupAgeWarnings();
      if (warnings.length) showToast(warnings.join(" "), 10000);
    });
    return true;
  }
  let result;
  try {
    result = await SelfChatCloud.readLog();
  } catch (error) {
    if (error.code === "LOGIN_REQUIRED") { location.reload(); return false; }
    showStorageScreen(error.code === "UNREACHABLE"
      ? { title: "No connection to SelfChat", message: "The SelfChat cloud cannot be reached, so your chats cannot be shown. Check the connection, then try again.", retry: true }
      : { title: "Your SelfChat data could not be opened", message: `${error.message} Nothing has been changed. SelfChat will not show an empty chat list while the log has a problem.`, retry: true });
    return false;
  }
  if (seen && (result.seq < seen.seq || result.records[seen.seq - 1]?.hash !== seen.hash)) {
    showStorageScreen({ title: "The cloud returned less than this device saw", message: `This device last saw ${seen.seq} log records; the cloud now has ${result.seq}${result.seq >= seen.seq ? " and they differ" : ""}. Nothing has been changed and nothing will be shown until this is understood. The PC copy and the second backup keep everything they already have.`, retry: true });
    return false;
  }
  if (result.seq === 0) {
    // A new, empty cloud: same first run as the PC (store.js), only the permanent Unsorted chat.
    try {
      await SelfChatCloud.commit([{ op: "put", store: "chats", value: { ...SelfChatStorageCore.UNSORTED_CHAT } }], { label: "first-run defaults", clientId: "first-run-defaults" });
      return loadFromCloud();
    } catch (error) {
      showStorageScreen({ title: "SelfChat could not be set up", message: error.message, retry: true });
      return false;
    }
  }
  showCloudRecords(result.records);
  void SelfChatDevice.saveRecords(result.records).catch(() => {});
  await restoreOutbox();
  connectEvents();
  hideStorageScreen();
  renderDataStatus();
  void runOutbox();
  void refreshServerStatus().then(() => {
    const warnings = backupAgeWarnings();
    if (warnings.length) showToast(warnings.join(" "), 10000);
  });
  return true;
}

// Rebuilds the state from verified log records (from the cloud or this device's copy of them).
function showCloudRecords(records) {
  cloudRecords = records.slice();
  stagedParts.clear();
  const index = SelfChatStoreCore.createIndex();
  cloudRecords.forEach(record => {
    const ops = SelfChatStoreCore.recordEffect(record, stagedParts);
    ops.forEach(op => SelfChatStoreCore.applyOpToIndex(index, op));
  });
  const loaded = SelfChatStoreCore.indexToState(index);
  const last = cloudRecords.at(-1);
  localStorage.setItem(CLOUD_HEAD_KEY, JSON.stringify({ seq: last.seq, hash: last.hash }));
  persistedState = normalizeState(loaded);
  persistedState.meta = loaded.meta || {};
  persistedState.attachments = loaded.attachments || {};
  state = normalizeState(structuredClone(loaded));
  delete state.meta;
  delete state.attachments;
  const rememberedChatId = localStorage.getItem(ACTIVE_CHAT_KEY);
  if (state.chats.some(chat => chat.id === rememberedChatId)) state.activeChatId = rememberedChatId;
  // SC-28: a chat made just before closing may be newer than this device's copy; open it once
  // the cloud has it, unless another chat was opened meanwhile.
  else if (rememberedChatId) awaitedChat = { id: rememberedChatId, instead: state.activeChatId };
  persistedState.activeChatId = state.activeChatId;
  serverSeq = last.seq;
  serverHash = last.hash;
  serverStatus = { cloud: true, ok: true, integrity: { ok: true, records: last.seq }, dataDir: location.host };
  hiddenGlobalChatIds = normalizeGlobalHiddenChatIds(persistedState.meta.globalHiddenChatIds || []);
}

// This device's copy of the log grows with every record it reads (written in small batches).
let recordCacheBatch = [];
let recordCacheTimer = null;
function cacheRecords(records) {
  recordCacheBatch.push(...records);
  if (!recordCacheTimer) recordCacheTimer = setTimeout(flushRecordCache, 150);
}
function flushRecordCache() {
  clearTimeout(recordCacheTimer);
  recordCacheTimer = null;
  const batch = recordCacheBatch;
  recordCacheBatch = [];
  if (batch.length) void SelfChatDevice.saveRecords(batch).catch(() => {});
}

// Files: this device's checked copy first, then the cloud (checked against the SHA-256 there).
async function cloudFile(hash, type) {
  const local = await SelfChatDevice.getFile(hash).catch(() => null);
  if (local?.blob && await SelfChatCloud.sha256Hex(local.blob).catch(() => null) === hash) return local.blob.type ? local.blob : new Blob([local.blob], { type });
  const blob = await cloudCall(cloud => cloud.downloadFile(hash, type));
  void SelfChatDevice.putFile(hash, blob).catch(() => {});
  return blob;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_NAMES = { "pc-copy": "PC copy", "github-backup": "Second backup" };
const BACKUP_MAX_AGE = { "pc-copy": 7 * DAY_MS, "github-backup": DAY_MS };

// Spec item 8: when the copies outside the cloud last synced, and a warning when one is old.
function backupAgeWarnings() {
  if (!cloudBackups) return [];
  const readers = new Map((cloudBackups.readers || []).map(reader => [reader.name, reader]));
  return Object.keys(BACKUP_NAMES).flatMap(name => {
    const reader = readers.get(name);
    if (!reader) return [`${BACKUP_NAMES[name]} has never synced.`];
    const age = Date.now() - Date.parse(reader.at);
    return age > BACKUP_MAX_AGE[name] ? [`${BACKUP_NAMES[name]} last synced ${Math.floor(age / DAY_MS)} day${Math.floor(age / DAY_MS) === 1 ? "" : "s"} ago.`] : [];
  });
}

async function loadFromServer() {
  if (CLOUD_MODE) return loadFromCloud();
  let response;
  try {
    response = await fetch("/api/state", { cache: "no-store" });
  } catch (_) {
    showStorageScreen({ title: "SelfChat is not running", message: "The SelfChat server on this PC is not reachable, so your chats cannot be shown. Start it with “Start SelfChat.cmd”, then try again.", retry: true });
    return false;
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.state) {
    const error = body?.error || {};
    showStorageScreen({
      title: "Your SelfChat data could not be opened",
      message: `${error.message || `The server answered with an error (${response.status}).`} Nothing has been changed. SelfChat will not show an empty chat list while your data folder has a problem.`,
      path: error.dataDir || body?.status?.dataDir || "",
      retry: true
    });
    return false;
  }
  persistedState = normalizeState(body.state);
  persistedState.meta = body.state.meta || {};
  persistedState.attachments = body.state.attachments || {};
  state = normalizeState(structuredClone(body.state));
  delete state.meta;
  delete state.attachments;
  const rememberedChatId = localStorage.getItem(ACTIVE_CHAT_KEY);
  if (state.chats.some(chat => chat.id === rememberedChatId)) state.activeChatId = rememberedChatId;
  persistedState.activeChatId = state.activeChatId;
  serverSeq = body.seq;
  serverStatus = body.status;
  hiddenGlobalChatIds = normalizeGlobalHiddenChatIds(persistedState.meta.globalHiddenChatIds || []);
  connectEvents();
  hideStorageScreen();
  renderDataStatus();
  if (serverStatus.firstRun) showToast(`New data folder created: ${serverStatus.dataDir}`, 8000);
  // The PC copy syncs every minute; keep its "last synced" line and warnings current.
  if (serverStatus.readOnly && !copyStatusTimer) copyStatusTimer = setInterval(refreshServerStatus, 30000);
  return true;
}

async function refreshServerStatus() {
  if (CLOUD_MODE) {
    try { cloudBackups = await cloudCall(cloud => cloud.request("/api/backups")); } catch (_) {}
    renderDataStatus();
    return;
  }
  try {
    serverStatus = await api("/api/status");
  } catch (_) {}
  renderDataStatus();
}


async function clipboardImageBlob(blob) {
  if (!blob?.type?.startsWith("image/")) throw new Error("Image data is unavailable");
  const type = blob.type.toLowerCase();
  if (type === "image/png") return blob;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Image could not be decoded"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return await new Promise((resolve, reject) => canvas.toBlob(
      value => value ? resolve(value) : reject(new Error("Image could not be prepared")),
      "image/png"
    ));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// SC-59: every copy button answers its click: a green tick for a second, or one shake when the copy
// failed (the caller shows the error toast). Only classes change, so nothing in the layout moves.
const COPY_FEEDBACK_MS = 1000;
const copyFeedback = new WeakMap(); // button → { timer, label, title } while it shows a result
function showCopyResult(button, ok) {
  if (!button) return;
  const showing = copyFeedback.get(button);
  clearTimeout(showing?.timer);
  const label = showing ? showing.label : button.getAttribute("aria-label");
  const title = showing ? showing.title : button.getAttribute("title");
  const restore = () => {
    button.classList.remove("copied", "copy-failed");
    if (label !== null) button.setAttribute("aria-label", label);
    if (title !== null) button.title = title;
  };
  restore();
  void button.offsetWidth; // a second click starts the animation again
  button.classList.add(ok ? "copied" : "copy-failed");
  if (ok && label !== null) button.setAttribute("aria-label", `${label.replace(/^Copy /, "").replace(/^./, letter => letter.toUpperCase())} copied`);
  if (ok && title !== null) button.title = "Copied";
  copyFeedback.set(button, { label, title, timer: setTimeout(() => { copyFeedback.delete(button); restore(); }, COPY_FEEDBACK_MS) });
}

// Runs one copy for a button and shows on it how that went; true when it was copied.
async function copyFromButton(button, write) {
  let ok = true;
  try { await write(); } catch (_) { ok = false; }
  showCopyResult(button, ok);
  return ok;
}

async function copyImageToClipboard(imageId) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("Image clipboard is unavailable");
  const record = await getImage(imageId);
  const blob = await clipboardImageBlob(record?.blob);
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
}

function selectionCount() {
  return selectedMessageIds.size + selectedImageIds.size;
}

function hasSelection() {
  return selectionCount() > 0;
}

function selectionKeys() {
  return new Set([
    ...[...selectedMessageIds].map(id => `message:${id}`),
    ...[...selectedImageIds].map(id => `image:${id}`)
  ]);
}

function setSelectionKeys(keys) {
  selectedMessageIds = new Set();
  selectedImageIds = new Set();
  keys.forEach(key => {
    const separator = key.indexOf(":");
    const kind = key.slice(0, separator);
    const id = key.slice(separator + 1);
    if (kind === "message") selectedMessageIds.add(id);
    if (kind === "image") selectedImageIds.add(id);
  });
}

function selectedActionMessageIds() {
  const ids = new Set(selectedMessageIds);
  selectedImageIds.forEach(imageId => {
    const message = state.messages.find(item => item.imageId === imageId || item.images?.some(image => image.id === imageId || image.imageId === imageId));
    if (message) ids.add(message.id);
  });
  return [...ids];
}

function visibleMessageIds() {
  return [...elements.messageList.querySelectorAll("[data-message-id]")].map(article => article.dataset.messageId);
}

function selectMessageFromClick(messageId, event) {
  const ids = visibleMessageIds();
  if (!ids.includes(messageId)) return;
  if (event.shiftKey && selectionAnchorMessageId && ids.includes(selectionAnchorMessageId)) {
    const start = ids.indexOf(selectionAnchorMessageId);
    const end = ids.indexOf(messageId);
    if (!event.ctrlKey && !event.metaKey) {
      selectedMessageIds.clear();
      selectedImageIds.clear();
    }
    ids.slice(Math.min(start, end), Math.max(start, end) + 1).forEach(id => selectedMessageIds.add(id));
  } else if (event.ctrlKey || event.metaKey) {
    if (selectedMessageIds.has(messageId)) selectedMessageIds.delete(messageId); else selectedMessageIds.add(messageId);
    selectionAnchorMessageId = messageId;
  } else {
    selectedMessageIds = new Set([messageId]);
    selectedImageIds.clear();
    selectionAnchorMessageId = messageId;
  }
  updateSelectionUi();
}

async function createAvatarAttachment(file) {
  const supportedTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);
  if (!file || !supportedTypes.has(file.type)) throw new Error("Choose a PNG, JPEG, WebP, GIF, or AVIF image");
  const bitmap = await createImageBitmap(file);
  try {
    const size = Math.min(bitmap.width, bitmap.height);
    const sourceX = Math.max(0, (bitmap.width - size) / 2);
    const sourceY = Math.max(0, (bitmap.height - size) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    canvas.getContext("2d").drawImage(bitmap, sourceX, sourceY, size, size, 0, 0, 256, 256);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Image could not be prepared")), "image/webp", .86));
    return { id: uid(), name: `${(file.name || "chat-icon").replace(/\.[^.]+$/, "")}.webp`, blob };
  } finally {
    bitmap.close();
  }
}

function formatStatusTime(value) {
  if (!value) return "Never";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

function renderDataStatus() {
  const status = serverStatus;
  if (!status) return;
  const messageCount = (persistedState.messages || []).length;
  if (status.cloud) {
    const readers = new Map((cloudBackups?.readers || []).map(reader => [reader.name, reader]));
    const synced = name => readers.get(name) ? `${formatStatusTime(readers.get(name).at)} (${readers.get(name).seq}/${serverSeq})` : "never";
    elements.dataFolderStatus.textContent = `Stored in the SelfChat cloud`;
    elements.dataFolderStatus.title = status.dataDir;
    elements.integrityStatus.textContent = `Integrity check: passed · ${serverSeq} log record${serverSeq === 1 ? "" : "s"}`;
    elements.messageCountStatus.textContent = `Messages: ${messageCount.toLocaleString()}`;
    elements.backupStatus.textContent = `PC copy: ${synced("pc-copy")} · Second backup: ${synced("github-backup")}`;
    const offline = !serverReachable;
    const cloudWarnings = [
      ...(offline ? ["No connection to the SelfChat cloud: you are reading the copy on this device. New messages wait here (clock) and send by themselves when the connection returns; other changes need a connection."] : []),
      ...(pendingSends.size ? [`${pendingSends.size} message${pendingSends.size === 1 ? "" : "s"} waiting on this device to be stored.`] : []),
      ...(queuedEdits.size ? [`${queuedEdits.size} to-do change${queuedEdits.size === 1 ? "" : "s"} waiting on this device to be stored.`] : []),
      ...backupAgeWarnings()
    ];
    elements.dataStatusWarning.textContent = cloudWarnings.join(" ");
    elements.dataStatusWarning.hidden = !cloudWarnings.length;
    const localStatus = document.querySelector(".local-status");
    localStatus.classList.toggle("offline", offline);
    localStatus.lastChild.textContent = offline ? "Offline · messages wait on this device" : deviceCopy ? "Checking the cloud…" : "Saved in the cloud";
    return;
  }
  elements.dataFolderStatus.textContent = `Data folder: ${status.dataDir}`;
  elements.dataFolderStatus.title = status.dataDir;
  elements.integrityStatus.textContent = `Integrity check: ${status.integrity?.ok ? "passed" : "failed"} · ${serverSeq} log record${serverSeq === 1 ? "" : "s"}`;
  elements.messageCountStatus.textContent = `Messages: ${messageCount.toLocaleString()}`;
  const backup = status.lastBackup;
  elements.backupStatus.textContent = `Last backup: ${backup ? `${formatStatusTime(backup.at)}${backup.verified ? " · verified" : backup.fromDisk ? "" : " · NOT verified"}` : "Never"}`;
  elements.backupStatus.title = backup?.file || status.backupDir || "";
  const warnings = [];
  if (!serverReachable) warnings.push("SelfChat server is not reachable. New changes are not being saved.");
  if (status.firstRun) warnings.push(`A new empty data folder was created at ${status.dataDir}.`);
  if (status.integrity?.repair) warnings.push(`An interrupted write was set aside on startup (${status.integrity.repair.savedAs}). No acknowledged change was affected.`);
  if (backup?.error) warnings.push(backup.error);
  if (status.readOnly) {
    const copy = status.copy || {};
    warnings.push(`This is the read-only PC copy of your cloud SelfChat${copy.url ? ` (to make changes, open ${copy.url})` : ""}. Last synced: ${copy.lastSuccessAt ? formatStatusTime(copy.lastSuccessAt) : "never"}.`);
    if (copy.warning) warnings.push(copy.warning);
    if (copy.error) warnings.push(`Last sync failed: ${copy.error}`);
    if (copy.missingFiles) warnings.push(`${copy.missingFiles} attachment file(s) are not in the copy yet.`);
  }
  elements.dataStatusWarning.textContent = warnings.join(" ");
  elements.dataStatusWarning.hidden = !warnings.length;
}

function normalizeCustomStickers(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set();
  return value.flatMap(sticker => {
    if (!sticker || typeof sticker !== "object") return [];
    const id = typeof sticker.id === "string" && sticker.id.startsWith("custom-") ? sticker.id.slice(0, 80) : "";
    const imageId = typeof sticker.imageId === "string" ? sticker.imageId.slice(0, 80) : "";
    const label = typeof sticker.label === "string" ? sticker.label.trim().slice(0, 40) : "Sticker";
    const emoji = typeof sticker.emoji === "string" ? sticker.emoji.trim().slice(0, 16) : "";
    const caption = typeof sticker.caption === "string" ? sticker.caption.trim().slice(0, 18) : "";
    const tone = typeof sticker.tone === "string" ? sticker.tone.slice(0, 20) : "mint";
    if (!id || ids.has(id) || (!imageId && (!emoji || !caption))) return [];
    ids.add(id);
    return [imageId ? { id, imageId, label } : { id, emoji, caption, label: `${caption} ${emoji}`, tone }];
  });
}

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function activeChat() {
  return state.chats.find(chat => chat.id === state.activeChatId) || state.chats[0];
}

// SC-42: chat powers (SelfChatAppCore.CHAT_POWERS). The answer is kept until the current task ends,
// so drawing a whole chat asks the list once, and the next change is seen at once.
let powerChatMemo = null;
function powerChatId(key) {
  if (!powerChatMemo) {
    powerChatMemo = new Map();
    queueMicrotask(() => { powerChatMemo = null; });
  }
  if (!powerChatMemo.has(key)) powerChatMemo.set(key, SelfChatAppCore.powerChatId(key, state.chats, state.messages));
  return powerChatMemo.get(key);
}

// The batch tools (SC-30 to SC-34) belong to the Backlog chat only.
function isBacklogChat(chatId) {
  return Boolean(chatId) && powerChatId("backlog") === chatId;
}

function backlogChatOpen() {
  return !globalViewOpen && isBacklogChat(activeChat()?.id);
}

// Narrow windows show one pane at a time (styles.css, max-width: 699px). The conversation is the default pane;
// this class shows the chat list instead. In a wide window both panes are visible and the class has no effect.
function showConversationPane() {
  elements.app.classList.remove("chat-list-open");
}

function showChatListPane() {
  closeContextMenu();
  closeStickerPanel();
  elements.app.classList.add("chat-list-open");
}

function splitChat() {
  return state.chats.find(chat => chat.id === splitChatId) || null;
}

function persistSplitView() {
  if (splitChatId) localStorage.setItem(SPLIT_VIEW_KEY, splitChatId);
  else localStorage.removeItem(SPLIT_VIEW_KEY);
}

function restoreSplitView() {
  const requested = localStorage.getItem(SPLIT_VIEW_KEY);
  splitChatId = requested ? SelfChatAppCore.resolveSplitChatId(state.chats, state.activeChatId, requested) : null;
  persistSplitView();
}

function openSplitView(requestedChatId = null) {
  if (globalViewOpen) return;
  const nextId = SelfChatAppCore.resolveSplitChatId(state.chats, state.activeChatId, requestedChatId || splitChatId);
  if (!nextId) return showToast("Create another chat to use split view", 3500);
  splitChatId = nextId;
  persistSplitView();
  renderSplitConversation();
}

function closeSplitView() {
  splitChatId = null;
  persistSplitView();
  renderSplitConversation();
  elements.messageInput.focus();
}

async function openSplitAsPrimary(messageId = null) {
  const next = splitChat();
  if (!next) return;
  const previousActiveId = state.activeChatId;
  splitChatId = previousActiveId;
  persistSplitView();
  await selectChat(next.id, messageId);
}

function renderSplitConversation() {
  if (splitChatId) {
    splitChatId = SelfChatAppCore.resolveSplitChatId(state.chats, state.activeChatId, splitChatId);
    persistSplitView();
  }
  const chat = splitChat();
  const isOpen = Boolean(chat) && !globalViewOpen;
  elements.app.classList.toggle("split-active", isOpen);
  elements.splitConversation.hidden = !isOpen;
  elements.splitViewButton.setAttribute("aria-pressed", String(isOpen));
  elements.splitViewButton.title = isOpen ? "Close split chat view" : "Split chat view";
  if (!chat) return;

  const orderedChats = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages).filter(item => item.id !== state.activeChatId);
  elements.splitChatSelect.innerHTML = orderedChats.map(chatOptionHtml).join("");
  elements.splitChatSelect.value = chat.id;
  setChatAvatarElement(elements.splitChatAvatar, chat);
  setChatAvatarElement(elements.splitEmptyAvatar, chat);
  elements.splitEmptyTitle.textContent = chat.name;

  const messages = messagesFor(chat.id);
  elements.splitEmptyState.hidden = messages.length > 0;
  elements.splitMessageList.hidden = messages.length === 0;
  let previousDate = "";
  const sections = SelfChatAppCore.chatSections(chat);
  elements.splitEmptyState.hidden = messages.length > 0 || sections.length > 0;
  elements.splitMessageList.hidden = messages.length === 0 && sections.length === 0;
  elements.splitMessageList.innerHTML = isTodoChat(chat.id) ? todoListHtml(messages, sections, message => messageArticleHtml(message), true) : SelfChatAppCore.buildTimeline(messages, sections).map(item => {
    const date = formatDay(item.type === "section" ? item.section.at : item.message.createdAt);
    const divider = date !== previousDate ? `<div class="day-divider">${escapeHtml(date)}</div>` : "";
    previousDate = date;
    return `${divider}${item.type === "section" ? sectionDividerHtml(item.section, true) : item.message.type === "divider" ? batchDividerHtml(item.message, true) : messageArticleHtml(item.message)}`;
  }).join("");
  hydrateImages(imageRenderToken, null, elements.splitMessageList, false);
  hydrateFileAttachments(imageRenderToken, elements.splitMessageList);
  requestAnimationFrame(() => { elements.splitMessageStage.scrollTop = elements.splitMessageStage.scrollHeight; });
}

async function toggleChatPinned(chatId) {
  const chat = state.chats.find(item => item.id === chatId);
  if (!chat) return;
  const before = structuredClone(chat);
  const pinned = !chat.pinnedAt;
  SelfChatAppCore.setChatPinned(chat, pinned, new Date().toISOString());
  closeContextMenu();
  if (elements.optionsDialog.open) elements.optionsDialog.close();
  try {
    await saveState();
    renderChats();
    if (chat.id === state.activeChatId) updatePinChatButton(chat);
    showToast(pinned ? "Chat pinned" : "Chat unpinned");
  } catch (_) {
    Object.keys(chat).forEach(key => delete chat[key]);
    Object.assign(chat, before);
    renderChats();
    if (chat.id === state.activeChatId) updatePinChatButton(chat);
    showToast("Pin change could not be saved", 5000);
  }
}

function updatePinChatButton(chat = activeChat()) {
  const label = chat?.pinnedAt ? "Unpin chat" : "Pin chat";
  const button = $("#pinChatButton");
  button.querySelector("span").textContent = label;
  button.title = `${label} (Alt+P)`;
}

async function saveChatOrder(change, successMessage = "Chat order updated") {
  const before = structuredClone(state.chats);
  const changed = change(new Date().toISOString());
  if (!changed.length) return false;
  closeContextMenu();
  try {
    await saveState();
    renderChats();
    showToast(successMessage);
    return true;
  } catch (_) {
    state.chats = before;
    renderChats();
    showToast("Chat order could not be saved", 5000);
    return false;
  }
}

function reorderChatTo(chatId, targetId, placement) {
  return saveChatOrder(updatedAt => SelfChatAppCore.reorderChat(state.chats, state.messages, chatId, targetId, placement, updatedAt));
}

function moveChatByOffset(chatId, offset) {
  return saveChatOrder(updatedAt => SelfChatAppCore.moveChatByOffset(state.chats, state.messages, chatId, offset, updatedAt));
}

// SC-61: one chat in a list to pick from. An option holds only text, so the pin mark is a character.
function chatOptionHtml(chat) {
  return `<option value="${escapeHtml(chat.id)}">${chat.pinnedAt ? "📌 " : ""}${escapeHtml(chat.name)}</option>`;
}

function switchChatByOffset(offset) {
  const chats = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages);
  if (chats.length < 2) return;
  const current = chats.findIndex(chat => chat.id === state.activeChatId);
  const next = chats[(current + offset + chats.length) % chats.length];
  if (next) selectChat(next.id);
}

// Each message's time is read once per sort, not twice per comparison: comparing new Date objects
// made this ~20 ms for a 2,300-message chat, and it runs several times per send (SC-36).
function messagesFor(chatId = state.activeChatId) {
  let messages = state.messages.filter(message => message.chatId === chatId);
  // SC-39: while the Bets chat shows one game's or bet's messages, the chat is those messages.
  if (rambleView && chatId === rambleView.chatId && !globalViewOpen) messages = rambleViewMessages(messages);
  return messages
    .map(message => ({ message, time: Date.parse(message.createdAt) }))
    .sort((a, b) => a.time - b.time)
    .map(item => item.message);
}

function allStickers() {
  return [...STICKERS, ...state.customStickers];
}

function stickerFor(message) {
  return allStickers().find(sticker => sticker.id === message.stickerId);
}

function messageLabel(message) {
  const tags = (message.tags || []).join(" ");
  const prefix = `${message.title || ""} ${tags} `.trimStart();
  if (message.type === "divider") return "";
  if (message.type === "sticker") return `${prefix}${stickerFor(message)?.label || "Sticker"}`.trim();
  if (message.type === "image") return `${prefix}Image ${message.imageName || ""} ${message.caption || ""}`.trim();
  if (message.type === "file") return `${prefix}${message.fileName || "File"} ${message.caption || ""}`.trim();
  return `${prefix}${message.text || ""}`.trim();
}

function messagePlainText(message) {
  return SelfChatAppCore.messagePlainText(message, stickerFor(message)?.label || "Sticker");
}

function replyFields() {
  const original = state.messages.find(message => message.id === pendingReplyId);
  return original ? { replyToId: original.id, replyPreview: messagePlainText(original).slice(0, REPLY_PREVIEW_CHARS) } : {};
}

// SC-50: a reply's quote (and the "Replying to" box) shows up to 3 lines and only then ends with
// "…", after a whole word. The full text is kept on the element (data-full-text) so a wider or
// narrower window fits it again. The saved preview (shown once the original is gone) keeps 400
// characters, about what 3 lines hold at the quote's widest (was 240, older replies keep theirs).
const REPLY_PREVIEW_CHARS = 400;
const REPLY_QUOTE_LINES = 3;
function fitQuoteText(element) {
  if (!element?.isConnected) return;
  if (element.dataset.fullText === undefined) element.dataset.fullText = element.textContent;
  const full = element.dataset.fullText;
  const lineHeight = parseFloat(getComputedStyle(element).lineHeight) || 15;
  const most = lineHeight * REPLY_QUOTE_LINES + 1;
  const fits = candidate => {
    element.textContent = candidate;
    return element.scrollHeight <= most;
  };
  const fitted = SelfChatAppCore.fitTextAtWord(full, fits);
  if (element.textContent !== fitted) element.textContent = fitted;
  element.title = fitted === full.replace(/\s+/g, " ").trim() ? "" : full;
}
let quoteFitFrame = 0;
let quoteFitAll = false;
// Fits the quotes not fitted yet (all of them after a resize), once per frame.
function scheduleQuoteFit(all = false) {
  quoteFitAll ||= all;
  if (quoteFitFrame) return;
  quoteFitFrame = requestAnimationFrame(() => {
    quoteFitFrame = 0;
    const every = quoteFitAll;
    quoteFitAll = false;
    const spans = [...document.querySelectorAll(every ? ".reply-quote > span" : ".reply-quote > span:not([data-full-text])")];
    // Read first: a quote that fits whole needs no work.
    const lineHeights = spans.map(span => parseFloat(getComputedStyle(span).lineHeight) || 15);
    spans.forEach((span, index) => {
      if (span.dataset.fullText === undefined && span.scrollHeight <= lineHeights[index] * REPLY_QUOTE_LINES + 1) { span.dataset.fullText = span.textContent; return; }
      fitQuoteText(span);
    });
    if (!elements.replyComposerPreview.hidden) fitQuoteText(elements.replyComposerText);
  });
}

function formatFileSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10240 ? 1 : 0)} KB`;
  return `${(value / 1024 / 1024).toFixed(value < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

function replyQuoteHtml(message) {
  const reply = SelfChatAppCore.resolveReply(state, message, messagePlainText);
  if (!reply) return "";
  const status = reply.status === "moved" ? "Moved to another chat" : reply.status === "trashed" ? "Original is in Trash" : reply.status === "deleted" ? "Original message deleted" : "";
  return `<button class="reply-quote" type="button" data-reply-original-id="${escapeHtml(reply.id)}" data-reply-chat-id="${escapeHtml(reply.chatId || "")}" data-reply-status="${reply.status}"><strong>Reply</strong><span>${escapeHtml(reply.text || "Original message")}</span>${status ? `<small>${escapeHtml(status)}</small>` : ""}</button>`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function chatAvatarHtml(chat, className) {
  const image = chat?.avatarImageId
    ? `<img data-chat-avatar-image-id="${escapeHtml(chat.avatarImageId)}" alt="" hidden>`
    : "";
  return `<span class="${className}">${image}<span>${escapeHtml(chat?.emoji || "💬")}</span></span>`;
}

async function hydrateChatAvatars(root = document) {
  await Promise.all([...root.querySelectorAll("[data-chat-avatar-image-id]:not([src])")].map(async image => {
    try {
      let url = imageUrlCache.get(image.dataset.chatAvatarImageId);
      const record = url ? null : await getImage(image.dataset.chatAvatarImageId);
      if (!image.isConnected) return;
      if (!url) {
        if (!record?.blob) return;
        url = URL.createObjectURL(record.blob);
        imageUrlCache.set(image.dataset.chatAvatarImageId, url);
      }
      image.addEventListener("load", () => {
        image.hidden = false;
        if (image.nextElementSibling) image.nextElementSibling.hidden = true;
      }, { once: true });
      image.src = url;
    } catch (_) {}
  }));
}

function setChatAvatarElement(element, chat) {
  element.innerHTML = chat?.avatarImageId
    ? `<img data-chat-avatar-image-id="${escapeHtml(chat.avatarImageId)}" alt="" hidden><span>${escapeHtml(chat.emoji || "💬")}</span>`
    : `<span>${escapeHtml(chat?.emoji || "💬")}</span>`;
  hydrateChatAvatars(element);
}

function render() {
  renderChats();
  renderConversation();
}

function renderChats() {
  const query = elements.chatFilterInput.value.trim().toLocaleLowerCase();
  updateMediaGalleryCount();
  const chats = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages);
  const globalMessageCount = SelfChatAppCore.groupGlobalMessages(state.chats, state.messages, hiddenGlobalChatIds)
    .reduce((total, group) => total + group.messages.length, 0);
  const hiddenChatCount = hiddenGlobalChatIds.size;
  const globalRow = `<div class="chat-row global-view-row ${globalViewOpen ? "active" : ""}">
    <button class="chat-row-main" data-global-view-open type="button" aria-current="${globalViewOpen ? "page" : "false"}">
      <span class="chat-row-avatar global-view-avatar" aria-hidden="true">⌁</span>
      <span class="chat-row-body">
        <span class="chat-row-line"><span class="chat-row-name">All Messages</span></span>
        <span class="chat-row-preview">${globalMessageCount ? `${globalMessageCount} visible message${globalMessageCount === 1 ? "" : "s"}${hiddenChatCount ? ` · ${hiddenChatCount} hidden` : ""}` : hiddenChatCount ? `${hiddenChatCount} chat${hiddenChatCount === 1 ? "" : "s"} hidden` : "Messages from every chat"}</span>
      </span>
    </button>
  </div>`;
  const renderChat = chat => {
    const lastMessage = messagesFor(chat.id).at(-1);
    const time = lastMessage ? formatSidebarTime(lastMessage.createdAt) : "";
    const preview = lastMessage ? (lastMessage.type === "divider" ? "Batch divider" : lastMessage.type === "sticker" ? "Sticker" : lastMessage.type === "image" ? `${SelfChatAppCore.messageImages(lastMessage).length > 1 ? `${SelfChatAppCore.messageImages(lastMessage).length} photos` : "Photo"}${lastMessage.caption ? ` · ${lastMessage.caption}` : ""}` : lastMessage.text) : "No messages yet";
    const openTodos = lastMessage && isTodoChat(chat.id) ? state.messages.filter(message => message.chatId === chat.id && SelfChatAppCore.isTodoOpen(message)).length : null;
    const pin = chat.pinnedAt ? '<svg class="chat-row-pin" viewBox="0 0 24 24" aria-label="Pinned chat"><path d="M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6ZM12 14v7"/></svg>' : "";
    return `<div class="chat-row ${!globalViewOpen && chat.id === state.activeChatId ? "active" : ""}" data-chat-id="${escapeHtml(chat.id)}" draggable="true">
      <button class="chat-row-main" data-chat-open-id="${escapeHtml(chat.id)}" type="button">
        ${chatAvatarHtml(chat, "chat-row-avatar")}
        <span class="chat-row-body">
          <span class="chat-row-line"><span class="chat-row-name">${escapeHtml(chat.name)}</span><span class="chat-row-time">${time}</span></span>
          <span class="chat-row-preview-line"><span class="chat-row-preview${openTodos ? " todo-count" : ""}">${escapeHtml(openTodos === null ? preview : openTodos ? `${openTodos} open` : "Nothing open")}</span>${pin}</span>
        </span>
      </button>
      <button class="chat-row-menu-button" data-chat-menu-id="${escapeHtml(chat.id)}" type="button" aria-label="Options for ${escapeHtml(chat.name)}" title="Chat options">⌄</button>
    </div>`;
  };
  if (!query) {
    elements.chatList.innerHTML = globalRow + chats.map(renderChat).join("");
    hydrateChatAvatars(elements.chatList);
    return;
  }
  const chatMatches = chats.filter(chat => chat.name.toLocaleLowerCase().includes(query));
  const messageMatches = state.messages
    .filter(message => messageLabel(message).toLocaleLowerCase().includes(query))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const chatSection = chatMatches.length ? `<span class="search-section-label">Chats</span>${chatMatches.map(renderChat).join("")}` : "";
  const messageSection = messageMatches.length ? `<span class="search-section-label">Messages</span>${messageMatches.map(message => {
    const chat = state.chats.find(item => item.id === message.chatId);
    return `<button class="global-message-result" type="button" data-search-message-id="${escapeHtml(message.id)}" data-search-chat-id="${escapeHtml(message.chatId)}">
      ${chatAvatarHtml(chat, "result-icon")}
      <span class="result-copy"><strong>${escapeHtml(chat?.name || "Unsorted")} · ${escapeHtml(formatSidebarTime(message.createdAt))}</strong><span>${escapeHtml(messageLabel(message))}</span></span>
    </button>`;
  }).join("")}` : "";
  const searchResults = chatSection || messageSection ? chatSection + messageSection : '<p class="search-empty">No chats or messages found.</p>';
  elements.chatList.innerHTML = globalRow + searchResults;
  hydrateChatAvatars(elements.chatList);
}

function renderConversation() {
  if (globalViewOpen) {
    renderGlobalConversation();
    return;
  }
  const chat = activeChat();
  if (!chat) return;
  elements.app.classList.remove("global-view-active");
  elements.activeChatName.hidden = false;
  elements.activeChatNameInput.hidden = true;
  elements.conversationSubtitle.textContent = "you";
  $("#deleteSelectedButton").hidden = false;
  elements.chatNotesButton.hidden = false;
  elements.splitViewButton.hidden = false;
  elements.messageSearchButton.hidden = false;
  elements.globalVisibilityButton.hidden = true;
  elements.chatMenuButton.hidden = false;
  elements.composer.hidden = false;
  elements.keyboardHint.hidden = false;
  elements.messageStage.setAttribute("aria-label", "Messages");
  elements.messageList.classList.remove("global-message-list");
  elements.emptyDescription.textContent = "This group has one member. Unfortunately, he has takes.";
  elements.emptyHint.textContent = "Send the first message";
  setChatAvatarElement(elements.activeChatAvatar, chat);
  elements.activeChatName.textContent = chat.name;
  setChatAvatarElement(elements.emptyAvatar, chat);
  elements.emptyTitle.textContent = chat.name;
  elements.optionsChatName.textContent = chat.name;
  $("#chatNotesStatus").textContent = chat.note?.trim() ? "Saved" : "Empty";
  updatePinChatButton(chat);
  updateSavedMessageCount();
  updateMediaGalleryCount();
  renderMessageTagFilter();
  renderPinnedMessageBanner();
  if (rambleView && rambleView.chatId !== chat.id) closeRambleView({ render: false });
  elements.dividerButton.hidden = !backlogChatOpen();
  renderMessages();
  renderRambleBar(chat);
  renderSplitConversation();
}

function renderGlobalConversation({ scroll = true } = {}) {
  elements.dividerButton.hidden = true;
  renderRambleBar(null);
  const groups = SelfChatAppCore.groupGlobalMessages(state.chats, state.messages, hiddenGlobalChatIds);
  const messageCount = groups.reduce((total, group) => total + group.messages.length, 0);
  const hiddenChatCount = hiddenGlobalChatIds.size;
  const renderToken = ++imageRenderToken;
  elements.app.classList.add("global-view-active");
  elements.activeChatAvatar.innerHTML = '<span aria-hidden="true">⌁</span>';
  elements.activeChatName.hidden = false;
  elements.activeChatNameInput.hidden = true;
  elements.activeChatName.textContent = "All Messages";
  elements.conversationSubtitle.textContent = messageCount
    ? `${messageCount} visible message${messageCount === 1 ? "" : "s"}${hiddenChatCount ? ` · ${hiddenChatCount} hidden` : ""} · derived view`
    : hiddenChatCount ? `${hiddenChatCount} chat${hiddenChatCount === 1 ? "" : "s"} hidden · derived view` : "derived view · all chats";
  $("#deleteSelectedButton").hidden = true;
  elements.chatNotesButton.hidden = true;
  elements.splitViewButton.hidden = true;
  elements.messageSearchButton.hidden = true;
  elements.globalVisibilityButton.hidden = false;
  elements.chatMenuButton.hidden = true;
  elements.messageSearchPanel.hidden = true;
  elements.pinnedMessageBanner.hidden = true;
  elements.selectionBar.hidden = !hasSelection();
  updateRetagSelectedButton();
  elements.stickerPanel.hidden = true;
  elements.composer.hidden = true;
  elements.keyboardHint.hidden = true;
  elements.messageStage.setAttribute("aria-label", "All messages from active chats");
  elements.messageList.classList.add("global-message-list");
  elements.emptyState.hidden = messageCount > 0;
  elements.messageList.hidden = messageCount === 0;
  elements.emptyAvatar.innerHTML = '<span aria-hidden="true">⌁</span>';
  elements.emptyTitle.textContent = "All Messages";
  elements.emptyDescription.textContent = hiddenChatCount
    ? "No messages from visible chats. Hidden chats remain unchanged."
    : "Messages from every active chat will appear here in chronological order.";
  elements.emptyHint.textContent = hiddenChatCount ? "Use the visibility control above to restore chats" : "Open a chat to send the first message";

  let previousDate = "";
  elements.messageList.innerHTML = groups.map(group => {
    const chat = state.chats.find(item => item.id === group.chatId);
    const messages = group.messages.map(message => {
      const date = formatDay(message.createdAt);
      const divider = date !== previousDate ? `<div class="day-divider">${escapeHtml(date)}</div>` : "";
      previousDate = date;
      return `${divider}${messageArticleHtml(message, "", null, true)}`;
    }).join("");
    return `<section class="global-message-group" data-global-chat-id="${escapeHtml(group.chatId)}" aria-label="Messages from ${escapeHtml(chat?.name || "Unknown chat")}">
      <div class="global-group-header">${chatAvatarHtml(chat, "global-group-avatar")}<strong>${escapeHtml(chat?.name || "Unknown chat")}</strong><button class="global-group-hide" type="button" data-hide-global-chat-id="${escapeHtml(group.chatId)}" aria-label="Hide ${escapeHtml(chat?.name || "this chat")} from All Messages" title="Hide from All Messages"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18"/><path d="M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 4.2A10.5 10.5 0 0 1 12 4c5.5 0 9 6 9 6a16.8 16.8 0 0 1-2.2 2.9M6.6 6.6C4.3 8.1 3 10 3 10s3.5 6 9 6c1 0 2-.2 2.9-.6"/></svg></button></div>
      <div class="global-group-messages">${messages}</div>
    </section>`;
  }).join("");
  hydrateChatAvatars(elements.messageList);
  hydrateImages(renderToken, null, elements.messageList, true);
  hydrateFileAttachments(renderToken, elements.messageList);
  renderSplitConversation();
  if (scroll) requestAnimationFrame(scrollToBottom);
}

function renderGlobalVisibilityManager() {
  const chats = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages);
  elements.globalVisibilityList.innerHTML = chats.map(chat => `<label class="global-visibility-row">
    ${chatAvatarHtml(chat, "global-visibility-avatar")}
    <span>${escapeHtml(chat.name)}</span>
    <input type="checkbox" data-global-chat-visibility="${escapeHtml(chat.id)}" aria-label="Show ${escapeHtml(chat.name)} in All Messages" ${hiddenGlobalChatIds.has(chat.id) ? "" : "checked"}>
  </label>`).join("");
  hydrateChatAvatars(elements.globalVisibilityList);
}

async function setGlobalChatHidden(chatId, hidden) {
  if (!state.chats.some(chat => chat.id === chatId) || hiddenGlobalChatIds.has(chatId) === hidden) return;
  if (hidden) hiddenGlobalChatIds.add(chatId); else hiddenGlobalChatIds.delete(chatId);
  renderChats();
  renderGlobalConversation({ scroll: false });
  renderGlobalVisibilityManager();
  try {
    await persistGlobalVisibility();
  } catch (_) {
    if (hidden) hiddenGlobalChatIds.delete(chatId); else hiddenGlobalChatIds.add(chatId);
    renderChats();
    renderGlobalConversation({ scroll: false });
    renderGlobalVisibilityManager();
    showToast("Visibility could not be saved", 5000);
  }
}

function openGlobalView() {
  globalViewOpen = true;
  localStorage.setItem(GLOBAL_VIEW_KEY, "true");
  selectedMessageIds.clear();
  selectedImageIds.clear();
  selectionAnchorMessageId = null;
  focusedMessageId = null;
  closeContextMenu();
  closeStickerPanel();
  showConversationPane();
  render();
  elements.messageStage.focus({ preventScroll: true });
}

function messageFlagIconsHtml(message) {
  return `${message.starredAt ? '<svg class="message-flag star" viewBox="0 0 24 24" aria-label="Starred message"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>' : ""}${message.pinnedAt ? '<svg class="message-flag pin" viewBox="0 0 24 24" aria-label="Pinned message"><path d="M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6ZM12 14v7"/></svg>' : ""}`;
}

function messageMetaHtml(message) {
  // SC-29: two states only, both yellow: a clock until the cloud confirms it stored the message,
  // then the double "seen" tick (the owner is the only reader, so delivered and seen are the same).
  const status = pendingSends.has(message.id) || queuedEdits.has(message.id)
    ? `<svg class="delivery-status pending" viewBox="0 0 24 24" role="img" aria-label="Waiting to be stored"><title>Waiting to be stored in the cloud</title><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>`
    : `<svg class="delivery-status seen" viewBox="0 0 24 24" role="img" aria-label="Seen"><title>${CLOUD_MODE ? "Stored in the cloud" : "In this copy"}</title><path d="m2 13 4 4L16 7"/><path d="m9 16 2 2L22 7"/></svg>`;
  return `${messageFlagIconsHtml(message)}${message.editedAt ? "edited · " : ""}${formatTime(message.createdAt)}${status}`;
}

function pinnedMessagesForActiveChat() {
  return messagesFor().filter(message => message.pinnedAt)
    .sort((a, b) => String(b.pinnedAt).localeCompare(String(a.pinnedAt)) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function renderPinnedMessageBanner() {
  const pinned = pinnedMessagesForActiveChat();
  if (!pinned.length) {
    pinnedMessageIndex = 0;
    elements.pinnedMessageBanner.hidden = true;
    return;
  }
  pinnedMessageIndex = (pinnedMessageIndex + pinned.length) % pinned.length;
  const message = pinned[pinnedMessageIndex];
  elements.pinnedMessageBanner.hidden = false;
  elements.pinnedMessageLabel.textContent = pinned.length === 1 ? "Pinned message" : `Pinned message ${pinnedMessageIndex + 1}`;
  elements.pinnedMessageText.textContent = message.title || messagePlainText(message);
  elements.pinnedMessageCount.textContent = pinned.length > 1 ? `${pinnedMessageIndex + 1}/${pinned.length}` : "";
  $("#openPinnedMessage").dataset.pinnedMessageId = message.id;
  $("#previousPinnedMessage").hidden = pinned.length < 2;
  $("#nextPinnedMessage").hidden = pinned.length < 2;
}

function navigatePinnedMessage(direction) {
  const pinned = pinnedMessagesForActiveChat();
  if (!pinned.length) return;
  pinnedMessageIndex = (pinnedMessageIndex + direction + pinned.length) % pinned.length;
  renderPinnedMessageBanner();
}

function updateSavedMessageCount() {
  $("#starredMessageCount").textContent = String(messagesFor().filter(message => message.starredAt).length);
}

function renderStarredMessages() {
  const chat = activeChat();
  const starred = messagesFor(chat.id).filter(message => message.starredAt)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  $("#starredMessagesTitle").textContent = `${chat.name} · Starred messages`;
  elements.starredMessagesList.innerHTML = starred.length ? starred.map(message => `<button class="saved-message-row" type="button" data-starred-message-id="${escapeHtml(message.id)}"><strong>${escapeHtml(message.title || messagePlainText(message))}</strong><span>${escapeHtml(formatDay(message.createdAt))} at ${escapeHtml(formatTime(message.createdAt))}</span></button>`).join("") : '<p class="saved-message-empty">No starred messages in this chat.</p>';
}

function extractHttpLinks(value) {
  return [...String(value || "").matchAll(/https?:\/\/[^\s<>]+/gi)].map(match => match[0].replace(/[),.!?;:]+$/, ""));
}

function messageLinks(message) {
  const value = message.type === "image" || message.type === "file" ? message.caption || "" : message.text || "";
  return [...new Set(extractHttpLinks(value))];
}

function galleryItems() {
  const messages = messagesFor();
  if (galleryTab === "image") return messages.filter(message => message.type === "image");
  if (galleryTab === "file") return messages.filter(message => message.type === "file");
  return messages.flatMap(message => messageLinks(message).map(url => ({ message, url })));
}

function updateMediaGalleryCount() {
  const count = messagesFor().reduce((total, message) => total + (["image", "file"].includes(message.type) ? 1 : 0) + messageLinks(message).length, 0);
  $("#mediaGalleryCount").textContent = String(count);
}

function renderMediaGallery() {
  const chat = activeChat();
  const items = galleryItems();
  $("#mediaGalleryTitle").textContent = `${chat.name} · Media, links and files`;
  elements.mediaGalleryTabs.querySelectorAll("[data-gallery-tab]").forEach(button => {
    const selected = button.dataset.galleryTab === galleryTab;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-selected", String(selected));
  });
  if (!items.length) {
    elements.mediaGalleryContent.innerHTML = `<p class="saved-message-empty">No ${galleryTab === "image" ? "media" : galleryTab === "file" ? "files" : "links"} in this chat.</p>`;
    return;
  }
  if (galleryTab === "image") {
    elements.mediaGalleryContent.innerHTML = `<div class="gallery-media-grid">${items.flatMap(message => SelfChatAppCore.messageImages(message).map(picture => ({ message, picture }))).map(({ message, picture }) => `<button class="gallery-image" type="button" data-gallery-message-id="${escapeHtml(message.id)}" data-gallery-image-id="${escapeHtml(picture.imageId)}"><img data-image-id="${escapeHtml(picture.imageId)}" alt="${escapeHtml(picture.imageName || "Image")}" hidden><span class="gallery-image-fallback">Loading image…</span><span class="gallery-image-caption">${escapeHtml(message.caption || picture.imageName || formatDay(message.createdAt))}</span></button>`).join("")}</div>`;
    hydrateImages(++imageRenderToken, null, elements.mediaGalleryContent);
    return;
  }
  if (galleryTab === "file") {
    elements.mediaGalleryContent.innerHTML = `<div class="gallery-list">${items.map(message => `<div class="gallery-file"><span><strong>${escapeHtml(message.fileName || "File")}</strong><br>${escapeHtml(formatFileSize(message.fileSize))} · ${escapeHtml(formatDay(message.createdAt))}</span><a data-file-open data-attachment-id="${escapeHtml(message.attachmentId)}" target="_blank" rel="noopener">Open</a><a data-file-download data-attachment-id="${escapeHtml(message.attachmentId)}" download="${escapeHtml(message.fileName || "download")}">Download</a></div>`).join("")}</div>`;
    hydrateFileAttachments(imageRenderToken, elements.mediaGalleryContent);
    return;
  }
  elements.mediaGalleryContent.innerHTML = `<div class="gallery-list">${items.map(item => `<a class="gallery-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(item.url)}</strong><span>${escapeHtml(formatDay(item.message.createdAt))} · ${escapeHtml(messagePlainText(item.message))}</span></a>`).join("")}</div>`;
}

function currentMessageSearchFilters() {
  return {
    query: elements.messageSearchInput.value,
    type: elements.messageTypeFilter.value,
    tag: elements.messageTagFilter.value,
    dateFrom: elements.messageDateFrom.value,
    dateTo: elements.messageDateTo.value
  };
}

function renderMessageTagFilter() {
  const selected = elements.messageTagFilter.value;
  const tags = [...new Set(messagesFor().flatMap(message => message.tags || []).map(tag => String(tag).trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  elements.messageTagFilter.innerHTML = '<option value="">All tags</option>' + tags.map(tag => `<option value="${escapeHtml(tag)}">#${escapeHtml(tag)}</option>`).join("");
  if (tags.some(tag => tag === selected)) elements.messageTagFilter.value = selected;
}

function messageMatchesCurrentSearch(message) {
  return SelfChatAppCore.messageMatchesFilters(message, currentMessageSearchFilters(), messageLabel);
}

async function toggleMessageFlag(messageId, field) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return;
  const before = structuredClone(message);
  const enabled = !message[field];
  SelfChatAppCore.setMessageFlag(message, field, enabled, new Date().toISOString());
  closeContextMenu();
  try {
    await saveState();
    renderMessages({ scroll: "preserve" });
    renderPinnedMessageBanner();
    updateSavedMessageCount();
    if (elements.starredMessagesDialog.open) renderStarredMessages();
    const label = field === "starredAt" ? (enabled ? "Message starred" : "Star removed") : (enabled ? "Message pinned" : "Message unpinned");
    showToast(label);
  } catch (_) {
    Object.keys(message).forEach(key => delete message[key]);
    Object.assign(message, before);
    renderMessages({ scroll: "preserve" });
    renderPinnedMessageBanner();
    updateSavedMessageCount();
    showToast("Message marker could not be saved", 5000);
  }
}

async function updateMessageMetadata(messageId, updates, successMessage) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return false;
  const before = structuredClone(message);
  Object.entries(updates).forEach(([key, value]) => {
    if (value == null || value === "" || (Array.isArray(value) && !value.length)) delete message[key];
    else message[key] = value;
  });
  message.updatedAt = new Date().toISOString();
  try {
    await saveState();
    renderMessages({ scroll: "preserve" });
    renderMessageTagFilter();
    renderStarredMessages();
    renderPinnedMessageBanner();
    showToast(successMessage);
    return true;
  } catch (_) {
    Object.keys(message).forEach(key => delete message[key]);
    Object.assign(message, before);
    renderMessages({ scroll: "preserve" });
    showToast("Message details could not be saved", 5000);
    return false;
  }
}

async function duplicateMessage(messageId) {
  const original = state.messages.find(message => message.id === messageId);
  const copy = SelfChatAppCore.duplicateMessage(original, uid(), new Date().toISOString());
  if (!copy) return;
  state.messages.push(copy);
  closeContextMenu();
  try {
    await saveState();
    insertMessageElement(copy, { scroll: true });
    renderChats();
    renderMessageTagFilter();
    showToast("Message duplicated");
  } catch (_) { showToast("Message could not be duplicated", 5000); }
}

async function copyDirectMessageLink(messageId) {
  const url = new URL(location.href);
  url.hash = new URLSearchParams({ message: messageId }).toString();
  await navigator.clipboard.writeText(url.href);
  closeContextMenu();
  showToast("Message link copied");
}

async function openLinkedMessageFromLocation() {
  const messageId = new URLSearchParams(location.hash.slice(1)).get("message");
  if (!messageId) return false;
  const message = state.messages.find(item => item.id === messageId);
  if (!message) { showToast("Linked message is unavailable", 4000); return false; }
  await selectChat(message.chatId, message.id);
  return true;
}

// SC-30: a batch divider is a message drawn as a line across the chat.
function batchDividerHtml(message, readOnly) {
  const id = escapeHtml(message.id);
  const selected = selectedMessageIds.has(message.id);
  // SC-42: outside the Backlog chat a divider is a plain line (its menu still deletes or moves it).
  if (!isBacklogChat(message.chatId)) return `<article class="message batch-divider plain-divider${hasSelection() ? " selection-mode" : ""}${selected ? " selected" : ""}${readOnly ? " global-message" : ""}" data-message-id="${id}" aria-selected="${selected}">
    <span class="batch-divider-line" aria-hidden="true"></span>
    ${readOnly ? "" : `<button class="message-menu-trigger" type="button" aria-label="Divider options"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>`}
    <span class="batch-divider-line" aria-hidden="true"></span>
    <span class="message-meta">${messageMetaHtml(message)}</span>
  </article>`;
  return `<article class="message batch-divider${hasSelection() ? " selection-mode" : ""}${selected ? " selected" : ""}${readOnly ? " global-message" : ""}" data-message-id="${id}" aria-selected="${selected}">
    <span class="batch-divider-line" aria-hidden="true"></span>
    <span class="batch-summary">Batch</span><span class="batch-status" hidden>${readOnly ? `<span class="batch-state" hidden></span>` : `<button class="batch-state" type="button" data-batch-state hidden></button>`}<span class="batch-new" hidden></span><span class="batch-receipt" hidden></span></span>
    ${readOnly ? "" : `<button class="batch-action" type="button" data-batch-copy title="Copy every item of this batch as a numbered list and save its pictures">Copy batch</button><button class="batch-action" type="button" data-batch-receipt title="Paste the receipt Claude chat sent back for this batch">Paste receipt</button><button class="batch-action" type="button" data-batch-pictures title="Save this batch's pictures as img 1, img 2, …" hidden>Save pictures</button><button class="message-menu-trigger" type="button" aria-label="Divider options"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>`}
    <span class="batch-divider-line" aria-hidden="true"></span>
    <span class="message-meta">${messageMetaHtml(message)}</span>
    <span class="batch-break" aria-hidden="true"></span>
  </article>`;
}

// SC-38: a picture with text under it gets its own copy-text button beside the text, so the text
// can be copied without reaching for the top of a tall picture (where the hover buttons hide).
function captionCopyButtonHtml() {
  return `<button class="caption-copy-trigger" type="button" aria-label="Copy text" title="Copy text"><svg class="message-copy-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg><svg class="message-copy-feedback" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg></button>`;
}

// One picture of an image message (SC-40: a message can hold several, each in its own frame).
function mediaFrameHtml(picture) {
  const id = escapeHtml(picture.imageId);
  const name = escapeHtml(picture.imageName || "Image");
  const selected = selectedImageIds.has(picture.imageId);
  return `<span class="message-media-frame${selected ? " selected" : ""}" data-selectable-image-id="${id}" role="option" aria-selected="${selected}"><span class="batch-img" hidden></span><img class="message-media" data-image-id="${id}" alt="${name}" draggable="false" hidden><span class="image-fallback">Loading image…<small>${name}</small></span><button class="image-copy-trigger" type="button" data-copy-image-id="${id}" aria-label="Copy image" title="Copy image" hidden><svg class="message-copy-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg><svg class="message-copy-feedback" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg></button></span>`;
}

function stickerArtHtml(sticker) {
  return sticker.imageId
    ? `<img class="sticker-art sticker-image" data-image-id="${escapeHtml(sticker.imageId)}" alt="${escapeHtml(sticker.label)}" hidden><span class="sticker-image-fallback">Loading sticker…</span>`
    : `<span class="sticker-art sticker-${sticker.tone}" role="img" aria-label="${escapeHtml(sticker.label)}"><span class="sticker-emoji">${escapeHtml(sticker.emoji)}</span>${sticker.caption ? `<span class="sticker-caption">${escapeHtml(sticker.caption)}</span>` : ""}</span>`;
}

// SC-41: the sticker on a picture message sits on the corner of its pictures.
function pictureStickerHtml(message) {
  const sticker = message.stickerId ? allStickers().find(item => item.id === message.stickerId) : null;
  return sticker ? `<span class="picture-sticker" data-picture-sticker="${escapeHtml(sticker.id)}" title="${escapeHtml(sticker.label)}">${stickerArtHtml(sticker)}</span>` : "";
}

function messageArticleHtml(message, query = "", activeMatchId = null, readOnly = false) {
  if (message.type === "divider") return batchDividerHtml(message, readOnly);
  const sticker = message.type === "sticker" ? stickerFor(message) : null;
  const image = message.type === "image";
  const file = message.type === "file";
  const pictures = image ? SelfChatAppCore.messageImages(message) : [];
  const content = file
    ? `<div class="file-card"><span class="file-icon">FILE</span><span class="file-copy"><strong>${escapeHtml(message.fileName || "File")}</strong><small>${escapeHtml(formatFileSize(message.fileSize))}</small></span><span class="file-actions"><a data-file-open data-attachment-id="${escapeHtml(message.attachmentId)}" target="_blank" rel="noopener">Open</a><a data-file-download data-attachment-id="${escapeHtml(message.attachmentId)}" download="${escapeHtml(message.fileName || "download")}">Download</a></span></div>${message.caption ? `<span class="file-caption">${query ? highlightMatch(message.caption, query) : escapeHtml(message.caption)}</span>` : ""}`
    : image
    ? `<span class="message-media-block">${pictures.length > 1 ? `<span class="message-media-grid" data-count="${Math.min(pictures.length, 4)}">${pictures.map(mediaFrameHtml).join("")}</span>` : pictures.map(mediaFrameHtml).join("")}${pictureStickerHtml(message)}</span>${message.caption ? `<span class="image-caption">${readOnly ? "" : captionCopyButtonHtml()}${query ? highlightMatch(message.caption, query) : escapeHtml(message.caption)}</span>` : ""}`
    : sticker
    ? stickerArtHtml(sticker)
    : `<div class="message-text">${renderMessageText(message, query)}</div>`;
  const long = isLongTextMessage(message);
  const expanded = expandedMessageIds.has(message.id);
  const title = message.title ? `<strong class="message-title">${query ? highlightMatch(message.title, query) : escapeHtml(message.title)}</strong>` : "";
  const tags = (message.tags || []).length ? `<span class="message-tags">${message.tags.map(tag => `<span class="message-tag">#${escapeHtml(tag)}</span>`).join("")}</span>` : "";
  const todo = isTodoChat(message.chatId) && SelfChatAppCore.isTodo(message);
  const done = todo && SelfChatAppCore.isTodoDone(message);
  return `<article class="message${done ? " todo-done" : ""}${sticker ? " sticker-message" : image ? " image-message" : file ? " file-message" : " text-message"}${rambleGameMarks.has(message.id) && !readOnly ? " ramble-of-game" : ""}${message.editedAt ? " message-edited" : ""}${message.starredAt || message.pinnedAt ? " message-flagged" : ""}${long ? " message-long" : ""}${expanded ? " message-expanded" : ""}${hasSelection() ? " selection-mode" : ""}${selectedMessageIds.has(message.id) ? " selected" : ""}${message.id === activeMatchId ? " search-match-active" : ""}${message.id === focusedMessageId ? " flash-target" : ""}${readOnly ? " global-message" : ""}" data-message-id="${escapeHtml(message.id)}" aria-selected="${selectedMessageIds.has(message.id)}"${readOnly ? ' tabindex="0" title="Select this message; press Enter to open its chat"' : ""}>
    ${todo && !readOnly ? todoTickHtml(done) : ""}${readOnly ? "" : `<span class="batch-number" hidden></span><button class="message-copy-trigger" type="button" aria-label="Copy message" title="Copy message">
      <svg class="message-copy-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>
      <svg class="message-copy-feedback" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>
    </button><button class="message-menu-trigger" type="button" aria-label="Message options">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
    </button>`}
    ${replyQuoteHtml(message)}${title}<div class="message-content">${content}</div>${tags}
    ${long ? `<button class="message-collapse-button" type="button" data-toggle-message-collapse>${expanded ? "Show less" : "Read more"}</button>` : ""}
    <div class="message-foot">${todo ? todoDayHtml(message) + todoTimeHtml(message, readOnly) : ""}${rambleTagHtml(message, readOnly)}${projectChipHtml(message, readOnly)}${kindChipHtml(message, readOnly)}${receiptTagsHtml(message)}<span class="message-meta">${messageMetaHtml(message)}</span></div>
  </article>`;
}

// SC-31: the project chip. On a numbered batch item it is a button (an empty one reads
// "+ Project" and shows on hover); refreshBatchNumbers decides whether it shows.
const PROJECTS_KEY = "selfchat-projects-v1";
function projectChipHtml(message, readOnly) {
  if (!isBacklogChat(message.chatId)) return "";
  const project = SelfChatAppCore.normalizeProjectName(message.project);
  if (readOnly) return project ? `<span class="project-chip set">${escapeHtml(project)}</span>` : "";
  return `<button class="project-chip${project ? " set" : ""}" type="button" data-project-chip aria-haspopup="menu" aria-label="${project ? `Project: ${escapeHtml(project)}. Change project` : "Set project"}" title="${project ? "Change or clear the project" : "Set a project for this item"}"${project ? "" : " hidden"}>${project ? escapeHtml(project) : "+ Project"}</button>`;
}

// SC-32: the kind chip, next to the project chip. Build is the start value and is not shown
// (an empty chip reads "+ Kind" on hover, like "+ Project"); one tap moves to the next kind.
const KIND_LABELS = { build: "Build", idea: "Idea", question: "Question" };
function kindChipHtml(message, readOnly) {
  if (!isBacklogChat(message.chatId)) return "";
  const kind = SelfChatAppCore.normalizeKind(message.kind);
  const set = kind !== "build";
  if (readOnly) return set ? `<span class="kind-chip set kind-${kind}">${KIND_LABELS[kind]}</span>` : "";
  const next = KIND_LABELS[SelfChatAppCore.nextKind(kind)];
  return `<button class="kind-chip${set ? ` set kind-${kind}` : ""}" type="button" data-kind-chip aria-label="Kind: ${KIND_LABELS[kind]}. Change to ${next}" title="Kind: ${KIND_LABELS[kind]} (tap for ${next})"${set ? "" : " hidden"}>${set ? KIND_LABELS[kind] : "+ Kind"}</button>`;
}

// Taps are saved one after another, each moving on from the kind the last one stored.
let kindSaves = Promise.resolve();
function cycleKind(messageId) {
  kindSaves = kindSaves.then(async () => {
    const message = state.messages.find(item => item.id === messageId);
    if (!message) return;
    const before = structuredClone(message);
    if (!SelfChatAppCore.setMessageKind(message, SelfChatAppCore.nextKind(message.kind))) return;
    message.updatedAt = new Date().toISOString();
    try {
      await saveState();
      renderMessages({ scroll: "preserve" });
      showToast(`Kind: ${KIND_LABELS[SelfChatAppCore.normalizeKind(message.kind)]}`);
    } catch (_) {
      Object.keys(message).forEach(key => delete message[key]);
      Object.assign(message, before);
      renderMessages({ scroll: "preserve" });
      showToast("Kind could not be saved", 5000);
    }
  });
  return kindSaves;
}

// SC-33: what the item became, from the receipt pasted on its divider (stored as `became`),
// and under the tags the line's note, if it had one (SC-58, `becameNote`).
function receiptTagsHtml(message) {
  if (!isBacklogChat(message.chatId)) return "";
  const tags = SelfChatAppCore.receiptTags(message.became);
  if (!tags.length) return "";
  return `<span class="receipt-tags" aria-label="Became: ${escapeHtml(SelfChatAppCore.normalizeReceiptOutcome(message.became))}">${tags.map(tag => `<span class="receipt-tag${tag.recorded ? "" : " not-recorded"}" title="${escapeHtml(tag.title)}">${escapeHtml(tag.text)}</span>`).join("")}</span>${message.becameNote ? `<span class="receipt-note">${escapeHtml(message.becameNote)}</span>` : ""}`;
}

let receiptDividerId = null;
function openReceiptDialog(dividerId) {
  receiptDividerId = dividerId;
  $("#receiptInput").value = "";
  $("#receiptError").textContent = "";
  $("#receiptError").hidden = true;
  $("#receiptDialog").showModal();
  $("#receiptInput").focus();
}

function receiptError(text) {
  $("#receiptError").textContent = text;
  $("#receiptError").hidden = false;
  $("#receiptInput").focus();
}

// Reads the pasted text; only the RECEIPT block is used. A newer receipt replaces the batch's tags.
async function readReceipt() {
  const dividerId = receiptDividerId;
  const receipt = SelfChatAppCore.parseReceipt($("#receiptInput").value);
  if (!receipt) return receiptError("This is not a receipt: no \"RECEIPT\" line with a day and numbered lines (\"1 → …\") under it. Nothing changed.");
  const messages = messagesFor();
  if (!messages.some(message => message.id === dividerId)) return receiptError("This batch is no longer here. Nothing changed.");
  const before = new Map(messages.map(message => [message.id, structuredClone(message)]));
  const result = SelfChatAppCore.applyReceipt(messages, dividerId, receipt);
  if (!result) return receiptError("This batch is no longer here. Nothing changed.");
  const now = new Date().toISOString();
  result.changedIds.forEach(id => { messages.find(message => message.id === id).updatedAt = now; });
  const status = SelfChatAppCore.receiptStatusText(SelfChatAppCore.batchReceiptStatus(messages, dividerId));
  const extra = result.extra.length ? ` · ${result.extra.join(", ")} not in this batch` : "";
  if (!result.changedIds.length) {
    $("#receiptDialog").close();
    return showToast(`Receipt already read · ${status}${extra}`, 5000);
  }
  try {
    await saveState();
    $("#receiptDialog").close();
    renderMessages({ scroll: "preserve" });
    showToast(`Receipt read · ${status}${extra}`, 6000);
  } catch (_) {
    result.changedIds.forEach(id => {
      const message = messages.find(item => item.id === id);
      Object.keys(message).forEach(key => delete message[key]);
      Object.assign(message, before.get(id));
    });
    renderMessages({ scroll: "preserve" });
    receiptError("The receipt could not be saved (it needs a connection). Nothing changed.");
  }
}

function projectList() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROJECTS_KEY) || "null");
    if (Array.isArray(saved) && saved.length) return SelfChatAppCore.parseProjectList(saved.join("\n"));
  } catch (_) {}
  return [...SelfChatAppCore.DEFAULT_PROJECTS];
}

let projectPickerMessageId = null;
function openProjectPicker(messageId, anchor) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message || !anchor) return;
  closeContextMenu();
  const picker = $("#projectPicker");
  const current = SelfChatAppCore.normalizeProjectName(message.project);
  const choices = SelfChatAppCore.projectChoices(projectList(), state.messages);
  picker.innerHTML = choices.map(project => `<button type="button" role="menuitemradio" aria-checked="${project === current}" class="project-choice${project === current ? " current" : ""}" data-project-choice="${escapeHtml(project)}">${escapeHtml(project)}</button>`).join("")
    + (current ? `<button type="button" role="menuitem" class="project-choice clear" data-project-choice="">No project</button>` : "")
    + `<button type="button" role="menuitem" class="project-choice edit" data-project-edit>Edit list…</button>`;
  projectPickerMessageId = messageId;
  anchor.setAttribute("aria-expanded", "true");
  picker.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = Math.min(picker.offsetWidth, window.innerWidth - 12);
  picker.style.left = `${Math.max(6, Math.min(rect.left, window.innerWidth - width - 6))}px`;
  const below = rect.bottom + 6;
  picker.style.top = `${below + picker.offsetHeight > window.innerHeight - 6 ? Math.max(6, rect.top - picker.offsetHeight - 6) : below}px`;
  (picker.querySelector(".project-choice.current") || picker.querySelector(".project-choice"))?.focus();
}

function closeProjectPicker({ restoreFocus = false } = {}) {
  const picker = $("#projectPicker");
  if (picker.hidden) return;
  picker.hidden = true;
  const messageId = projectPickerMessageId;
  projectPickerMessageId = null;
  elements.messageList.querySelectorAll('[data-project-chip][aria-expanded="true"]').forEach(chip => chip.removeAttribute("aria-expanded"));
  if (restoreFocus && messageId) elements.messageList.querySelector(`[data-message-id="${CSS.escape(messageId)}"] > .message-foot > [data-project-chip]`)?.focus();
}

async function chooseProject(messageId, project) {
  closeProjectPicker();
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return;
  const before = structuredClone(message);
  if (!SelfChatAppCore.setMessageProject(message, project, new Date().toISOString())) return;
  message.updatedAt = new Date().toISOString();
  try {
    await saveState();
    renderMessages({ scroll: "preserve" });
    showToast(message.project ? `Project: ${message.project}` : "Project cleared");
  } catch (_) {
    Object.keys(message).forEach(key => delete message[key]);
    Object.assign(message, before);
    renderMessages({ scroll: "preserve" });
    showToast("Project could not be saved", 5000);
  }
}

function openProjectsDialog() {
  $("#projectsInput").value = projectList().join("\n");
  $("#projectsDialog").showModal();
  $("#projectsInput").focus();
}

function captureScrollAnchor() {
  const stageRect = elements.messageStage.getBoundingClientRect();
  const articles = [...elements.messageList.querySelectorAll("[data-message-id]")];
  const anchor = articles.find(article => article.getBoundingClientRect().bottom > stageRect.top);
  return {
    id: anchor?.dataset.messageId || null,
    offset: anchor ? anchor.getBoundingClientRect().top - stageRect.top : 0,
    bottomDistance: elements.messageStage.scrollHeight - elements.messageStage.scrollTop - elements.messageStage.clientHeight,
    wasAtBottom: elements.messageStage.scrollHeight - elements.messageStage.scrollTop - elements.messageStage.clientHeight < 4
  };
}

function restoreScrollAnchor(anchor) {
  if (!anchor) return;
  if (anchor.wasAtBottom) return scrollToBottom();
  const article = anchor.id && elements.messageList.querySelector(`[data-message-id="${CSS.escape(anchor.id)}"]`);
  if (article) {
    const stageTop = elements.messageStage.getBoundingClientRect().top;
    elements.messageStage.scrollTop += article.getBoundingClientRect().top - stageTop - anchor.offset;
  } else {
    elements.messageStage.scrollTop = Math.max(0, elements.messageStage.scrollHeight - elements.messageStage.clientHeight - anchor.bottomDistance);
  }
}

function renderMessages({ scroll = "bottom" } = {}) {
  const savedAnchor = scroll === "preserve" ? captureScrollAnchor() : null;
  const renderToken = ++imageRenderToken;
  const query = elements.messageSearchInput.value.trim().toLocaleLowerCase();
  const allMessages = messagesFor();
  const filters = currentMessageSearchFilters();
  const searchActive = Boolean(query || filters.type !== "all" || filters.tag || filters.dateFrom || filters.dateTo);
  const matchIds = searchActive ? allMessages.filter(messageMatchesCurrentSearch).map(message => message.id) : [];
  if (messageSearchIndex >= matchIds.length) messageSearchIndex = Math.max(0, matchIds.length - 1);
  const activeMatchId = matchIds[messageSearchIndex];
  const todoChat = isTodoChat(state.activeChatId);
  const visibleMessages = todoChat ? allMessages : allMessages.slice(messageWindowStart(allMessages, scroll, activeMatchId || focusedMessageId));
  messageWindow = { chatId: state.activeChatId, size: visibleMessages.length, total: allMessages.length };
  const hasTimeline = allMessages.length > 0 || activeSections().length > 0;
  elements.emptyState.hidden = hasTimeline;
  elements.messageList.hidden = !hasTimeline;
  elements.searchResultCount.textContent = searchActive ? (matchIds.length ? `${messageSearchIndex + 1} of ${matchIds.length}` : "0 found") : "";
  elements.previousSearchResult.disabled = matchIds.length < 2;
  elements.nextSearchResult.disabled = matchIds.length < 2;
  elements.selectionBar.hidden = !hasSelection();
  elements.selectionCount.textContent = `${selectionCount()} selected`;
  updateRetagSelectedButton();

  const keptEdit = todoChat ? detachInlineEdit() : null;
  if (todoChat) {
    openTodoFoldOf(activeMatchId || focusedMessageId);
    elements.messageList.innerHTML = todoListHtml(visibleMessages, activeSections(), message => messageArticleHtml(message, query, activeMatchId));
  } else elements.messageList.innerHTML = visibleMessages.map(message => messageArticleHtml(message, query, activeMatchId)).join("");
  drawnSearch = { chatId: state.activeChatId, query, activeMatchId };
  if (todoChat) refreshBatchNumbers();
  else refreshDayDividers();
  keptEdit?.();

  const stickToBottom = scroll === "bottom" && !query && !activeMatchId && !focusedMessageId;
  // At once as well as after the frame: the new, shorter list would otherwise sit scrolled to the
  // top for a frame, and that scroll would draw a page of older messages nobody asked for.
  if (stickToBottom) scrollToBottom();
  hydrateImages(renderToken, activeMatchId || focusedMessageId, elements.messageList, stickToBottom);
  hydrateFileAttachments(renderToken);
  if (activeMatchId) requestAnimationFrame(() => scrollMessageIntoView(activeMatchId));
  else if (focusedMessageId) requestAnimationFrame(() => {
    scrollMessageIntoView(focusedMessageId);
    setTimeout(() => { focusedMessageId = null; }, 1700);
  });
  else if (scroll === "bottom" && !query) requestAnimationFrame(scrollToBottom);
  else if (savedAnchor) requestAnimationFrame(() => restoreScrollAnchor(savedAnchor));
}

// Index of the first message to draw: the newest page; a redraw that keeps its place keeps every
// message already drawn; a message the list must show (search match, jump target) and the few
// before it are always included.
function messageWindowStart(allMessages, scroll, targetId) {
  let start = Math.max(0, allMessages.length - MESSAGE_PAGE);
  if (scroll !== "bottom" && messageWindow?.chatId === state.activeChatId) start = Math.min(start, Math.max(0, allMessages.length - messageWindow.size));
  const targetIndex = targetId ? allMessages.findIndex(message => message.id === targetId) : -1;
  if (targetIndex >= 0) start = Math.min(start, Math.max(0, targetIndex - MESSAGE_TARGET_MARGIN));
  return start;
}

// The drawn part of the open chat runs from its first drawn message to the newest one.
function syncMessageWindow() {
  if (globalViewOpen || isTodoChat(state.activeChatId)) return;
  const all = messagesFor();
  const firstId = elements.messageList.querySelector("[data-message-id]")?.dataset.messageId;
  const index = firstId ? all.findIndex(message => message.id === firstId) : -1;
  messageWindow = { chatId: state.activeChatId, size: index >= 0 ? all.length - index : 0, total: all.length };
  // Everything drawn was removed while older messages remain: draw the newest page again.
  if (index < 0 && all.length) renderMessages({ scroll: "bottom" });
}

function messageWindowFirstIndex(all = messagesFor()) {
  if (!messageWindow || messageWindow.chatId !== state.activeChatId) return 0;
  return Math.max(0, all.length - messageWindow.size);
}

// Draws older messages above the drawn ones (down to toIndex, or one more page), keeping the
// messages on screen where they are. Returns whether anything was added.
function loadOlderMessages(toIndex = null) {
  if (globalViewOpen || !drawnSearch || drawnSearch.chatId !== state.activeChatId) return false;
  const all = messagesFor();
  const start = messageWindowFirstIndex(all);
  if (start <= 0) return false;
  const from = Math.max(0, Math.min(start - OLDER_MESSAGE_PAGE, toIndex ?? Infinity));
  const anchor = captureScrollAnchor();
  const html = all.slice(from, start).map(message => messageArticleHtml(message, drawnSearch.query, drawnSearch.activeMatchId)).join("");
  const first = elements.messageList.querySelector("[data-message-id]");
  if (first) first.insertAdjacentHTML("beforebegin", html);
  else elements.messageList.insertAdjacentHTML("afterbegin", html);
  messageWindow = { chatId: state.activeChatId, size: all.length - from, total: all.length };
  refreshDayDividers(first);
  restoreScrollAnchor({ ...anchor, wasAtBottom: false });
  hydrateImages(imageRenderToken);
  hydrateFileAttachments(imageRenderToken);
  return true;
}

function ensureMessageDrawn(messageId) {
  if (globalViewOpen || !messageId || elements.messageList.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`)) return;
  if (isTodoChat(state.activeChatId)) {
    if (openTodoFoldOf(messageId)) renderMessages({ scroll: "preserve" });
    return;
  }
  const index = messagesFor().findIndex(message => message.id === messageId);
  if (index >= 0) loadOlderMessages(Math.max(0, index - MESSAGE_TARGET_MARGIN));
}

// Checked at most once a frame, and only while older messages are left to draw: reading the
// scroll position on every scroll event forced a layout each time.
function loadOlderMessagesNearTop() {
  if (olderCheckQueued || globalViewOpen || messageWindow?.chatId !== state.activeChatId || messageWindow.size >= messageWindow.total) return;
  olderCheckQueued = true;
  requestAnimationFrame(() => {
    olderCheckQueued = false;
    if (elements.messageStage.scrollTop < elements.messageStage.clientHeight * 2) loadOlderMessages();
  });
}

function scrollMessageIntoView(messageId, behavior = "smooth") {
  ensureMessageDrawn(messageId);
  elements.messageList.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`)?.scrollIntoView({ block: "center", behavior });
}

function navigateSearch(direction) {
  const matches = messagesFor().filter(messageMatchesCurrentSearch);
  if (!matches.length) return;
  messageSearchIndex = (messageSearchIndex + direction + matches.length) % matches.length;
  refreshMessageSearch();
}

// Search changes only highlights and the current match, so it redraws only the bubbles whose
// highlight or current-match state changes (old or new query text, old or new current match)
// instead of the whole chat: redrawing every bubble took seconds per key in a long chat.
function refreshMessageSearch() {
  const drawn = drawnSearch;
  if (!drawn || globalViewOpen || drawn.chatId !== state.activeChatId) return renderMessages({ scroll: "target" });
  const query = elements.messageSearchInput.value.trim().toLocaleLowerCase();
  const filters = currentMessageSearchFilters();
  const searchActive = Boolean(query || filters.type !== "all" || filters.tag || filters.dateFrom || filters.dateTo);
  const allMessages = messagesFor();
  const matchIds = searchActive ? allMessages.filter(messageMatchesCurrentSearch).map(message => message.id) : [];
  if (messageSearchIndex >= matchIds.length) messageSearchIndex = Math.max(0, matchIds.length - 1);
  const activeMatchId = matchIds[messageSearchIndex];
  ensureMessageDrawn(activeMatchId);
  const redraw = new Set([drawn.activeMatchId, activeMatchId]);
  if (query !== drawn.query) {
    allMessages.forEach(message => {
      const label = messageLabel(message).toLocaleLowerCase();
      if ((drawn.query && label.includes(drawn.query)) || (query && label.includes(query))) redraw.add(message.id);
    });
  }
  const articles = new Map([...elements.messageList.querySelectorAll("[data-message-id]")].map(article => [article.dataset.messageId, article]));
  allMessages.forEach(message => {
    const article = redraw.has(message.id) && articles.get(message.id);
    if (!article) return;
    article.insertAdjacentHTML("afterend", messageArticleHtml(message, query, activeMatchId));
    article.remove();
  });
  // Once for all redrawn bubbles: per bubble, each image forced a layout of the whole chat.
  hydrateImages(imageRenderToken, activeMatchId);
  hydrateFileAttachments(imageRenderToken);
  refreshBatchNumbers();
  drawnSearch = { chatId: state.activeChatId, query, activeMatchId };
  elements.searchResultCount.textContent = searchActive ? (matchIds.length ? `${messageSearchIndex + 1} of ${matchIds.length}` : "0 found") : "";
  elements.previousSearchResult.disabled = matchIds.length < 2;
  elements.nextSearchResult.disabled = matchIds.length < 2;
  if (activeMatchId) requestAnimationFrame(() => scrollMessageIntoView(activeMatchId));
}

async function hydrateImages(renderToken, anchoredMessageId = null, root = elements.messageList, stickToBottom = false) {
  const images = [...root.querySelectorAll("[data-image-id]:not([src])")];
  if (!images.length) return;
  // Taken once: it measures every bubble, and every image would take the same one anyway.
  const anchor = captureScrollAnchor();
  await Promise.all(images.map(async image => {
    try {
      let url = imageUrlCache.get(image.dataset.imageId);
      const record = url ? null : await getImage(image.dataset.imageId);
      if (renderToken !== imageRenderToken || !image.isConnected) return;
      if (!url) {
        if (!record?.blob) throw new Error("Image not found");
        url = URL.createObjectURL(record.blob);
        imageUrlCache.set(image.dataset.imageId, url);
      }
      image.addEventListener("load", () => {
        image.hidden = false;
        if (image.nextElementSibling) image.nextElementSibling.hidden = true;
        const copyButton = image.parentElement?.querySelector("[data-copy-image-id]");
        if (copyButton) copyButton.hidden = false;
        requestAnimationFrame(() => {
          if (anchoredMessageId) scrollMessageIntoView(anchoredMessageId, "auto");
          else if (stickToBottom) scrollToBottom();
          else restoreScrollAnchor(anchor);
        });
      }, { once: true });
      image.addEventListener("error", () => {
        imageUrlCache.delete(image.dataset.imageId);
        URL.revokeObjectURL(url);
        if (image.nextElementSibling) image.nextElementSibling.textContent = "This image cannot be displayed";
      }, { once: true });
      image.src = url;
    } catch (_) {
      if (image.isConnected && image.nextElementSibling) image.nextElementSibling.textContent = "Image unavailable";
    }
  }));
}

async function hydrateFileAttachments(renderToken, root = elements.messageList) {
  const links = [...root.querySelectorAll("[data-attachment-id]:not([href])")];
  await Promise.all(links.map(async link => {
    try {
      let url = imageUrlCache.get(link.dataset.attachmentId);
      const record = url ? null : await getImage(link.dataset.attachmentId);
      if (renderToken !== imageRenderToken || !link.isConnected) return;
      if (!url) {
        if (!record?.blob) throw new Error("File not found");
        url = URL.createObjectURL(record.blob);
        imageUrlCache.set(link.dataset.attachmentId, url);
      }
      link.href = url;
    } catch (_) {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
      link.title = "File unavailable";
    }
  }));
}

function updateMessageListVisibility() {
  const hasTimeline = messagesFor().length > 0 || activeSections().length > 0;
  elements.emptyState.hidden = hasTimeline;
  elements.messageList.hidden = !hasTimeline;
}

// Section dividers of the open chat (SC-18). All Messages is a derived view and shows none.
function activeSections() {
  return globalViewOpen ? [] : SelfChatAppCore.chatSections(activeChat());
}

function sectionDividerHtml(section, readOnly = false) {
  const id = escapeHtml(section.id);
  const name = escapeHtml(section.name || "");
  if (readOnly) return `<div class="section-divider" data-section-id="${id}">${name ? `<span class="section-name">${name}</span>` : ""}</div>`;
  return `<div class="section-divider${name ? "" : " unnamed"}" data-section-id="${id}">
    <button class="section-name" type="button" data-section-action="rename" title="${name ? "Rename section" : "Name this section"}">${name || "Name this section"}</button>
    <button class="section-copy" type="button" data-section-action="copy" title="Copy every message below this divider, up to the next divider">Copy everything below</button>
    <button class="section-delete" type="button" data-section-action="delete" aria-label="Delete section divider" title="Delete divider (messages stay)">×</button>
  </div>`;
}

// Places the date separators and the section dividers between the message elements already in the list.
// With upTo (an article), only the dividers above and at that article are placed again: older
// messages were just drawn above it and everything below it is unchanged (SC-36: placing every
// divider again made the whole list lay out once more on each page of older messages).
function refreshDayDividers(upTo = null) {
  // SC-53: the To-do chat has its own order (todoListHtml), drawn as a whole.
  if (!globalViewOpen && isTodoChat(state.activeChatId)) return renderMessages({ scroll: "preserve" });
  if (upTo) {
    for (let node = elements.messageList.firstElementChild; node && node !== upTo;) {
      const next = node.nextElementSibling;
      if (node.matches(".day-divider, .section-divider")) node.remove();
      node = next;
    }
  } else elements.messageList.querySelectorAll(".day-divider, .section-divider").forEach(divider => divider.remove());
  const sections = activeSections();
  let nextSection = 0;
  let previousDate = "";
  const dayHtml = value => {
    const date = formatDay(value);
    if (date === previousDate) return "";
    previousDate = date;
    return `<div class="day-divider">${escapeHtml(date)}</div>`;
  };
  const byId = new Map(state.messages.map(item => [item.id, item]));
  const allArticles = [...elements.messageList.querySelectorAll("[data-message-id]")];
  const articles = upTo ? allArticles.slice(0, allArticles.indexOf(upTo) + 1) : allArticles;
  // Older messages not drawn yet: their dividers come with them.
  const firstDrawn = articles.length && messageWindowFirstIndex() > 0 ? byId.get(articles[0].dataset.messageId) : null;
  if (firstDrawn) {
    const firstTime = Date.parse(firstDrawn.createdAt);
    while (nextSection < sections.length && Date.parse(sections[nextSection].at) < firstTime) nextSection += 1;
  }
  articles.forEach(article => {
    const message = byId.get(article.dataset.messageId);
    if (!message) return;
    const time = Date.parse(message.createdAt);
    let html = "";
    while (nextSection < sections.length && Date.parse(sections[nextSection].at) < time) {
      html += dayHtml(sections[nextSection].at) + sectionDividerHtml(sections[nextSection]);
      nextSection += 1;
    }
    article.insertAdjacentHTML("beforebegin", html + dayHtml(message.createdAt));
  });
  if (upTo) return refreshBatchNumbers();
  let tail = "";
  while (nextSection < sections.length) {
    tail += dayHtml(sections[nextSection].at) + sectionDividerHtml(sections[nextSection]);
    nextSection += 1;
  }
  if (tail) elements.messageList.insertAdjacentHTML("beforeend", tail);
  refreshBatchNumbers();
}

// SC-30: item numbers, picture numbers and each divider's summary, worked out from the order.
function refreshBatchNumbers() {
  if (globalViewOpen) return;
  const chatMessages = backlogChatOpen() ? messagesFor() : [];
  const { numbers, batches } = SelfChatAppCore.batchNumbers(chatMessages);
  const setText = (element, text) => {
    if (!element) return;
    if (element.textContent !== text) element.textContent = text;
    element.hidden = !text;
  };
  elements.messageList.querySelectorAll("[data-message-id]").forEach(article => {
    const info = numbers.get(article.dataset.messageId);
    setText(article.querySelector(":scope > .batch-number"), info ? String(info.item) : "");
    article.querySelectorAll(".batch-img").forEach((label, index) => setText(label, info?.imgs?.[index] ? `img ${info.imgs[index]}` : ""));
    const chip = article.querySelector(":scope > .message-foot > [data-project-chip]");
    if (chip) {
      const show = Boolean(info) || chip.classList.contains("set");
      if (chip.hidden === show) chip.hidden = !show;
    }
    const kindChip = article.querySelector(":scope > .message-foot > [data-kind-chip]");
    if (kindChip) {
      const show = Boolean(info) || kindChip.classList.contains("set");
      if (kindChip.hidden === show) kindChip.hidden = !show;
    }
    const batch = batches.get(article.dataset.messageId);
    if (!batch) return;
    const items = `${batch.items} item${batch.items === 1 ? "" : "s"}`;
    const pictures = batch.images ? ` · ${batch.images} picture${batch.images === 1 ? "" : "s"}` : "";
    setText(article.querySelector(".batch-summary"), `Batch · ${items}${pictures}`);
    // SC-34: "Open", or "Sent 14 Dec" once Copy batch was used, and how many items are new since.
    const sent = SelfChatAppCore.batchSentStatus(chatMessages, article.dataset.messageId);
    // SC-33: once a receipt was read, how many items it accounts for, and which numbers it does not.
    const status = SelfChatAppCore.batchReceiptStatus(chatMessages, article.dataset.messageId);
    const stateElement = article.querySelector(".batch-state");
    // A batch with a receipt but no stored send (read before SC-34) was sent: no "Open".
    setText(stateElement, sent?.sentAt ? `Sent ${SelfChatAppCore.sentDayText(sent.sentAt)}` : status ? "" : "Open");
    if (stateElement) {
      stateElement.classList.toggle("sent", Boolean(sent?.sentAt));
      stateElement.title = sent?.sentAt ? `Copied ${new Date(sent.sentAt).toLocaleString()}${stateElement.tagName === "BUTTON" ? " · click to mark it not sent" : ""}` : "Not copied yet";
      if (stateElement.tagName === "BUTTON") stateElement.disabled = !sent?.sentAt;
    }
    const newCount = sent?.newItems.length || 0;
    setText(article.querySelector(".batch-new"), newCount ? `${newCount} new since sent` : "");
    const receipt = article.querySelector(".batch-receipt");
    const receiptText = SelfChatAppCore.receiptStatusText(status, sent);
    setText(receipt, receiptText);
    if (receipt) {
      receipt.classList.toggle("complete", Boolean(status) && !/not accounted for/.test(receiptText));
      receipt.title = status ? `Receipt ${status.day}` : "";
    }
    const row = article.querySelector(".batch-status");
    if (row) {
      const show = [...row.children].some(child => !child.hidden);
      if (row.hidden === show) row.hidden = !show;
    }
    const save = article.querySelector("[data-batch-pictures]");
    if (save) save.hidden = !batch.images;
  });
}

// The divider button (Backlog chat only), or a typed line of dashes (SC-49, any chat: outside the
// Backlog chat it is the plain line). A typed one clears the composer; if it is not saved the text stays.
async function sendDivider({ typed = false } = {}) {
  if (globalViewOpen) return;
  if (!typed && !backlogChatOpen()) return;
  const clearTyped = () => {
    if (!typed) return;
    clearTimeout(draftSaveTimer);
    elements.messageInput.value = "";
    state.drafts[state.activeChatId] = "";
    resizeComposer();
    updateComposerState();
  };
  const message = { id: uid(), chatId: state.activeChatId, type: "divider", createdAt: new Date().toISOString(), editedAt: null };
  if (CLOUD_MODE) {
    clearTyped();
    await queueSend(message);
    elements.messageInput.focus();
    return;
  }
  state.messages.push(message);
  try {
    await saveState();
  } catch (_) {
    state.messages = state.messages.filter(item => item.id !== message.id);
    return showToast(typed ? "Divider not saved — your text is still here" : "Divider not saved", 5000);
  }
  clearTyped();
  insertMessageElement(message, { scroll: true });
  renderChats();
  elements.messageInput.focus();
}

// SC-63: one click copies the list and also saves the batch's pictures (a clipboard cannot hold both).
async function copyBatch(dividerId, button) {
  // Read once: the chat may be switched while the pictures are being saved.
  const messages = [...messagesFor()];
  const text = SelfChatAppCore.batchCopyText(messages, dividerId, messagePlainText);
  if (!text) return showToast("Nothing in this batch yet");
  if (!await copyFromButton(button, () => navigator.clipboard.writeText(text))) return showToast("Batch could not be copied", 5000);
  const count = SelfChatAppCore.batchNumbers(messages).batches.get(dividerId)?.items || 0;
  const items = `${count} item${count === 1 ? "" : "s"}`;
  const pictures = SelfChatAppCore.batchImages(messages, dividerId);
  // Started before the Sent mark is saved: Chrome lets a page ask for folder access only right after the click.
  const saving = saveCopiedBatch(dividerId, text, pictures);
  if (pictures.length) showToast(`Copied ${items} · saving pictures…`, 60000);
  // SC-34: copying marks the batch sent today; Undo puts back what it said before.
  const previous = messages.find(message => message.id === dividerId)?.sentAt || null;
  const result = await changeBatchSent(dividerId, new Date().toISOString());
  const unmarked = result === "failed" ? " · not marked sent (needs a connection)" : "";
  const undo = unmarked ? null : { label: "Undo", run: () => changeBatchSent(dividerId, previous, "Undo could not be saved (needs a connection)") };
  const { saved, folder, problem } = await saving;
  const note = problem ? ` · ${problem}` : "";
  if (!pictures.length) {
    const place = folder ? ` · saved in ${folder}` : "";
    return showToast(`Batch copied · ${items}${place}${note}${unmarked || " · marked sent"}`, unmarked ? 5000 : place || note ? 8000 : 6000, undo);
  }
  const amount = `${saved === pictures.length ? saved : `${saved} of ${pictures.length}`} picture${pictures.length === 1 ? "" : "s"}`;
  const savedText = folder ? `saved ${saved ? amount : "the text, but no pictures,"} in ${folder}`
    : !saved ? "pictures could not be saved"
      : `saved ${amount} to Downloads: drag ${saved === 1 ? "it" : "them"} into the chat together`;
  showToast(`Copied ${items} · ${savedText}${note}${unmarked}`, 8000, undo);
}

// SC-66: a copied batch goes into a folder of its own inside the batches folder the owner picked.
// Without one (never picked, no access, gone), its pictures are downloaded as before. Never throws.
const copiedBatchSaves = new Map(); // dividerId → the save that is running; a second click joins it
function saveCopiedBatch(dividerId, text, pictures) {
  if (!copiedBatchSaves.has(dividerId)) {
    copiedBatchSaves.set(dividerId, runCopiedBatchSave(dividerId, text, pictures).finally(() => copiedBatchSaves.delete(dividerId)));
  }
  return copiedBatchSaves.get(dividerId);
}

async function runCopiedBatchSave(dividerId, text, pictures) {
  let problem = "";
  const parent = await SelfChatDevice.getBatchFolder();
  if (parent) {
    try {
      if (await batchFolderAllowed(parent)) return { ...await writeBatchFolder(parent, text, pictures), problem };
      problem = "batches folder not used: Chrome has no access to it";
    } catch (error) {
      problem = error?.name === "NotFoundError" ? "batches folder not found: choose it again in Settings" : "batches folder could not be written";
    }
  }
  return { saved: pictures.length ? await downloadBatchPictures(dividerId, pictures) : 0, folder: "", problem };
}

async function batchFolderAllowed(folder) {
  const access = { mode: "readwrite" };
  return await folder.queryPermission(access) === "granted" || await folder.requestPermission(access) === "granted";
}

// One at a time, so two batches copied in the same minute never choose the same new folder.
let batchFolderQueue = Promise.resolve();
function writeBatchFolder(parent, text, pictures) {
  const work = batchFolderQueue.then(() => runBatchFolderWrite(parent, text, pictures));
  batchFolderQueue = work.catch(() => {});
  return work;
}

async function runBatchFolderWrite(parent, text, pictures) {
  const now = new Date();
  let attempt = 1;
  while (await folderHas(parent, SelfChatAppCore.batchFolderName(now, attempt))) attempt += 1;
  const name = SelfChatAppCore.batchFolderName(now, attempt);
  const folder = await parent.getDirectoryHandle(name, { create: true });
  let saved = 0;
  for (const { image, img } of pictures) {
    const record = await getImage(image.imageId).catch(() => null);
    if (!record?.blob) continue;
    await writeFolderFile(folder, SelfChatAppCore.batchPictureFileName(img, image.imageName, record.blob.type), record.blob);
    saved += 1;
  }
  await writeFolderFile(folder, "batch.txt", text);
  return { saved, folder: `${parent.name}\\${name}` };
}

async function folderHas(parent, name) {
  try {
    await parent.getDirectoryHandle(name);
    return true;
  } catch (error) {
    if (error?.name === "NotFoundError") return false;
    if (error?.name === "TypeMismatchError") return true; // a file has that name
    throw error;
  }
}

async function writeFolderFile(folder, name, content) {
  const writer = await (await folder.getFileHandle(name, { create: true })).createWritable();
  try {
    await writer.write(content);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
}

// SC-34: sets or clears the divider's `sentAt` and saves it; an edit, so it needs a connection.
async function changeBatchSent(dividerId, sentAt, failureText = "") {
  const divider = state.messages.find(message => message.id === dividerId);
  if (!divider) return "failed";
  const before = structuredClone(divider);
  if (!SelfChatAppCore.setBatchSent(divider, sentAt)) return "unchanged";
  divider.updatedAt = new Date().toISOString();
  try {
    await saveState();
    refreshBatchNumbers();
    return "saved";
  } catch (_) {
    Object.keys(divider).forEach(key => delete divider[key]);
    Object.assign(divider, before);
    refreshBatchNumbers();
    if (failureText) showToast(failureText, 5000);
    return "failed";
  }
}

// One click on "Sent 14 Dec" marks the batch not sent; the toast can put it back.
async function markBatchOpen(dividerId) {
  const previous = state.messages.find(message => message.id === dividerId)?.sentAt || null;
  if (!previous) return;
  const result = await changeBatchSent(dividerId, null, "Could not be marked open (needs a connection)");
  if (result === "saved") showToast("Batch marked open", 6000, { label: "Undo", run: () => changeBatchSent(dividerId, previous, "Undo could not be saved (needs a connection)") });
}

// Each picture of the batch downloaded as "img N" (its own file type), in order; returns how many
// were handed to the browser. A second click while it runs joins the first instead of saving twice.
const batchPictureSaves = new Map(); // dividerId → the save that is running
function downloadBatchPictures(dividerId, pictures) {
  if (!batchPictureSaves.has(dividerId)) {
    batchPictureSaves.set(dividerId, runPictureDownloads(pictures).finally(() => batchPictureSaves.delete(dividerId)));
  }
  return batchPictureSaves.get(dividerId);
}

// Chrome silently drops every download after the 10th started within a second, so the 11th waits until
// the one ten before it is old enough (counted across saves, not per batch).
const DOWNLOADS_AT_ONCE = 10;
const DOWNLOAD_WINDOW_MS = 1200;
const downloadStarts = [];
async function waitForDownloadSlot() {
  const oldest = downloadStarts.at(-DOWNLOADS_AT_ONCE);
  const wait = oldest === undefined ? 0 : oldest + DOWNLOAD_WINDOW_MS - performance.now();
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  downloadStarts.push(performance.now());
  downloadStarts.splice(0, downloadStarts.length - DOWNLOADS_AT_ONCE);
}

async function runPictureDownloads(pictures) {
  let saved = 0;
  if (!("download" in HTMLAnchorElement.prototype)) return saved;
  for (const { image, img } of pictures) {
    try {
      const record = await getImage(image.imageId);
      if (!record?.blob) continue;
      await waitForDownloadSlot();
      const url = URL.createObjectURL(record.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = SelfChatAppCore.batchPictureFileName(img, image.imageName, record.blob.type);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      saved += 1;
    } catch (_) {}
  }
  return saved;
}

async function saveBatchPictures(dividerId) {
  const pictures = SelfChatAppCore.batchImages(messagesFor(), dividerId);
  if (!pictures.length) return showToast("No pictures in this batch");
  const saved = await downloadBatchPictures(dividerId, pictures);
  showToast(saved === pictures.length ? `${saved} picture${saved === 1 ? "" : "s"} saved` : `${saved} of ${pictures.length} pictures saved`, saved === pictures.length ? 1800 : 5000);
}

// Applies one change to the open chat's dividers and saves it. Messages are never touched.
async function changeSections(change, failureText) {
  const chat = activeChat();
  if (!chat || globalViewOpen) return null;
  const result = change(chat, new Date().toISOString());
  if (!result) return null;
  try {
    await saveState();
  } catch (_) {
    showToast(failureText, 5000);
    return null;
  }
  const anchor = captureScrollAnchor();
  refreshDayDividers();
  updateMessageListVisibility();
  restoreScrollAnchor(anchor);
  return result;
}

async function addSectionAtEnd() {
  const last = messagesFor().at(-1);
  const at = new Date(Math.max(Date.now(), last ? Date.parse(last.createdAt) + 1 : 0)).toISOString();
  const added = await changeSections((chat, now) => SelfChatAppCore.addSection(chat, { id: uid(), name: "", at }, now), "Section divider could not be saved");
  if (!added) return;
  requestAnimationFrame(scrollToBottom);
  showToast("Section divider added");
}

async function addSectionAbove(messageId) {
  const message = state.messages.find(item => item.id === messageId);
  const at = SelfChatAppCore.sectionTimeBefore(message);
  if (!at) return;
  if (await changeSections((chat, now) => SelfChatAppCore.addSection(chat, { id: uid(), name: "", at }, now), "Section divider could not be saved")) showToast("Section divider added");
}

async function deleteSection(sectionId) {
  const removed = await changeSections((chat, now) => SelfChatAppCore.removeSection(chat, sectionId, now), "Section divider could not be deleted");
  if (!removed) return;
  const chatId = state.activeChatId;
  showToast("Section divider deleted", 6000, {
    label: "Undo",
    run: async () => {
      if (state.activeChatId !== chatId) return showToast("Open the chat again to undo", 4000);
      await changeSections((chat, now) => SelfChatAppCore.addSection(chat, removed, now), "Section divider could not be restored");
    }
  });
}

async function copySectionBelow(sectionId, button) {
  const messages = SelfChatAppCore.messagesBelowSection(messagesFor(), activeSections(), sectionId);
  if (!messages.length) return showToast("Nothing below this divider yet");
  const text = SelfChatAppCore.sectionCopyText(messagesFor(), activeSections(), sectionId, messagePlainText);
  if (await copyFromButton(button, () => navigator.clipboard.writeText(text))) showToast(`${messages.length} message${messages.length === 1 ? "" : "s"} copied`);
  else showToast("Messages could not be copied", 5000);
}

function openSectionDialog(sectionId) {
  const section = activeSections().find(item => item.id === sectionId);
  if (!section) return;
  sectionDialogId = section.id;
  $("#sectionNameInput").value = section.name || "";
  $("#sectionDialog").showModal();
  setTimeout(() => { $("#sectionNameInput").focus(); $("#sectionNameInput").select(); }, 30);
}

function insertMessageElement(message, { scroll = false } = {}) {
  if (message.chatId !== state.activeChatId || elements.messageList.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`)) return;
  if (!globalViewOpen && isTodoChat(message.chatId)) return renderMessages({ scroll: scroll ? "bottom" : "preserve" });
  const ordered = messagesFor();
  const index = ordered.findIndex(item => item.id === message.id);
  if (index < 0) return; // not in the game's or bet's view that is open (SC-39)
  // Older than everything drawn: it shows when the older messages are drawn.
  const firstId = elements.messageList.querySelector("[data-message-id]")?.dataset.messageId;
  // Near the top (or a chat too short to scroll) the older ones are drawn straight away, as a scroll up would.
  if (firstId && index < ordered.findIndex(item => item.id === firstId)) { syncMessageWindow(); loadOlderMessagesNearTop(); return; }
  const next = ordered[index + 1];
  const nextArticle = next && elements.messageList.querySelector(`[data-message-id="${CSS.escape(next.id)}"]`);
  if (nextArticle) nextArticle.insertAdjacentHTML("beforebegin", messageArticleHtml(message));
  else elements.messageList.insertAdjacentHTML("beforeend", messageArticleHtml(message));
  syncMessageWindow();
  refreshDayDividers();
  updateMessageListVisibility();
  if (rambleView) renderRambleViewStatus();
  const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`);
  hydrateImages(imageRenderToken, null, article, scroll);
  hydrateFileAttachments(imageRenderToken, article);
  if (scroll) requestAnimationFrame(scrollToBottom);
}

function removeMessageElements(messageIds) {
  messageIds.forEach(id => elements.messageList.querySelector(`[data-message-id="${CSS.escape(id)}"]`)?.remove());
  if (!elements.messageList.querySelector("[data-message-id]") && messagesFor().length) return syncMessageWindow();
  syncMessageWindow();
  refreshDayDividers();
  updateMessageListVisibility();
}

function updateSelectionUi() {
  elements.selectionBar.hidden = !hasSelection() || Boolean(marqueeSelection?.active);
  elements.selectionCount.textContent = `${selectionCount()} selected`;
  $("#openSelectedButton").hidden = !globalViewOpen || selectedActionMessageIds().length !== 1;
  updateRetagSelectedButton();
  elements.messageList.querySelectorAll("[data-message-id]").forEach(article => {
    const selected = selectedMessageIds.has(article.dataset.messageId);
    article.classList.toggle("selection-mode", hasSelection());
    article.classList.toggle("selected", selected);
    article.setAttribute("aria-selected", String(selected));
  });
  elements.messageList.querySelectorAll("[data-selectable-image-id]").forEach(frame => {
    const selected = selectedImageIds.has(frame.dataset.selectableImageId);
    frame.classList.toggle("selected", selected);
    frame.setAttribute("aria-selected", String(selected));
  });
}

function clearMessageDropTarget() {
  elements.chatList.querySelectorAll(".message-drop-target").forEach(row => row.classList.remove("message-drop-target"));
  if (messageDrag) messageDrag.targetChatId = null;
}

function cancelMessageDrag(suppressClick = messageDrag?.active) {
  if (!messageDrag) return false;
  if (messageDrag.pointerId != null && messageDrag.article?.hasPointerCapture(messageDrag.pointerId)) {
    messageDrag.article.releasePointerCapture(messageDrag.pointerId);
  }
  messageDrag.preview?.remove();
  clearMessageDropTarget();
  document.body.classList.remove("message-dragging");
  messageDrag = null;
  if (suppressClick) {
    suppressMessageClick = true;
    setTimeout(() => { suppressMessageClick = false; }, 0);
  }
  return true;
}

function positionMessageDragPreview(clientX, clientY) {
  if (!messageDrag?.preview) return;
  messageDrag.preview.style.transform = `translate(${clientX + 14}px, ${clientY + 14}px)`;
}

function updateMessageDropTarget(clientX, clientY) {
  clearMessageDropTarget();
  const row = document.elementFromPoint(clientX, clientY)?.closest("[data-chat-id]");
  if (!row || !messageDrag || !state.chats.some(chat => chat.id === row.dataset.chatId)) return;
  if (!messageDrag.messageIds.some(id => state.messages.find(message => message.id === id)?.chatId !== row.dataset.chatId)) return;
  row.classList.add("message-drop-target");
  messageDrag.targetChatId = row.dataset.chatId;
}

function startMessageDrag(event, article) {
  const messageId = article.dataset.messageId;
  const actionIds = selectedActionMessageIds();
  if (!actionIds.includes(messageId)) return;
  messageDrag = {
    pointerId: event.pointerId,
    article,
    startClientX: event.clientX,
    startClientY: event.clientY,
    currentClientX: event.clientX,
    currentClientY: event.clientY,
    messageIds: actionIds,
    active: false,
    targetChatId: null,
    preview: null
  };
  article.setPointerCapture(event.pointerId);
}

function activateMessageDrag() {
  if (!messageDrag || messageDrag.active) return;
  messageDrag.active = true;
  const preview = document.createElement("div");
  preview.className = "message-drag-preview";
  preview.innerHTML = `<strong>${messageDrag.messageIds.length}</strong><span>${messageDrag.messageIds.length === 1 ? "message" : "messages"}</span>`;
  document.body.append(preview);
  messageDrag.preview = preview;
  document.body.classList.add("message-dragging");
  closeContextMenu();
  positionMessageDragPreview(messageDrag.currentClientX, messageDrag.currentClientY);
  updateMessageDropTarget(messageDrag.currentClientX, messageDrag.currentClientY);
}

async function moveMessagesToChat(messageIds, targetChatId) {
  if (!state.chats.some(chat => chat.id === targetChatId)) return false;
  const before = new Map(messageIds.map(id => {
    const message = state.messages.find(item => item.id === id);
    return [id, message ? { chatId: message.chatId, movedAt: message.movedAt } : null];
  }));
  const moving = SelfChatAppCore.moveMessages(state, messageIds, targetChatId, new Date().toISOString());
  if (!moving.length) {
    showToast("Messages are already in that chat");
    return false;
  }
  try {
    await saveState();
    selectedMessageIds.clear();
    selectedImageIds.clear();
    selectionAnchorMessageId = null;
    moving.forEach(message => updateReplyPreviews(message.id));
    renderChats();
    if (globalViewOpen) renderGlobalConversation({ scroll: false });
    else {
      removeMessageElements(moving.map(message => message.id));
      updateSelectionUi();
      renderPinnedMessageBanner();
      updateSavedMessageCount();
    }
    showToast(`${moving.length} message${moving.length === 1 ? "" : "s"} moved`);
    return true;
  } catch (_) {
    before.forEach((prior, id) => {
      const message = state.messages.find(item => item.id === id);
      if (!message || !prior) return;
      message.chatId = prior.chatId;
      if (prior.movedAt == null) delete message.movedAt; else message.movedAt = prior.movedAt;
    });
    showToast("Messages could not be moved", 5000);
    return false;
  }
}

function marqueeSelectionKeys(selection, currentContentY) {
  const top = Math.min(selection.startContentY, currentContentY);
  const bottom = Math.max(selection.startContentY, currentContentY);
  const left = Math.min(selection.startClientX, selection.currentClientX);
  const right = Math.max(selection.startClientX, selection.currentClientX);
  const stageTop = elements.messageStage.getBoundingClientRect().top;
  const hits = new Set();
  const candidates = [...elements.messageList.querySelectorAll("[data-message-id]")];
  candidates.forEach(item => {
    const rect = item.getBoundingClientRect();
    const articleTop = rect.top - stageTop + elements.messageStage.scrollTop;
    const articleBottom = rect.bottom - stageTop + elements.messageStage.scrollTop;
    if (rect.right < left || rect.left > right || articleBottom < top || articleTop > bottom) return;
    hits.add(`message:${item.dataset.messageId}`);
  });
  return hits;
}

function updateMarqueeSelection() {
  const selection = marqueeSelection;
  if (!selection?.active) return;
  const stageRect = elements.messageStage.getBoundingClientRect();
  const clientX = Math.max(stageRect.left, Math.min(selection.currentClientX, stageRect.right));
  const clientY = Math.max(stageRect.top, Math.min(selection.currentClientY, stageRect.bottom));
  const currentContentY = clientY - stageRect.top + elements.messageStage.scrollTop;
  const startViewportY = selection.startContentY - elements.messageStage.scrollTop + stageRect.top;
  const visibleStartY = Math.max(stageRect.top, Math.min(startViewportY, stageRect.bottom));
  const visibleCurrentY = Math.max(stageRect.top, Math.min(clientY, stageRect.bottom));
  elements.messageMarquee.hidden = false;
  elements.messageMarquee.style.left = `${Math.min(selection.startClientX, clientX)}px`;
  elements.messageMarquee.style.top = `${Math.min(visibleStartY, visibleCurrentY)}px`;
  elements.messageMarquee.style.width = `${Math.abs(clientX - selection.startClientX)}px`;
  elements.messageMarquee.style.height = `${Math.abs(visibleCurrentY - visibleStartY)}px`;

  const hits = marqueeSelectionKeys(selection, currentContentY);
  let nextKeys;
  if (selection.toggle) {
    nextKeys = new Set(selection.baseKeys);
    hits.forEach(key => nextKeys.has(key) ? nextKeys.delete(key) : nextKeys.add(key));
  } else if (selection.add) {
    nextKeys = new Set([...selection.baseKeys, ...hits]);
  } else {
    nextKeys = hits;
  }
  setSelectionKeys(nextKeys);
  updateSelectionUi();
}

function runMarqueeAutoScroll() {
  const selection = marqueeSelection;
  if (!selection?.active) return;
  const rect = elements.messageStage.getBoundingClientRect();
  const edge = 48;
  const topDistance = selection.currentClientY - rect.top;
  const bottomDistance = rect.bottom - selection.currentClientY;
  let delta = 0;
  if (topDistance < edge) delta = -Math.ceil((edge - Math.max(0, topDistance)) / 5);
  else if (bottomDistance < edge) delta = Math.ceil((edge - Math.max(0, bottomDistance)) / 5);
  if (delta) {
    const before = elements.messageStage.scrollTop;
    elements.messageStage.scrollTop += delta;
    if (elements.messageStage.scrollTop !== before) updateMarqueeSelection();
  }
  selection.animationFrame = requestAnimationFrame(runMarqueeAutoScroll);
}

function finishMarqueeSelection(pointerId, cancelled = false) {
  const selection = marqueeSelection;
  if (!selection || selection.pointerId !== pointerId) return;
  if (selection.animationFrame) cancelAnimationFrame(selection.animationFrame);
  if (elements.messageStage.hasPointerCapture(pointerId)) elements.messageStage.releasePointerCapture(pointerId);
  elements.messageMarquee.hidden = true;
  elements.messageMarquee.removeAttribute("style");
  elements.messageStage.classList.remove("marquee-ready");
  document.body.classList.remove("marquee-selecting");
  if (!selection.active && !cancelled) clearMessageSelection();
  marqueeSelection = null;
  updateSelectionUi();
}

elements.messageStage.addEventListener("scroll", loadOlderMessagesNearTop, { passive: true });
// SC-56: when the phone's keyboard opens, or the typing box grows a line, the list gets shorter.
// If its end was in view it stays in view.
if ("ResizeObserver" in window) {
  let height = elements.messageStage.clientHeight;
  new ResizeObserver(() => {
    const stage = elements.messageStage;
    const wasAtBottom = stage.scrollHeight - stage.scrollTop - height < 4;
    height = stage.clientHeight;
    if (wasAtBottom) scrollToBottom();
  }).observe(elements.messageStage);
}
elements.messageStage.addEventListener("pointerdown", event => {
  if (event.button !== 0 || event.pointerType === "touch" || document.querySelector("dialog[open]") || appBlocked) return;
  if (event.target.closest("[data-message-id], .day-divider, .section-divider, button, a, input, textarea, select")) return;
  const rect = elements.messageStage.getBoundingClientRect();
  const scrollbarWidth = elements.messageStage.offsetWidth - elements.messageStage.clientWidth;
  if (scrollbarWidth > 0 && event.clientX >= rect.right - scrollbarWidth) return;
  marqueeSelection = {
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startContentY: event.clientY - rect.top + elements.messageStage.scrollTop,
    currentClientX: event.clientX,
    currentClientY: event.clientY,
    baseKeys: selectionKeys(),
    add: event.shiftKey,
    toggle: event.ctrlKey || event.metaKey,
    active: false,
    animationFrame: 0
  };
  elements.messageStage.setPointerCapture(event.pointerId);
  elements.messageStage.classList.add("marquee-ready");
});

elements.messageStage.addEventListener("pointermove", event => {
  const selection = marqueeSelection;
  if (!selection || selection.pointerId !== event.pointerId) return;
  selection.currentClientX = event.clientX;
  selection.currentClientY = event.clientY;
  if (!selection.active && Math.hypot(event.clientX - selection.startClientX, event.clientY - selection.startClientY) < 5) return;
  if (!selection.active) {
    selection.active = true;
    document.body.classList.add("marquee-selecting");
    closeContextMenu();
    selection.animationFrame = requestAnimationFrame(runMarqueeAutoScroll);
  }
  event.preventDefault();
  updateMarqueeSelection();
});

elements.messageStage.addEventListener("pointerup", event => finishMarqueeSelection(event.pointerId));
elements.messageStage.addEventListener("pointercancel", event => finishMarqueeSelection(event.pointerId, true));

elements.messageList.addEventListener("pointerdown", event => {
  if (event.button !== 0 || event.pointerType === "touch" || document.querySelector("dialog[open]") || appBlocked) return;
  if (event.target.closest("button, a, input, textarea, select, [contenteditable='true']")) return;
  const article = event.target.closest("[data-message-id]");
  if (!article || !selectedActionMessageIds().includes(article.dataset.messageId)) return;
  startMessageDrag(event, article);
});

elements.messageList.addEventListener("pointermove", event => {
  if (!messageDrag || messageDrag.pointerId !== event.pointerId) return;
  messageDrag.currentClientX = event.clientX;
  messageDrag.currentClientY = event.clientY;
  if (!messageDrag.active && Math.hypot(event.clientX - messageDrag.startClientX, event.clientY - messageDrag.startClientY) < 6) return;
  activateMessageDrag();
  event.preventDefault();
  positionMessageDragPreview(event.clientX, event.clientY);
  updateMessageDropTarget(event.clientX, event.clientY);
});

elements.messageList.addEventListener("pointerup", event => {
  if (!messageDrag || messageDrag.pointerId !== event.pointerId) return;
  const { active, messageIds, targetChatId } = messageDrag;
  cancelMessageDrag(active);
  if (active && targetChatId) void moveMessagesToChat(messageIds, targetChatId);
});
elements.messageList.addEventListener("pointercancel", event => {
  if (messageDrag?.pointerId === event.pointerId) cancelMessageDrag();
});

function cancelInlineMessageEdit() {
  if (!inlineEditingMessageId) return;
  const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(inlineEditingMessageId)}"]`);
  article?.querySelector(".inline-message-edit")?.remove();
  article?.classList.remove("inline-editing");
  inlineEditingMessageId = null;
}

function updateEditedMessageElement(message) {
  const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`);
  if (!article) return;
  if (message.type === "image" || message.type === "file") {
    let caption = article.querySelector(message.type === "image" ? ".image-caption" : ".file-caption");
    if (message.caption && !caption) {
      caption = document.createElement("span");
      caption.className = message.type === "image" ? "image-caption" : "file-caption";
      article.querySelector(".message-content")?.append(caption);
    }
    if (caption) {
      caption.textContent = message.caption || "";
      if (message.type === "image" && !article.classList.contains("global-message")) caption.insertAdjacentHTML("afterbegin", captionCopyButtonHtml());
      caption.hidden = !message.caption;
    }
  } else {
    const text = article.querySelector(".message-text");
    if (text) text.innerHTML = renderMessageText(message);
  }
  const long = isLongTextMessage(message);
  article.classList.toggle("message-long", long);
  if (!long) {
    expandedMessageIds.delete(message.id);
    article.classList.remove("message-expanded");
    article.querySelector("[data-toggle-message-collapse]")?.remove();
  } else if (!article.querySelector("[data-toggle-message-collapse]")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "message-collapse-button";
    button.setAttribute("data-toggle-message-collapse", "");
    button.textContent = expandedMessageIds.has(message.id) ? "Show less" : "Read more";
    article.querySelector(".message-content")?.after(button);
  }
  const meta = article.querySelector(".message-meta");
  if (meta) meta.innerHTML = messageMetaHtml(message);
  article.classList.add("message-edited");
  updateReplyPreviews(message.id);
  renderPinnedMessageBanner();
}

function updateReplyPreviews(originalId) {
  state.messages.filter(message => message.replyToId === originalId && message.chatId === state.activeChatId).forEach(message => {
    const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`);
    if (!article) return;
    const current = article.querySelector(".reply-quote");
    const holder = document.createElement("div");
    holder.innerHTML = replyQuoteHtml(message);
    if (current && holder.firstElementChild) current.replaceWith(holder.firstElementChild);
  });
}

function cancelReply() {
  pendingReplyId = null;
  elements.replyComposerPreview.hidden = true;
  elements.replyComposerText.textContent = "";
  delete elements.replyComposerText.dataset.fullText;
  elements.replyComposerText.title = "";
}

function startReply(messageId) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return;
  pendingReplyId = message.id;
  elements.replyComposerText.textContent = messagePlainText(message);
  delete elements.replyComposerText.dataset.fullText;
  elements.replyComposerPreview.hidden = false;
  fitQuoteText(elements.replyComposerText);
  closeContextMenu();
  elements.messageInput.focus();
}

function startInlineMessageEdit(messageId) {
  const message = state.messages.find(item => item.id === messageId);
  const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`);
  if (!message || !article || message.type === "sticker") return;
  cancelInlineMessageEdit();
  const anchor = captureScrollAnchor();
  inlineEditingMessageId = messageId;
  article.classList.add("inline-editing");
  const form = document.createElement("form");
  form.className = "inline-message-edit";
  form.innerHTML = `<textarea maxlength="20000" aria-label="Edit message"></textarea><div class="inline-message-edit-actions"><button type="button">Cancel</button><button type="submit">Save</button></div>`;
  const input = form.querySelector("textarea");
  input.value = message.type === "image" || message.type === "file" ? message.caption || "" : message.text || "";
  form.querySelector('button[type="button"]').addEventListener("click", cancelInlineMessageEdit);
  input.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); cancelInlineMessageEdit(); }
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    // Saves and live updates replace the records in `state` with copies, so the record from when the box
    // opened may no longer be the live one. Edit the current record, or nothing would be saved.
    const current = state.messages.find(item => item.id === messageId);
    const currentText = current?.type === "image" || current?.type === "file" ? current.caption || "" : current?.text || "";
    if (current && SelfChatAppCore.needsSecretWarning(input.value, currentText) && !await confirmSecretSave(input)) return;
    const message = state.messages.find(item => item.id === messageId);
    if (!message) { cancelInlineMessageEdit(); return showToast("This message is no longer in the chat", 5000); }
    if (inlineEditingMessageId !== messageId) return;
    const text = input.value.trim();
    if (!text && message.type !== "image" && message.type !== "file") return;
    const previous = structuredClone(message);
    message.editHistory = [...(message.editHistory || []), { text: message.type === "image" || message.type === "file" ? message.caption || "" : message.text, editedAt: message.editedAt || message.createdAt }];
    if (message.type === "image" || message.type === "file") message.caption = text;
    else message.text = text;
    message.editedAt = new Date().toISOString();
    try {
      await saveState();
      updateEditedMessageElement(message);
      cancelInlineMessageEdit();
      if (isTodoChat(message.chatId)) redrawTodoLists(); // the time in the text may be another one now
      renderChats();
      restoreScrollAnchor(anchor);
    } catch (_) {
      Object.assign(message, previous);
      showToast("Edit could not be saved", 5000);
    }
  });
  article.append(form);
  requestAnimationFrame(() => { restoreScrollAnchor(anchor); input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
}

function startInlineChatRename() {
  const chat = activeChat();
  if (!chat || chat.id === "unsorted") return showToast("Unsorted is permanent");
  renamingChatId = chat.id;
  elements.activeChatName.hidden = true;
  elements.activeChatNameInput.hidden = false;
  elements.activeChatNameInput.value = chat.name;
  elements.optionsDialog.close();
  elements.activeChatNameInput.focus();
  elements.activeChatNameInput.select();
}

async function finishInlineChatRename(cancel = false) {
  if (!renamingChatId) return;
  const chat = state.chats.find(item => item.id === renamingChatId);
  const nextName = elements.activeChatNameInput.value.trim().slice(0, 48);
  renamingChatId = null;
  elements.activeChatNameInput.hidden = true;
  elements.activeChatName.hidden = false;
  if (cancel || !chat || !nextName || nextName === chat.name) return;
  const previousName = chat.name;
  chat.name = nextName;
  chat.updatedAt = new Date().toISOString();
  try {
    await saveState();
    elements.activeChatName.textContent = chat.name;
    elements.emptyTitle.textContent = chat.name;
    elements.optionsChatName.textContent = chat.name;
    renderChats();
  } catch (_) {
    chat.name = previousName;
    showToast("Chat name could not be saved", 5000);
  }
}

function highlightMatch(text, query) {
  const safe = escapeHtml(text);
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return safe.replace(new RegExp(`(${escapedQuery})`, "gi"), '<mark class="highlight">$1</mark>');
}

function renderLinkedText(text, query = "") {
  const value = String(text || "");
  const urlPattern = /https?:\/\/[^\s<>]+/gi;
  let cursor = 0;
  let output = "";
  for (const match of value.matchAll(urlPattern)) {
    output += query ? highlightMatch(value.slice(cursor, match.index), query) : escapeHtml(value.slice(cursor, match.index));
    let url = match[0];
    const trailing = url.match(/[),.!?;:]+$/)?.[0] || "";
    if (trailing) url = url.slice(0, -trailing.length);
    output += `<a class="message-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${query ? highlightMatch(url, query) : escapeHtml(url)}</a>`;
    output += query ? highlightMatch(trailing, query) : escapeHtml(trailing);
    cursor = match.index + match[0].length;
  }
  output += query ? highlightMatch(value.slice(cursor), query) : escapeHtml(value.slice(cursor));
  return output;
}

function codeBlocksFor(message) {
  return SelfChatAppCore.parseFencedCode(message?.text || "").filter(part => part.type === "code");
}

function renderMessageText(message, query = "") {
  let codeIndex = 0;
  return SelfChatAppCore.parseFencedCode(message.text || "").map(part => {
    if (part.type === "text") return renderLinkedText(part.text, query);
    const index = codeIndex++;
    const code = query ? highlightMatch(part.code, query) : escapeHtml(part.code);
    return `<span class="message-code-block"><span class="message-code-header"><span>${escapeHtml(part.language || "Code")}</span><button type="button" data-copy-code-index="${index}">Copy code</button></span><pre><code>${code}</code></pre></span>`;
  }).join("");
}

function isLongTextMessage(message) {
  if (!message || message.type) return false;
  const text = String(message.text || "");
  return text.length > 1000 || text.split("\n").length > 14;
}

// Built once: creating an Intl.DateTimeFormat per message made long chats slow to draw.
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dayYearFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

function formatTime(value) {
  return timeFormat.format(new Date(value));
}

// The day a message belongs to turns at 06:00 (SC-51, SelfChatAppCore.chatDayOf).
function formatDay(value) {
  const date = SelfChatAppCore.chatDayDate(value);
  const today = SelfChatAppCore.chatDayDate();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return (date.getFullYear() !== today.getFullYear() ? dayYearFormat : dayFormat).format(date);
}

function formatSidebarTime(value) {
  return SelfChatAppCore.chatDayOf(value) === SelfChatAppCore.chatDayOf()
    ? formatTime(value)
    : dayFormat.format(SelfChatAppCore.chatDayDate(value));
}

function scrollToBottom() {
  elements.messageStage.scrollTop = elements.messageStage.scrollHeight;
}

const sendTextMessage = SelfChatAppCore.createTextSendController({
  getInput: () => elements.messageInput.value,
  setInput(value) {
    elements.messageInput.value = value;
    state.drafts[state.activeChatId] = value;
    resizeComposer();
    updateComposerState();
  },
  getChatId: () => state.activeChatId,
  getExtra: () => ({ ...replyFields(), ...rambleFields() }),
  createId: uid,
  now: () => new Date().toISOString(),
  async persist(message, remainingText) {
    clearTimeout(draftSaveTimer);
    state.messages.push(message);
    state.drafts[message.chatId] = remainingText;
    await saveState();
  },
  onSaved(message) {
    if (message.replyToId && message.replyToId === pendingReplyId) cancelReply();
    insertMessageElement(message, { scroll: true });
    renderChats();
    elements.messageInput.focus();
  },
  onFailure(error) {
    state.drafts[state.activeChatId] = elements.messageInput.value;
    showToast(error?.code === "UNREACHABLE" ? "SelfChat server is not reachable — message not saved, your text is still here" : "Message not saved — your text is still here", 6000);
    elements.messageInput.focus();
  }
});

// Cloud mode (spec items 4 and 5): a message shows at once with a clock and waits in this device's
// send queue (it survives closing the app). It is sent with its own change ID, so a retry can never
// store it twice; the clock becomes a tick only when the cloud confirms it stored that message.
// With no connection it waits and sends by itself when the connection returns. If the cloud
// refuses it, it leaves the screen and goes back to the composer with the reason.
async function sendTextWithClock() {
  const raw = elements.messageInput.value;
  const text = raw.trim();
  if (!text) return false;
  const chatId = state.activeChatId;
  const message = { id: uid(), chatId, text, createdAt: new Date().toISOString(), editedAt: null, ...(replyFields() || {}), ...rambleFields() };
  clearTimeout(draftSaveTimer);
  elements.messageInput.value = "";
  state.drafts[chatId] = "";
  resizeComposer();
  updateComposerState();
  if (message.replyToId && message.replyToId === pendingReplyId) cancelReply();
  await queueSend(message);
  elements.messageInput.focus();
  return true;
}

// Puts one message (and its files) in the send queue, shows it with a clock, and starts sending.
async function queueSend(message, files = []) {
  const ops = [
    ...files.map(file => ({ op: "attachment", value: { id: file.id, hash: file.hash, name: file.name, type: file.type, size: file.size, addedAt: message.createdAt } })),
    { op: "put", store: "messages", value: message }
  ];
  const item = { id: message.id, clientId: `send:${message.id}`, origin: tabId, ops, files, chatId: message.chatId, queuedAt: new Date().toISOString() };
  // SC-54: with SelfChat closed, the service worker sends this message; it then also sets its reminder.
  if (isTodoChat(message.chatId)) [item.reminder] = SelfChatAppCore.todoReminders([message]);
  files.forEach(file => outboxFiles.set(file.id, file));
  pendingSends.set(message.id, structuredClone(message));
  state.messages.push(message);
  insertMessageElement(message, { scroll: true });
  renderChats();
  renderDataStatus();
  try {
    await SelfChatDevice.outboxPut(item);
  } catch (error) {
    // The device cannot keep it (storage full or blocked): it still sends now, but closing the
    // app before the tick would lose it, so the close warning stays on.
    console.warn("Send queue could not be saved on this device", error);
  }
  void runOutbox();
}

// Messages still waiting from an earlier visit come back on screen with their clock.
async function restoreOutbox() {
  let items = [];
  try { items = await SelfChatDevice.outboxAll(); } catch (_) { return; }
  const stored = new Set(persistedState.messages.map(message => message.id));
  items.forEach(item => {
    if (item.refused) return;
    const message = item.ops.find(op => op.op === "put" && op.store === "messages")?.value;
    if (!message) return;
    (item.files || []).forEach(file => outboxFiles.set(file.id, file));
    if (stored.has(message.id)) return; // stored already; the queue confirms it and lets it go
    pendingSends.set(message.id, structuredClone(message));
    if (!state.messages.some(existing => existing.id === message.id)) state.messages.push(structuredClone(message));
  });
}

let outboxRunning = null;
let outboxAgain = false;
let outboxRetryTimer = null;
let outboxDelay = 5000;
function runOutbox() {
  if (!CLOUD_MODE || appBlocked) return Promise.resolve();
  if (outboxRunning) {
    outboxAgain = true;
    return outboxRunning;
  }
  clearTimeout(outboxRetryTimer);
  outboxRunning = (async () => {
    do {
      outboxAgain = false;
      let result;
      try {
        result = await SelfChatDevice.flushOutbox({
          uploadFile: blob => cloudCall(cloud => cloud.uploadFile(blob)),
          commit: item => {
            const run = commitQueue.then(() => sendOps(item.ops, { clientId: item.clientId, origin: item.origin }));
            commitQueue = run.catch(() => {});
            return run;
          },
          onSent: item => markStored(item.id),
          onRefused: item => returnRefused(item)
        });
      } catch (error) {
        console.warn("Send queue failed", error);
        result = { waiting: true };
      }
      if (result.waiting) {
        outboxRetryTimer = setTimeout(() => void runOutbox(), outboxDelay);
        outboxDelay = Math.min(outboxDelay * 2, 60000);
        void askBackgroundSend();
      } else outboxDelay = 5000;
    } while (outboxAgain);
    await returnRefusedFiles();
  })().finally(() => { outboxRunning = null; });
  return outboxRunning;
}

// Android: the service worker sends what is still waiting when the connection returns, even with
// SelfChat closed (Background Sync). Elsewhere the queue sends when SelfChat is next open.
async function askBackgroundSend() {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.sync?.register("selfchat-outbox");
  } catch (_) {}
}

// The cloud stored it: the clock becomes ticks.
function markStored(id) {
  if (!pendingSends.has(id)) return;
  pendingSends.delete(id);
  updateMessageMeta(id);
  renderDataStatus();
  if (queuedEdits.has(id)) scheduleQueuedEdits();
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(() => saveState().catch(() => {}), 400);
}

function updateMessageMeta(id) {
  const message = state.messages.find(item => item.id === id);
  if (!message) return;
  document.querySelectorAll(`[data-message-id="${CSS.escape(id)}"] .message-meta`).forEach(meta => { meta.innerHTML = messageMetaHtml(message); });
}

// The cloud refused this exact message: it leaves the screen and its text goes back to the
// composer (or to its chat's draft). Files go back to the file tray when their chat is open.
async function returnRefused(item) {
  const message = item.ops.find(op => op.op === "put" && op.store === "messages")?.value;
  if (!message) return SelfChatDevice.outboxDelete(item.id);
  pendingSends.delete(message.id);
  state.messages = state.messages.filter(existing => existing.id !== message.id);
  removeMessageElements([message.id]);
  renderChats();
  const reason = item.refused?.message || "The cloud refused it.";
  if (message.type === "image" || message.type === "file") {
    showToast(`A file was not sent: ${reason} It is back in the file tray of its chat.`, 8000);
    return; // returnRefusedFiles puts it back once its chat is open
  }
  const chatId = message.chatId;
  if (message.type === "sticker") showToast(`Sticker not sent: ${reason}`, 6000);
  else {
    const text = message.text || "";
    if (state.activeChatId === chatId) {
      const current = elements.messageInput.value;
      elements.messageInput.value = current ? `${text}\n${current}` : text;
      state.drafts[chatId] = elements.messageInput.value;
      resizeComposer();
      updateComposerState();
    } else state.drafts[chatId] = state.drafts[chatId] ? `${text}\n${state.drafts[chatId]}` : text;
    if (item.refused?.code === "RECORD_TOO_LARGE") void offerTooLongAsFile(text, chatId);
    else showToast(`Message not sent: ${reason} Its text is back in the box.`, 8000);
    void saveState().catch(() => {});
  }
  await SelfChatDevice.outboxDelete(item.id).catch(() => {});
}

async function returnRefusedFiles() {
  if (!CLOUD_MODE || globalViewOpen) return;
  let items = [];
  try { items = await SelfChatDevice.outboxAll(); } catch (_) { return; }
  for (const item of items) {
    if (!item.refused || item.chatId !== state.activeChatId) continue;
    const message = item.ops.find(op => op.op === "put" && op.store === "messages")?.value;
    (item.files || []).forEach(file => {
      outboxFiles.delete(file.id);
      pendingImages.push({ id: uid(), file: new File([file.blob], file.name || "file", { type: file.type || file.blob.type }), url: String(file.type || "").startsWith("image/") ? URL.createObjectURL(file.blob) : null });
    });
    if (message?.stickerId) pendingPictureSticker = message.stickerId;
    if (message?.caption && !elements.messageInput.value.includes(message.caption)) {
      elements.messageInput.value = elements.messageInput.value ? `${message.caption}\n${elements.messageInput.value}` : message.caption;
      resizeComposer();
    }
    await SelfChatDevice.outboxDelete(item.id).catch(() => {});
  }
  renderPendingImages();
}

async function offerTooLongAsFile(text, chatId) {
  const kb = Math.ceil(new Blob([text]).size / 1024);
  if (!await requestConfirmation({
    title: "Message too long to send",
    message: `This message is ${kb} KB; one message can be at most 100 KB. Its text is back in the box. Send it as a text file attachment instead?`,
    confirmLabel: "Send as file"
  })) return;
  if (state.activeChatId !== chatId) return showToast("Open the chat again to send it as a file", 5000);
  await sendAttachments([new File([text], `message-${new Date().toISOString().slice(0, 10)}.txt`, { type: "text/plain" })]);
  if (elements.messageInput.value.startsWith(text)) {
    elements.messageInput.value = elements.messageInput.value.slice(text.length).replace(/^\n+/, "");
    state.drafts[chatId] = elements.messageInput.value;
    resizeComposer();
    updateComposerState();
  }
}

function sendMessage() {
  if (globalViewOpen) return false;
  return CLOUD_MODE ? sendTextWithClock() : sendTextMessage();
}

async function sendSticker(stickerId) {
  if (globalViewOpen) return;
  if (!allStickers().some(sticker => sticker.id === stickerId)) return;
  const message = { id: uid(), chatId: state.activeChatId, type: "sticker", stickerId, createdAt: new Date().toISOString(), editedAt: null, ...replyFields(), ...rambleFields() };
  if (CLOUD_MODE) {
    closeStickerPanel();
    cancelReply();
    await queueSend(message);
    elements.messageInput.focus();
    return;
  }
  state.messages.push(message);
  try {
    await saveState();
  } catch (_) {
    state.messages = state.messages.filter(item => item.id !== message.id);
    return showToast("Sticker not saved", 5000);
  }
  closeStickerPanel();
  cancelReply();
  insertMessageElement(message, { scroll: true });
  renderChats();
  elements.messageInput.focus();
}

async function sendAttachments(files, caption = "") {
  if (globalViewOpen) return;
  const batch = SelfChatAppCore.createAttachmentBatch(files, {
    chatId: state.activeChatId, caption, reply: replyFields(), createId: uid, now: Date.now, stickerId: pendingPictureSticker
  });
  if (!batch.messages.length) return showToast("Choose a file");
  const tie = rambleFields();
  batch.messages.forEach(message => Object.assign(message, tie));
  if (CLOUD_MODE) return queueAttachments(batch);
  const addedMessageIds = batch.messages.map(message => message.id);
  try {
    for (const attachment of batch.attachments) await uploadAttachment(attachment);
  } catch (_) {
    return showToast("Files not sent — they are still ready to send", 5000);
  }
  state.messages.push(...batch.messages);
  state.drafts[state.activeChatId] = "";
  try {
    await saveState();
  } catch (_) {
    showToast("Files not sent — they are still ready to send", 5000);
    return;
  }
  clearPendingImages();
  elements.messageInput.value = "";
  resizeComposer();
  updateComposerState();
  closeStickerPanel();
  cancelReply();
  addedMessageIds.map(id => state.messages.find(message => message.id === id)).filter(Boolean).forEach(message => insertMessageElement(message, { scroll: true }));
  renderChats();
  elements.messageInput.focus();
  showToast(batch.attachments.length === 1 ? "File sent" : `${batch.attachments.length} files sent`);
}

// Cloud mode: the pictures of one send are one message (SC-40), every other file its own message;
// each goes in the send queue with all its files and shows at once with a clock.
async function queueAttachments(batch) {
  let files;
  try {
    files = await Promise.all(batch.attachments.map(async attachment => {
      const blob = attachment.blob;
      return { id: attachment.id, hash: await SelfChatCloud.sha256Hex(blob), name: String(attachment.name || "").slice(0, 300), type: String(blob?.type || "application/octet-stream").slice(0, 200), size: blob.size, blob };
    }));
  } catch (_) {
    return showToast("Files not sent — they could not be read; they are still ready to send", 6000);
  }
  clearPendingImages();
  elements.messageInput.value = "";
  state.drafts[state.activeChatId] = "";
  resizeComposer();
  updateComposerState();
  closeStickerPanel();
  cancelReply();
  for (const message of batch.messages) {
    const fileIds = new Set(message.type === "image" ? SelfChatAppCore.messageImages(message).map(picture => picture.imageId) : [message.attachmentId]);
    await queueSend(message, files.filter(file => fileIds.has(file.id)));
  }
  elements.messageInput.focus();
}

function stageAttachments(files) {
  if (globalViewOpen) return showToast("Open a chat to add files", 3500);
  const attachments = [...files].filter(Boolean);
  if (!attachments.length) return showToast("Choose a file");
  attachments.forEach(file => pendingImages.push({ id: uid(), file, url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null }));
  renderPendingImages();
  closeStickerPanel();
  elements.messageInput.focus();
}

const pendingHasPicture = () => pendingImages.some(item => String(item.file.type || "").startsWith("image/"));

function renderPendingImages() {
  if (!pendingHasPicture()) pendingPictureSticker = null;
  elements.imagePreviewTray.hidden = pendingImages.length === 0;
  elements.imagePreviewTitle.textContent = pendingImages.length === 1 ? "File ready to send" : `${pendingImages.length} files ready to send`;
  elements.imagePreviewList.innerHTML = pendingImages.map(item => item.url
    ? `<div class="pending-image"><button class="pending-open" type="button" data-open-pending="${item.id}" title="See it big"><img src="${item.url}" alt="${escapeHtml(item.file.name || "Pasted image")}"></button><button type="button" data-remove-pending-image="${item.id}" aria-label="Remove file" title="Remove file">×</button></div>`
    : `<div class="pending-file"><button class="pending-open" type="button" data-open-pending="${item.id}" title="See its name and size"><strong>${escapeHtml(item.file.name || "Pasted file")}</strong><small>${escapeHtml(formatFileSize(item.file.size))}</small></button><button type="button" data-remove-pending-image="${item.id}" aria-label="Remove file" title="Remove file">×</button></div>`).join("")
    + pendingStickerHtml();
  hydrateImages(imageRenderToken, null, elements.imagePreviewList);
  updateComposerState();
  // The tray changed under the open viewer (a paste, or a send that finished): new arrows, or nothing left to show.
  if (viewerPendingId && !openPendingViewer(viewerPendingId)) elements.imageViewerDialog.close();
}

function pendingStickerHtml() {
  const sticker = pendingPictureSticker ? allStickers().find(item => item.id === pendingPictureSticker) : null;
  return sticker ? `<div class="pending-sticker" title="Sticker on these pictures: ${escapeHtml(sticker.label)}">${stickerArtHtml(sticker)}<button type="button" data-remove-pending-sticker aria-label="Remove sticker" title="Remove sticker">×</button></div>` : "";
}

function clearPendingImages() {
  pendingImages.forEach(image => { if (image.url) URL.revokeObjectURL(image.url); });
  pendingImages = [];
  pendingPictureSticker = null;
  renderPendingImages();
}

function updateComposerState() {
  elements.sendButton.disabled = !elements.messageInput.value.trim() && pendingImages.length === 0;
  const tie = rambleFields().ramble;
  const placeholder = pendingImages.length ? "Add a caption" : tie ? `About ${SelfChatAppCore.rambleTagText(tie)}` : "Type a message";
  if (elements.messageInput.placeholder !== placeholder) {
    elements.messageInput.placeholder = placeholder;
    // A long one takes two lines in a narrow window; the box follows it both ways (SC-65).
    resizeComposer();
  }
}

// SC-35: text that looks like a password or key asks first. An ordinary message takes no extra
// step: the check is a few regular expressions, and the send starts in the same task as the key press.
async function confirmSecretSave(returnFocus = elements.messageInput) {
  const ok = await requestConfirmation({ ...SelfChatAppCore.SECRET_WARNING });
  returnFocus?.focus();
  return ok;
}

async function submitComposer() {
  if (pendingImages.length) {
    if (SelfChatAppCore.needsSecretWarning(elements.messageInput.value) && !await confirmSecretSave()) return;
    if (!pendingImages.length) return;
    const files = pendingImages.map(image => image.file);
    await sendAttachments(files, elements.messageInput.value.trim());
    return;
  }
  if (SelfChatAppCore.isDashDividerText(elements.messageInput.value)) return sendDivider({ typed: true });
  if (SelfChatAppCore.needsSecretWarning(elements.messageInput.value) && !await confirmSecretSave()) return;
  sendMessage();
}

function closeStickerPanel() {
  elements.stickerPanel.hidden = true;
  elements.stickerButton.setAttribute("aria-expanded", "false");
  stickerTargetMessageId = null;
  elements.stickerPanelTitle.textContent = "Stickers";
}

// SC-41: the sticker panel opened from a picture message's menu puts the pick on that message.
function openStickerPanelFor(messageId) {
  stickerTargetMessageId = messageId;
  elements.stickerPanel.hidden = false;
  elements.stickerButton.setAttribute("aria-expanded", "true");
  elements.stickerPanelTitle.textContent = "Sticker for this picture";
  elements.stickerGrid.querySelector("button")?.focus();
}

// Puts a sticker on a picture message, changes it, or (null) takes it off. An edit: it needs a
// connection and a stored message (no clock).
async function setPictureSticker(messageId, stickerId) {
  const message = state.messages.find(item => item.id === messageId);
  if (message?.type !== "image") return false;
  if (pendingSends.has(messageId)) {
    showToast("This message is still waiting to be stored (clock). Add the sticker once it has its tick.", 5000);
    return false;
  }
  if ((message.stickerId || null) === (stickerId || null)) return true;
  const before = structuredClone(message);
  if (stickerId) message.stickerId = stickerId;
  else delete message.stickerId;
  message.updatedAt = new Date().toISOString();
  try {
    await saveState();
  } catch (_) {
    Object.keys(message).forEach(key => delete message[key]);
    Object.assign(message, before);
    showToast(stickerId ? "Sticker not added (it needs a connection)" : "Sticker not removed (it needs a connection)", 5000);
    return false;
  }
  renderMessages({ scroll: "preserve" });
  showToast(stickerId ? "Sticker added" : "Sticker removed", 1800);
  return true;
}

async function pickSticker(stickerId) {
  if (stickerTargetMessageId) {
    const target = stickerTargetMessageId;
    closeStickerPanel();
    await setPictureSticker(target, stickerId);
    return;
  }
  // Pictures wait in the tray: the sticker goes with them (SC-41); before, it was sent on its own.
  if (pendingHasPicture() && allStickers().some(sticker => sticker.id === stickerId)) {
    pendingPictureSticker = stickerId;
    closeStickerPanel();
    renderPendingImages();
    elements.messageInput.focus();
    return;
  }
  await sendSticker(stickerId);
}

function renderStickerGrid() {
  stickerGridObjectUrls.forEach(url => URL.revokeObjectURL(url));
  stickerGridObjectUrls = [];
  elements.stickerGrid.innerHTML = allStickers().map(sticker => sticker.imageId
    ? `<button class="sticker-choice sticker-image-choice" type="button" data-sticker-id="${escapeHtml(sticker.id)}" aria-label="Send ${escapeHtml(sticker.label)}" title="${escapeHtml(sticker.label)}"><img data-image-id="${escapeHtml(sticker.imageId)}" alt="" hidden><span class="sticker-choice-fallback">…</span></button>`
    : `<button class="sticker-choice sticker-${sticker.tone}" type="button" data-sticker-id="${escapeHtml(sticker.id)}" aria-label="Send ${escapeHtml(sticker.label)}" title="${escapeHtml(sticker.label)}"><span class="sticker-emoji">${escapeHtml(sticker.emoji)}</span>${sticker.caption ? `<span class="sticker-caption">${escapeHtml(sticker.caption)}</span>` : ""}</button>`).join("");
  hydrateStickerGridImages();
}

async function hydrateStickerGridImages() {
  await Promise.all([...elements.stickerGrid.querySelectorAll("[data-image-id]")].map(async image => {
    const record = await getImage(image.dataset.imageId).catch(() => null);
    if (!record?.blob || !image.isConnected) return;
    const url = URL.createObjectURL(record.blob);
    stickerGridObjectUrls.push(url);
    image.addEventListener("load", () => {
      image.hidden = false;
      if (image.nextElementSibling) image.nextElementSibling.hidden = true;
    }, { once: true });
    image.src = url;
  }));
}

function resetStickerCreator() {
  if (pendingStickerUrl) URL.revokeObjectURL(pendingStickerUrl);
  pendingStickerImage = null;
  pendingStickerUrl = null;
  elements.stickerImageInput.value = "";
  elements.stickerNameInput.value = "";
  elements.stickerImagePreview.removeAttribute("src");
  elements.stickerImagePreview.hidden = true;
  elements.stickerImagePlaceholder.hidden = false;
  elements.stickerImageChange.hidden = true;
  elements.saveStickerButton.disabled = true;
  elements.stickerImageDropzone.classList.remove("has-image");
}

function stageStickerImage(file) {
  if (!file?.type?.startsWith("image/")) return showToast("Choose an image file");
  if (pendingStickerUrl) URL.revokeObjectURL(pendingStickerUrl);
  pendingStickerImage = file;
  pendingStickerUrl = URL.createObjectURL(file);
  elements.stickerImagePreview.src = pendingStickerUrl;
  elements.stickerImagePreview.hidden = false;
  elements.stickerImagePlaceholder.hidden = true;
  elements.stickerImageChange.hidden = false;
  elements.saveStickerButton.disabled = false;
  elements.stickerImageDropzone.classList.add("has-image");
  if (!elements.stickerNameInput.value.trim()) elements.stickerNameInput.value = (file.name || "My sticker").replace(/\.[^.]+$/, "").slice(0, 40);
}

async function selectChat(id, messageId = null) {
  if (!state.chats.some(chat => chat.id === id)) return;
  showConversationPane();
  globalViewOpen = false;
  localStorage.removeItem(GLOBAL_VIEW_KEY);
  clearPendingImages();
  cancelReply();
  const previousActiveId = state.activeChatId;
  if (splitChatId === id && previousActiveId !== id) splitChatId = previousActiveId;
  state.activeChatId = id;
  if (splitChatId) splitChatId = SelfChatAppCore.resolveSplitChatId(state.chats, state.activeChatId, splitChatId);
  persistSplitView();
  elements.messageSearchInput.value = "";
  elements.messageTypeFilter.value = "all";
  elements.messageTagFilter.value = "";
  elements.messageDateFrom.value = "";
  elements.messageDateTo.value = "";
  elements.messageSearchPanel.hidden = true;
  closeStickerPanel();
  selectedMessageIds.clear();
  selectedImageIds.clear();
  selectionAnchorMessageId = null;
  pinnedMessageIndex = 0;
  focusedMessageId = messageId;
  rememberActiveChat();
  elements.messageInput.value = state.drafts[id] || "";
  resizeComposer();
  updateComposerState();
  render();
  elements.messageInput.focus();
  void returnRefusedFiles();
}

function resizeComposer() {
  elements.messageInput.style.height = "auto";
  elements.messageInput.style.height = `${Math.min(elements.messageInput.scrollHeight, 160)}px`;
}

function showToast(text, duration = 1800, action = null) {
  elements.toast.replaceChildren();
  const label = document.createElement("span");
  label.textContent = text;
  elements.toast.append(label);
  elements.toast.classList.toggle("with-action", Boolean(action));
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.addEventListener("click", async () => {
      button.disabled = true;
      clearTimeout(showToast.timer);
      await action.run();
      elements.toast.classList.remove("show", "with-action");
    }, { once: true });
    elements.toast.append(button);
  }
  elements.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => elements.toast.classList.remove("show", "with-action"), duration);
}

function requestConfirmation({ title, message, confirmLabel = "Continue", cancelLabel = "Cancel" }) {
  if (confirmationResolver) confirmationResolver(false);
  elements.confirmationTitle.textContent = title;
  elements.confirmationMessage.textContent = message;
  elements.confirmActionButton.textContent = confirmLabel;
  $("#cancelConfirmationButton").textContent = cancelLabel;
  elements.confirmationDialog.showModal();
  return new Promise(resolve => { confirmationResolver = resolve; });
}

function closeContextMenu() {
  elements.contextMenu.hidden = true;
  elements.chatContextMenu.hidden = true;
  contextMessageId = null;
  contextChatId = null;
}

function clearMessageSelection() {
  selectedMessageIds.clear();
  selectedImageIds.clear();
  selectionAnchorMessageId = null;
  updateSelectionUi();
}

async function deleteMessagesWithUndo(messageIds) {
  const ids = [...new Set(messageIds)];
  const token = SelfChatAppCore.moveMessagesToTrash(state, ids, new Date().toISOString());
  if (!token) return;
  try {
    await saveState({ deletes: { messages: token.messages.map(message => message.id) } });
    selectedMessageIds.clear();
    selectedImageIds.clear();
    removeMessageElements(ids);
    updateSelectionUi();
    renderChats();
    renderPinnedMessageBanner();
    updateSavedMessageCount();
    ids.forEach(updateReplyPreviews);
    showToast(`${token.messages.length} message${token.messages.length === 1 ? "" : "s"} moved to Trash`, 6000, {
      label: "Undo",
      run: async () => {
        try {
          const restored = SelfChatAppCore.undoMessagesToTrash(state, token);
          await saveState({ deletes: { trash: token.messages.map(message => `message:${message.id}`) } });
          restored.forEach(message => insertMessageElement(message));
          renderChats();
          renderPinnedMessageBanner();
          updateSavedMessageCount();
          ids.forEach(updateReplyPreviews);
          showToast(`${restored.length} message${restored.length === 1 ? "" : "s"} restored`);
        } catch (_) { showToast("Undo could not be saved", 5000); }
      }
    });
  } catch (_) { showToast("Messages could not be moved to Trash", 5000); }
}

function deleteSelectedMessages() {
  return deleteMessagesWithUndo(selectedActionMessageIds());
}

function openMoveDialog(messageIds) {
  selectedMessageIds = new Set(messageIds.filter(id => state.messages.some(message => message.id === id)));
  selectedImageIds.clear();
  if (!selectedMessageIds.size) return;
  pendingMoveMessageIds = [...selectedMessageIds];
  const count = selectedMessageIds.size;
  elements.moveTitle.textContent = count === 1 ? "Move message" : `Move ${count} messages`;
  // SC-61: the chats in the order of the chat list, without the one the messages are in
  // (messages of several chats, picked in All Messages, can go to any chat).
  const fromChatIds = new Set(state.messages.filter(message => selectedMessageIds.has(message.id)).map(message => message.chatId));
  const destinations = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages)
    .filter(chat => fromChatIds.size > 1 || !fromChatIds.has(chat.id));
  elements.moveDestination.innerHTML = destinations.map(chatOptionHtml).join("") || '<option value="">No other chat</option>';
  elements.confirmMoveButton.disabled = !destinations.length;
  elements.confirmMoveButton.textContent = "Move";
  elements.moveDialog.showModal();
}

function trashLabel(item) {
  const payload = item.payload || {};
  if (item.entityType === "chat") return payload.chat?.name || "Deleted chat";
  const message = payload.message;
  if (!message) return "Deleted message";
  if (message.type === "divider") return "Batch divider";
  if (message.type === "image") return message.caption || message.imageName || "Photo";
  if (message.type === "sticker") return "Sticker";
  return message.text || "Message";
}

function renderTrash() {
  const items = [...(state.trash || [])].sort((a, b) => (b.deletedAt || "").localeCompare(a.deletedAt || ""));
  elements.trashCount.textContent = String(items.length);
  elements.trashList.innerHTML = items.length ? items.map(item => {
    const payload = item.payload || {};
    const originalChatId = payload.originalChatId || payload.message?.chatId;
    const originalChat = state.chats.find(chat => chat.id === originalChatId);
    const detail = item.entityType === "chat"
      ? `${(payload.messages || []).length} message${(payload.messages || []).length === 1 ? "" : "s"} · deleted ${formatDay(item.deletedAt)}`
      : `${originalChat ? `From ${originalChat.name}` : "Original chat unavailable · restore to Unsorted"} · deleted ${formatDay(item.deletedAt)}`;
    return `<div class="trash-row" data-trash-id="${escapeHtml(item.id)}">
      <span class="trash-row-copy"><strong>${escapeHtml(trashLabel(item))}</strong><span>${escapeHtml(detail)}</span></span>
      <span class="trash-actions"><button type="button" data-trash-action="restore">${item.entityType === "message" && !originalChat ? "Restore to Unsorted" : "Restore"}</button></span>
    </div>`;
  }).join("") : '<p class="trash-empty">Trash is empty.</p>';
}

elements.composer.addEventListener("submit", event => { event.preventDefault(); submitComposer(); });
// SC-56: a tap on Send leaves the focus in the typing box; losing it closed the phone's keyboard,
// which opened again a moment later, and the whole page jumped twice.
elements.sendButton.addEventListener("mousedown", event => event.preventDefault());
elements.confirmationForm.addEventListener("submit", event => {
  event.preventDefault();
  const resolve = confirmationResolver;
  confirmationResolver = null;
  elements.confirmationDialog.close();
  resolve?.(true);
});
$("#cancelConfirmationButton").addEventListener("click", () => {
  const resolve = confirmationResolver;
  confirmationResolver = null;
  elements.confirmationDialog.close();
  resolve?.(false);
});
elements.confirmationDialog.addEventListener("cancel", event => {
  event.preventDefault();
  $("#cancelConfirmationButton").click();
});
elements.messageInput.addEventListener("input", () => {
  resizeComposer();
  updateComposerState();
  state.drafts[state.activeChatId] = elements.messageInput.value;
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(() => saveState().catch(() => showToast("Draft could not be saved", 4000)), 400);
});
elements.messageInput.addEventListener("keydown", event => {
  if (event.key === "ArrowUp" && !elements.messageInput.value && !pendingImages.length && !event.isComposing) {
    const lastEditable = [...messagesFor()].reverse().find(message => message.type !== "sticker" && message.type !== "divider");
    if (lastEditable) {
      event.preventDefault();
      startInlineMessageEdit(lastEditable.id);
    }
    return;
  }
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submitComposer();
  }
});
elements.imageButton.addEventListener("click", () => elements.imageInput.click());
elements.dividerButton.addEventListener("click", () => { void sendDivider(); });
elements.imageInput.addEventListener("change", () => {
  stageAttachments(elements.imageInput.files);
  elements.imageInput.value = "";
});
document.addEventListener("paste", event => {
  const itemFiles = [...(event.clipboardData?.items || [])]
    .filter(item => item.kind === "file")
    .map(item => item.getAsFile())
    .filter(Boolean);
  const files = itemFiles.length ? itemFiles : [...(event.clipboardData?.files || [])];
  if (!files.length) return;
  event.preventDefault();
  if (elements.stickerDialog.open) {
    stageStickerImage(files.find(file => file.type.startsWith("image/")));
    return;
  }
  stageAttachments(files);
});
elements.imagePreviewList.addEventListener("click", event => {
  if (event.target.closest("[data-remove-pending-sticker]")) {
    pendingPictureSticker = null;
    renderPendingImages();
    elements.messageInput.focus();
    return;
  }
  const button = event.target.closest("[data-remove-pending-image]");
  if (!button) {
    const open = event.target.closest("[data-open-pending]");
    if (open) openPendingViewer(open.dataset.openPending);
    return;
  }
  const image = pendingImages.find(item => item.id === button.dataset.removePendingImage);
  if (image?.url) URL.revokeObjectURL(image.url);
  pendingImages = pendingImages.filter(item => item !== image);
  renderPendingImages();
  elements.messageInput.focus();
});
$("#clearImagePreviews").addEventListener("click", () => {
  clearPendingImages();
  elements.messageInput.focus();
});
let dragDepth = 0;
document.addEventListener("dragenter", event => {
  if (![...event.dataTransfer.types].includes("Files")) return;
  event.preventDefault();
  if (globalViewOpen) return;
  if (elements.stickerDialog.open) return;
  dragDepth += 1;
  elements.dropOverlay.hidden = false;
});
document.addEventListener("dragover", event => {
  if (![...event.dataTransfer.types].includes("Files")) return;
  event.preventDefault();
  if (globalViewOpen) {
    event.dataTransfer.dropEffect = "none";
    return;
  }
  if (elements.stickerDialog.open) return;
  event.dataTransfer.dropEffect = "copy";
});
document.addEventListener("dragleave", event => {
  if (![...event.dataTransfer.types].includes("Files")) return;
  if (elements.stickerDialog.open) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) elements.dropOverlay.hidden = true;
});
document.addEventListener("drop", event => {
  event.preventDefault();
  dragDepth = 0;
  elements.dropOverlay.hidden = true;
  if (globalViewOpen) return showToast("Open a chat to add files", 3500);
  if (elements.stickerDialog.open) {
    stageStickerImage([...event.dataTransfer.files].find(file => file.type.startsWith("image/")));
    return;
  }
  stageAttachments(event.dataTransfer.files);
});
elements.chatList.addEventListener("click", event => {
  if (suppressChatClick) { event.preventDefault(); return; }
  if (event.target.closest("[data-global-view-open]")) {
    elements.chatFilterInput.value = "";
    openGlobalView();
    return;
  }
  const result = event.target.closest("[data-search-message-id]");
  if (result) {
    elements.chatFilterInput.value = "";
    selectChat(result.dataset.searchChatId, result.dataset.searchMessageId);
    return;
  }
  const menuButton = event.target.closest("[data-chat-menu-id]");
  if (menuButton) {
    const rect = menuButton.getBoundingClientRect();
    openChatContextMenu(menuButton.dataset.chatMenuId, rect.right - 160, rect.bottom + 4);
    event.stopPropagation();
    return;
  }
  const rowButton = event.target.closest("[data-chat-open-id]");
  if (rowButton) selectChat(rowButton.dataset.chatOpenId);
});
elements.chatList.addEventListener("contextmenu", event => {
  const row = event.target.closest("[data-chat-id]");
  if (!row) return;
  event.preventDefault();
  openChatContextMenu(row.dataset.chatId, event.clientX, event.clientY);
});
elements.chatList.addEventListener("dragstart", event => {
  const row = event.target.closest("[data-chat-id]");
  if (!row || event.target.closest("[data-chat-menu-id]")) return event.preventDefault();
  draggingChatId = row.dataset.chatId;
  row.classList.add("dragging");
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", draggingChatId);
});
elements.chatList.addEventListener("dragover", event => {
  const row = event.target.closest("[data-chat-id]");
  if (!row || !draggingChatId || row.dataset.chatId === draggingChatId) return;
  const moving = state.chats.find(chat => chat.id === draggingChatId);
  const target = state.chats.find(chat => chat.id === row.dataset.chatId);
  if (!moving || !target || Boolean(moving.pinnedAt) !== Boolean(target.pinnedAt)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  elements.chatList.querySelectorAll(".drag-before, .drag-after").forEach(item => item.classList.remove("drag-before", "drag-after"));
  row.classList.add(event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2 ? "drag-after" : "drag-before");
});
elements.chatList.addEventListener("drop", event => {
  const row = event.target.closest("[data-chat-id]");
  if (!row || !draggingChatId || row.dataset.chatId === draggingChatId) return;
  event.preventDefault();
  const placement = row.classList.contains("drag-after") ? "after" : "before";
  reorderChatTo(draggingChatId, row.dataset.chatId, placement);
});
elements.chatList.addEventListener("dragend", event => {
  event.target.closest("[data-chat-id]")?.classList.remove("dragging");
  elements.chatList.querySelectorAll(".drag-before, .drag-after").forEach(item => item.classList.remove("drag-before", "drag-after"));
  draggingChatId = null;
  suppressChatClick = true;
  setTimeout(() => { suppressChatClick = false; }, 0);
});
elements.chatFilterInput.addEventListener("input", renderChats);
elements.chatFilterInput.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    elements.chatFilterInput.value = "";
    renderChats();
    renderPinnedMessageBanner();
    updateSavedMessageCount();
    showConversationPane();
    elements.messageInput.focus();
  }
  if (event.key === "Enter") {
    const first = elements.chatList.querySelector("[data-global-view-open], [data-chat-id], [data-search-message-id]");
    if (first) { event.preventDefault(); first.click(); }
  }
});

renderStickerGrid();
elements.stickerButton.addEventListener("click", () => {
  if (stickerTargetMessageId) {
    closeStickerPanel();
    return;
  }
  const willOpen = elements.stickerPanel.hidden;
  elements.stickerPanel.hidden = !willOpen;
  elements.stickerButton.setAttribute("aria-expanded", String(willOpen));
});
elements.stickerGrid.addEventListener("click", event => {
  const choice = event.target.closest("[data-sticker-id]");
  if (choice) void pickSticker(choice.dataset.stickerId);
});

$("#createStickerButton").addEventListener("click", () => {
  resetStickerCreator();
  elements.stickerDialog.showModal();
  closeStickerPanel();
  setTimeout(() => elements.stickerImageDropzone.focus(), 40);
});
$("#cancelStickerButton").addEventListener("click", () => elements.stickerDialog.close());
elements.stickerImageDropzone.addEventListener("click", () => elements.stickerImageInput.click());
elements.stickerImageInput.addEventListener("change", () => {
  stageStickerImage(elements.stickerImageInput.files[0]);
  elements.stickerImageInput.value = "";
});
elements.stickerImageDropzone.addEventListener("dragover", event => {
  event.preventDefault();
  event.stopPropagation();
  elements.stickerImageDropzone.classList.add("dragging");
});
elements.stickerImageDropzone.addEventListener("dragleave", () => elements.stickerImageDropzone.classList.remove("dragging"));
elements.stickerImageDropzone.addEventListener("drop", event => {
  event.preventDefault();
  event.stopPropagation();
  elements.stickerImageDropzone.classList.remove("dragging");
  stageStickerImage([...event.dataTransfer.files].find(file => file.type.startsWith("image/")));
});
elements.stickerDialog.addEventListener("close", resetStickerCreator);
elements.stickerForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!pendingStickerImage) return;
  const imageId = uid();
  const label = elements.stickerNameInput.value.trim() || "My sticker";
  elements.saveStickerButton.disabled = true;
  const attachment = { id: imageId, blob: pendingStickerImage, name: pendingStickerImage.name || label };
  try { await uploadAttachment(attachment); }
  catch (_) {
    elements.saveStickerButton.disabled = false;
    return showToast("Could not save the sticker");
  }
  const sticker = { id: `custom-${uid()}`, imageId, label: label.slice(0, 40) };
  state.customStickers.push(sticker);
  try { await saveState(); } catch (_) {
    elements.saveStickerButton.disabled = false;
    return showToast("Could not save the sticker");
  }
  renderStickerGrid();
  elements.stickerDialog.close();
  showToast("Sticker created");
});

function populateEmojiPicker(container, selected, onSelect) {
  container.innerHTML = "";
  EMOJIS.forEach(emoji => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = emoji;
    button.setAttribute("aria-label", `Use ${emoji} icon`);
    button.className = `emoji-choice${emoji === selected ? " selected" : ""}`;
    button.addEventListener("click", () => {
      [...container.children].forEach(choice => choice.classList.toggle("selected", choice === button));
      onSelect(emoji);
    });
    container.append(button);
  });
}

function clearNewChatAvatar() {
  if (pendingNewChatAvatarUrl) URL.revokeObjectURL(pendingNewChatAvatarUrl);
  pendingNewChatAvatar = null;
  pendingNewChatAvatarUrl = null;
  elements.newChatAvatarInput.value = "";
  elements.newChatAvatarPreview.innerHTML = `<span>${escapeHtml(selectedEmoji)}</span>`;
  elements.removeNewChatAvatarButton.hidden = true;
}

async function stageNewChatAvatar(file) {
  if (!file) return;
  try {
    const record = await createAvatarAttachment(file);
    clearNewChatAvatar();
    pendingNewChatAvatar = record;
    pendingNewChatAvatarUrl = URL.createObjectURL(record.blob);
    elements.newChatAvatarPreview.innerHTML = `<img src="${pendingNewChatAvatarUrl}" alt="Selected chat icon">`;
    elements.removeNewChatAvatarButton.hidden = false;
  } catch (error) { showToast(error.message || "That image could not be used", 5000); }
}

function clearAvatarDraftUrl() {
  if (avatarDraftUrl) URL.revokeObjectURL(avatarDraftUrl);
  avatarDraftUrl = null;
}

function renderAvatarDraft() {
  clearAvatarDraftUrl();
  if (avatarDraft?.record) {
    avatarDraftUrl = URL.createObjectURL(avatarDraft.record.blob);
    elements.avatarEditorPreview.innerHTML = `<img src="${avatarDraftUrl}" alt="Selected chat icon">`;
  } else if (avatarDraft?.existingImageId) {
    elements.avatarEditorPreview.innerHTML = `<img data-chat-avatar-image-id="${escapeHtml(avatarDraft.existingImageId)}" alt="" hidden><span>${escapeHtml(avatarDraft.emoji)}</span>`;
    hydrateChatAvatars(elements.avatarEditorPreview);
  } else {
    elements.avatarEditorPreview.innerHTML = `<span>${escapeHtml(avatarDraft?.emoji || "💬")}</span>`;
  }
  elements.removeAvatarImageButton.disabled = !avatarDraft?.record && !avatarDraft?.existingImageId;
}

async function stageAvatarDraft(file) {
  if (!file) return;
  try {
    avatarDraft.record = await createAvatarAttachment(file);
    avatarDraft.existingImageId = null;
    renderAvatarDraft();
  } catch (error) { showToast(error.message || "That image could not be used", 5000); }
}

populateEmojiPicker(elements.emojiPicker, selectedEmoji, emoji => {
  selectedEmoji = emoji;
  if (!pendingNewChatAvatar) elements.newChatAvatarPreview.innerHTML = `<span>${escapeHtml(emoji)}</span>`;
});

$("#newChatButton").addEventListener("click", () => {
  selectedEmoji = EMOJIS[0];
  clearNewChatAvatar();
  populateEmojiPicker(elements.emojiPicker, selectedEmoji, emoji => {
    selectedEmoji = emoji;
    if (!pendingNewChatAvatar) elements.newChatAvatarPreview.innerHTML = `<span>${escapeHtml(emoji)}</span>`;
  });
  elements.chatNameInput.value = "";
  elements.chatDialog.showModal();
  setTimeout(() => elements.chatNameInput.focus(), 40);
});
$("#cancelChatButton").addEventListener("click", () => elements.chatDialog.close());
$("#chooseNewChatAvatarButton").addEventListener("click", () => elements.newChatAvatarInput.click());
elements.newChatAvatarInput.addEventListener("change", () => {
  stageNewChatAvatar(elements.newChatAvatarInput.files[0]);
  elements.newChatAvatarInput.value = "";
});
elements.removeNewChatAvatarButton.addEventListener("click", clearNewChatAvatar);
elements.chatDialog.addEventListener("close", clearNewChatAvatar);
elements.chatForm.addEventListener("submit", async event => {
  event.preventDefault();
  const name = elements.chatNameInput.value.trim();
  if (!name) return;
  const avatar = pendingNewChatAvatar;
  const chat = { id: uid(), name, emoji: selectedEmoji, ...(avatar ? { avatarImageId: avatar.id } : {}), createdAt: new Date().toISOString() };
  if (avatar) {
    try { await uploadAttachment(avatar); }
    catch (_) { return showToast("Chat icon could not be saved", 5000); }
  }
  const previousActiveId = state.activeChatId;
  state.chats.push(chat);
  state.activeChatId = chat.id;
  try { await saveState(); } catch (_) {
    if (state.chats.some(item => item.id === previousActiveId)) state.activeChatId = previousActiveId;
    return showToast("Chat could not be saved", 5000);
  }
  globalViewOpen = false;
  localStorage.removeItem(GLOBAL_VIEW_KEY);
  elements.chatDialog.close();
  showConversationPane();
  render();
  elements.messageInput.focus();
});

$("#messageSearchButton").addEventListener("click", () => {
  if (globalViewOpen) return;
  clearMessageSelection();
  messageSearchIndex = 0;
  elements.messageSearchPanel.hidden = false;
  elements.messageSearchInput.focus();
});
$("#closeMessageSearch").addEventListener("click", () => {
  elements.messageSearchInput.value = "";
  elements.messageTypeFilter.value = "all";
  elements.messageTagFilter.value = "";
  elements.messageDateFrom.value = "";
  elements.messageDateTo.value = "";
  elements.messageSearchPanel.hidden = true;
  messageSearchIndex = 0;
  cancelAnimationFrame(messageSearchFrame);
  refreshMessageSearch();
  elements.messageInput.focus();
});
// Keys typed faster than a redraw collapse into one search per frame.
let messageSearchFrame = 0;
function updateMessageSearch() {
  messageSearchIndex = 0;
  cancelAnimationFrame(messageSearchFrame);
  messageSearchFrame = requestAnimationFrame(refreshMessageSearch);
}
elements.messageSearchInput.addEventListener("input", updateMessageSearch);
elements.messageTypeFilter.addEventListener("change", updateMessageSearch);
elements.messageTagFilter.addEventListener("change", updateMessageSearch);
elements.messageDateFrom.addEventListener("change", updateMessageSearch);
elements.messageDateTo.addEventListener("change", updateMessageSearch);
elements.messageSearchInput.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    $("#closeMessageSearch").click();
  }
  if (event.key === "Enter") {
    event.preventDefault();
    navigateSearch(event.shiftKey ? -1 : 1);
  }
});
elements.previousSearchResult.addEventListener("click", () => navigateSearch(-1));
elements.nextSearchResult.addEventListener("click", () => navigateSearch(1));

function updateChatNotesCharacterCount() {
  elements.chatNotesCharacterCount.textContent = `${elements.chatNotesInput.value.length.toLocaleString()} / 10,000`;
}

function openChatNotesDialog(chatId = state.activeChatId) {
  const chat = state.chats.find(item => item.id === chatId);
  if (!chat) return;
  notesChatId = chat.id;
  elements.chatNotesTitle.textContent = `${chat.name} notes`;
  elements.chatNotesInput.value = chat.note || "";
  updateChatNotesCharacterCount();
  if (elements.optionsDialog.open) elements.optionsDialog.close();
  elements.chatNotesDialog.showModal();
  setTimeout(() => elements.chatNotesInput.focus(), 30);
}

async function saveChatNotes() {
  const chat = state.chats.find(item => item.id === notesChatId);
  if (!chat) return false;
  const before = structuredClone(chat);
  SelfChatAppCore.setChatNote(chat, elements.chatNotesInput.value, new Date().toISOString());
  try {
    await saveState();
    renderChats();
    renderConversation();
    elements.chatNotesDialog.close();
    showToast(chat.note ? "Chat notes saved" : "Chat notes cleared");
    return true;
  } catch (_) {
    Object.keys(chat).forEach(key => delete chat[key]);
    Object.assign(chat, before);
    showToast("Chat notes could not be saved", 5000);
    return false;
  }
}

$("#chatMenuButton").addEventListener("click", () => elements.optionsDialog.showModal());
elements.globalVisibilityButton.addEventListener("click", () => {
  renderGlobalVisibilityManager();
  elements.globalVisibilityDialog.showModal();
});
$("#closeGlobalVisibilityButton").addEventListener("click", () => elements.globalVisibilityDialog.close());
elements.globalVisibilityList.addEventListener("change", event => {
  const input = event.target.closest("[data-global-chat-visibility]");
  if (input) void setGlobalChatHidden(input.dataset.globalChatVisibility, !input.checked);
});
$("#closeOptionsButton").addEventListener("click", () => elements.optionsDialog.close());
$("#pinChatButton").addEventListener("click", () => toggleChatPinned(state.activeChatId));
elements.chatNotesButton.addEventListener("click", () => openChatNotesDialog());
$("#chatNotesOptionsButton").addEventListener("click", () => openChatNotesDialog());
$("#addSectionButton").addEventListener("click", () => {
  elements.optionsDialog.close();
  void addSectionAtEnd();
});
$("#cancelSectionButton").addEventListener("click", () => $("#sectionDialog").close());
$("#sectionDialog").addEventListener("close", () => { sectionDialogId = null; });
$("#sectionForm").addEventListener("submit", async event => {
  event.preventDefault();
  const id = sectionDialogId;
  const name = $("#sectionNameInput").value;
  if (await changeSections((chat, now) => SelfChatAppCore.renameSection(chat, id, name, now), "Section name could not be saved")) $("#sectionDialog").close();
});
function openShortcutsDialog() {
  if ($("#shortcutsDialog").open) return;
  $("#shortcutsDialog").showModal();
}
$("#shortcutsButton").addEventListener("click", () => {
  elements.settingsDialog.close();
  openShortcutsDialog();
});
$("#closeShortcutsButton").addEventListener("click", () => $("#shortcutsDialog").close());
$("#cancelChatNotesButton").addEventListener("click", () => elements.chatNotesDialog.close());
elements.chatNotesInput.addEventListener("input", updateChatNotesCharacterCount);
elements.chatNotesInput.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    elements.chatNotesForm.requestSubmit();
  }
});
elements.chatNotesForm.addEventListener("submit", event => {
  event.preventDefault();
  void saveChatNotes();
});
elements.splitViewButton.addEventListener("click", () => splitChatId ? closeSplitView() : openSplitView());
$("#backToChatsButton").addEventListener("click", () => {
  showChatListPane();
  (elements.chatList.querySelector(".chat-row.active .chat-row-main") || elements.chatFilterInput).focus();
});
// The split pane is not laid out while the window is too narrow for it; put it back at the newest message when it returns.
window.matchMedia("(min-width: 1000px)").addEventListener("change", event => {
  if (event.matches && splitChatId) elements.splitMessageStage.scrollTop = elements.splitMessageStage.scrollHeight;
});
$("#closeSplitViewButton").addEventListener("click", closeSplitView);
$("#openSplitAsPrimaryButton").addEventListener("click", () => openSplitAsPrimary());
$("#splitPrimaryAction").addEventListener("click", () => openSplitAsPrimary());
elements.splitChatSelect.addEventListener("change", () => openSplitView(elements.splitChatSelect.value));
$("#starredMessagesButton").addEventListener("click", () => {
  renderStarredMessages();
  elements.optionsDialog.close();
  elements.starredMessagesDialog.showModal();
});
$("#mediaGalleryButton").addEventListener("click", () => {
  galleryTab = "image";
  renderMediaGallery();
  elements.optionsDialog.close();
  elements.mediaGalleryDialog.showModal();
});
$("#closeMediaGalleryButton").addEventListener("click", () => elements.mediaGalleryDialog.close());
elements.mediaGalleryTabs.addEventListener("click", event => {
  const button = event.target.closest("[data-gallery-tab]");
  if (!button) return;
  galleryTab = button.dataset.galleryTab;
  renderMediaGallery();
});
elements.mediaGalleryContent.addEventListener("click", event => {
  const image = event.target.closest("[data-gallery-message-id]");
  if (image) openImageViewer(image.dataset.galleryMessageId, image.dataset.galleryImageId);
});
function openMessageTitleDialog(message) {
  metadataMessageId = message.id;
  elements.messageTitleInput.value = message.title || "";
  closeContextMenu();
  elements.messageTitleDialog.showModal();
  setTimeout(() => { elements.messageTitleInput.focus(); elements.messageTitleInput.select(); }, 30);
}
function openMessageTagsDialog(message) {
  metadataMessageId = message.id;
  elements.messageTagsInput.value = (message.tags || []).join(", ");
  closeContextMenu();
  elements.messageTagsDialog.showModal();
  setTimeout(() => { elements.messageTagsInput.focus(); elements.messageTagsInput.select(); }, 30);
}
$("#cancelMessageTitleButton").addEventListener("click", () => elements.messageTitleDialog.close());
$("#cancelMessageTagsButton").addEventListener("click", () => elements.messageTagsDialog.close());
elements.messageTitleForm.addEventListener("submit", async event => {
  event.preventDefault();
  const id = metadataMessageId;
  if (await updateMessageMetadata(id, { title: elements.messageTitleInput.value.trim().slice(0, 80) }, "Message title updated")) elements.messageTitleDialog.close();
});
elements.messageTagsForm.addEventListener("submit", async event => {
  event.preventDefault();
  const id = metadataMessageId;
  const tags = SelfChatAppCore.normalizeMessageTags(elements.messageTagsInput.value);
  if (await updateMessageMetadata(id, { tags }, "Message tags updated")) elements.messageTagsDialog.close();
});
[elements.messageTitleDialog, elements.messageTagsDialog].forEach(dialog => dialog.addEventListener("close", () => { metadataMessageId = null; }));
$("#closeStarredMessagesButton").addEventListener("click", () => elements.starredMessagesDialog.close());
elements.starredMessagesList.addEventListener("click", event => {
  const row = event.target.closest("[data-starred-message-id]");
  if (!row) return;
  elements.starredMessagesDialog.close();
  selectChat(state.activeChatId, row.dataset.starredMessageId);
});
$("#openPinnedMessage").addEventListener("click", event => scrollMessageIntoView(event.currentTarget.dataset.pinnedMessageId));
$("#previousPinnedMessage").addEventListener("click", () => navigatePinnedMessage(-1));
$("#nextPinnedMessage").addEventListener("click", () => navigatePinnedMessage(1));
$("#changeChatAvatarButton").addEventListener("click", () => {
  const chat = activeChat();
  avatarDraft = { chatId: chat.id, emoji: chat.emoji || "💬", existingImageId: chat.avatarImageId || null, record: null };
  populateEmojiPicker(elements.avatarEmojiPicker, avatarDraft.emoji, emoji => {
    avatarDraft.emoji = emoji;
    avatarDraft.record = null;
    avatarDraft.existingImageId = null;
    renderAvatarDraft();
  });
  renderAvatarDraft();
  elements.optionsDialog.close();
  elements.avatarDialog.showModal();
  setTimeout(() => elements.avatarEmojiPicker.querySelector(".selected")?.focus(), 40);
});
$("#chooseAvatarImageButton").addEventListener("click", () => elements.avatarImageInput.click());
elements.avatarImageInput.addEventListener("change", () => {
  stageAvatarDraft(elements.avatarImageInput.files[0]);
  elements.avatarImageInput.value = "";
});
elements.removeAvatarImageButton.addEventListener("click", () => {
  avatarDraft.record = null;
  avatarDraft.existingImageId = null;
  renderAvatarDraft();
});
$("#cancelAvatarButton").addEventListener("click", () => elements.avatarDialog.close());
elements.avatarDialog.addEventListener("close", () => {
  clearAvatarDraftUrl();
  elements.avatarImageInput.value = "";
  avatarDraft = null;
});
elements.avatarForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!avatarDraft) return;
  const chat = state.chats.find(item => item.id === avatarDraft.chatId);
  if (!chat) return elements.avatarDialog.close();
  const before = structuredClone(chat);
  const record = avatarDraft.record;
  if (record) {
    try { await uploadAttachment(record); }
    catch (_) { return showToast("Chat icon could not be saved", 5000); }
  }
  chat.emoji = avatarDraft.emoji;
  if (record) chat.avatarImageId = record.id;
  else if (avatarDraft.existingImageId) chat.avatarImageId = avatarDraft.existingImageId;
  else delete chat.avatarImageId;
  chat.updatedAt = new Date().toISOString();
  try { await saveState(); }
  catch (_) {
    Object.keys(chat).forEach(key => delete chat[key]);
    Object.assign(chat, before);
    return showToast("Chat icon could not be saved", 5000);
  }
  elements.avatarDialog.close();
  render();
  elements.messageInput.focus();
  showToast("Chat icon updated");
});
$("#renameChatButton").addEventListener("click", startInlineChatRename);
elements.activeChatNameInput.addEventListener("keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); finishInlineChatRename(); }
  if (event.key === "Escape") { event.preventDefault(); finishInlineChatRename(true); }
});
elements.activeChatNameInput.addEventListener("blur", () => finishInlineChatRename());
$("#deleteChatButton").addEventListener("click", async () => {
  if (state.chats.length === 1) return showToast("Keep at least one chat");
  const chat = activeChat();
  if (chat.id === "unsorted") return showToast("Unsorted is permanent");
  const deletedMessages = state.messages.filter(message => message.chatId === chat.id);
  const priorTrash = state.trash.filter(item => item.id === `chat:${chat.id}`);
  const priorDeletedChat = state.deletedChatIds.includes(chat.id);
  const priorDeletedMessages = state.deletedMessageIds.filter(id => deletedMessages.some(message => message.id === id));
  const draft = state.drafts[chat.id] || "";
  const wasHiddenInGlobalView = hiddenGlobalChatIds.has(chat.id);
  state.trash = state.trash.filter(item => item.id !== `chat:${chat.id}`);
  state.trash.push({
    id: `chat:${chat.id}`, entityType: "chat", entityId: chat.id, deletedAt: new Date().toISOString(),
    payload: { chat: structuredClone(chat), messages: structuredClone(deletedMessages), draft }
  });
  state.deletedChatIds.push(chat.id);
  state.deletedMessageIds.push(...deletedMessages.map(message => message.id));
  state.chats = state.chats.filter(item => item.id !== chat.id);
  state.messages = state.messages.filter(message => message.chatId !== chat.id);
  state.activeChatId = state.chats[0].id;
  try {
    await saveState({ deletes: { chats: [chat.id], messages: deletedMessages.map(message => message.id) } });
  } catch (_) {
    return showToast("Chat could not be moved to Trash", 5000);
  }
  hiddenGlobalChatIds.delete(chat.id);
  await persistGlobalVisibility().catch(() => {});
  elements.optionsDialog.close();
  render();
  showToast("Chat moved to Trash", 6000, {
    label: "Undo",
    run: async () => {
      try {
        state.trash = state.trash.filter(item => item.id !== `chat:${chat.id}`);
        state.trash.push(...priorTrash);
        if (!state.chats.some(item => item.id === chat.id)) state.chats.push(chat);
        const existing = new Set(state.messages.map(message => message.id));
        state.messages.push(...deletedMessages.filter(message => !existing.has(message.id)));
        if (draft) state.drafts[chat.id] = draft;
        state.deletedChatIds = state.deletedChatIds.filter(id => id !== chat.id);
        if (priorDeletedChat) state.deletedChatIds.push(chat.id);
        const deletedIds = new Set(deletedMessages.map(message => message.id));
        state.deletedMessageIds = state.deletedMessageIds.filter(id => !deletedIds.has(id));
        state.deletedMessageIds.push(...priorDeletedMessages);
        state.activeChatId = chat.id;
        await saveState({ deletes: { trash: [`chat:${chat.id}`] } });
        if (wasHiddenInGlobalView) hiddenGlobalChatIds.add(chat.id);
        await persistGlobalVisibility().catch(() => {});
        elements.messageInput.value = draft;
        render();
        showToast("Chat restored");
      } catch (_) { showToast("Undo could not be saved", 5000); }
    }
  });
});

elements.moveForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (elements.confirmMoveButton.disabled) return;
  const targetChatId = elements.moveDestination.value;
  if (!state.chats.some(chat => chat.id === targetChatId)) return;
  elements.confirmMoveButton.disabled = true;
  elements.confirmMoveButton.textContent = "Moving…";
  await moveMessagesToChat(pendingMoveMessageIds, targetChatId);
  elements.moveDialog.close();
});
$("#cancelMoveButton").addEventListener("click", () => elements.moveDialog.close());
elements.moveDialog.addEventListener("close", () => {
  pendingMoveMessageIds = [];
  elements.confirmMoveButton.disabled = false;
  elements.confirmMoveButton.textContent = "Move";
  selectedMessageIds.clear();
  selectedImageIds.clear();
  updateSelectionUi();
});
$("#moveSelectedButton").addEventListener("click", () => openMoveDialog(selectedActionMessageIds()));
$("#retagSelectedButton").addEventListener("click", event => {
  // The picker opens on the day and tag of the first selected message in the chat's order.
  const selected = new Set(selectedActionMessageIds());
  const first = messagesFor().find(message => selected.has(message.id) && message.type !== "divider");
  if (first) openRetagPicker(first.id, event.currentTarget);
});
$("#openSelectedButton").addEventListener("click", () => {
  const message = state.messages.find(item => item.id === selectedActionMessageIds()[0]);
  if (message) selectChat(message.chatId, message.id);
});
$("#copySelectedButton").addEventListener("click", async event => {
  const button = event.currentTarget;
  const count = selectionCount();
  if (selectedImageIds.size > 1 || (selectedImageIds.size && selectedMessageIds.size)) {
    showCopyResult(button, false);
    showToast("Copy multiple images separately; browsers cannot reliably place mixed items on the clipboard", 5000);
    return;
  }
  if (selectedImageIds.size === 1) {
    const imageId = [...selectedImageIds][0];
    if (!await copyFromButton(button, () => copyImageToClipboard(imageId))) showToast("Image could not be copied", 5000);
    return;
  }
  const text = SelfChatAppCore.copySelectedText(state.messages, selectedMessageIds, messagePlainText);
  if (!text) return;
  if (!await copyFromButton(button, () => navigator.clipboard.writeText(text))) showToast("Messages could not be copied", 5000);
  else if (count > 1) showToast(`${count} messages copied`);
});
$("#deleteSelectedButton").addEventListener("click", deleteSelectedMessages);
$("#cancelSelectionButton").addEventListener("click", clearMessageSelection);
$("#cancelReplyButton").addEventListener("click", () => { cancelReply(); elements.messageInput.focus(); });

async function renderRecoveryPoints() {
  elements.recoveryStatus.textContent = "Loading recovery points…";
  elements.recoveryList.innerHTML = "";
  const snapshots = await getRecoverySnapshots().catch(() => null);
  if (!snapshots) {
    elements.recoveryStatus.textContent = "Recovery points are unavailable while the SelfChat server is unreachable.";
    return;
  }
  const recent = snapshots.slice(0, 8);
  elements.recoveryStatus.textContent = recent.length
    ? `Keeping one recovery point per day for up to ${MAX_RECOVERY_SNAPSHOTS} days.`
    : "Your first daily recovery point will appear after the next content change.";
  elements.recoveryList.innerHTML = recent.map(snapshot => {
    const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(snapshot.createdAt));
    const counts = `${snapshot.messageCount} message${snapshot.messageCount === 1 ? "" : "s"} · ${snapshot.chatCount} chat${snapshot.chatCount === 1 ? "" : "s"}${snapshot.label === "Before restore" ? " · before restore" : ""}`;
    return `<div class="recovery-row"><span><strong>${escapeHtml(date)}</strong><small>${escapeHtml(counts)}</small></span><button type="button" data-restore-snapshot="${escapeHtml(snapshot.id)}">Restore</button></div>`;
  }).join("");
}

async function renderStorageDiagnostics() {
  await refreshServerStatus();
  const status = serverStatus;
  const attachments = Object.keys(attachmentIndex()).length;
  const lastExport = localStorage.getItem(LAST_EXPORT_KEY);
  const exportText = lastExport ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(lastExport)) : "Never";
  const points = status?.recoveryPoints ?? 0;
  elements.storageDiagnostics.textContent = `Saved on disk by the SelfChat server · ${serverSeq} log record${serverSeq === 1 ? "" : "s"} · ${attachments} attachment${attachments === 1 ? "" : "s"} · ${points} recovery point${points === 1 ? "" : "s"} · Backups: ${status?.backupDir || "unknown"} · Last export: ${exportText}`;
}

function runningAsInstalledApp() {
  return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}

async function refreshOfflineAppStatus() {
  if (!("serviceWorker" in navigator)) {
    elements.offlineAppStatus.textContent = "Offline app support is unavailable in this browser.";
  } else {
    const registration = await navigator.serviceWorker.getRegistration().catch(() => null);
    const connection = navigator.onLine ? "online now" : "offline now";
    elements.offlineAppStatus.textContent = registration?.active
      ? `Offline app shell ready · ${connection}`
      : `Offline app shell is not ready yet · ${connection}`;
  }

  const installed = runningAsInstalledApp();
  elements.installAppButton.hidden = installed || !deferredInstallPrompt;
  elements.installAppHelp.textContent = installed
    ? "SelfChat is running as an installed app on this device."
    : deferredInstallPrompt
      ? "Install SelfChat as an app window. Your data stays in the data folder on this PC."
      : "Use this browser’s app or home-screen menu if installation is available.";
}

$("#settingsButton").addEventListener("click", () => {
  elements.settingsDialog.showModal();
  renderTrash();
  renderRecoveryPoints();
  renderStorageDiagnostics();
  refreshOfflineAppStatus();
  void renderRingButton();
});
elements.installAppButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return refreshOfflineAppStatus();
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  elements.installAppButton.hidden = true;
  await prompt.prompt();
  await prompt.userChoice.catch(() => null);
  await refreshOfflineAppStatus();
});
elements.backupFolderButton.addEventListener("click", () => {
  elements.backupFolderInput.value = serverStatus?.backupDir || "";
  elements.backupFolderError.hidden = true;
  elements.backupFolderDialog.showModal();
  setTimeout(() => { elements.backupFolderInput.focus(); elements.backupFolderInput.select(); }, 30);
});
$("#cancelBackupFolderButton").addEventListener("click", () => elements.backupFolderDialog.close());
elements.backupFolderForm.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = elements.backupFolderForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const result = await api("/api/settings/backup-dir", { method: "POST", body: { path: elements.backupFolderInput.value, origin: tabId } });
    acceptRecord(result.record);
    serverStatus = result.status;
    renderDataStatus();
    renderStorageDiagnostics();
    elements.backupFolderDialog.close();
    showToast(result.backup?.verified ? "Backup folder saved · backup written and verified" : "Backup folder saved, but the backup failed — see the data status", 6000);
  } catch (error) {
    elements.backupFolderError.textContent = error.message;
    elements.backupFolderError.hidden = false;
  } finally {
    submit.disabled = false;
  }
});
$("#closeSettingsButton").addEventListener("click", () => elements.settingsDialog.close());
// Cloud mode: backups are made by the PC copy and the second backup, not chosen here.
if (CLOUD_MODE) {
  elements.backupFolderButton.hidden = true;
  $("#settingsDialog h2").textContent = "Stored in your SelfChat cloud.";
  $("#settingsDialog .dialog-copy").textContent = "Every message is saved in the SelfChat cloud behind your password. The PC copy and the second backup keep full copies outside it. Export a backup any time.";
  $("#signOutButton").hidden = false;
  $("#signOutButton").addEventListener("click", async () => {
    const waiting = pendingSends.size + queuedEdits.size;
    if (!await requestConfirmation({
      title: "Sign out of this device?",
      message: `Your messages stay in the cloud. The copy of your chats kept on this device for offline reading is removed. You will need the password to open SelfChat here again.${waiting ? ` ${waiting} message${waiting === 1 ? " is" : "s are"} still waiting to be stored (clock): ${waiting === 1 ? "it stays" : "they stay"} on this device and send after you sign in again.` : ""}`,
      confirmLabel: "Sign out"
    })) return;
    await stopRinging().catch(() => {});
    await SelfChatCloud.request("/api/logout", { method: "POST", json: {} }).catch(() => {});
    await Promise.all([SelfChatDevice.clearRecords(), SelfChatDevice.clearFiles(), SelfChatDevice.clearShares()]).catch(() => {});
    location.reload();
  });
}
$("#openTrashButton").addEventListener("click", () => {
  elements.settingsDialog.close();
  renderTrash();
  elements.trashDialog.showModal();
});
$("#closeTrashButton").addEventListener("click", () => elements.trashDialog.close());
elements.trashList.addEventListener("click", async event => {
  const button = event.target.closest("[data-trash-action]");
  const row = event.target.closest("[data-trash-id]");
  const item = state.trash.find(candidate => candidate.id === row?.dataset.trashId);
  if (!button || !item) return;
  const payload = item.payload || {};
  if (button.dataset.trashAction === "restore") {
    try {
      let restoredMessage = null;
      if (item.entityType === "chat") {
        if (payload.chat && !state.chats.some(chat => chat.id === payload.chat.id)) state.chats.push(payload.chat);
        (payload.messages || []).forEach(message => {
          if (!state.messages.some(candidate => candidate.id === message.id)) state.messages.push(message);
        });
        if (payload.draft) state.drafts[item.entityId] = payload.draft;
        state.deletedChatIds = state.deletedChatIds.filter(id => id !== item.entityId);
        state.deletedMessageIds = state.deletedMessageIds.filter(id => !(payload.messages || []).some(message => message.id === id));
      } else if (payload.message) {
        const originalChatId = payload.originalChatId || payload.message.chatId;
        const targetChatId = state.chats.some(chat => chat.id === originalChatId) ? originalChatId : "unsorted";
        const restored = { ...payload.message, chatId: targetChatId, movedAt: targetChatId === payload.message.chatId ? payload.message.movedAt : new Date().toISOString() };
        state.messages = state.messages.filter(message => message.id !== item.entityId);
        state.messages.push(restored);
        restoredMessage = restored;
        state.deletedMessageIds = state.deletedMessageIds.filter(id => id !== item.entityId);
      }
      state.trash = state.trash.filter(candidate => candidate.id !== item.id);
      await saveState({ deletes: { trash: [item.id] } });
      if (restoredMessage) insertMessageElement(restoredMessage);
      updateReplyPreviews(item.entityId);
      renderChats(); renderTrash();
      renderPinnedMessageBanner();
      updateSavedMessageCount();
      showToast(item.entityType === "chat" ? "Chat restored" : "Message restored");
    } catch (_) { showToast("Item could not be restored", 5000); }
  }
});
// SC-22 spec item 10: there is no permanent delete; Trash keeps every item until it is restored.
elements.recoveryList.addEventListener("click", async event => {
  const button = event.target.closest("[data-restore-snapshot]");
  if (!button) return;
  let point;
  try {
    const points = await getRecoverySnapshots();
    const listed = points.find(item => item.id === button.dataset.restoreSnapshot);
    if (!listed) return;
    const { state: pointState } = CLOUD_MODE ? { state: SelfChatCloud.project(cloudRecords, listed.seq) } : await api(`/api/recovery-points/${encodeURIComponent(listed.id)}`);
    point = { ...listed, state: pointState };
  } catch (_) {
    return showToast("Recovery point could not be loaded", 5000);
  }
  recoveryPreviewSnapshot = point;
  const target = normalizeState(point.state);
  const currentIds = new Set(state.messages.map(message => message.id));
  const targetIds = new Set(target.messages.map(message => message.id));
  const restored = target.messages.filter(message => !currentIds.has(message.id)).length;
  const removed = state.messages.filter(message => !targetIds.has(message.id)).length;
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(point.createdAt));
  elements.recoveryPreviewSummary.textContent = `${date}: ${target.chats.length} chats and ${target.messages.length} messages. Compared with now, ${restored} messages will return and ${removed} newer messages will leave the active view. A new recovery point will preserve the current state.`;
  elements.recoveryPreviewDialog.showModal();
});
$("#cancelRecoveryButton").addEventListener("click", () => elements.recoveryPreviewDialog.close());
$("#confirmRecoveryButton").addEventListener("click", async () => {
  const snapshot = recoveryPreviewSnapshot;
  if (!snapshot) return;
  $("#confirmRecoveryButton").disabled = true;
  try {
    const target = normalizeState(snapshot.state);
    const removedIds = store => {
      const keep = new Set(target[store].map(record => record.id));
      return state[store].filter(record => !keep.has(record.id)).map(record => record.id);
    };
    const deletes = { chats: removedIds("chats"), messages: removedIds("messages"), customStickers: removedIds("customStickers"), trash: removedIds("trash") };
    const activeChatId = state.activeChatId;
    state = normalizeState({ ...target, activeChatId: target.chats.some(chat => chat.id === activeChatId) ? activeChatId : target.chats[0]?.id });
    await saveState({ deletes, label: "restore" });
    recoveryPreviewSnapshot = null;
    elements.recoveryPreviewDialog.close();
    renderStickerGrid();
    render();
    await renderRecoveryPoints();
    await renderStorageDiagnostics();
    showToast("Point-in-time recovery restored");
  } catch (_) { showToast("Recovery point could not be restored", 5000); }
  finally { $("#confirmRecoveryButton").disabled = false; }
});
$("#exportButton").addEventListener("click", async () => {
  const link = document.createElement("a");
  if (CLOUD_MODE) {
    showToast("Preparing the backup…", 3000);
    try {
      const payload = await cloudCall(cloud => cloud.exportPayload(cloud.project(cloudRecords), { seq: serverSeq, hash: serverHash }));
      link.href = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: "application/json" }));
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch (error) {
      return showToast(`Backup could not be exported: ${error.message}`, 6000);
    }
  } else link.href = "/api/export";
  link.download = `selfchat-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  localStorage.setItem(LAST_EXPORT_KEY, new Date().toISOString());
  renderStorageDiagnostics();
  showToast("Backup exported");
});
elements.importInput.addEventListener("change", async () => {
  const file = elements.importInput.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (CLOUD_MODE) return await importIntoCloud(text);
    const { report: plan } = await api("/api/import?dryRun=1", { method: "POST", body: text, headers: { "Content-Type": "application/json" } });
    if (!await requestConfirmation({
      title: "Import this backup?",
      message: `Merge ${plan.backup.chats} chats, ${plan.backup.messages} messages, and ${plan.backup.attachments} attachments? Existing records will be kept; matching stable IDs use the newer version.`,
      confirmLabel: "Import backup"
    })) return;
    const { report, seq } = await api("/api/import", { method: "POST", body: text, headers: { "Content-Type": "application/json" } });
    await waitForSeq(seq);
    renderStickerGrid();
    render();
    elements.settingsDialog.close();
    const found = report.verification.found;
    showToast(report.verification.ok
      ? `Backup merged · all ${found.messages} messages, ${found.chats} chats, ${found.attachments} attachments and ${found.trash} Trash items are here`
      : `Backup merged, but some items are missing: ${found.messages}/${report.backup.messages} messages, ${found.attachments}/${report.backup.attachments} attachments`, 8000);
  } catch (error) {
    showToast(error.status === 400 ? "That is not a valid SelfChat backup" : `Import failed: ${error.message}`, 6000);
  } finally {
    elements.importInput.value = "";
  }
});

// Cloud import: the same merge rules as the PC; files first, then everything takes effect at once.
async function importIntoCloud(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (_) { return showToast("That is not a valid SelfChat backup", 6000); }
  let planned;
  try { planned = await SelfChatCloud.planImport(raw, SelfChatCloud.project(cloudRecords)); } catch (error) { return showToast(error.status === 400 ? "That is not a valid SelfChat backup" : `Import failed: ${error.message}`, 6000); }
  const plan = planned.report;
  if (!await requestConfirmation({
    title: "Import this backup?",
    message: `Merge ${plan.backup.chats} chats, ${plan.backup.messages} messages, and ${plan.backup.attachments} attachments? Existing records will be kept; matching stable IDs use the newer version.`,
    confirmLabel: "Import backup"
  })) return;
  try {
    const result = await cloudCall(cloud => cloud.runImport(planned));
    if (result) await waitForSeq(result.seq);
  } catch (error) {
    return showToast(`Import failed: ${error.message}. Nothing from it took effect.`, 8000);
  }
  renderStickerGrid();
  render();
  elements.settingsDialog.close();
  const verification = SelfChatCloud.verifyImport(SelfChatCloud.project(cloudRecords), planned.parsed);
  const found = verification.found;
  showToast(verification.ok
    ? `Backup merged · all ${found.messages} messages, ${found.chats} chats, ${found.attachments} attachments and ${found.trash} Trash items are here`
    : `Backup merged, but some items are missing: ${found.messages}/${plan.backup.messages} messages, ${found.attachments}/${plan.backup.attachments} attachments`, 8000);
}

// Every picture of the chat in order; a message with several pictures (SC-40) gives one entry each.
function viewerPictures() {
  return messagesFor().filter(message => message.type === "image")
    .flatMap(message => SelfChatAppCore.messageImages(message).map((picture, index, all) => ({ message, picture, index, count: all.length })));
}

async function openImageViewer(messageId, imageId = null) {
  const loadToken = ++viewerLoadToken;
  const images = viewerPictures();
  const index = images.findIndex(entry => entry.message.id === messageId && (!imageId || entry.picture.imageId === imageId));
  const entry = images[index];
  if (!entry) return false;
  const { message, picture } = entry;
  const record = await getImage(picture.imageId).catch(() => null);
  if (loadToken !== viewerLoadToken || !record?.blob) return false;
  if (viewerObjectUrl) URL.revokeObjectURL(viewerObjectUrl);
  viewerObjectUrl = URL.createObjectURL(record.blob);
  viewerMessageId = messageId;
  viewerImageId = picture.imageId;
  viewerPendingId = null;
  elements.imageViewerFile.hidden = true;
  elements.imageViewerImage.hidden = false;
  elements.imageViewerImage.src = viewerObjectUrl;
  elements.imageViewerImage.alt = picture.imageName || "Image";
  elements.imageViewerTitle.textContent = `${picture.imageName || "Image"}${entry.count > 1 ? ` · ${entry.index + 1} of ${entry.count}` : ""}`;
  elements.imageViewerTime.textContent = `${activeChat().name} · ${formatDay(message.createdAt)} at ${formatTime(message.createdAt)}`;
  elements.imageViewerCaption.textContent = message.caption || "";
  elements.imageViewerCaption.hidden = !message.caption;
  $("#previousViewerImage").disabled = index <= 0;
  $("#nextViewerImage").disabled = index < 0 || index >= images.length - 1;
  if (!elements.imageViewerDialog.open) elements.imageViewerDialog.showModal();
  return true;
}

// SC-57: a file waiting in the tray, before it is sent. Its picture is the tray's own object URL (the
// tray revokes it); a file that is not a picture shows its name and size. Nothing is sent or changed.
function openPendingViewer(id) {
  const item = pendingImages.find(entry => entry.id === id);
  if (!item) return false;
  viewerLoadToken += 1;
  viewerPendingId = id;
  const name = item.file.name || (item.url ? "Pasted image" : "Pasted file");
  const pictures = pendingImages.filter(entry => entry.url);
  elements.imageViewerImage.hidden = !item.url;
  elements.imageViewerFile.hidden = Boolean(item.url);
  if (item.url) elements.imageViewerImage.src = item.url;
  else elements.imageViewerImage.removeAttribute("src");
  elements.imageViewerImage.alt = item.url ? name : "";
  elements.imageViewerFile.querySelector("strong").textContent = name;
  elements.imageViewerFile.querySelector("small").textContent = formatFileSize(item.file.size);
  elements.imageViewerTitle.textContent = `${name}${item.url && pictures.length > 1 ? ` · ${pictures.indexOf(item) + 1} of ${pictures.length}` : ""}`;
  elements.imageViewerTime.textContent = "Not sent yet";
  elements.imageViewerCaption.textContent = "";
  elements.imageViewerCaption.hidden = true;
  $("#previousViewerImage").disabled = !viewerNeighbour(-1);
  $("#nextViewerImage").disabled = !viewerNeighbour(1);
  if (!elements.imageViewerDialog.open) elements.imageViewerDialog.showModal();
  return true;
}

function viewerNeighbour(direction) {
  if (viewerPendingId) {
    const at = pendingImages.findIndex(item => item.id === viewerPendingId);
    if (at < 0) return null;
    return (direction > 0 ? pendingImages.slice(at + 1) : pendingImages.slice(0, at).reverse()).find(item => item.url) || null;
  }
  const images = viewerPictures();
  const index = images.findIndex(entry => entry.message.id === viewerMessageId && entry.picture.imageId === viewerImageId);
  return index < 0 ? null : images[index + direction] || null;
}

async function navigateViewer(direction) {
  const next = viewerNeighbour(direction);
  if (next && viewerPendingId) return openPendingViewer(next.id);
  return next ? openImageViewer(next.message.id, next.picture.imageId) : false;
}

// SC-55: one finger on the picture. Sideways goes to the next or previous picture, down closes the
// viewer. Pinch zoom is the browser's own: while the page is zoomed in, or with two fingers down,
// nothing here runs and the browser moves the picture.
const VIEWER_SLIDE_MS = 150;
let viewerSwipe = null;
let viewerSliding = false;

function moveViewerImage(x, y, ms = 0) {
  const image = elements.imageViewerImage;
  image.style.transition = ms ? `transform ${ms}ms ease-out` : "none";
  image.style.transform = x || y ? `translate(${x}px, ${y}px)` : "";
  return new Promise(resolve => setTimeout(resolve, ms));
}

const viewerZoomed = () => (window.visualViewport?.scale || 1) > 1.01;

function startViewerSwipe(event) {
  if (event.touches.length !== 1 || viewerSliding || viewerZoomed()) {
    if (viewerSwipe) void moveViewerImage(0, 0, VIEWER_SLIDE_MS);
    viewerSwipe = null;
    return;
  }
  const touch = event.touches[0];
  viewerSwipe = { x: touch.clientX, y: touch.clientY, dx: 0, dy: 0, axis: null, at: event.timeStamp };
}

function moveViewerSwipe(event) {
  if (!viewerSwipe) return;
  event.preventDefault(); // or the browser takes the finger for its own scroll or pull-to-refresh
  const swipe = viewerSwipe;
  swipe.dx = event.touches[0].clientX - swipe.x;
  swipe.dy = event.touches[0].clientY - swipe.y;
  if (!swipe.axis && Math.max(Math.abs(swipe.dx), Math.abs(swipe.dy)) > 8) swipe.axis = Math.abs(swipe.dx) > Math.abs(swipe.dy) ? "x" : "y";
  if (swipe.axis === "x") void moveViewerImage(viewerNeighbour(swipe.dx < 0 ? 1 : -1) ? swipe.dx : swipe.dx / 4, 0);
  else if (swipe.axis === "y") void moveViewerImage(0, Math.max(0, swipe.dy));
}

async function endViewerSwipe(event) {
  const swipe = viewerSwipe;
  viewerSwipe = null;
  if (!swipe?.axis) return;
  const distance = swipe.axis === "x" ? Math.abs(swipe.dx) : swipe.dy;
  const quick = distance > 30 && distance / Math.max(1, event.timeStamp - swipe.at) > 0.5;
  const far = distance > Math.min(120, window.innerWidth / 4);
  if (event.type === "touchcancel" || !(quick || far)) return void moveViewerImage(0, 0, VIEWER_SLIDE_MS);
  if (swipe.axis === "y") return elements.imageViewerDialog.close();
  const direction = swipe.dx < 0 ? 1 : -1;
  if (!viewerNeighbour(direction)) return void moveViewerImage(0, 0, VIEWER_SLIDE_MS);
  viewerSliding = true;
  try {
    const width = window.innerWidth;
    await moveViewerImage(-direction * width, 0, VIEWER_SLIDE_MS);
    if (!elements.imageViewerDialog.open) return;
    const shown = await navigateViewer(direction);
    if (!elements.imageViewerDialog.open) return;
    if (shown) {
      await elements.imageViewerImage.decode().catch(() => {});
      void moveViewerImage(direction * width, 0);
      elements.imageViewerImage.getBoundingClientRect(); // the slide in starts from this side
    } else elements.imageViewerTime.textContent = `The ${direction > 0 ? "next" : "previous"} picture could not be loaded`; // a toast would be under the viewer
    await moveViewerImage(0, 0, VIEWER_SLIDE_MS);
  } finally {
    viewerSliding = false;
  }
}

function openMessageContextMenu(messageElement, x, y) {
  if (!messageElement) return;
  closeContextMenu();
  contextMessageId = messageElement.dataset.messageId;
  const selectedMessage = state.messages.find(item => item.id === contextMessageId);
  elements.contextMenu.querySelector('[data-action="copy"]').hidden = false;
  // SC-38: on a picture with text, Copy copies the text (the picture has its own copy button).
  elements.contextMenu.querySelector('[data-action="copy"]').textContent = selectedMessage?.type === "image" && selectedMessage.caption ? "Copy text" : "Copy";
  elements.contextMenu.querySelector('[data-action="edit"]').hidden = selectedMessage?.type === "sticker";
  elements.contextMenu.querySelector('[data-action="star"]').textContent = selectedMessage?.starredAt ? "Unstar message" : "Star message";
  elements.contextMenu.querySelector('[data-action="pin"]').textContent = selectedMessage?.pinnedAt ? "Unpin message" : "Pin message";
  elements.contextMenu.querySelector('[data-action="title"]').textContent = selectedMessage?.title ? "Rename message" : "Add message title";
  const selectedActions = selectedActionMessageIds();
  elements.contextMenu.querySelector('[data-action="move"]').textContent = selectedActions.length > 1 ? `Move ${selectedActions.length} messages` : "Move";
  elements.contextMenu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - 176))}px`;
  elements.contextMenu.querySelector('[data-action="section"]').hidden = globalViewOpen;
  const divider = selectedMessage?.type === "divider";
  ["reply", "copy", "star", "pin", "title", "tags", "duplicate", "edit", "section"].forEach(name => {
    if (divider) elements.contextMenu.querySelector(`[data-action="${name}"]`).hidden = true;
  });
  const inBacklog = !globalViewOpen && isBacklogChat(selectedMessage?.chatId);
  elements.contextMenu.querySelector('[data-action="to-divider"]').hidden = !inBacklog || !SelfChatAppCore.looksLikeDashDivider(selectedMessage);
  const projectAction = elements.contextMenu.querySelector('[data-action="project"]');
  projectAction.hidden = !inBacklog || divider || !selectedMessage
    || !(selectedMessage.project || SelfChatAppCore.batchNumbers(messagesFor()).numbers.has(selectedMessage.id));
  projectAction.textContent = selectedMessage?.project ? "Change project" : "Set project";
  const pictureMessage = !globalViewOpen && selectedMessage?.type === "image";
  const stickerAction = elements.contextMenu.querySelector('[data-action="sticker"]');
  stickerAction.hidden = !pictureMessage;
  stickerAction.textContent = selectedMessage?.stickerId ? "Change sticker" : "Add sticker";
  elements.contextMenu.querySelector('[data-action="remove-sticker"]').hidden = !pictureMessage || !selectedMessage?.stickerId;
  // SC-46: in the Bets chat, change (or add) the game or bet of this message, or of the selected ones.
  const retagAction = elements.contextMenu.querySelector('[data-action="retag"]');
  const retagIds = !globalViewOpen && selectedMessage ? retagTargetIds(selectedMessage.id) : [];
  retagAction.hidden = divider || !retagIds.length;
  const retagWhat = rambleKindOf(selectedMessage?.chatId) === "ladders" ? "ladder" : "game / bet";
  retagAction.textContent = retagIds.length > 1 ? `Change ${retagWhat} of ${retagIds.length} messages` : `${selectedMessage?.ramble ? "Change" : "Add"} ${retagWhat}`;
  retagAction.disabled = !connectedNow();
  retagAction.title = connectedNow() ? "" : "Needs a connection";
  // SC-60: a message tied to a ladder opens it in bettracker, or its board on the whiteboard.
  const ladderTie = SelfChatAppCore.normalizeLadderTie(selectedMessage?.ramble);
  elements.contextMenu.querySelector('[data-action="open-ladder"]').hidden = !ladderTie;
  elements.contextMenu.querySelector('[data-action="open-board"]').hidden = !ladderBoardOf(ladderTie);
  drawTodoMenu(selectedMessage);
  elements.contextMenu.hidden = false;
  elements.contextMenu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - Math.max(465, elements.contextMenu.offsetHeight + 6)))}px`;
  elements.contextMenu.querySelector("button:not([hidden])")?.focus();
}

function openChatContextMenu(chatId, x, y) {
  const chat = state.chats.find(item => item.id === chatId);
  if (!chat) return;
  closeContextMenu();
  contextChatId = chat.id;
  const button = elements.chatContextMenu.querySelector('[data-chat-action="pin"]');
  button.textContent = chat.pinnedAt ? "Unpin chat" : "Pin chat";
  const ordered = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages)
    .filter(item => Boolean(item.pinnedAt) === Boolean(chat.pinnedAt));
  const index = ordered.findIndex(item => item.id === chat.id);
  elements.chatContextMenu.querySelector('[data-chat-action="up"]').disabled = index <= 0;
  elements.chatContextMenu.querySelector('[data-chat-action="down"]').disabled = index < 0 || index >= ordered.length - 1;
  elements.chatContextMenu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - 170))}px`;
  SelfChatAppCore.CHAT_POWERS.forEach(power => {
    const item = elements.chatContextMenu.querySelector(`[data-chat-power="${power.key}"]`);
    if (item) item.textContent = powerChatId(power.key) === chat.id ? power.unmake : power.make;
  });
  const menuHeight = elements.chatContextMenu.querySelectorAll("button").length * 34 + 12;
  elements.chatContextMenu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - menuHeight))}px`;
  elements.chatContextMenu.hidden = false;
  button.focus();
}

elements.splitMessageList.addEventListener("click", async event => {
  if (handleTodoClick(event)) return;
  const imageCopyButton = event.target.closest("[data-copy-image-id]");
  if (imageCopyButton) {
    event.preventDefault();
    event.stopPropagation();
    imageCopyButton.disabled = true;
    const copied = await copyFromButton(imageCopyButton, () => copyImageToClipboard(imageCopyButton.dataset.copyImageId));
    imageCopyButton.disabled = false;
    if (!copied) showToast("Image could not be copied", 5000);
    return;
  }
  const codeButton = event.target.closest("[data-copy-code-index]");
  if (codeButton) {
    const article = codeButton.closest("[data-message-id]");
    const message = state.messages.find(item => item.id === article?.dataset.messageId);
    const code = codeBlocksFor(message)[Number(codeButton.dataset.copyCodeIndex)]?.code;
    if (code == null) return;
    if (await copyFromButton(codeButton, () => navigator.clipboard.writeText(code))) showToast("Code copied");
    else showToast("Code could not be copied", 5000);
    return;
  }
  const image = event.target.closest(".message-media");
  if (image) {
    const id = image.closest("[data-message-id]")?.dataset.messageId;
    await openSplitAsPrimary(id);
    if (id) openImageViewer(id, image.dataset.imageId);
    return;
  }
  const quote = event.target.closest(".reply-quote");
  if (quote?.dataset.replyStatus === "available") await openSplitAsPrimary(quote.dataset.replyOriginalId);
});

elements.messageList.addEventListener("click", async event => {
  if (suppressMessageClick) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const rambleTag = event.target.closest("[data-ramble-tag]");
  if (rambleTag) {
    // SC-46: the tag opens the change picker (its "Show" button opens the view, as the tag did).
    event.preventDefault();
    event.stopPropagation();
    const messageId = rambleTag.closest("[data-message-id]")?.dataset.messageId;
    // SC-60: a ladder's tag opens the ladder's view; inside that view it opens the picker.
    const ladder = SelfChatAppCore.normalizeLadderTie(state.messages.find(item => item.id === messageId)?.ramble)?.ladder;
    if (ladder && rambleView?.ladder !== ladder) {
      closeRetagPicker();
      await openRambleView({ kind: "ladder", ladder });
      return;
    }
    if (retag?.firstId === messageId) closeRetagPicker();
    else openRetagPicker(messageId, rambleTag);
    return;
  }
  if (handleTodoClick(event)) return;
  const projectChip = event.target.closest("[data-project-chip]");
  if (projectChip) {
    event.preventDefault();
    event.stopPropagation();
    const messageId = projectChip.closest("[data-message-id]").dataset.messageId;
    if (projectPickerMessageId === messageId) closeProjectPicker();
    else openProjectPicker(messageId, projectChip);
    return;
  }
  const kindChip = event.target.closest("[data-kind-chip]");
  if (kindChip) {
    event.preventDefault();
    event.stopPropagation();
    closeProjectPicker();
    const messageId = kindChip.closest("[data-message-id]").dataset.messageId;
    await cycleKind(messageId);
    // Keep the keyboard on the chip after it is drawn again.
    if (document.activeElement === document.body || !document.activeElement) elements.messageList.querySelector(`[data-message-id="${CSS.escape(messageId)}"] > .message-foot > [data-kind-chip]`)?.focus();
    return;
  }
  const stateButton = event.target.closest("[data-batch-state]");
  if (stateButton) {
    event.preventDefault();
    event.stopPropagation();
    await markBatchOpen(stateButton.closest("[data-message-id]").dataset.messageId);
    return;
  }
  const receiptButton = event.target.closest("[data-batch-receipt]");
  if (receiptButton) {
    event.preventDefault();
    event.stopPropagation();
    openReceiptDialog(receiptButton.closest("[data-message-id]").dataset.messageId);
    return;
  }
  const batchButton = event.target.closest("[data-batch-copy], [data-batch-pictures]");
  if (batchButton) {
    event.preventDefault();
    event.stopPropagation();
    const dividerId = batchButton.closest("[data-message-id]").dataset.messageId;
    if (batchButton.hasAttribute("data-batch-copy")) await copyBatch(dividerId, batchButton);
    else await saveBatchPictures(dividerId);
    return;
  }
  const sectionButton = event.target.closest("[data-section-action]");
  if (sectionButton) {
    event.preventDefault();
    event.stopPropagation();
    const sectionId = sectionButton.closest("[data-section-id]").dataset.sectionId;
    if (sectionButton.dataset.sectionAction === "copy") await copySectionBelow(sectionId, sectionButton);
    if (sectionButton.dataset.sectionAction === "rename") openSectionDialog(sectionId);
    if (sectionButton.dataset.sectionAction === "delete") await deleteSection(sectionId);
    return;
  }
  const hideGlobalChatButton = event.target.closest("[data-hide-global-chat-id]");
  if (hideGlobalChatButton) {
    event.preventDefault();
    event.stopPropagation();
    await setGlobalChatHidden(hideGlobalChatButton.dataset.hideGlobalChatId, true);
    return;
  }
  const imageCopyButton = event.target.closest("[data-copy-image-id]");
  if (imageCopyButton) {
    event.preventDefault();
    event.stopPropagation();
    imageCopyButton.disabled = true;
    const copied = await copyFromButton(imageCopyButton, () => copyImageToClipboard(imageCopyButton.dataset.copyImageId));
    imageCopyButton.disabled = false;
    if (!copied) showToast("Image could not be copied", 5000);
    return;
  }
  if (globalViewOpen) {
    const article = event.target.closest("[data-message-id]");
    if (!article || event.target.closest("a")) return;
    if (!event.target.closest("[data-copy-code-index], [data-toggle-message-collapse]")) {
      event.preventDefault();
      selectMessageFromClick(article.dataset.messageId, event);
      return;
    }
  }
  const codeButton = event.target.closest("[data-copy-code-index]");
  if (codeButton) {
    const article = codeButton.closest("[data-message-id]");
    const message = state.messages.find(item => item.id === article?.dataset.messageId);
    const code = codeBlocksFor(message)[Number(codeButton.dataset.copyCodeIndex)]?.code;
    if (code == null) return;
    if (await copyFromButton(codeButton, () => navigator.clipboard.writeText(code))) showToast("Code copied");
    else showToast("Code could not be copied", 5000);
    return;
  }
  const collapseButton = event.target.closest("[data-toggle-message-collapse]");
  if (collapseButton) {
    const article = collapseButton.closest("[data-message-id]");
    const id = article?.dataset.messageId;
    if (!id) return;
    if (expandedMessageIds.has(id)) expandedMessageIds.delete(id); else expandedMessageIds.add(id);
    const expanded = expandedMessageIds.has(id);
    article.classList.toggle("message-expanded", expanded);
    collapseButton.textContent = expanded ? "Show less" : "Read more";
    return;
  }
  const messageArticle = event.target.closest("[data-message-id]");
  const copyTrigger = event.target.closest(".message-copy-trigger, .caption-copy-trigger");
  if (copyTrigger) {
    event.preventDefault();
    event.stopPropagation();
    const message = state.messages.find(item => item.id === messageArticle?.dataset.messageId);
    if (!message) return;
    const textOnly = copyTrigger.classList.contains("caption-copy-trigger");
    const text = textOnly ? String(message.caption || "") : messagePlainText(message);
    if (!await copyFromButton(copyTrigger, () => navigator.clipboard.writeText(text))) showToast("Message could not be copied", 5000);
    return;
  }
  if (hasSelection() && messageArticle && !event.target.closest(".message-menu-trigger")) {
    selectMessageFromClick(messageArticle.dataset.messageId, event);
    return;
  }
  const replyQuote = event.target.closest(".reply-quote");
  if (replyQuote) {
    const status = replyQuote.dataset.replyStatus;
    if (status === "available") scrollMessageIntoView(replyQuote.dataset.replyOriginalId);
    else if (status === "moved" && replyQuote.dataset.replyChatId) selectChat(replyQuote.dataset.replyChatId, replyQuote.dataset.replyOriginalId);
    else showToast(status === "trashed" ? "Original message is in Trash" : "Original message was permanently deleted");
    return;
  }
  const clickedImage = event.target.closest(".message-media");
  if (clickedImage) {
    const messageElement = clickedImage.closest("[data-message-id]");
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      selectMessageFromClick(messageElement?.dataset.messageId, event);
      return;
    }
    openImageViewer(messageElement?.dataset.messageId, clickedImage.dataset.imageId);
    return;
  }
  if (messageArticle && !event.target.closest(".message-menu-trigger")) {
    selectMessageFromClick(messageArticle.dataset.messageId, event);
    return;
  }
  const trigger = event.target.closest(".message-menu-trigger");
  if (!trigger) return;
  const message = trigger.closest("[data-message-id]");
  const rect = trigger.getBoundingClientRect();
  openMessageContextMenu(message, rect.right - 150, rect.bottom + 4);
  event.stopPropagation();
});
elements.messageList.addEventListener("keydown", event => {
  if (!globalViewOpen || !["Enter", " "].includes(event.key)) return;
  const article = event.target.closest("[data-message-id]");
  const message = state.messages.find(item => item.id === article?.dataset.messageId);
  if (!message) return;
  event.preventDefault();
  selectChat(message.chatId, message.id);
});
elements.messageList.addEventListener("contextmenu", event => {
  if (globalViewOpen) return;
  const message = event.target.closest("[data-message-id]");
  if (!message) return;
  event.preventDefault();
  openMessageContextMenu(message, event.clientX, event.clientY);
});
$("#closeImageViewer").addEventListener("click", () => elements.imageViewerDialog.close());
$("#previousViewerImage").addEventListener("click", event => { event.stopPropagation(); navigateViewer(-1); });
$("#nextViewerImage").addEventListener("click", event => { event.stopPropagation(); navigateViewer(1); });
elements.imageViewerDialog.addEventListener("click", event => {
  if (event.target === elements.imageViewerDialog || event.target.classList.contains("image-viewer-stage")) elements.imageViewerDialog.close();
});
elements.imageViewerDialog.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft") navigateViewer(-1);
  if (event.key === "ArrowRight") navigateViewer(1);
});
{
  const stage = elements.imageViewerDialog.querySelector(".image-viewer-stage");
  stage.addEventListener("touchstart", startViewerSwipe, { passive: true });
  stage.addEventListener("touchmove", moveViewerSwipe, { passive: false });
  stage.addEventListener("touchend", endViewerSwipe);
  stage.addEventListener("touchcancel", endViewerSwipe);
}
elements.imageViewerDialog.addEventListener("close", () => {
  viewerSwipe = null;
  void moveViewerImage(0, 0);
  viewerLoadToken += 1;
  viewerMessageId = null;
  if (viewerPendingId) elements.messageInput.focus(); // back to the caption
  viewerPendingId = null;
  elements.imageViewerImage.removeAttribute("src");
  if (viewerObjectUrl) URL.revokeObjectURL(viewerObjectUrl);
  viewerObjectUrl = null;
});
document.addEventListener("click", event => {
  if (!event.target.closest("#messageContextMenu, #chatContextMenu")) closeContextMenu();
  if (!event.target.closest("#projectPicker, [data-project-chip], #messageContextMenu")) closeProjectPicker();
});
$("#projectPicker").addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button) return;
  const messageId = projectPickerMessageId;
  if (button.hasAttribute("data-project-edit")) {
    closeProjectPicker();
    openProjectsDialog();
    return;
  }
  if (messageId && button.hasAttribute("data-project-choice")) await chooseProject(messageId, button.dataset.projectChoice);
});
$("#projectPicker").addEventListener("keydown", event => {
  const buttons = [...$("#projectPicker").querySelectorAll("button")];
  const index = buttons.indexOf(document.activeElement);
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeProjectPicker({ restoreFocus: true });
  } else if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) {
    event.preventDefault();
    const step = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  } else if (event.key === "Tab") {
    closeProjectPicker();
  }
});
window.addEventListener("resize", () => closeProjectPicker());
// SC-50: quotes are fitted when they are drawn and again when the list's width changes.
{
  const quoteObserver = new MutationObserver(records => { if (records.some(record => record.addedNodes.length)) scheduleQuoteFit(); });
  [elements.messageList, elements.splitMessageList].forEach(list => quoteObserver.observe(list, { childList: true, subtree: true }));
  if ("ResizeObserver" in window) {
    const widths = new WeakMap();
    const lists = new ResizeObserver(entries => {
      if (entries.some(entry => Math.abs(entry.contentRect.width - (widths.get(entry.target) ?? -1)) > 0.5)) scheduleQuoteFit(true);
      entries.forEach(entry => widths.set(entry.target, entry.contentRect.width));
    });
    [elements.messageList, elements.splitMessageList].forEach(list => lists.observe(list));
    new ResizeObserver(() => { if (!elements.replyComposerPreview.hidden) fitQuoteText(elements.replyComposerText); }).observe(elements.replyComposerPreview);
  } else window.addEventListener("resize", () => scheduleQuoteFit(true));
}
elements.messageStage?.addEventListener("scroll", () => closeProjectPicker(), { passive: true });
$("#projectsButton").addEventListener("click", () => {
  elements.settingsDialog.close();
  openProjectsDialog();
});
$("#cancelProjectsButton").addEventListener("click", () => $("#projectsDialog").close());
// SC-66: where Copy batch writes; only where the browser can give a page access to a folder.
const batchFolderDialog = $("#batchFolderDialog");
async function showBatchFolder() {
  const folder = await SelfChatDevice.getBatchFolder();
  $("#batchFolderName").textContent = folder ? folder.name : "None: pictures go to Downloads";
  $("#forgetBatchFolderButton").hidden = !folder;
}
$("#batchFolderButton").hidden = typeof window.showDirectoryPicker !== "function";
$("#batchFolderButton").addEventListener("click", async () => {
  await showBatchFolder();
  elements.settingsDialog.close();
  batchFolderDialog.showModal();
});
$("#closeBatchFolderButton").addEventListener("click", () => batchFolderDialog.close());
$("#forgetBatchFolderButton").addEventListener("click", async () => {
  await SelfChatDevice.setBatchFolder(null);
  batchFolderDialog.close();
  showToast("Copy batch saves pictures to Downloads again", 4000);
});
$("#chooseBatchFolderButton").addEventListener("click", async () => {
  let folder;
  try {
    folder = await window.showDirectoryPicker({ id: "selfchat-batches", mode: "readwrite", startIn: "documents" });
  } catch (error) {
    if (error?.name !== "AbortError") showToast("The folder could not be opened", 5000);
    return; // closed without choosing: the folder chosen before stays
  }
  const kept = await SelfChatDevice.setBatchFolder(folder);
  batchFolderDialog.close();
  showToast(kept ? `Copy batch now saves in ${folder.name}` : `Copy batch saves in ${folder.name} until this page is closed`, 4000);
});
$("#cancelReceiptButton").addEventListener("click", () => $("#receiptDialog").close());
$("#receiptForm").addEventListener("submit", event => {
  event.preventDefault();
  void readReceipt();
});
$("#resetProjectsButton").addEventListener("click", () => { $("#projectsInput").value = SelfChatAppCore.DEFAULT_PROJECTS.join("\n"); });
$("#projectsForm").addEventListener("submit", event => {
  event.preventDefault();
  const list = SelfChatAppCore.parseProjectList($("#projectsInput").value);
  if (list.join("\n") === SelfChatAppCore.DEFAULT_PROJECTS.join("\n")) localStorage.removeItem(PROJECTS_KEY);
  else localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
  $("#projectsDialog").close();
  showToast(`Project list saved · ${list.length} project${list.length === 1 ? "" : "s"}`);
});
elements.chatContextMenu.addEventListener("click", event => {
  const action = event.target.dataset.chatAction;
  const chatId = contextChatId;
  if (!chatId || event.target.disabled) return;
  if (action === "pin") toggleChatPinned(chatId);
  if (action === "up") moveChatByOffset(chatId, -1);
  if (action === "down") moveChatByOffset(chatId, 1);
  if (SelfChatAppCore.chatPower(action)) void toggleChatPower(action, chatId);
});
elements.contextMenu.addEventListener("click", async event => {
  const action = event.target.dataset.action;
  const message = state.messages.find(item => item.id === contextMessageId);
  if (!action || !message) return;
  if (handleTodoAction(action, message)) return;
  if (action === "reply") startReply(message.id);
  if (action === "copy") {
    await navigator.clipboard.writeText(messagePlainText(message));
    showToast("Copied");
    closeContextMenu();
  }
  if (action === "copy-link") await copyDirectMessageLink(message.id);
  if (action === "star") await toggleMessageFlag(message.id, "starredAt");
  if (action === "pin") await toggleMessageFlag(message.id, "pinnedAt");
  if (action === "title") openMessageTitleDialog(message);
  if (action === "tags") openMessageTagsDialog(message);
  if (action === "section") {
    closeContextMenu();
    await addSectionAbove(message.id);
  }
  if (action === "duplicate") await duplicateMessage(message.id);
  if (action === "to-divider") {
    closeContextMenu();
    // The dash text stays on the message; only its type changes.
    if (SelfChatAppCore.looksLikeDashDivider(message)) await updateMessageMetadata(message.id, { type: "divider" }, "Turned into a divider");
  }
  if (action === "project") {
    closeContextMenu();
    const chip = elements.messageList.querySelector(`[data-message-id="${CSS.escape(message.id)}"] > .message-foot > [data-project-chip]`);
    if (chip) {
      chip.hidden = false;
      openProjectPicker(message.id, chip);
    }
    return;
  }
  if (action === "open-ladder" || action === "open-board") {
    const tie = SelfChatAppCore.normalizeLadderTie(message.ramble);
    const address = action === "open-board" ? ladderBoardOf(tie) : tie && SelfChatAppCore.ladderPageUrl(tie.ladder);
    closeContextMenu();
    if (address) window.open(address, "_blank", "noopener");
    return;
  }
  if (action === "retag") {
    if (event.target.disabled) return;
    const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(message.id)}"]`);
    openRetagPicker(message.id, article?.querySelector("[data-ramble-tag]") || article?.querySelector(".message-foot") || article);
    return;
  }
  if (action === "sticker") {
    closeContextMenu();
    openStickerPanelFor(message.id);
    return;
  }
  if (action === "remove-sticker") {
    closeContextMenu();
    await setPictureSticker(message.id, null);
    return;
  }
  if (action === "edit") {
    if (message.type === "sticker" || message.type === "divider") return;
    closeContextMenu();
    startInlineMessageEdit(message.id);
  }
  if (action === "select") {
    selectedMessageIds.add(message.id);
    closeContextMenu();
    updateSelectionUi();
    showToast("Select more messages, then choose an action");
  }
  if (action === "move") {
    const selectedIds = selectedActionMessageIds();
    const ids = selectedIds.includes(message.id) ? selectedIds : [message.id];
    closeContextMenu();
    openMoveDialog(ids);
  }
  if (action === "delete") {
    closeContextMenu();
    await deleteMessagesWithUndo([message.id]);
  }
});

elements.storageRetryButton.addEventListener("click", () => location.reload());
elements.storageScreen.addEventListener("keydown", event => {
  if (event.key === "Escape") event.preventDefault();
});
document.addEventListener("keydown", event => {
  const typing = event.target instanceof Element && Boolean(event.target.closest("input, textarea, select, [contenteditable='true']"));
  if (event.key === "?" && !event.ctrlKey && !event.altKey && !event.metaKey && !typing && !appBlocked && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    openShortcutsDialog();
    return;
  }
  // Alt+P pins the open chat (it replaced Ctrl+Alt+Shift+P).
  if (!globalViewOpen && !event.repeat && event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey && event.key.toLocaleLowerCase() === "p" && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    toggleChatPinned(state.activeChatId);
    return;
  }
  if (!event.repeat && event.ctrlKey && !event.altKey && !event.shiftKey && ["[", "]"].includes(event.key) && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    switchChatByOffset(event.key === "]" ? 1 : -1);
    return;
  }
  // Alt+1–9 opens a chat. Chrome keeps Ctrl+1–9 for its own tabs, so in a normal tab that combination never
  // reaches the page; it still works here where the browser lets it through (an installed app window).
  if (!event.repeat && (event.altKey !== event.ctrlKey) && !event.shiftKey && !event.metaKey && /^[1-9]$/.test(event.key) && !document.querySelector("dialog[open]")) {
    const chat = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages)[Number(event.key) - 1];
    if (chat) { event.preventDefault(); selectChat(chat.id); }
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "k" && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    showChatListPane();
    elements.chatFilterInput.focus();
    elements.chatFilterInput.select();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "f" && !document.querySelector("dialog[open]")) {
    if (globalViewOpen) return;
    event.preventDefault();
    showConversationPane();
    $("#messageSearchButton").click();
    return;
  }
  if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
  if (cancelMessageDrag()) {
    event.preventDefault();
    return;
  }
  if (!elements.contextMenu.hidden || !elements.chatContextMenu.hidden) {
    event.preventDefault();
    closeContextMenu();
    return;
  }
  if (retag) {
    event.preventDefault();
    closeRetagPicker();
    return;
  }
  if (!elements.messageSearchPanel.hidden) {
    event.preventDefault();
    $("#closeMessageSearch").click();
    return;
  }
  if (pendingReplyId) {
    event.preventDefault();
    cancelReply();
    return;
  }
  if (hasSelection()) {
    event.preventDefault();
    clearMessageSelection();
    return;
  }
  if (rambleView) {
    event.preventDefault();
    closeRambleView();
  }
});
window.addEventListener("hashchange", () => openLinkedMessageFromLocation());
window.addEventListener("pagehide", () => {
  if (CLOUD_MODE) flushRecordCache();
  flushDraftsOnExit();
  eventSource?.close();
  liveConnection?.close();
});
// Spec item 4: closing the tab while a message still shows its clock asks first.
window.addEventListener("beforeunload", event => {
  if (!pendingSends.size) return;
  event.preventDefault();
  event.returnValue = "";
});
window.addEventListener("online", () => { if (CLOUD_MODE && !appBlocked) scheduleGapFill(); });
document.addEventListener("visibilitychange", () => {
  if (appBlocked) return;
  if (document.visibilityState === "visible") {
    if (CLOUD_MODE) scheduleGapFill();
    return;
  }
  clearTimeout(draftSaveTimer);
  void saveState().catch(() => {});
});

async function startApp() {
  if (!await loadFromServer()) return;
  restoreQueuedEdits();
  restoreSplitView();
  renderStickerGrid();
  render();
  elements.messageInput.value = state.drafts[state.activeChatId] || "";
  resizeComposer();
  updateComposerState();
  await openLinkedMessageFromLocation();
  await openRambleFromLocation();
  // SC-28: opening lands in the last chat, ready to type.
  elements.messageInput.focus();
  setInterval(() => { if (!appBlocked && document.visibilityState === "visible") void refreshServerStatus(); }, 60000);
  await openIncomingShare();
}

// ---- SC-53: the To-do chat ----------------------------------------------------------------------
// In the To-do chat (`todo: true` on the chat) every message has a tick box, except dividers,
// stickers and replies. Ticked ones go under their day's "Done" fold; open ones from earlier days
// are drawn together under "Open" (SelfChatAppCore.todoLayout). The whole list is drawn (closed
// folds are not), so the paging of long chats is not used here.
function isTodoChat(chatId) {
  return Boolean(chatId) && powerChatId("todo") === chatId;
}

function todoTickHtml(done) {
  return `<button class="todo-tick" type="button" role="checkbox" data-todo-tick aria-checked="${done}" aria-label="Done" title="${done ? "Mark as not done" : "Mark as done"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg></button>`;
}

// An open to-do drawn away from its own day says which day it is from.
let movedTodoIds = new Set();
function todoDayHtml(message) {
  return movedTodoIds.has(message.id) ? `<span class="todo-day">${escapeHtml(formatDay(message.createdAt))}</span>` : "";
}

function todoListHtml(messages, sections, articleHtml, splitView = false) {
  todoSignature = todoSignatureNow();
  const blocks = SelfChatAppCore.todoLayout(messages, sections);
  movedTodoIds = new Set(blocks.filter(block => block.moved).map(block => block.message.id));
  const html = blocks.map(block => {
    if (block.type === "day") return `<div class="day-divider">${escapeHtml(formatDay(block.at))}</div>`;
    if (block.type === "section") return sectionDividerHtml(block.section, splitView);
    if (block.type === "open") return `<div class="todo-open-head">Open · ${block.count}</div>`;
    if (block.type === "fold") {
      const open = openTodoFolds.has(block.day);
      return `<button class="todo-fold" type="button" data-todo-fold="${block.day}" aria-expanded="${open}">Done · ${block.messages.length}</button>${open ? block.messages.map(articleHtml).join("") : ""}`;
    }
    return block.message.type === "divider" ? batchDividerHtml(block.message, splitView) : articleHtml(block.message);
  }).join("");
  movedTodoIds = new Set();
  return html;
}

// Opens the fold a message is in (a search match, a link, a reply's original); returns whether it was closed.
function openTodoFoldOf(messageId) {
  const message = messageId && state.messages.find(item => item.id === messageId);
  if (!message || !SelfChatAppCore.isTodoDone(message)) return false;
  const day = SelfChatAppCore.chatDayOf(message.createdAt);
  if (openTodoFolds.has(day)) return false;
  openTodoFolds.add(day);
  return true;
}

// Drawing the list again must not lose the edit box open in it. Returns what puts it back.
function detachInlineEdit() {
  const form = inlineEditingMessageId && elements.messageList.querySelector(".inline-message-edit");
  if (!form) return null;
  const input = form.querySelector("textarea");
  const focused = document.activeElement === input;
  const { selectionStart, selectionEnd } = input;
  form.remove();
  return () => {
    openTodoFoldOf(inlineEditingMessageId);
    const article = elements.messageList.querySelector(`[data-message-id="${CSS.escape(inlineEditingMessageId)}"]`);
    if (!article) { inlineEditingMessageId = null; return; }
    article.classList.add("inline-editing");
    article.append(form);
    if (!focused) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(selectionStart, selectionEnd);
  };
}

// The tick boxes and folds of both lists (the open chat and the split view).
function handleTodoClick(event) {
  const fold = event.target.closest("[data-todo-fold]");
  const tick = event.target.closest("[data-todo-tick]");
  const time = event.target.closest("[data-todo-time]");
  if (!fold && !tick && !time) return false;
  event.preventDefault();
  event.stopPropagation();
  if (fold) {
    const day = fold.dataset.todoFold;
    if (openTodoFolds.has(day)) openTodoFolds.delete(day); else openTodoFolds.add(day);
    const inSplit = Boolean(fold.closest("#splitMessageList"));
    redrawTodoLists();
    (inSplit ? elements.splitMessageList : elements.messageList).querySelector(`[data-todo-fold="${day}"]`)?.focus({ preventScroll: true });
  } else if (time) openTodoTimeDialog(time.closest("[data-message-id]").dataset.messageId);
  else toggleTodo(tick.closest("[data-message-id]").dataset.messageId);
  return true;
}

function toggleTodo(messageId) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return;
  const done = !SelfChatAppCore.isTodoDone(message);
  const set = SelfChatAppCore.todoTickFields(message);
  const before = Object.fromEntries(Object.keys(set).map(field => [field, message[field] ?? null]));
  changeTodo(messageId, set);
  if (done) showToast("Done", 4000, { label: "Undo", run: () => changeTodo(messageId, before) });
}

// ---- SC-54: times, "Due", snooze and repeat. Shown while SelfChat is open; nothing rings.
const TODO_REPEAT_LABELS = { day: "Every day", week: "Every week" };
function formatTodoTime(value) {
  const day = SelfChatAppCore.chatDayOf(value);
  const days = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${SelfChatAppCore.chatDayOf()}T12:00:00Z`)) / DAY_MS);
  const name = days === 1 ? "Tomorrow" : days > 1 && days < 7 ? SelfChatAppCore.chatDayDate(value).toLocaleDateString(undefined, { weekday: "long" }) : formatDay(value);
  return `${name} ${formatTime(value)}`;
}

function todoTimeHtml(message, readOnly) {
  const repeat = message.repeat ? `<span class="todo-repeat">↻ ${TODO_REPEAT_LABELS[message.repeat.every] || "Repeats"}</span>` : "";
  const at = SelfChatAppCore.isTodoOpen(message) || message.repeat ? SelfChatAppCore.todoDueAt(message) : null;
  if (!at) return repeat;
  const due = SelfChatAppCore.isTodoDue(message);
  const label = `${due ? "Due · " : ""}${escapeHtml(formatTodoTime(at))}`;
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>';
  return (readOnly ? `<span class="todo-time${due ? " due" : ""}">${icon}${label}</span>`
    : `<button class="todo-time${due ? " due" : ""}" type="button" data-todo-time title="Change or remove the time">${icon}${label}</button>`) + repeat;
}

// What the passing of time changes: which to-dos are open, which are due, and the day's name.
let todoSignature = "";
function todoSignatureNow() {
  const chatId = powerChatId("todo");
  if (!chatId) return "";
  const open = state.messages.filter(message => message.chatId === chatId && SelfChatAppCore.isTodoOpen(message));
  return JSON.stringify([SelfChatAppCore.chatDayOf(), open.map(message => [message.id, SelfChatAppCore.isTodoDue(message)])]);
}
function checkTodoClock() {
  if (appBlocked || messageDrag || marqueeSelection) return;
  const now = todoSignatureNow();
  if (now === todoSignature) return;
  todoSignature = now;
  redrawTodoLists();
  renderChats();
}
// ---- SC-54: ringing on the phone. After every stored change this device sends the To-do chat's
// coming times to the cloud, which rings them with SelfChat closed (cloud/src/reminders.js). The
// list is worked out from what is stored, so every device sends the same one for the same log.
let sentReminders = null;
let remindersTimer = null;
function scheduleReminders() {
  if (!CLOUD_MODE || appBlocked) return;
  clearTimeout(remindersTimer);
  remindersTimer = setTimeout(sendReminders, 200);
}
async function sendReminders() {
  clearTimeout(remindersTimer);
  remindersTimer = null;
  if (!CLOUD_MODE || appBlocked || deviceCopy || !serverReachable) return;
  const chatId = SelfChatAppCore.powerChatId("todo", persistedState.chats, persistedState.messages);
  const reminders = chatId ? SelfChatAppCore.todoReminders(persistedState.messages.filter(message => message.chatId === chatId)) : [];
  const signature = JSON.stringify(reminders);
  if (signature === sentReminders) return;
  sentReminders = signature;
  try {
    const result = await SelfChatCloud.request("/api/reminders/list", { method: "POST", json: { seq: serverSeq, reminders }, keepalive: true });
    if (result.behind) sentReminders = null;
  } catch (_) { sentReminders = null; } // sent again with the next change or connection
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && remindersTimer) void sendReminders(); });

const canRing = CLOUD_MODE && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
async function ringSubscription() {
  return (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() || null;
}
async function startRinging() {
  const { key } = await SelfChatCloud.request("/api/reminders");
  if (!key) throw new Error("The key for notifications is not set in SelfChat yet");
  const registration = await navigator.serviceWorker.ready;
  const wanted = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));
  let subscription = await registration.pushManager.getSubscription();
  const current = subscription?.options?.applicationServerKey;
  if (current && String(new Uint8Array(current)) !== String(wanted)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  await SelfChatCloud.request("/api/reminders/phone", { method: "POST", json: { endpoint: subscription.endpoint } });
}
async function stopRinging() {
  const subscription = canRing ? await ringSubscription() : null;
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await SelfChatCloud.request("/api/reminders/forget", { method: "POST", json: { endpoint } });
}
async function renderRingButton() {
  const button = $("#phoneRemindersButton");
  button.hidden = !canRing;
  if (!canRing) return;
  const on = Notification.permission === "granted" && Boolean(await ringSubscription().catch(() => null));
  button.setAttribute("aria-pressed", String(on));
  button.querySelector("b").textContent = Notification.permission === "denied" ? "Blocked" : on ? "On" : "Off";
}
$("#phoneRemindersButton").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (button.getAttribute("aria-pressed") === "true") {
      await stopRinging();
      showToast("This device no longer rings for to-dos");
    } else if (await Notification.requestPermission() !== "granted") {
      showToast("Notifications are blocked for SelfChat. Allow them in the browser's site settings, then try again.", 6000);
    } else {
      // A browser can take half a minute to get its first push address.
      button.querySelector("b").textContent = "Turning on…";
      await startRinging();
      sentReminders = null;
      await sendReminders();
      showToast("This device now rings when a to-do is due");
    }
  } catch (error) {
    showToast(`Could not change notifications: ${error.message}`, 6000);
  } finally {
    button.disabled = false;
    await renderRingButton();
  }
});
if (canRing) {
  // The browser may have given this device a new push address since the last visit.
  window.addEventListener("load", async () => {
    if (Notification.permission === "granted" && await ringSubscription().catch(() => null)) await startRinging().catch(() => {});
  });
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type !== "open-message" || typeof event.data.id !== "string") return;
    const hash = new URLSearchParams({ message: event.data.id }).toString();
    if (location.hash.slice(1) === hash) void openLinkedMessageFromLocation();
    else location.hash = hash;
  });
}

setInterval(checkTodoClock, 10000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkTodoClock(); });

function drawTodoMenu(message) {
  const open = !globalViewOpen && Boolean(message) && isTodoChat(message.chatId) && SelfChatAppCore.isTodoOpen(message);
  const item = name => elements.contextMenu.querySelector(`[data-action="${name}"]`);
  item("todo-remind").hidden = !open || Boolean(SelfChatAppCore.todoDueAt(message));
  ["todo-snooze", "todo-repeat"].forEach(name => {
    item(name).hidden = !open;
    item(name).setAttribute("aria-expanded", "false");
  });
  elements.contextMenu.querySelectorAll("[data-todo-choice]").forEach(button => { button.hidden = true; });
}

// Returns whether the menu entry was one of the to-do's.
function handleTodoAction(action, message) {
  if (!action.startsWith("todo-")) return false;
  if (action === "todo-snooze" || action === "todo-repeat") {
    const button = elements.contextMenu.querySelector(`[data-action="${action}"]`);
    const show = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(show));
    elements.contextMenu.querySelectorAll(`[data-todo-choice="${action}"]`).forEach(choice => {
      choice.hidden = !show || (choice.dataset.action === "todo-repeat-none" && !message.repeat);
      if (choice.dataset.repeat) choice.disabled = message.repeat?.every === choice.dataset.repeat;
    });
    const menu = elements.contextMenu;
    menu.style.top = `${Math.max(6, Math.min(menu.offsetTop, window.innerHeight - menu.offsetHeight - 6))}px`;
    return true;
  }
  closeContextMenu();
  if (action === "todo-remind") openTodoTimeDialog(message.id);
  else if (action.startsWith("todo-snooze-")) {
    const set = SelfChatAppCore.todoSnoozeFields(action.slice("todo-snooze-".length));
    changeTodo(message.id, set);
    showToast(`Snoozed until ${formatTodoTime(set.snoozedUntil)}`, 3000);
  } else {
    const every = { "todo-repeat-day": "day", "todo-repeat-week": "week" }[action] || null;
    changeTodo(message.id, SelfChatAppCore.todoRepeatFields(message, every));
    showToast(every ? `Repeats ${TODO_REPEAT_LABELS[every].toLowerCase()}` : "No longer repeats", 3000);
  }
  return true;
}

let todoTimeMessageId = null;
function openTodoTimeDialog(messageId) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return;
  todoTimeMessageId = messageId;
  const at = SelfChatAppCore.todoDueAt(message);
  // A new reminder starts at the next full hour.
  const date = at ? new Date(at) : new Date(Math.ceil((Date.now() + 60000) / 3600000) * 3600000);
  const two = value => String(value).padStart(2, "0");
  $("#todoTimeInput").value = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
  $("#todoTimeTitle").textContent = at ? "Change the time" : "Remind me";
  $("#removeTodoTimeButton").hidden = !at;
  $("#todoTimeDialog").showModal();
}
$("#todoTimeForm").addEventListener("submit", event => {
  event.preventDefault();
  const date = new Date($("#todoTimeInput").value);
  if (Number.isNaN(date.getTime())) return;
  $("#todoTimeDialog").close();
  changeTodo(todoTimeMessageId, { remindAt: date.toISOString(), snoozedUntil: null });
});
$("#removeTodoTimeButton").addEventListener("click", () => {
  $("#todoTimeDialog").close();
  changeTodo(todoTimeMessageId, { remindAt: "", snoozedUntil: null });
});
$("#cancelTodoTimeButton").addEventListener("click", () => $("#todoTimeDialog").close());

function redrawTodoLists() {
  if (globalViewOpen) return renderGlobalConversation({ scroll: false });
  if (isTodoChat(state.activeChatId)) renderMessages({ scroll: "preserve" });
  if (isTodoChat(splitChatId)) {
    const { scrollTop } = elements.splitMessageStage;
    renderSplitConversation();
    requestAnimationFrame(() => { elements.splitMessageStage.scrollTop = scrollTop; });
  }
}

// Changes fields of a to-do at once on screen; the change waits on this device (clock) until stored.
function changeTodo(messageId, set) {
  const message = state.messages.find(item => item.id === messageId);
  if (!message) return;
  const edit = { set: { ...(queuedEdits.get(messageId)?.set || {}), ...set, updatedAt: new Date().toISOString() }, at: new Date().toISOString() };
  queuedEdits.set(messageId, edit);
  keepQueuedEdit(messageId, edit);
  SelfChatAppCore.applyFields(message, edit.set);
  redrawTodoLists();
  renderChats();
  renderDataStatus();
  scheduleQueuedEdits();
}

function storedQueuedEdits() {
  try {
    const value = JSON.parse(localStorage.getItem(QUEUED_EDITS_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch (_) { return {}; }
}

// Reads the list again before each write: another tab of this device may have added its own.
function keepQueuedEdit(messageId, edit) {
  const all = storedQueuedEdits();
  if (edit) all[messageId] = edit; else delete all[messageId];
  try {
    if (Object.keys(all).length) localStorage.setItem(QUEUED_EDITS_KEY, JSON.stringify(all));
    else localStorage.removeItem(QUEUED_EDITS_KEY);
  } catch (error) { console.warn("A to-do change could not be kept on this device", error); }
}

function restoreQueuedEdits() {
  Object.entries(storedQueuedEdits()).forEach(([id, edit]) => { if (edit?.set && !queuedEdits.has(id)) queuedEdits.set(id, edit); });
  applyQueuedEdits();
  scheduleQueuedEdits();
}

function applyQueuedEdits() {
  if (!queuedEdits.size) return;
  state.messages.forEach(message => {
    const edit = queuedEdits.get(message.id);
    if (edit) SelfChatAppCore.applyFields(message, edit.set);
  });
}

// An ordinary save leaves the queued fields to the queue: they are saved once, by it.
function stateWithoutQueuedEdits() {
  if (!queuedEdits.size) return state;
  const stored = new Map((persistedState.messages || []).map(message => [message.id, message]));
  return { ...state, messages: state.messages.map(message => {
    const edit = queuedEdits.get(message.id);
    const base = edit && (stored.get(message.id) || pendingSends.get(message.id));
    return base ? SelfChatAppCore.withoutFields(message, base, edit.set) : message;
  }) };
}

let queuedEditsTimer = null;
let queuedEditsRunning = false;
let queuedEditsDelay = 5000;
function scheduleQueuedEdits(delay = 0) {
  if (!queuedEdits.size) return;
  clearTimeout(queuedEditsTimer);
  queuedEditsTimer = setTimeout(() => void sendQueuedEdits(), delay);
}

// Each queued change is put on the message as it is stored now, never on an old copy of it: after
// a lost connection the log is read first, so a change made meanwhile on another device stays.
async function sendQueuedEdits() {
  if (appBlocked || queuedEditsRunning) return;
  const retry = () => {
    scheduleQueuedEdits(queuedEditsDelay);
    queuedEditsDelay = Math.min(queuedEditsDelay * 2, 60000);
  };
  if (CLOUD_MODE && cloudBehind) {
    scheduleGapFill();
    return retry();
  }
  queuedEditsRunning = true;
  try {
    for (const [id, edit] of [...queuedEdits]) {
      if (pendingSends.has(id)) continue; // its message goes first; markStored comes back here
      let refused = null;
      try {
        const run = commitQueue.then(async () => {
          const base = persistedState.messages.find(message => message.id === id);
          if (!base) return;
          const value = SelfChatAppCore.applyFields(structuredClone(base), edit.set);
          if (JSON.stringify(value) !== JSON.stringify(base)) await sendOps([{ op: "put", store: "messages", value }]);
        });
        commitQueue = run.catch(() => {});
        await run;
      } catch (error) {
        if (SelfChatDevice.shouldWait(error)) return retry();
        refused = error;
      }
      queuedEditsDelay = 5000;
      if (queuedEdits.get(id) !== edit) { scheduleQueuedEdits(); continue; } // changed again meanwhile
      queuedEdits.delete(id);
      keepQueuedEdit(id, null);
      if (refused) {
        const base = persistedState.messages.find(message => message.id === id);
        state.messages = state.messages.map(message => message.id === id && base ? SelfChatAppCore.withoutFields(message, base, edit.set) : message);
        redrawTodoLists();
        renderChats();
        showToast(`The to-do was not changed: ${refused.message}`, 6000);
      } else updateMessageMeta(id);
      renderDataStatus();
    }
  } finally { queuedEditsRunning = false; }
}

// ---- SC-39: rambles. The Bets chat ties each message to one of today's games, or to one bet ------
// One chat can be the Bets chat (`bets: true` on the chat). Above its typing box: today's games that
// have a bet (bettracker BT-105, through SelfChat's own server, which holds the key), and under the
// game that is on, its bets. What is on stays on: every message sent gets a `ramble` field. Chats
// that are not the Bets chat do none of this. The list is kept on the device: the chips draw from
// it at once, and it is asked for once when the chat opens and on the refresh button, never on a timer.
function betsChatOpen() {
  return !globalViewOpen && powerChatId("bets") === activeChat()?.id;
}

// SC-60: the Ladders chat (`ladders: true` on the chat) uses the same bar, list, view and picker as the
// Bets chat, with ladders in place of games and bets. A chat is one of the two at most.
function rambleKindOf(chatId) {
  if (!chatId) return null;
  return ["bets", "ladders"].find(key => powerChatId(key) === chatId) || null;
}

function openRambleKind() {
  return globalViewOpen ? null : rambleKindOf(activeChat()?.id);
}

function rambleLists() {
  if (!rambleListsCache) {
    try { rambleListsCache = JSON.parse(localStorage.getItem(RAMBLE_LISTS_KEY) || "{}") || {}; } catch (_) { rambleListsCache = {}; }
  }
  return rambleListsCache;
}

function rambleListFor(date) {
  return SelfChatAppCore.normalizeRambleList(rambleLists()[date]);
}

function allRambleLists() {
  return Object.values(rambleLists()).map(SelfChatAppCore.normalizeRambleList).filter(Boolean);
}

function keepRambleList(list) {
  const lists = { ...rambleLists(), [list.date]: list };
  Object.keys(lists).sort().slice(0, -7).forEach(day => delete lists[day]);
  rambleListsCache = lists;
  try { localStorage.setItem(RAMBLE_LISTS_KEY, JSON.stringify(lists)); } catch (_) {}
}

// What is on is kept on this device for the betting day it was picked on (the day ends at 05:00).
function ramblePick() {
  try {
    const pick = JSON.parse(localStorage.getItem(RAMBLE_PICK_KEY) || "null");
    return pick?.game?.key && pick.date === SelfChatAppCore.rambleDayOf() ? pick : null;
  } catch (_) {
    return null;
  }
}

function setRamblePick(pick) {
  try {
    if (pick) localStorage.setItem(RAMBLE_PICK_KEY, JSON.stringify(pick));
    else localStorage.removeItem(RAMBLE_PICK_KEY);
  } catch (_) {}
}

// SC-60: the ladder that is on, kept as the game is: on this device, for the betting day.
function ladderPick() {
  try {
    const pick = JSON.parse(localStorage.getItem(LADDER_PICK_KEY) || "null");
    return pick?.id && pick.date === SelfChatAppCore.rambleDayOf() ? pick : null;
  } catch (_) {
    return null;
  }
}

function setLadderPick(ladder) {
  try {
    if (ladder) localStorage.setItem(LADDER_PICK_KEY, JSON.stringify({ date: SelfChatAppCore.rambleDayOf(), id: ladder.id, name: ladder.name, board: ladder.board }));
    else localStorage.removeItem(LADDER_PICK_KEY);
  } catch (_) {}
}

// Today's ladders as the chips show them; one that is on but no longer listed still shows, so it can
// be turned off.
function shownLadders() {
  const list = rambleListFor(SelfChatAppCore.rambleDayOf());
  const pick = ladderPick();
  const ladders = [...(list?.ladders || [])];
  if (pick && !ladders.some(ladder => ladder.id === pick.id)) ladders.push({ id: pick.id, name: pick.name, board: pick.board });
  return { list, pick, ladders, active: pick && ladders.find(ladder => ladder.id === pick.id) };
}

// A ladder's board: kept on the message, else as a list on this device has it.
function ladderBoardOf(tie) {
  if (!tie) return "";
  return tie.board || allRambleLists().flatMap(list => list.ladders || []).find(ladder => ladder.id === tie.ladder && ladder.board)?.board || "";
}

// The field a message sent now gets: none outside the Bets and Ladders chats or with no chip on.
function rambleFields() {
  if (openRambleKind() === "ladders") {
    const ramble = SelfChatAppCore.ladderFieldFor(shownLadders().active);
    return ramble ? { ramble } : {};
  }
  if (!betsChatOpen()) return {};
  const pick = ramblePick();
  const ramble = pick && SelfChatAppCore.rambleFieldFor(pick.date, pick.game, pick.bet);
  return ramble ? { ramble } : {};
}

function rambleViewMessages(messages) {
  const match = SelfChatAppCore.rambleViewMatcher(rambleView, messages, allRambleLists());
  rambleGameMarks.clear();
  return messages.filter(message => {
    const how = match(message);
    if (how === "game") rambleGameMarks.add(message.id);
    return Boolean(how);
  });
}

function rambleTagHtml(message, readOnly) {
  if (!message.ramble) return "";
  const ladder = SelfChatAppCore.normalizeLadderTie(message.ramble);
  if (ladder) {
    const inner = `<b>Ladder</b><span>${escapeHtml(ladder.ladderName)}</span>`;
    if (readOnly) return `<span class="ramble-tag ramble-tag-ladder">${inner}</span>`;
    return `<button class="ramble-tag ramble-tag-ladder" type="button" data-ramble-tag title="Show this ladder's messages">${inner}</button>`;
  }
  const tie = SelfChatAppCore.normalizeRamble(message.ramble);
  if (!tie) return "";
  const kind = tie.bet ? "Bet" : "Game";
  const inner = `<b>${kind}</b><span>${escapeHtml(tie.bet ? tie.betText : tie.gameName)}</span>`;
  if (readOnly) return `<span class="ramble-tag${tie.bet ? " ramble-tag-bet" : ""}">${inner}</span>`;
  return `<button class="ramble-tag${tie.bet ? " ramble-tag-bet" : ""}" type="button" data-ramble-tag title="Change this message's game or bet, or show this ${kind.toLowerCase()}'s messages">${inner}</button>`;
}

// Today's games as the chips show them; a game that is on but no longer listed still shows, so it
// can be turned off.
function rambleShownGames() {
  const date = SelfChatAppCore.rambleDayOf();
  const list = rambleListFor(date);
  const pick = ramblePick();
  const games = list ? [...list.games] : [];
  if (pick && !games.some(game => game.key === pick.game.key)) games.push({ key: pick.game.key, name: pick.game.name, sport: "", bets: pick.bet ? [{ id: pick.bet.id, text: pick.bet.text, odds: "", settled: false }] : [] });
  return { date, list, pick, games };
}

function rambleChipHtml({ on, attrs, label, show, settled = false, noBet = false }) {
  return `<span class="ramble-chip-group${on ? " on" : ""}${settled ? " settled" : ""}${noBet ? " no-bet" : ""}"><button class="ramble-chip" type="button" ${attrs} aria-pressed="${on}">${label}</button>${on ? `<button class="ramble-show" type="button" data-ramble-show="${show}" title="Show only these messages">show</button>` : ""}</span>`;
}

// SC-60: a ladder's name is cut when it is long; its rung never is.
function ladderLabelHtml(ladder) {
  return `<span class="ladder-name">${escapeHtml(ladder.name)}</span>${ladder.rung ? `<small>${escapeHtml(SelfChatAppCore.ladderRungText(ladder))}</small>` : ""}`;
}

function drawLadderChips() {
  const { list, pick, ladders } = shownLadders();
  const status = rambleLoading ? "Loading the ladders…" : rambleStatus || (!list ? "No list yet" : !list.ladders ? "bettracker sent no ladders" : !list.ladders.length ? "No ladders today" : "");
  const row = $("#rambleGames");
  const left = row.scrollLeft;
  const bets = $("#rambleBets");
  bets.hidden = true;
  bets.closest(".ramble-scroll").hidden = true;
  bets.innerHTML = "";
  row.innerHTML = ladders.map(ladder => rambleChipHtml({
    on: pick?.id === ladder.id,
    settled: SelfChatAppCore.isLadderOver(ladder),
    attrs: `data-ramble-ladder="${escapeHtml(ladder.id)}" title="${escapeHtml(ladder.name)}"`,
    label: ladderLabelHtml(ladder),
    show: "ladder"
  })).join("") + (status ? `<span class="ramble-status">${escapeHtml(status)}</span>` : "");
  row.scrollLeft = left;
  if (rambleRevealPending) revealChip(row, row.querySelector(".ramble-chip-group.on"));
  updateRambleScroller(row);
  updateComposerState();
}

function drawRambleChips() {
  if (openRambleKind() === "ladders") return drawLadderChips();
  const { list, pick, games } = rambleShownGames();
  const status = rambleLoading ? "Loading today's games…" : rambleStatus || (list && !list.games.length ? (list.nbaSchedule === "ok" ? "No games today" : "No games with a bet today") : !list ? "No list yet" : "");
  // SC-43: games with a bet first, then the day's other NBA games in a quieter style (by tip-off).
  // SC-47: the reload button sits outside the row (it stays at the left); drawing again keeps where
  // the row was scrolled to.
  const row = $("#rambleGames");
  const gamesLeft = row.scrollLeft;
  const betsLeft = $("#rambleBets").scrollLeft;
  row.innerHTML = games.map(game => rambleChipHtml({ on: pick?.game.key === game.key, noBet: game.hasBet === false, attrs: `data-ramble-game="${escapeHtml(game.key)}" title="${escapeHtml(game.hasBet === false ? `${game.name} · no bet` : game.name)}"`, label: escapeHtml(game.name), show: "game" })).join("")
    + (status ? `<span class="ramble-status">${escapeHtml(status)}</span>` : "");
  const active = pick && games.find(game => game.key === pick.game.key);
  const bets = $("#rambleBets");
  bets.hidden = !active?.bets.length;
  bets.closest(".ramble-scroll").hidden = bets.hidden;
  bets.innerHTML = active ? active.bets.map(bet => rambleChipHtml({
    on: pick.bet?.id === bet.id,
    settled: bet.settled,
    attrs: `data-ramble-bet="${escapeHtml(bet.id)}" title="${escapeHtml(bet.text)}"`,
    label: `${escapeHtml(bet.text)}${bet.odds ? `<small>${escapeHtml(bet.odds)}</small>` : ""}`,
    show: "bet"
  })).join("") : "";
  const sameGame = bets.dataset.game === (active?.key || "");
  bets.dataset.game = active?.key || "";
  row.scrollLeft = gamesLeft;
  bets.scrollLeft = sameGame ? betsLeft : 0;
  if (rambleRevealPending) {
    revealChip(row, row.querySelector(".ramble-chip-group.on"));
    revealChip(bets, bets.querySelector(".ramble-chip-group.on"));
  }
  updateRambleScroller(row);
  updateRambleScroller(bets);
  updateComposerState();
}

// ---- SC-47: the games row (and the bets row) scroll sideways, and never hide a game -------------
// Arrows at the ends show only when chips are hidden on that side; the mouse wheel and a drag move
// the row; on the phone it swipes (native). A thin bar drawn over the row's bottom edge shows while
// it moves (a real scrollbar would make the row taller). The active chip is brought into view when
// it becomes active and when the chat opens, until the owner moves the row himself.

function arrowWidthOf(row) {
  return row.closest(".ramble-scroll")?.querySelector(".ramble-arrow")?.offsetWidth || 30;
}

// Scrolls the row so the chip is wholly in view, clear of the arrows.
function revealChip(row, chip, smooth = false) {
  if (!row || !chip || row.scrollWidth <= row.clientWidth + 1) return;
  const pad = arrowWidthOf(row);
  const rowBox = row.getBoundingClientRect();
  const box = chip.getBoundingClientRect();
  let target = row.scrollLeft;
  if (box.left < rowBox.left + pad) target += box.left - rowBox.left - pad;
  else if (box.right > rowBox.right - pad) target += box.right - rowBox.right + pad;
  else return;
  row.scrollTo({ left: Math.max(0, target), behavior: smooth ? "smooth" : "auto" });
  if (!smooth) updateRambleScroller(row);
}

function updateRambleScroller(row) {
  const wrap = row?.closest(".ramble-scroll");
  if (!wrap) return;
  const max = row.scrollWidth - row.clientWidth;
  const [left, right] = ["left", "right"].map(side => wrap.querySelector(`.ramble-arrow[data-side="${side}"]`));
  left.hidden = !(max > 1 && row.scrollLeft > 1);
  right.hidden = !(max > 1 && row.scrollLeft < max - 1);
  const bar = wrap.querySelector(".ramble-scrollbar > span");
  if (bar && max > 1) {
    const share = row.clientWidth / row.scrollWidth;
    bar.style.width = `${share * 100}%`;
    bar.style.left = `${(row.scrollLeft / max) * (1 - share) * 100}%`;
  }
}

function showRambleScrollbar(row) {
  const bar = row.closest(".ramble-scroll")?.querySelector(".ramble-scrollbar");
  if (!bar || row.scrollWidth <= row.clientWidth + 1) return;
  bar.classList.add("show");
  clearTimeout(rambleScrollbarTimers.get(bar));
  rambleScrollbarTimers.set(bar, setTimeout(() => bar.classList.remove("show"), 900));
}

function setupRambleScroller(row) {
  const wrap = row.closest(".ramble-scroll");
  row.addEventListener("scroll", () => {
    updateRambleScroller(row);
    showRambleScrollbar(row);
  }, { passive: true });
  // The owner moving the row ends the automatic bringing-into-view.
  const userMoved = () => { rambleRevealPending = false; };
  row.addEventListener("touchstart", userMoved, { passive: true });
  wrap.querySelectorAll(".ramble-arrow").forEach(arrow => {
    arrow.addEventListener("mousedown", event => event.preventDefault()); // keeps the typing box focused
    arrow.addEventListener("click", event => {
      event.stopPropagation();
      userMoved();
      const step = Math.max(120, row.clientWidth * 0.8) * (arrow.dataset.side === "left" ? -1 : 1);
      row.scrollBy({ left: step, behavior: "smooth" });
    });
  });
  // A mouse wheel turned over the row moves it sideways, while it can move that way.
  row.addEventListener("wheel", event => {
    if (event.ctrlKey) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const pixels = delta * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? row.clientWidth : 1);
    const max = row.scrollWidth - row.clientWidth;
    if (max <= 1 || !pixels || (pixels < 0 && row.scrollLeft <= 0) || (pixels > 0 && row.scrollLeft >= max - 1)) return;
    event.preventDefault();
    userMoved();
    row.scrollLeft += pixels;
  }, { passive: false });
  // A drag with the mouse; past a few pixels it is a drag, and the click that ends it does nothing.
  let drag = null;
  row.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" || event.button !== 0 || row.scrollWidth <= row.clientWidth + 1) return;
    drag = { id: event.pointerId, x: event.clientX, left: row.scrollLeft, moved: false };
  });
  row.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      userMoved();
      row.setPointerCapture(event.pointerId);
      row.classList.add("dragging");
    }
    row.scrollLeft = drag.left - dx;
  });
  const endDrag = event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved) {
      row.classList.remove("dragging");
      // The click that follows a drag is not a tap on a chip.
      const swallow = click => { click.stopPropagation(); click.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
    drag = null;
  };
  row.addEventListener("pointerup", endDrag);
  row.addEventListener("pointercancel", endDrag);
  if ("ResizeObserver" in window) new ResizeObserver(() => updateRambleScroller(row)).observe(row);
}
setupRambleScroller($("#rambleGames"));
setupRambleScroller($("#rambleBets"));

function rambleErrorText(status, code) {
  if (code === "RAMBLE_NOT_SET") return "The key for bettracker is not set";
  if (code === "RAMBLE_KEY_REFUSED") return "bettracker refused the key";
  if (status === 401) return "Sign in again to load the list";
  if (status === 404) return "The list comes from the cloud";
  return "bettracker is not answering";
}

async function fetchRambleList() {
  const date = SelfChatAppCore.rambleDayOf();
  rambleLoading = true;
  rambleStatus = "";
  if (openRambleKind()) drawRambleChips();
  try {
    const response = await fetch(`/api/ramble?date=${date}`, { credentials: "same-origin", cache: "no-store" });
    const body = await response.json().catch(() => null);
    const list = response.ok ? SelfChatAppCore.normalizeRambleList(body) : null;
    if (list?.date === date) keepRambleList(list);
    else rambleStatus = `${rambleListFor(date) ? "Last list · " : ""}${response.ok ? "The list could not be read" : rambleErrorText(response.status, body?.error?.code)}`;
  } catch (_) {
    rambleStatus = rambleListFor(date) ? "Offline · the last list" : "Offline · no list yet";
  } finally {
    rambleLoading = false;
    if (openRambleKind()) drawRambleChips();
  }
}

function renderRambleBar(chat) {
  const bar = $("#rambleBar");
  const kind = rambleKindOf(chat?.id);
  if (!kind) {
    rambleOpenedChatId = null;
    if (!bar.hidden) {
      bar.hidden = true;
      updateComposerState();
    }
    return;
  }
  bar.hidden = false;
  const what = kind === "ladders" ? "ladders" : "games";
  $("#rambleGames").setAttribute("aria-label", `Today's ${what}`);
  const refresh = bar.querySelector("[data-ramble-refresh]");
  refresh.title = `Refresh today's ${what}`;
  refresh.setAttribute("aria-label", refresh.title);
  const opening = rambleOpenedChatId !== chat.id;
  if (opening) rambleRevealPending = true;
  drawRambleChips();
  renderRambleViewStatus();
  if (opening) {
    rambleOpenedChatId = chat.id;
    void fetchRambleList();
  }
}

function renderRambleViewStatus() {
  const box = $("#rambleViewStatus");
  if (!rambleView) {
    box.hidden = true;
    return;
  }
  const chatMessages = state.messages.filter(message => message.chatId === rambleView.chatId);
  const count = messagesFor().length;
  const marked = rambleGameMarks.size;
  $("#rambleViewKind").textContent = { bet: "Bet", ladder: "Ladder" }[rambleView.kind] || "Game";
  $("#rambleViewTitle").textContent = SelfChatAppCore.rambleViewTitle(rambleView, chatMessages, allRambleLists());
  $("#rambleViewCount").textContent = `${count} message${count === 1 ? "" : "s"}${marked ? ` · ${marked} of the game` : ""}`;
  box.hidden = false;
}

async function openRambleView(view) {
  const power = SelfChatAppCore.chatPower(view.kind === "ladder" ? "ladders" : "bets");
  const chat = state.chats.find(item => item.id === powerChatId(power.key));
  if (!chat) {
    showToast(`No ${power.name} yet: open a chat's ⌄ menu in the list, then ${power.make}`, 6000);
    return false;
  }
  if (globalViewOpen || state.activeChatId !== chat.id) await selectChat(chat.id);
  rambleView = { ...view, chatId: chat.id };
  renderMessages({ scroll: "bottom" });
  renderRambleViewStatus();
  return true;
}

function closeRambleView({ render = true } = {}) {
  if (!rambleView) return;
  rambleView = null;
  rambleGameMarks.clear();
  $("#rambleViewStatus").hidden = true;
  if (render) renderMessages({ scroll: "bottom" });
}

// bettracker's links: ?ramble=bet:<id>, ?ramble=game:<date>:<game key> and ?ramble=ladder:<id> open that view.
async function openRambleFromLocation() {
  const params = new URLSearchParams(location.search);
  const raw = params.get("ramble");
  if (raw === null) return false;
  params.delete("ramble");
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
  const view = SelfChatAppCore.parseRambleAddress(raw);
  if (!view) {
    showToast("That ramble link is not one SelfChat knows", 5000);
    return false;
  }
  return openRambleView(view);
}

// SC-42: one chat at a time has each power; the chat menu turns it on or off.
async function toggleChatPower(key, chatId) {
  const power = SelfChatAppCore.chatPower(key);
  const chat = state.chats.find(item => item.id === chatId);
  if (!power || !chat) return;
  closeContextMenu();
  const before = structuredClone(state.chats);
  const making = powerChatId(key) !== chatId;
  SelfChatAppCore.setChatPower(key, state.chats, chatId, making, new Date().toISOString(), state.messages);
  powerChatMemo = null;
  try {
    await saveState();
    powerChatMemo = null;
    // SC-60: a view belongs to the power its chat had.
    if (rambleView && rambleKindOf(rambleView.chatId) !== (rambleView.kind === "ladder" ? "ladders" : "bets")) closeRambleView({ render: false });
    rambleOpenedChatId = null;
    render();
    showToast(making ? `${chat.name} is the ${power.name}` : `${chat.name} is no longer the ${power.name}`);
  } catch (_) {
    state.chats = before;
    powerChatMemo = null;
    render();
    showToast(`The ${power.name} could not be changed`, 5000);
  }
}

// The chat menu has one entry per power, in the order of the list.
SelfChatAppCore.CHAT_POWERS.forEach(power => {
  const item = document.createElement("button");
  item.type = "button";
  item.setAttribute("role", "menuitem");
  item.dataset.chatAction = power.key;
  item.dataset.chatPower = power.key;
  item.textContent = power.make;
  elements.chatContextMenu.append(item);
});

// A tap on a chip keeps the typing box focused (on the phone the keyboard stays up).
$("#rambleBar").addEventListener("mousedown", event => {
  if (event.target.closest("button") && document.activeElement === elements.messageInput) event.preventDefault();
});
$("#rambleBar").addEventListener("click", event => {
  if (event.target.closest("#closeRambleView")) return closeRambleView();
  if (event.target.closest("[data-ramble-refresh]")) return void fetchRambleList();
  const { date, pick, games } = rambleShownGames();
  const show = event.target.closest("[data-ramble-show]");
  const ladderChip = event.target.closest("[data-ramble-ladder]");
  if (ladderChip) {
    const { ladders, pick: on } = shownLadders();
    const ladder = ladders.find(item => item.id === ladderChip.dataset.rambleLadder);
    setLadderPick(!ladder || on?.id === ladder.id ? null : ladder);
    rambleRevealPending = true;
    return drawRambleChips();
  }
  if (show?.dataset.rambleShow === "ladder") {
    const on = ladderPick();
    if (on) void openRambleView({ kind: "ladder", ladder: on.id });
    return;
  }
  if (show) {
    if (pick) void openRambleView(show.dataset.rambleShow === "bet" && pick.bet ? { kind: "bet", bet: pick.bet.id } : { kind: "game", date: pick.date, game: pick.game.key });
    return;
  }
  const gameChip = event.target.closest("[data-ramble-game]");
  if (gameChip) {
    const game = games.find(item => item.key === gameChip.dataset.rambleGame);
    setRamblePick(!game || pick?.game.key === game.key ? null : { date, game: { key: game.key, name: game.name }, bet: null });
    rambleRevealPending = true;
    return drawRambleChips();
  }
  const betChip = event.target.closest("[data-ramble-bet]");
  if (betChip && pick) {
    const bet = games.find(item => item.key === pick.game.key)?.bets.find(item => item.id === betChip.dataset.rambleBet);
    setRamblePick({ ...pick, bet: !bet || pick.bet?.id === bet.id ? null : { id: bet.id, text: bet.text } });
    rambleRevealPending = true;
    drawRambleChips();
  }
});

// ---- SC-46: change a sent message's game or bet ---------------------------------------------------
// A click on a message's tag, or "Change game / bet" / "Add game / bet" in its menu, opens the games
// and bets of that message's day. Picking a game (and maybe one of its bets) and Save, or None,
// rewrites only the message's `ramble` field: an edit (needs a connection, no clock, no "edited"
// mark). Several selected messages change together. "Show" opens the tag's view, as the tag did.

// The cloud answered last time and the browser has a network (a live socket can stay "open" for a
// while after the phone loses its connection).
function connectedNow() {
  return serverReachable && navigator.onLine !== false;
}

function retagTargetIds(messageId) {
  const selected = selectedActionMessageIds();
  const ids = selected.includes(messageId) ? selected : [messageId];
  return ids.filter(id => {
    const message = state.messages.find(item => item.id === id);
    return message && message.type !== "divider" && rambleKindOf(message.chatId);
  });
}

// SC-52: the selection bar's "Game / bet" (Bets chat; "Ladder" in the Ladders chat) opens the picker for
// every selected message.
function updateRetagSelectedButton() {
  const button = $("#retagSelectedButton");
  const kind = globalViewOpen ? null : rambleKindOf(state.activeChatId);
  const selected = kind ? selectedActionMessageIds() : [];
  button.textContent = kind === "ladders" ? "Ladder" : "Game / bet";
  button.hidden = !selected.some(id => retagTargetIds(id).length);
  button.disabled = !connectedNow();
  button.title = button.disabled ? "Needs a connection" : "";
}

function retagMessages() {
  return (retag?.ids || []).map(id => state.messages.find(item => item.id === id)).filter(Boolean);
}

const retagWords = () => retag?.kind === "ladders" ? "ladder" : "game or bet";

// What stops the change now, in words; "" when it can be saved.
function retagBlocker() {
  if (!connectedNow()) return `Changing the ${retagWords()} needs a connection`;
  if (retagMessages().some(message => pendingSends.has(message.id))) return "Still waiting to be stored (clock): change it once it has its tick";
  return "";
}

// The day's games as the chips show them, plus the games and bets the messages are tied to now,
// so a tie that is no longer listed still shows (and can be kept or changed).
function retagGames() {
  const list = retag.list || rambleListFor(retag.date);
  const games = list ? list.games.map(game => ({ ...game, bets: [...game.bets] })) : [];
  const add = (key, name, bet) => {
    let game = games.find(item => item.key === key);
    if (!game) games.push(game = { key, name, sport: "", hasBet: true, bets: [] });
    if (bet && !game.bets.some(item => item.id === bet.id)) game.bets.push({ id: bet.id, text: bet.text, odds: "", settled: false });
  };
  retagMessages().forEach(message => {
    const tie = SelfChatAppCore.normalizeRamble(message.ramble);
    if (tie?.date === retag.date) add(tie.game, tie.gameName, tie.bet ? { id: tie.bet, text: tie.betText } : null);
  });
  if (retag.draft.game) add(retag.draft.game.key, retag.draft.game.name, retag.draft.bet);
  return { list, games };
}

// SC-60: the ladders to pick from: the ones alive now, the ones that ended on the message's day, and
// what the messages are tied to now.
function retagLadders() {
  const dayList = retag.list || rambleListFor(retag.date);
  const ladders = [];
  const add = ladder => { if (ladder && !ladders.some(item => item.id === ladder.id)) ladders.push(ladder); };
  [rambleListFor(SelfChatAppCore.rambleDayOf()), dayList].forEach(list => list?.ladders?.forEach(add));
  retagMessages().forEach(message => {
    const tie = SelfChatAppCore.normalizeLadderTie(message.ramble);
    if (tie) add({ id: tie.ladder, name: tie.ladderName, board: tie.board });
  });
  add(retag.draft.ladder);
  return { list: dayList, ladders };
}

const retagChipHtml = ({ on, attrs, label, noBet = false }) => `<button class="retag-chip${on ? " on" : ""}${noBet ? " no-bet" : ""}" type="button" ${attrs} aria-pressed="${on}">${label}</button>`;

function retagLadderParts(first, count) {
  const { ladders } = retagLadders();
  const { draft } = retag;
  const tied = Boolean(SelfChatAppCore.normalizeLadderTie(first.ramble));
  return {
    title: count > 1 ? `Ladder of ${count} messages` : tied ? "Change ladder" : "Add ladder",
    rows: `<div class="retag-row retag-ladders" role="group" aria-label="Ladders">${ladders.map(ladder => retagChipHtml({ on: draft.ladder?.id === ladder.id, noBet: SelfChatAppCore.isLadderOver(ladder), attrs: `data-retag-ladder="${escapeHtml(ladder.id)}" title="${escapeHtml(ladder.name)}"`, label: ladderLabelHtml(ladder) })).join("")}</div>`,
    status: retag.loading ? "Loading the ladders…" : retag.status || (ladders.length ? "" : "No ladders to pick from"),
    show: tied ? "Show this ladder's messages" : "",
    ready: Boolean(draft.ladder)
  };
}

function retagGameParts(first, count) {
  const { list, games } = retagGames();
  const { draft } = retag;
  const tie = SelfChatAppCore.normalizeRamble(first.ramble);
  const active = draft.game && games.find(game => game.key === draft.game.key);
  return {
    title: count > 1 ? `Game or bet of ${count} messages` : tie ? "Change game / bet" : "Add game / bet",
    rows: `<div class="retag-row retag-games" role="group" aria-label="Games">${games.map(game => retagChipHtml({ on: draft.game?.key === game.key, noBet: game.hasBet === false, attrs: `data-retag-game="${escapeHtml(game.key)}" title="${escapeHtml(game.name)}"`, label: escapeHtml(game.name) })).join("")}</div>`
      + (active?.bets.length ? `<div class="retag-row retag-bets" role="group" aria-label="Bets of this game">${active.bets.map(bet => retagChipHtml({ on: draft.bet?.id === bet.id, attrs: `data-retag-bet="${escapeHtml(bet.id)}" title="${escapeHtml(bet.text)}"`, label: `${escapeHtml(bet.text)}${bet.odds ? `<small>${escapeHtml(bet.odds)}</small>` : ""}` })).join("")}</div>` : ""),
    status: retag.loading ? "Loading the day's games…" : retag.status || (!games.length ? (list ? "No games that day" : "No list for that day") : ""),
    show: tie ? `Show this ${tie.bet ? "bet" : "game"}'s messages` : "",
    ready: Boolean(draft.game)
  };
}

function drawRetagPicker() {
  const picker = $("#retagPicker");
  if (!retag) return;
  const messages = retagMessages();
  const first = messages.find(message => message.id === retag.firstId) || messages[0];
  if (!first) return closeRetagPicker();
  const blocker = retagBlocker();
  const count = messages.length;
  const { title, rows, status, show, ready } = (retag.kind === "ladders" ? retagLadderParts : retagGameParts)(first, count);
  const day = new Date(`${retag.date}T12:00:00`);
  const hadFocus = picker.contains(document.activeElement);
  picker.innerHTML = `<div class="retag-head"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(dayFormat.format(day))}</span></div>`
    + rows
    + (status ? `<p class="retag-status">${escapeHtml(status)}</p>` : "")
    + (blocker ? `<p class="retag-status retag-blocked">${escapeHtml(blocker)}</p>` : "")
    + `<div class="retag-actions">`
    + (count === 1 && show ? `<button type="button" data-retag-show>${show}</button>` : "")
    + `<span></span>`
    + (messages.some(message => message.ramble) ? `<button type="button" data-retag-none${blocker ? " disabled" : ""}>None</button>` : "")
    + `<button type="button" data-retag-cancel>Cancel</button>`
    + `<button class="primary" type="button" data-retag-save${blocker || !ready ? " disabled" : ""}>Save</button></div>`;
  // Drawn again while it is open (the list arrived): the keyboard stays in the picker.
  if (hadFocus) focusRetagPicker();
}

function focusRetagPicker() {
  const picker = $("#retagPicker");
  (picker.querySelector(".retag-chip.on") || picker.querySelector(".retag-chip") || picker.querySelector("[data-retag-cancel]"))?.focus();
}

function placeRetagPicker(anchor) {
  const picker = $("#retagPicker");
  const sheet = window.innerWidth < 700;
  picker.classList.toggle("sheet", sheet);
  if (sheet) {
    picker.style.left = picker.style.top = "";
    return;
  }
  const rect = (anchor || elements.messageStage).getBoundingClientRect();
  const width = Math.min(picker.offsetWidth, window.innerWidth - 12);
  picker.style.left = `${Math.max(6, Math.min(rect.left, window.innerWidth - width - 6))}px`;
  const below = rect.bottom + 6;
  picker.style.top = `${below + picker.offsetHeight > window.innerHeight - 6 ? Math.max(6, rect.top - picker.offsetHeight - 6) : below}px`;
}

function openRetagPicker(messageId, anchor) {
  const ids = retagTargetIds(messageId);
  const message = state.messages.find(item => item.id === messageId);
  if (!ids.length || !message) return;
  closeContextMenu();
  closeProjectPicker();
  const kind = rambleKindOf(message.chatId);
  const tie = SelfChatAppCore.normalizeRamble(message.ramble);
  const ladder = SelfChatAppCore.normalizeLadderTie(message.ramble);
  const date = tie?.date || SelfChatAppCore.rambleDayOf(new Date(message.createdAt));
  retag = {
    ids, kind, firstId: messageId, date, list: null, loading: false, status: "",
    draft: kind === "ladders"
      ? { ladder: ladder ? { id: ladder.ladder, name: ladder.ladderName, board: ladder.board } : null }
      : { game: tie ? { key: tie.game, name: tie.gameName } : null, bet: tie?.bet ? { id: tie.bet, text: tie.betText } : null }
  };
  const picker = $("#retagPicker");
  picker.setAttribute("aria-label", kind === "ladders" ? "Ladder of this message" : "Game or bet of this message");
  drawRetagPicker();
  picker.hidden = false;
  placeRetagPicker(anchor);
  focusRetagPicker();
  // A list kept before the update has no ladders in it: it is asked for again.
  const kept = rambleListFor(date);
  if (!kept || (kind === "ladders" && !kept.ladders)) void fetchRetagList(date);
}

function closeRetagPicker() {
  if (!retag) return;
  retag = null;
  $("#retagPicker").hidden = true;
  $("#retagPicker").innerHTML = "";
}

// The list of the message's day, when this device does not have it (an older day).
async function fetchRetagList(date) {
  const mine = retag;
  mine.loading = true;
  drawRetagPicker();
  try {
    const response = await fetch(`/api/ramble?date=${date}`, { credentials: "same-origin", cache: "no-store" });
    const body = await response.json().catch(() => null);
    const list = response.ok ? SelfChatAppCore.normalizeRambleList(body) : null;
    if (list?.date === date) {
      mine.list = list;
      keepRambleList(list);
    } else mine.status = response.ok ? "The list could not be read" : rambleErrorText(response.status, body?.error?.code);
  } catch (_) {
    mine.status = "Offline · no list for that day";
  } finally {
    mine.loading = false;
    if (retag === mine) drawRetagPicker();
  }
}

async function saveRetag(ramble) {
  const blocker = retagBlocker();
  if (blocker) return void showToast(blocker, 5000);
  const messages = retagMessages();
  const what = retagWords();
  const wasSelection = selectedActionMessageIds().includes(retag?.firstId);
  closeRetagPicker();
  const now = new Date().toISOString();
  const before = new Map();
  messages.forEach(message => {
    const copy = structuredClone(message);
    if (SelfChatAppCore.setMessageRamble(message, ramble)) {
      message.updatedAt = now;
      before.set(message.id, copy);
    }
  });
  if (!before.size) return;
  const words = ramble ? `About ${SelfChatAppCore.rambleTagText(ramble)}` : `No ${what}`;
  try {
    await saveState();
    // As after Move: a message that left the open game's view must not stay selected out of sight.
    if (wasSelection) clearMessageSelection();
    renderMessages({ scroll: "preserve" });
    if (rambleView) renderRambleViewStatus();
    showToast(before.size > 1 ? `${before.size} messages · ${words}` : words);
  } catch (error) {
    before.forEach((copy, id) => {
      const message = state.messages.find(item => item.id === id);
      if (!message) return;
      Object.keys(message).forEach(key => delete message[key]);
      Object.assign(message, copy);
    });
    renderMessages({ scroll: "preserve" });
    showToast(error?.code === "QUEUED" ? error.message : `The ${what} could not be changed (it needs a connection)`, 5000);
  }
}

$("#retagPicker").addEventListener("click", event => {
  if (!retag) return;
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  if (button.hasAttribute("data-retag-cancel")) return closeRetagPicker();
  if (button.hasAttribute("data-retag-save")) return void saveRetag(retag.kind === "ladders"
    ? SelfChatAppCore.ladderFieldFor(retag.draft.ladder)
    : SelfChatAppCore.rambleFieldFor(retag.date, retag.draft.game, retag.draft.bet));
  if (button.hasAttribute("data-retag-none")) return void saveRetag(null);
  if (button.hasAttribute("data-retag-show")) {
    const ramble = retagMessages()[0]?.ramble;
    const tie = SelfChatAppCore.normalizeRamble(ramble);
    const ladder = SelfChatAppCore.normalizeLadderTie(ramble);
    closeRetagPicker();
    if (ladder) void openRambleView({ kind: "ladder", ladder: ladder.ladder });
    else if (tie) void openRambleView(tie.bet ? { kind: "bet", bet: tie.bet } : { kind: "game", date: tie.date, game: tie.game });
    return;
  }
  if (button.dataset.retagLadder !== undefined) {
    const id = button.dataset.retagLadder;
    retag.draft = { ladder: retag.draft.ladder?.id === id ? null : retagLadders().ladders.find(item => item.id === id) || null };
    drawRetagPicker();
    return void $("#retagPicker").querySelector(`[data-retag-ladder="${CSS.escape(id)}"]`)?.focus();
  }
  if (retag.kind === "ladders") return;
  const { games } = retagGames();
  if (button.dataset.retagGame !== undefined) {
    const game = games.find(item => item.key === button.dataset.retagGame);
    retag.draft = !game || retag.draft.game?.key === game.key ? { game: null, bet: null } : { game: { key: game.key, name: game.name }, bet: null };
  } else if (button.dataset.retagBet !== undefined && retag.draft.game) {
    const bet = games.find(item => item.key === retag.draft.game.key)?.bets.find(item => item.id === button.dataset.retagBet);
    retag.draft = { ...retag.draft, bet: !bet || retag.draft.bet?.id === bet.id ? null : { id: bet.id, text: bet.text } };
  } else return;
  const focus = button.dataset.retagGame !== undefined ? `[data-retag-game="${CSS.escape(button.dataset.retagGame)}"]` : `[data-retag-bet="${CSS.escape(button.dataset.retagBet)}"]`;
  drawRetagPicker();
  $("#retagPicker").querySelector(focus)?.focus();
});
$("#retagPicker").addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeRetagPicker();
  }
});
["online", "offline"].forEach(name => window.addEventListener(name, () => {
  if (retag) drawRetagPicker();
  updateRetagSelectedButton();
}));
document.addEventListener("click", event => {
  // The path, not the target: a chip clicked in the picker is drawn again (detached) by then.
  if (retag && !event.composedPath().some(node => node instanceof Element && node.matches("#retagPicker, [data-ramble-tag], #messageContextMenu, #retagSelectedButton"))) closeRetagPicker();
});

// ---- SC-26: Share to SelfChat from another phone app --------------------------------------------
// The service worker keeps what was shared on this device; here the owner picks a chat, and it
// lands in that chat's composer (text in the box, files in the file tray), ready to send.
let incomingShare = null;
async function openIncomingShare() {
  const params = new URLSearchParams(location.search);
  const shareId = params.get("share");
  if (!shareId) return;
  params.delete("share");
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
  if (shareId === "failed") return showToast("The shared item could not be received. Try sharing it again.", 6000);
  incomingShare = await SelfChatDevice.shareGet(shareId).catch(() => null);
  if (!incomingShare) return showToast("The shared item is no longer here. Try sharing it again.", 6000);
  const text = SelfChatDevice.shareText(incomingShare);
  const files = incomingShare.files || [];
  $("#shareSummary").textContent = [files.length ? `${files.length} file${files.length === 1 ? "" : "s"}` : "", text ? `“${text.length > 120 ? `${text.slice(0, 120)}…` : text}”` : ""].filter(Boolean).join(" · ") || "Nothing to send";
  const chats = SelfChatAppCore.sortChatsByPinAndActivity(state.chats, state.messages);
  $("#shareChatList").innerHTML = chats.map(chat => `<button class="share-chat-choice" type="button" data-share-chat-id="${escapeHtml(chat.id)}"><span class="share-chat-emoji" aria-hidden="true">${escapeHtml(chat.emoji || "💬")}</span><span>${chat.pinnedAt ? "📌 " : ""}${escapeHtml(chat.name)}</span></button>`).join("");
  $("#shareDialog").showModal();
}

async function finishIncomingShare(chatId) {
  const share = incomingShare;
  incomingShare = null;
  $("#shareDialog").close();
  if (!share) return;
  if (chatId) {
    await selectChat(chatId);
    const text = SelfChatDevice.shareText(share);
    if (text) {
      elements.messageInput.value = elements.messageInput.value ? `${elements.messageInput.value}\n${text}` : text;
      state.drafts[chatId] = elements.messageInput.value;
      resizeComposer();
      updateComposerState();
    }
    if (share.files?.length) stageAttachments(share.files.map(file => new File([file.blob], file.name || "Shared file", { type: file.type || file.blob.type })));
    elements.messageInput.focus();
  }
  await SelfChatDevice.shareDelete(share.id).catch(() => {});
}

$("#shareChatList").addEventListener("click", event => {
  const choice = event.target.closest("[data-share-chat-id]");
  if (choice) void finishIncomingShare(choice.dataset.shareChatId);
});
$("#cancelShareButton").addEventListener("click", () => void finishIncomingShare(null));
$("#shareDialog").addEventListener("cancel", event => { event.preventDefault(); void finishIncomingShare(null); });

// ---- Touch: a long press opens the same menu a right-click opens (iPhone has no contextmenu event) ----
(() => {
  let timer = null;
  let start = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  document.addEventListener("touchstart", event => {
    cancel();
    if (event.touches.length !== 1) return;
    const target = event.target.closest("#messageList [data-message-id], #chatList [data-chat-id]");
    if (!target || event.target.closest("a, input, textarea, select, [data-chat-menu-id], [data-copy-code-index]")) return;
    const touch = event.touches[0];
    start = { x: touch.clientX, y: touch.clientY };
    timer = setTimeout(() => {
      timer = null;
      target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y }));
    }, 650);
  }, { passive: true });
  document.addEventListener("touchmove", event => {
    const touch = event.touches[0];
    if (timer && start && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) cancel();
  }, { passive: true });
  document.addEventListener("touchend", cancel, { passive: true });
  document.addEventListener("touchcancel", cancel, { passive: true });
  // Android fires its own contextmenu on a long press; ours must not open the menu a second time.
  document.addEventListener("contextmenu", cancel, true);
})();

startApp();

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  void refreshOfflineAppStatus();
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  void refreshOfflineAppStatus();
});
window.addEventListener("online", () => void refreshOfflineAppStatus());
window.addEventListener("offline", () => void refreshOfflineAppStatus());

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js")
      .then(async registration => {
        await registration?.update().catch(() => {});
        await refreshOfflineAppStatus();
      })
      .catch(error => console.error("Service worker registration failed", error));
  });
}
