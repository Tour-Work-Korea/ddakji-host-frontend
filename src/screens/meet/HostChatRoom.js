import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import dayjs from 'dayjs';
import BackIcon from '@assets/images/chevron_left_black.svg';
import PersonIcon from '@assets/images/person20_gray.svg';
import SearchIcon from '@assets/images/search_black.svg';
import MenuIcon from '@assets/images/chat_menu_black.svg';
import UpIcon from '@assets/images/chevron_up_black.svg';
import DownIcon from '@assets/images/chevron_down_black.svg';
import PlusIcon from '@assets/images/plus_black.svg';
import HostChatTools from './HostChatTools';
import {
  ChatAttachmentContent, ChatAttachmentPicker, ChatTextCopyModal, uploadChatPhoto,
} from './HostChatAttachments';
import ButtonScarlet from '@components/ButtonScarlet';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import useUserStore from '@stores/userStore';
import hostMeetApi from '@utils/api/hostMeetApi';
import {hostChatRoomSession} from '@utils/api/hostChatApi';

const mergeMessages = (previous, incoming) => [...new Map(
  [...(previous ?? []), ...incoming].map(message => [String(message.messageId), message]),
).values()].sort((a, b) => Number(a.messageId) - Number(b.messageId));

export default function HostChatRoom({route}) {
  const navigation = useNavigation();
  const {roomId, partyId, title} = route.params ?? {};
  const token = useUserStore(state => state.accessToken);
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [draft, setDraft] = useState('');
  const [connected, setConnected] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState(false);
  const [copyText, setCopyText] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const keyboardFrame = useRef(null);
  const pending = useRef(null);
  const socket = useRef(null);
  const scroll = useRef(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [index, setIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [more, setMore] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchRequest = useRef(null);
  const positions = useRef({});
  const searchResult = results?.[index];
  const anchor = searchResult?.messageId;
  const searchOpenRef = useRef(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
      if (!searchOpenRef.current) scroll.current?.scrollToEnd({animated: true});
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    const {signal} = controller;
    let connection;
    let revision = 0;
    setMessages(null);
    setError('');
    setUnavailable(false);
    setConnected(false);
    setSending(false);
    pending.current = null;
    const open = async () => {
      try {
        const {data: access} = await hostMeetApi.getPartyChatStatus(partyId);
        if (signal.aborted) return;
        if (access.status !== 'READY' || !access.roomId ||
            (roomId != null && String(access.roomId) !== String(roomId))) {
          setError('현재 이 회차의 채팅방을 이용할 수 없어요.');
          setUnavailable(true);
          return;
        }
        if (roomId == null) {
          navigation.setParams({roomId: access.roomId});
          return;
        }
        const session = hostChatRoomSession(roomId);
        const load = async () => {
          const current = ++revision;
          const {data} = await session.messages(signal);
          if (signal.aborted || current !== revision) return;
          const next = [...(data.messages ?? [])].sort((a, b) => Number(a.messageId) - Number(b.messageId));
          setMessages(previous => mergeMessages(previous, next));
          const last = next[next.length - 1];
          if (last?.messageId) session.read(last.messageId, signal).catch(() => {});
        };
        connection = session.connect();
        socket.current = connection;
        connection.onopen = () => { if (!signal.aborted) setConnected(true); };
        connection.onclose = () => {
          if (signal.aborted) return;
          setConnected(false);
          setSending(false);
          pending.current = null;
          setError('채팅 연결이 끊겼어요. 다시 연결해 주세요.');
        };
        connection.onmessage = event => {
          if (signal.aborted) return;
          let frame;
          try { frame = JSON.parse(event.data); } catch { return; }
          if (frame.type === 'ACK' && pending.current && frame.payload?.clientMessageId === pending.current.id) {
            const sentDraft = pending.current.sentDraft;
            pending.current = null;
            setSending(false);
            if (sentDraft != null) {
              setDraft(current => current === sentDraft ? '' : current);
            }
          }
          if (frame.type === 'ERROR') {
            pending.current = null;
            setSending(false);
            setError(frame.payload?.message || '메시지를 보내지 못했어요.');
          }
          if (frame.type === 'MESSAGE' || frame.type === 'ACK') {
            load().catch(() => { if (!signal.aborted) setError('메시지를 불러오지 못했어요.'); });
          }
        };
        await load();
      } catch (err) {
        if (signal.aborted) return;
        const body = err.response?.data;
        setError([body?.originalMessage, body?.message, body?.error]
          .find(value => typeof value === 'string' && value.trim()) ?? '채팅방을 불러오지 못했어요.');
      }
    };
    open();
    return () => {
      controller.abort();
      searchRequest.current?.abort();
      connection?.close();
      socket.current = null;
    };
  }, [partyId, roomId, token, attempt, navigation]));

  const resetSearch = () => {
    searchRequest.current?.abort();
    setResults(null);
    setIndex(0);
    setMore(false);
    setSearching(false);
    setSearchError('');
  };
  const closeSearch = () => {
    resetSearch();
    setQuery('');
    searchOpenRef.current = false;
    setSearchOpen(false);
    Keyboard.dismiss();
  };
  const runSearch = async (older = false) => {
    const term = query.trim();
    if (!term || searching) return;
    searchRequest.current?.abort();
    const controller = new AbortController();
    searchRequest.current = controller;
    setSearching(true);
    setSearchError('');
    Keyboard.dismiss();
    try {
      const cursor = older ? results[results.length - 1].messageId : undefined;
      const {data} = await hostChatRoomSession(roomId).search(term, cursor, controller.signal);
      if (controller.signal.aborted) return;
      const added = older ? data.filter(item => !results.some(
        existing => String(existing.messageId) === String(item.messageId),
      )) : data;
      setResults(older ? [...results, ...added] : added);
      setIndex(older && added.length ? results.length : older ? index : 0);
      setMore(data.length === 20 && added.length > 0);
    } catch (err) {
      if (!controller.signal.aborted) {
        const body = err.response?.data;
        setSearchError([body?.originalMessage, body?.message, body?.error]
          .find(value => typeof value === 'string' && value.trim()) ?? '메시지를 검색하지 못했어요.');
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  useEffect(() => {
    if (anchor == null) return;
    const id = String(anchor);
    const position = positions.current[id];
    if (position != null) {
      scroll.current?.scrollTo({y: Math.max(0, position - 16), animated: true});
      return;
    }
    const controller = new AbortController();
    const locate = async () => {
      try {
        const session = hostChatRoomSession(roomId);
        let cursor;
        let found = false;
        const history = [];
        do {
          const {data} = await session.messages(controller.signal, cursor);
          history.push(...data.messages);
          found = data.messages.some(message => String(message.messageId) === id);
          const next = data.hasNext ? data.nextCursorMessageId : null;
          if (next == null || String(next) === String(cursor)) break;
          cursor = next;
        } while (!found && !controller.signal.aborted);
        if (!controller.signal.aborted) {
          setMessages(previous => mergeMessages(history, previous ?? []));
          if (!found) setSearchError('이 메시지는 대화에서 찾을 수 없어요.');
        }
      } catch {
        if (!controller.signal.aborted) setSearchError('검색한 메시지를 불러오지 못했어요.');
      }
    };
    locate();
    return () => controller.abort();
  }, [anchor, roomId]);

  const sendMessage = (contentKind, content, payload) => {
    if (!content || pending.current || socket.current?.readyState !== WebSocket.OPEN) return;
    const clientMessageId = `host-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    pending.current = {
      id: clientMessageId,
      sentDraft: contentKind === 'TEXT' ? draft : null,
    };
    setSending(true);
    try {
      socket.current.send(JSON.stringify({
        type: 'SEND_MESSAGE', contentKind, clientMessageId, content, ...(payload && {payload}),
      }));
    } catch {
      pending.current = null;
      setSending(false);
      setError('메시지를 보내지 못했어요.');
    }
  };
  const send = () => sendMessage('TEXT', draft.trim());
  const choosePhoto = async () => {
    const original = socket.current;
    const isCurrent = () => socket.current === original && original?.readyState === WebSocket.OPEN;
    setAttachment(false);
    setPhotoBusy(true);
    setError('');
    try {
      const payload = await uploadChatPhoto(roomId, isCurrent);
      if (payload && isCurrent()) sendMessage('IMAGE', '사진', payload);
    } catch (err) {
      if (socket.current === original) {
        const body = err.response?.data;
        setError([body?.originalMessage, body?.message, body?.error]
          .find(value => typeof value === 'string' && value.trim()) ??
          (err.response ? '사진을 보내지 못했어요.' : err.message));
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <View ref={keyboardFrame} collapsable={false} style={styles.container}
      onLayout={() => {
        if (Platform.OS === 'ios') {
          keyboardFrame.current?.measureInWindow((_x, y) => setKeyboardOffset(y));
        }
      }}>
    <KeyboardAvoidingView style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={keyboardOffset}>
      <View style={styles.header}>
        {searchOpen ? (
          <>
            <View style={styles.searchField}>
              <SearchIcon width={20} height={20} />
              <TextInput autoFocus value={query} style={styles.searchInput}
                onChangeText={value => { resetSearch(); setQuery(value); }}
                accessibilityLabel="메시지 검색" placeholder="메시지를 검색해 주세요"
                placeholderTextColor={COLORS.grayscale_400} returnKeyType="search"
                onSubmitEditing={() => runSearch()} />
            </View>
            <Pressable style={styles.back} accessibilityRole="button" onPress={closeSearch}>
              <Text style={styles.text}>취소</Text>
            </Pressable>
          </>
        ) : <>
        <Pressable style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로 가기"
          onPress={() => navigation.goBack()}>
          <BackIcon width={24} height={24} />
        </Pressable>
        <Text numberOfLines={1} style={styles.title}>{title || '콘텐츠 채팅'}</Text>
        {messages && (
          <>
            <Pressable style={styles.back} accessibilityRole="button" accessibilityLabel="메시지 검색"
              onPress={() => { searchOpenRef.current = true; setSearchOpen(true); }}>
              <SearchIcon width={22} height={22} />
            </Pressable>
            <Pressable style={styles.back} accessibilityRole="button" accessibilityLabel="채팅방 관리"
              onPress={() => setToolsOpen(true)}>
              <MenuIcon width={18} height={18} />
            </Pressable>
          </>
        )}
        </>}
      </View>
      <ScrollView ref={scroll} style={styles.messageList} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}
        onContentSizeChange={() => {
          if (!searchOpen) scroll.current?.scrollToEnd({animated: false});
        }}>
        {!messages && !error && [0, 1, 2].map(index => (
          <View key={index} style={[styles.bubble, styles.skeleton, index % 2 ? styles.skeletonMine : null]} />
        ))}
        {messages?.length === 0 && <Text style={styles.secondary}>아직 메시지가 없어요.</Text>}
        {messages?.map((message, index) => {
          const isSearchTarget = anchor != null && String(anchor) === String(message.messageId);
          const senderName = (isSearchTarget && searchResult.senderName) || message.senderName;
          const sent = dayjs(message.sentAt);
          const previous = messages[index - 1];
          const showDate = sent.isValid() && !!message.sentAt &&
            (!previous?.sentAt || !sent.isSame(dayjs(previous.sentAt), 'day'));
          return (
            <View key={message.messageId} style={[styles.messageGroup,
              isSearchTarget && styles.searchTarget]}
              onLayout={({nativeEvent: {layout}}) => {
                const id = String(message.messageId);
                positions.current[id] = layout.y;
                if (anchor != null && String(anchor) === id) {
                  scroll.current?.scrollTo({y: Math.max(0, layout.y - 16), animated: true});
                }
              }}>
              {showDate && <Text style={styles.date}>{sent.format('YYYY.MM.DD')}</Text>}
              {message.messageType === 'SYSTEM' ? (
                <Text style={styles.date}>{message.content}</Text>
              ) : (
                <View style={[styles.messageRow, message.mine && styles.mineRow]}>
                  {!message.mine && <View style={styles.avatar}><PersonIcon width={18} height={18} /></View>}
                  <View style={[styles.messageLayout, message.mine && styles.mineLayout]}>
                    <View style={styles.messageBody}>
                      {!message.mine && !!senderName && <Text style={styles.secondary}>{senderName}</Text>}
                      <View style={message.contentKind === 'IMAGE'
                        ? [styles.photoMessage, message.mine && styles.photoMine]
                        : [styles.bubble, message.mine && styles.mine]}>
                        <ChatAttachmentContent message={message} roomId={roomId} onCopyText={setCopyText} />
                      </View>
                    </View>
                    <View style={styles.messageMeta}>
                      {!!message.unreadMemberCount && <Text style={styles.unread}>{message.unreadMemberCount}</Text>}
                      {!!message.sentAt && sent.isValid() && <Text style={styles.time}>{sent.format('HH:mm')}</Text>}
                    </View>
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
      {!!error && (
        <View style={styles.error}>
          <Text accessibilityRole="alert" style={styles.secondary}>{error}</Text>
          <ButtonScarlet title={unavailable ? '채팅함으로 이동' : '다시 연결'}
            onPress={unavailable ? () => navigation.replace('HostChatInbox') : () => setAttempt(value => value + 1)} />
        </View>
      )}
      {searchOpen ? (
        <View style={[styles.composer, Platform.OS === 'ios' && {paddingBottom: keyboardVisible ? 10 : 24}]}>
          <View style={styles.searchStatus}>
            {searching ? <View style={styles.searchSkeleton} accessibilityLabel="검색 중" /> :
              <Text style={styles.secondary}>{searchError || (results?.length
                ? `${index + 1} / ${results.length}${more ? '+' : ''}`
                : results ? '검색 결과가 없어요.' : '검색어를 입력해 주세요.')}</Text>}
          </View>
          <Pressable style={styles.searchArrow} accessibilityRole="button" accessibilityLabel="이전 메시지"
            disabled={searching || !results?.length || (index >= results.length - 1 && !more)}
            onPress={() => index < results.length - 1 ? setIndex(index + 1) : runSearch(true)}>
            <UpIcon width={20} height={20} opacity={results?.length && (index < results.length - 1 || more) ? 1 : 0.35} />
          </Pressable>
          <Pressable style={styles.searchArrow} accessibilityRole="button" accessibilityLabel="다음 메시지"
            disabled={searching || index === 0} onPress={() => setIndex(index - 1)}>
            <DownIcon width={20} height={20} opacity={index > 0 ? 1 : 0.35} />
          </Pressable>
        </View>
      ) : <View style={[styles.composer, Platform.OS === 'ios' && {paddingBottom: keyboardVisible ? 10 : 24}]}>
        <Pressable style={styles.attach} accessibilityRole="button"
          accessibilityLabel={photoBusy ? '사진 처리 중' : '첨부'}
          disabled={!connected || sending || photoBusy}
          onPress={() => { Keyboard.dismiss(); setAttachment(true); }}>
          <PlusIcon width={24} height={24} opacity={connected && !sending && !photoBusy ? 1 : 0.35} />
        </Pressable>
        <TextInput value={draft} onChangeText={setDraft} editable={connected}
          accessibilityLabel="메시지" placeholder="메시지를 입력해 주세요" multiline maxLength={2000}
          placeholderTextColor={COLORS.grayscale_400} style={styles.input}
          onFocus={() => scroll.current?.scrollToEnd({animated: true})} />
        <Pressable style={styles.send} accessibilityRole="button" accessibilityLabel="보내기"
          onPress={send} disabled={!connected || sending || photoBusy || !draft.trim()}>
          <Text style={[styles.sendText, (!connected || sending || photoBusy || !draft.trim()) && styles.sendDisabled]}>보내기</Text>
        </Pressable>
      </View>}
      {toolsOpen && (
        <HostChatTools roomId={roomId} partyId={partyId} onExit={() => setToolsOpen(false)} messages={messages} />
      )}
      {attachment && <ChatAttachmentPicker onClose={() => setAttachment(false)} onPhoto={choosePhoto} />}
      {copyText != null && <ChatTextCopyModal content={copyText} onClose={() => setCopyText(null)} />}
    </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: COLORS.grayscale_0},
  header: {minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16,
    gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.grayscale_200},
  back: {width: 36, height: 44, alignItems: 'center', justifyContent: 'center'},
  title: {flex: 1, ...FONTS.fs_16_semibold, color: COLORS.grayscale_900},
  list: {padding: 16, gap: 12},
  messageList: {flex: 1, minHeight: 0},
  messageGroup: {gap: 8},
  searchField: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, borderRadius: 12, backgroundColor: COLORS.grayscale_100},
  searchInput: {flex: 1, minHeight: 44, color: COLORS.grayscale_800, ...FONTS.fs_14_regular},
  searchStatus: {flex: 1, minHeight: 40, justifyContent: 'center'},
  searchArrow: {backgroundColor: COLORS.grayscale_100, borderRadius: 20, padding: 10},
  searchTarget: {backgroundColor: COLORS.secondary_blue, borderRadius: 8},
  searchSkeleton: {width: 120, height: 16, borderRadius: 4, backgroundColor: COLORS.grayscale_200},
  messageRow: {flexDirection: 'row', alignItems: 'flex-end', gap: 8},
  mineRow: {justifyContent: 'flex-end'},
  messageLayout: {flexDirection: 'row', alignItems: 'flex-end', gap: 8, flexShrink: 1, minWidth: 0},
  mineLayout: {flexDirection: 'row-reverse'},
  avatar: {alignSelf: 'flex-start', width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.grayscale_100},
  messageBody: {maxWidth: '80%', flexShrink: 1, minWidth: 0, gap: 4},
  messageMeta: {flexShrink: 0, alignItems: 'flex-end', gap: 2, paddingBottom: 2},
  photoMessage: {alignSelf: 'flex-start', maxWidth: '100%'},
  photoMine: {alignSelf: 'flex-end'},
  bubble: {alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 14, backgroundColor: COLORS.grayscale_100},
  mine: {alignSelf: 'flex-end', backgroundColor: COLORS.secondary_blue},
  skeleton: {width: '55%', height: 42, backgroundColor: COLORS.grayscale_200},
  skeletonMine: {alignSelf: 'flex-end'},
  text: {...FONTS.fs_14_regular, color: COLORS.grayscale_900},
  secondary: {...FONTS.fs_12_medium, color: COLORS.grayscale_600},
  date: {...FONTS.fs_12_medium, color: COLORS.grayscale_500, textAlign: 'center'},
  time: {fontSize: 10, lineHeight: 14, color: COLORS.grayscale_500},
  unread: {fontSize: 11, lineHeight: 14, color: COLORS.primary_blue},
  composer: {flexDirection: 'row', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12,
    borderTopWidth: 1, borderTopColor: COLORS.grayscale_100, alignItems: 'flex-end', gap: 8},
  input: {flex: 1, minHeight: 40, maxHeight: 100, borderRadius: 24,
    paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: COLORS.grayscale_200,
    color: COLORS.grayscale_800, backgroundColor: COLORS.grayscale_0},
  send: {minHeight: 40, justifyContent: 'center', paddingHorizontal: 4},
  attach: {width: 36, height: 40, alignItems: 'center', justifyContent: 'center'},
  sendText: {...FONTS.fs_14_medium, color: COLORS.primary_blue},
  sendDisabled: {opacity: 0.4},
  error: {gap: 8, paddingHorizontal: 16},
});
