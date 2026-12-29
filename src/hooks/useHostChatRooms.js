import {useCallback, useRef, useState} from 'react';
import {AppState} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import useUserStore from '@stores/userStore';
import {subscribeForegroundNotification} from '@utils/notifications';
import {listHostPartyChatRooms} from '@utils/api/hostChatApi';
import {isHostPartyChatNotification} from '@utils/partyChatNotification';

export default function useHostChatRooms() {
  const token = useUserStore(state => state.accessToken);
  const [result, setResult] = useState(null);
  const request = useRef(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const rooms = await listHostPartyChatRooms(controller.signal);
      if (!controller.signal.aborted) setResult({token, rooms, error: null});
    } catch (error) {
      if (controller.signal.aborted) return;
      const body = error.response?.data;
      const message = [body?.originalMessage, body?.message, body?.error]
        .find(value => typeof value === 'string' && value.trim());
      setResult(previous => ({
        token,
        rooms: previous?.token === token ? previous.rooms : [],
        error: message ?? '채팅방을 불러오지 못했어요.',
      }));
    }
  }, [token]);

  useFocusEffect(useCallback(() => {
    refresh();
    const unsubscribe = subscribeForegroundNotification(message => {
      if (isHostPartyChatNotification(message?.data)) refresh();
    });
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      request.current?.abort();
      unsubscribe();
      appState.remove();
    };
  }, [refresh]));

  const current = result?.token === token ? result : null;
  return {rooms: current?.rooms ?? [], error: current?.error, loading: !current, refresh};
}
