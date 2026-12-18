'use strict';
/**
 * The Telegram client both bots use (audit: package majors, 2026-12-17).
 *
 * node-telegram-bot-api 2.x is a rewrite with no 0.x compatibility: every
 * method takes one params object, there are no onText/processUpdate events,
 * and errors are typed. 0.67 pulled in the old `request` stack (request,
 * form-data, tough-cookie, uuid) with critical advisories. This file keeps
 * the 0.x surface the code uses (about 330 calls in bot.js, server.js and the
 * portal) on top of 2.x's `Api` and `longPoll`, so the bots behave as before:
 *
 *   sendMessage(chatId, text, opts), answerCallbackQuery(id, opts),
 *   editMessageText(text, { chat_id, message_id, ... }), sendDocument(chatId,
 *   file, opts, { filename, contentType }), onText(re, (msg, match) => ...),
 *   on('message' | 'callback_query' | 'pre_checkout_query' | <message type>),
 *   processUpdate(update), startPolling(), getFileLink(fileId), ...
 *
 * Errors keep 0.x's shape: code 'ETELEGRAM', message "ETELEGRAM: 400 Bad
 * Request: ...", response.body { ok, error_code, description, parameters }.
 */
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { Api, InputFile, longPoll, TelegramApiError, NetworkError, TimeoutError } = require('node-telegram-bot-api');

const API_ROOT = 'https://api.telegram.org';

// 0.x's list: the first of these a message has is its type, emitted as an event of its own
const MESSAGE_TYPES = [
  'text', 'animation', 'audio', 'channel_chat_created', 'contact', 'delete_chat_photo', 'dice', 'document',
  'game', 'group_chat_created', 'invoice', 'left_chat_member', 'location', 'migrate_from_chat_id',
  'migrate_to_chat_id', 'new_chat_members', 'new_chat_photo', 'new_chat_title', 'passport_data', 'photo',
  'pinned_message', 'poll', 'sticker', 'successful_payment', 'supergroup_chat_created', 'video', 'video_note',
  'voice', 'video_chat_started', 'video_chat_ended', 'video_chat_participants_invited', 'video_chat_scheduled',
  'message_auto_delete_timer_changed', 'chat_invite_link', 'chat_member_updated', 'web_app_data',
  'message_reaction',
];
// update kinds other than message, emitted under their own name as 0.x did
const OTHER_UPDATES = [
  'edited_message', 'channel_post', 'edited_channel_post', 'business_connection', 'business_message',
  'edited_business_message', 'deleted_business_messages', 'message_reaction', 'message_reaction_count',
  'inline_query', 'chosen_inline_result', 'callback_query', 'shipping_query', 'pre_checkout_query',
  'purchased_paid_media', 'poll', 'poll_answer', 'my_chat_member', 'chat_member', 'chat_join_request',
  'chat_boost', 'removed_chat_boost',
];

/** A 2.x error in 0.x's shape, so `err.message` regexes and `err.code` checks keep working. */
function asV1Error(err) {
  if (err instanceof TelegramApiError) {
    const e = new Error(`ETELEGRAM: ${err.errorCode} ${err.description}`);
    e.code = 'ETELEGRAM';
    e.response = { statusCode: err.errorCode, body: { ok: false, error_code: err.errorCode, description: err.description, parameters: err.parameters } };
    e.cause = err;
    return e;
  }
  if (err instanceof NetworkError || err instanceof TimeoutError) {
    const e = new Error(`EFATAL: ${err.message}`);
    e.code = 'EFATAL';
    e.cause = err;
    return e;
  }
  return err;
}

