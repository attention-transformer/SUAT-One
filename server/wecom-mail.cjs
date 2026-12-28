'use strict';

const {createHash} = require('node:crypto');
const {normalizeJson, normalizeLinks} = require('../public/lib/mail-import.js');

const pageSize = 100;
const pageLimit = 25;
const detailBatchSize = 50;
const hour = 60 * 60 * 1000;
const day = 24 * hour;
const shanghaiOffset = 8 * hour;
const text = value => typeof value === 'string' ? value : '';

function queryTime(epoch) {
  return new Date(epoch + shanghaiOffset).toISOString().slice(0, 19).replace('T', ' ');
}

function parseResponse(output, message) {
  try {
    const result = JSON.parse(text(output).trim());
    if (result && typeof result === 'object' && !Array.isArray(result) &&
        !result.error && (!Object.hasOwn(result, 'errcode') || result.errcode === 0)) return result;
  } catch {
    // User-facing errors omit mailbox records and tool output.
  }
  throw new Error(message);
}

async function searchInbox(run, query) {
  const mails = new Map();
  const cursors = new Set();
  let cursor = '';
  for (let page = 0; page < pageLimit; page++) {
    const params = cursor ? {...query, cursor} : query;
    const stdout = await run(['mail', 'search', '--json', JSON.stringify(params)]);
    const result = parseResponse(stdout, '企业微信未返回可用的邮件列表。请检查邮箱读取权限后重试。');
    if (text(result.notice).trim()) {
      throw new Error('企业微信提示本次搜索结果可能不完整。请缩小首次同步范围后重试。');
    }
    if (typeof result.has_more !== 'boolean' || (Object.hasOwn(result, 'mails') && !Array.isArray(result.mails))) {
      throw new Error('企业微信返回的分页结果不完整。请重试。');
    }

    for (const mail of result.mails || []) {
      const id = text(mail?.mail_id);
      if (!id.trim() || id.length > 4096) throw new Error('企业微信返回了一封无法识别的邮件。请重试。');
      mails.set(id, mail);
    }
    if (!result.has_more) {
      if (Number.isInteger(result.total_count) && mails.size < result.total_count) {
        throw new Error('企业微信返回的搜索结果未拉全。请缩小首次同步范围后重试。');
      }
      return mails;
    }
    cursor = text(result.next_cursor);
    if (!cursor || cursor.length > 8192 || cursors.has(cursor)) {
      throw new Error('企业微信返回的分页游标无法继续。请重试。');
    }
    cursors.add(cursor);
  }
  throw new Error('本次搜索的邮件较多，尚未拉完。请缩小首次同步范围后重试。');
}

async function getDetails(run, ids) {
  const params = JSON.stringify({mail_ids: ids});
  const stdout = await run(['mail', 'get', '--json', params, '--output-dir', '.']);
  const error = '部分邮件正文未能完整读取。请检查邮件权限后重试。';
  const {mail_list: rows} = parseResponse(stdout, error);
  if (!Array.isArray(rows) || rows.length !== ids.length ||
      rows.some(row => !row || typeof row !== 'object' || (Object.hasOwn(row, 'errcode') && row.errcode !== 0))) {
    throw new Error(error);
  }

  const keyed = rows.filter(row => typeof row.ori_mail_id === 'string' && row.ori_mail_id);
  if (keyed.length === rows.length) {
    const lookup = new Map(keyed.map(row => [row.ori_mail_id, row]));
    if (ids.some(id => !lookup.has(id))) throw new Error(error);
    return ids.map(id => lookup.get(id));
  }
  if (keyed.length) throw new Error(error);
  if (ids.length === 1) return rows;

  // Older detail responses may omit the echoed request ID.
  const individual = [];
  for (const id of ids) {
    const [row] = await getDetails(run, [id]);
    individual.push(row);
  }
  return individual;
}

async function readText(detail, readBody) {
  if (typeof detail.content === 'string' && (detail.content || !detail.file_path)) return detail.content;
  if (typeof detail.file_path === 'string' && detail.file_path && typeof readBody === 'function') {
    try {
      const body = await readBody(detail.file_path);
      if (typeof body === 'string') return body;
    } catch {
      // A local path or mailbox record never appears in the preview error.
    }
  }
  throw new Error('有邮件正文无法完整读取。请重试。');
}

function prepareMessage(id, header, detail, body) {
  const links = [];
  for (const match of body.matchAll(/(?<!!)\[([^\]\r\n]+)\]\(\s*(?:<(https?:\/\/[^<>\s]+)>|(https?:\/\/[^\s)]+))(?:\s+["'][^"'\r\n]*["'])?\s*\)/gi)) {
    links.push({label: match[1], url: match[2] || match[3]});
  }
  const rawDate = text(header.send_time);
  const date = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(rawDate)
    ? rawDate.replace(' ', 'T') + '+08:00'
    : rawDate;
  return normalizeJson({
    senderName: detail.sender?.name || header.sender?.name,
    senderEmail: detail.sender?.email || header.sender?.email,
    subject: text(detail.subject) || text(header.subject),
    body: body.replace(/!\[[^\]\r\n]*\]\(cid:[^)\s]+\)/gi, '[邮件内嵌图片请在企业微信查看]'),
    date,
    messageId: createHash('sha256').update(id).digest('hex') + '@wecom.local',
    attachments: (Array.isArray(detail.attachments) ? detail.attachments : []).map(attachment => text(attachment?.name)),
    folder: text(header.folder_name) || '收件箱',
    links: normalizeLinks(links),
  });
}

async function pullMail({run, days, since, now = new Date(), readBody, known = new Set()}) {
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('请选择 1 至 90 天的首次同步范围。');
  const through = Math.floor(now.valueOf() / 1000) * 1000;
  if (!Number.isFinite(through)) throw new Error('当前电脑时间不可用。请检查时间设置。');
  const checkpoint = since ? Date.parse(since) : NaN;
  if (since && (!Number.isFinite(checkpoint) || checkpoint > through)) throw new Error('上次同步时间无效。请检查时间设置。');
  // Repeat a short window to tolerate inclusive server bounds and delayed visibility.
  const begin = since ? checkpoint - hour : through - days * day;
  const inbox = await searchInbox(run, {
    folder_names: ['收件箱'], begin_time: queryTime(begin), end_time: queryTime(through), limit: pageSize,
  });
  const ids = [...inbox.keys()].filter(id => !known.has(createHash('sha256').update(id).digest('hex') + '@wecom.local'));
  const messages = [];
  for (let start = 0; start < ids.length; start += detailBatchSize) {
    const batch = ids.slice(start, start + detailBatchSize);
    const details = await getDetails(run, batch);
    for (let index = 0; index < batch.length; index++) {
      const id = batch[index];
      const detail = details[index];
      messages.push(prepareMessage(id, inbox.get(id), detail, await readText(detail, readBody)));
    }
  }
  return {messages, nextSince: new Date(through).toISOString(), warnings: []};
}

module.exports = {pullMail};
