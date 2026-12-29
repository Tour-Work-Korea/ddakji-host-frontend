export const isHostPartyChatNotification = data =>
  [data?.type, data?.targetType].some(value =>
    /^(PARTY_CHAT_HOST_READY|PARTY_CHAT_HOST_MESSAGE)$/.test(String(value ?? '').toUpperCase()),
  );

export const chatNotificationId = (...values) =>
  values.find(value => /^[1-9]\d*$/.test(String(value ?? '')));