// 0.x took the deprecated disable_web_page_preview; the Bot API now wants link_preview_options
function form(opts) {
  const out = { ...(opts || {}) };
  if ('disable_web_page_preview' in out) {
    if (out.disable_web_page_preview && !out.link_preview_options) out.link_preview_options = { is_disabled: true };
    delete out.disable_web_page_preview;
  }
  // 0.x accepted reply_markup already as a JSON string
  if (typeof out.reply_markup === 'string') {
    try { out.reply_markup = JSON.parse(out.reply_markup); } catch (_) { /* leave it */ }
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/** A file argument as 0.x took it: a file_id or URL string, a local path, a Buffer or a stream. */
async function inputFile(file, fileOpts = {}) {
  const meta = {};
  if (fileOpts.filename) meta.filename = String(fileOpts.filename);
  if (fileOpts.contentType) meta.contentType = String(fileOpts.contentType);
  if (Buffer.isBuffer(file) || file instanceof Uint8Array) {
    return new InputFile(new Uint8Array(file), { filename: meta.filename || 'file', ...(meta.contentType ? { contentType: meta.contentType } : {}) });
  }
  if (file instanceof Readable) {
    const name = meta.filename || (typeof file.path === 'string' ? path.basename(file.path) : 'file');
    return new InputFile(Readable.toWeb(file), { filename: name, ...(meta.contentType ? { contentType: meta.contentType } : {}) });
  }
  if (typeof file === 'string' && !/^https?:\/\//iu.test(file) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    const { fromPath } = require('node-telegram-bot-api/node');
    return fromPath(file, meta.filename || meta.contentType ? meta : undefined);
  }
  return file; // a file_id or a URL Telegram fetches itself
}

class TelegramClient extends EventEmitter {
  /**
   * token: the bot token. options: { polling: bool, onlyFirstMatch?, apiRoot?, fetch? (tests pass a fake) }.
   */
  constructor(token, options = {}) {
    super();
    this.token = token;
    this.options = options;
    this.apiRoot = options.apiRoot || API_ROOT;
    this.api = options.api || new Api(token, { apiRoot: this.apiRoot, ...(options.fetch ? { fetch: options.fetch } : {}) });
    this._textRegexpCallbacks = [];
    this._polling = null;
    if (options.polling) this.startPolling();
  }

  /** Any Bot API method with a params object (0.x's _request took { form }). */
  async _request(method, { form: params } = {}) {
    try { return await this.api.request(method, form(params)); }
    catch (err) { throw asV1Error(err); }
  }
  _call(method, params) { return this._request(method, { form: params }); }

  async _send(method, field, chatId, file, opts, fileOpts) {
    const value = await inputFile(file, fileOpts);
    return this._call(method, { ...form(opts), chat_id: chatId, [field]: value });
  }

  // ---- updates ----

  onText(regexp, callback) { this._textRegexpCallbacks.push({ regexp, callback }); }

  /** One update, dispatched as 0.x did: 'message', its type, then every onText that matches. */
  processUpdate(update) {
    if (!update || typeof update !== 'object') return;
    const message = update.message;
    if (message) {
      const metadata = { type: MESSAGE_TYPES.find(t => message[t]) };
      this.emit('message', message, metadata);
      if (metadata.type) this.emit(metadata.type, message, metadata);
      if (message.text) {
        for (const reg of this._textRegexpCallbacks) {
          const result = reg.regexp.exec(message.text);
          if (!result) continue;
          reg.regexp.lastIndex = 0;
          reg.callback(message, result);
          if (this.options.onlyFirstMatch) break;
        }
      }
      return;
    }
    for (const kind of OTHER_UPDATES) {
      if (update[kind]) { this.emit(kind, update[kind]); return; }
    }
  }

  /** Long polling until stopPolling(); a failure is reported as 'polling_error' and polling goes on. */
  startPolling() {
    if (this._polling) return Promise.resolve();
    const ac = new AbortController();
    const state = { ac };
    this._polling = state;
    const loop = async () => {
      while (this._polling === state && !ac.signal.aborted) {
        try {
          for await (const update of longPoll(this.api, { timeout: 30, onError: err => this.emit('polling_error', asV1Error(err)) }, ac.signal)) {
            try { this.processUpdate(update); }
            catch (err) { this.emit('error', err); }
          }
        } catch (err) {
          if (ac.signal.aborted) break;
          this.emit('polling_error', asV1Error(err));
        }
        if (ac.signal.aborted || this._polling !== state) break;
        await new Promise(r => { const t = setTimeout(r, 5000); t.unref && t.unref(); });
      }
    };
    state.done = loop();
    return Promise.resolve();
  }

  async stopPolling() {
    const state = this._polling;
    if (!state) return;
    this._polling = null;
    state.ac.abort();
    await state.done.catch(() => {});
  }

  isPolling() { return !!this._polling; }

  // ---- methods, with 0.x's argument order ----

  getMe() { return this._call('getMe', {}); }
  setWebHook(url, opts = {}) { return this._call('setWebhook', { ...opts, url }); }
  deleteWebHook(opts = {}) { return this._call('deleteWebhook', opts); }
  setMyCommands(commands, opts = {}) { return this._call('setMyCommands', { ...opts, commands }); }

  sendMessage(chatId, text, opts = {}) { return this._call('sendMessage', { ...form(opts), chat_id: chatId, text }); }
  sendChatAction(chatId, action, opts = {}) { return this._call('sendChatAction', { ...opts, chat_id: chatId, action }); }
  answerCallbackQuery(callbackQueryId, opts = {}) { return this._call('answerCallbackQuery', { ...opts, callback_query_id: callbackQueryId }); }
  editMessageText(text, opts = {}) { return this._call('editMessageText', { ...form(opts), text }); }
  editMessageReplyMarkup(replyMarkup, opts = {}) { return this._call('editMessageReplyMarkup', { ...opts, reply_markup: replyMarkup }); }
  deleteMessage(chatId, messageId, opts = {}) { return this._call('deleteMessage', { ...opts, chat_id: chatId, message_id: messageId }); }

  getChat(chatId, opts = {}) { return this._call('getChat', { ...opts, chat_id: chatId }); }
  getChatMember(chatId, userId, opts = {}) { return this._call('getChatMember', { ...opts, chat_id: chatId, user_id: userId }); }
  getChatMemberCount(chatId, opts = {}) { return this._call('getChatMemberCount', { ...opts, chat_id: chatId }); }

  sendDocument(chatId, doc, opts, fileOpts) { return this._send('sendDocument', 'document', chatId, doc, opts, fileOpts); }
  sendPhoto(chatId, photo, opts, fileOpts) { return this._send('sendPhoto', 'photo', chatId, photo, opts, fileOpts); }
  sendVideo(chatId, video, opts, fileOpts) { return this._send('sendVideo', 'video', chatId, video, opts, fileOpts); }
  sendVoice(chatId, voice, opts, fileOpts) { return this._send('sendVoice', 'voice', chatId, voice, opts, fileOpts); }
  sendAudio(chatId, audio, opts, fileOpts) { return this._send('sendAudio', 'audio', chatId, audio, opts, fileOpts); }

  sendInvoice(chatId, title, description, payload, providerToken, currency, prices, opts = {}) {
    return this._call('sendInvoice', { ...opts, chat_id: chatId, title, description, payload, provider_token: providerToken, currency, prices });
  }
  answerPreCheckoutQuery(preCheckoutQueryId, ok, opts = {}) {
    return this._call('answerPreCheckoutQuery', { ...opts, pre_checkout_query_id: preCheckoutQueryId, ok: !!ok });
  }

  getFile(fileId, opts = {}) { return this._call('getFile', { ...opts, file_id: fileId }); }
  /** The download URL of a file, as 0.x gave it (it holds the token: never log or show it). */
  async getFileLink(fileId, opts = {}) {
    const file = await this.getFile(fileId, opts);
    return `${this.apiRoot}/file/bot${this.token}/${file.file_path}`;
  }
}

module.exports = TelegramClient;
module.exports.TelegramClient = TelegramClient;
module.exports.asV1Error = asV1Error;
module.exports.MESSAGE_TYPES = MESSAGE_TYPES;
