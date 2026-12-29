const screen = (value, params) => ({kind: 'screen', value, params});

const resolvePath = path => {
  const [pathname] = path.split(/[?#]/);
  const normalized = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const notice = /^(?:notices?|notice-detail|noticedetail)\/([1-9]\d*)$/.exec(normalized);
  if (notice && Number.isSafeInteger(Number(notice[1]))) {
    return screen('NoticeDetail', {noticeId: Number(notice[1])});
  }
  if (/^(?:notices?|notice-list|noticelist)$/.test(normalized)) {
    return screen('NoticeList');
  }
  if (/^(?:notifications?|notification-center|notificationcenter)$/.test(normalized)) {
    return screen('NotificationCenter');
  }
  const party = /^(?:party|parties)\/detail\/([1-9]\d*)$/.exec(normalized);
  if (party && Number.isSafeInteger(Number(party[1]))) {
    return screen('MyMeetDetail', {partyId: Number(party[1])});
  }
  const guesthouse = /^(?:guesthouse-management|guesthousemanagement|guesthouses)\/([1-9]\d*)$/.exec(normalized);
  if (guesthouse && Number.isSafeInteger(Number(guesthouse[1]))) {
    return screen('GuesthouseManagement', {guesthouseId: Number(guesthouse[1])});
  }
  return null;
};

const invalid = {kind: 'invalid'};

export const resolveNotificationLink = value => {
  if (typeof value !== 'string') return invalid;
  const url = value.trim();
  if (!url || url.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(url) || /%(?![\da-f]{2})/i.test(url)) {
    return invalid;
  }

  const web = /^https?:\/\/([^/?#]+)(.*)$/i.exec(url);
  if (web) {
    const [, authority, path] = web;
    const host = /^([a-z0-9-]+(?:\.[a-z0-9-]+)*\.?)(?::(\d{1,5}))?$/i.exec(authority);
    if (!host || host[1].length > 254 || (host[2] && Number(host[2]) > 65535) ||
        host[1].replace(/\.$/, '').split('.').some(label => label.length > 63 || label.startsWith('-') || label.endsWith('-'))) {
      return invalid;
    }
    const hostname = host[1].replace(/\.$/, '').toLowerCase();
    const internal = ['ddakji.kr', 'www.ddakji.kr', 'dev.ddakji.kr'].includes(hostname)
      ? resolvePath(path)
      : null;
    return internal ?? {kind: 'link', value: url};
  }

  const app = /^(?:ddakji|ddakjihost):\/\/(.*)$/i.exec(url);
  if (app) return resolvePath(app[1]) ?? invalid;
  if (url.startsWith('//') || /^[a-z][a-z\d+.-]*:/i.test(url)) return invalid;
  return resolvePath(url) ?? invalid;
};
