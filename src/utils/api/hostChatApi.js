import axios from 'axios';
import useUserStore from '@stores/userStore';

const apiBase = process.env.API_BASE_URL ?? '';
const chatBase = /^https:\/\/dev\.ddakji\.kr(?:\/|$)/.test(apiBase)
  ? 'https://chat-dev.ddakji.kr'
  : /^https:\/\/(?:api\.ddakji\.kr|ddakji\.kr|(?:api\.)?workaway\.kr)(?:\/|$)/.test(apiBase)
    ? 'https://chat.ddakji.kr'
    : null;

export async function listHostPartyChatRooms(signal) {
  const {accessToken, userRole} = useUserStore.getState();
  if (!accessToken || userRole !== 'HOST') return [];
  if (!chatBase) throw new Error('채팅 서버 주소를 확인할 수 없어요.');

  const {data} = await axios.get(`${chatBase}/api/v1/chat/rooms`, {
    params: {context: 'PARTY'},
    headers: {Authorization: `Bearer ${accessToken}`},
    withCredentials: false,
    timeout: 10000,
    signal,
  });
  if (useUserStore.getState().accessToken !== accessToken) return [];
  return Array.isArray(data) ? data.filter(room => room.roomType === 'PARTY_GROUP') : [];
}

export const chatUnreadCount = room => Math.max(0, Number(room.unreadCount) || 0);

export function hostChatRoomSession(roomId) {
  const {accessToken, userRole} = useUserStore.getState();
  if (!chatBase || !accessToken || userRole !== 'HOST' || !/^[1-9]\d*$/.test(String(roomId))) {
    throw new Error('채팅방을 열 수 없어요.');
  }
  const headers = {Authorization: `Bearer ${accessToken}`};
  const url = `${chatBase}/api/v1/chat/rooms/${roomId}`;
  const options = {headers, timeout: 10000, withCredentials: false};
  return {
    messages: (signal, cursorMessageId) => axios.get(`${url}/messages`, {
      ...options, signal, params: {cursorMessageId},
    }),
    search: (q, cursorMessageId, signal) => axios.get(`${url}/messages/search`, {
      ...options, signal, params: {q, cursorMessageId, size: 20},
    }),
    detail: signal => axios.get(url, {...options, signal}),
    members: signal => axios.get(`${url}/members`, {...options, signal}),
    imageUpload: asset => axios.post(`${url}/attachments/images/presigned-url`, {
      originalFilename: asset.fileName,
      contentType: asset.type,
      contentLength: asset.fileSize,
    }, options),
    imageDownload: (path, signal) => {
      const prefix = `/api/v1/chat/rooms/${roomId}/attachments/images/`;
      if (typeof path !== 'string' || !path.startsWith(prefix) ||
          !/^\d+\/download-url$/.test(path.slice(prefix.length))) {
        throw new Error('사진 주소를 확인할 수 없어요.');
      }
      return axios.get(`${chatBase}${path}`, {...options, signal});
    },
    profile: (userId, signal) => {
      if (!/^[1-9]\d*$/.test(String(userId))) throw new Error('회원 ID를 확인할 수 없어요.');
      return axios.get(`${chatBase}/api/v1/chat/users/${userId}/profile`, {...options, signal});
    },
    notification: notificationEnabled => axios.patch(
      `${url}/notification-settings`, {notificationEnabled}, options,
    ),
    read: (lastReadMessageId, signal) => axios.post(
      `${url}/read`, {lastReadMessageId}, {...options, signal},
    ),
    connect: () => new WebSocket(
      `${chatBase.replace(/^https:/, 'wss:')}/ws/chat/rooms/${roomId}`,
      null,
      {headers},
    ),
  };
}
