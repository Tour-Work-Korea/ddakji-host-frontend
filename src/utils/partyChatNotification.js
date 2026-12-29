const notificationTypes = data =>
  [data?.type, data?.notificationType, data?.targetType].map(value =>
    String(value ?? '').toUpperCase(),
  );

const partyChatMessageTypes = ['PARTY_CHAT_MESSAGE', 'PARTY_CHAT_HOST_MESSAGE'];

export const isPartyChatMessageNotification = data =>
  notificationTypes(data).some(type => partyChatMessageTypes.includes(type));

export const isChatMessageNotification = data =>
  isPartyChatMessageNotification(data) ||
  notificationTypes(data).includes('COMPANION_CHAT_MESSAGE');

export const isHostPartyChatNotification = data =>
  isPartyChatMessageNotification(data) ||
  notificationTypes(data).includes('PARTY_CHAT_HOST_READY');

export const chatNotificationId = (...values) =>
  values.find(value => /^[1-9]\d*$/.test(String(value ?? '')));
