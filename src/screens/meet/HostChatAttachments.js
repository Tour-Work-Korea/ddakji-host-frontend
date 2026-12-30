import React, {useEffect, useRef, useState} from 'react';
import {
  Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  useWindowDimensions,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import Toast from 'react-native-toast-message';
import {launchImageLibrary} from 'react-native-image-picker';
import ImageResizer from 'react-native-image-resizer';
import PhotoIcon from '@assets/images/add_image_black.svg';
import PinIcon from '@assets/images/map_pin_black.svg';
import CloseIcon from '@assets/images/chat_close_black.svg';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import {hostChatRoomSession} from '@utils/api/hostChatApi';

const photoLimit = 10 * 1024 * 1024;

export async function uploadChatPhoto(roomId, isCurrent) {
  if (!isCurrent()) return null;
  const result = await launchImageLibrary({
    mediaType: 'photo', selectionLimit: 1,
  });
  if (result.didCancel || !isCurrent()) return null;
  if (!result.assets?.[0]?.uri) throw new Error('사진을 가져오지 못했어요.');

  const resized = await ImageResizer.createResizedImage(result.assets[0].uri, 1600, 1600, 'JPEG', 90);
  if (!resized.size || resized.size > photoLimit) throw new Error('10MB 이하의 사진을 선택해 주세요.');
  if (!isCurrent()) return null;
  const asset = {fileSize: resized.size, fileName: `chat-${Date.now()}.jpg`, type: 'image/jpeg'};
  const {data: signed} = await hostChatRoomSession(roomId).imageUpload(asset);
  if (!isCurrent()) return null;
  if (!/^https:\/\//i.test(signed.uploadUrl) || (signed.method && signed.method !== 'PUT')) {
    throw new Error('사진 업로드 정보를 확인할 수 없어요.');
  }
  if (signed.maxSizeBytes && asset.fileSize > signed.maxSizeBytes) throw new Error('사진 용량이 너무 커요.');
  const body = await (await fetch(resized.uri)).blob();
  if (!isCurrent()) return null;
  const response = await fetch(signed.uploadUrl, {
    method: 'PUT', headers: {'Content-Type': signed.contentType || asset.type, ...signed.uploadHeaders}, body,
  });
  if (!response.ok) throw new Error('사진을 업로드하지 못했어요.');
  return {
    objectKey: signed.objectKey, publicUrl: signed.publicUrl,
    contentType: signed.contentType || asset.type, sizeBytes: asset.fileSize,
  };
}

export function ChatAttachmentPicker({onClose, onPhoto}) {
  const [visible, setVisible] = useState(true);
  const pendingPhoto = useRef(false);
  const photo = () => {
    if (Platform.OS !== 'ios') {
      onPhoto();
      return;
    }
    pendingPhoto.current = true;
    setVisible(false);
  };
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}
      onDismiss={() => {
        if (!pendingPhoto.current) return;
        pendingPhoto.current = false;
        onPhoto();
      }}>
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <View style={styles.heading}>
            <Text style={styles.title}>첨부</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={onClose} hitSlop={8}>
              <CloseIcon width={24} height={24} />
            </Pressable>
          </View>
          <Pressable style={styles.option} accessibilityRole="button" onPress={photo}>
            <View style={styles.optionIcon}><PhotoIcon width={21} height={20} /></View>
            <Text style={styles.text}>사진</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function ChatTextCopyModal({content, onClose}) {
  const [selecting, setSelecting] = useState(false);
  const {height} = useWindowDimensions();
  const copyAll = () => {
    Clipboard.setString(content);
    onClose();
    Toast.show({type: 'success', text1: '메시지를 복사했어요.'});
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.panel} accessibilityViewIsModal>
          <View style={styles.heading}>
            <Text style={styles.title}>{selecting ? '선택 복사' : '메시지 복사'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기"
              onPress={onClose} hitSlop={8}>
              <CloseIcon width={22} height={22} />
            </Pressable>
          </View>
          {selecting ? (
            <>
              <Text style={styles.text}>텍스트를 길게 눌러 복사할 범위를 선택해 주세요.</Text>
              <ScrollView style={{maxHeight: height * 0.5}}>
                <Text selectable style={styles.text}>{content}</Text>
              </ScrollView>
            </>
          ) : (
            <>
              <Pressable accessibilityRole="button" style={styles.option} onPress={copyAll}>
                <Text style={styles.text}>전체 복사</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.option} onPress={() => setSelecting(true)}>
                <Text style={styles.text}>선택 복사</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

export function ChatAttachmentContent({message, roomId, onCopyText}) {
  let payload;
  try {
    payload = typeof message.payloadJson === 'string' ? JSON.parse(message.payloadJson) : message.payloadJson;
  } catch {}
  const url = payload?.publicUrl;
  const [image, setImage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (message.contentKind !== 'IMAGE') return;
    const controller = new AbortController();
    setImage(null);
    setFailed(false);
    const resolve = async () => {
      try {
        const source = typeof url === 'string' && url.startsWith('/')
          ? (await hostChatRoomSession(roomId).imageDownload(url, controller.signal)).data.downloadUrl
          : url;
        if (controller.signal.aborted) return;
        if (typeof source !== 'string' || !/^https:\/\//i.test(source)) throw new Error();
        setImage(source);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    resolve();
    return () => controller.abort();
  }, [url, roomId, message.contentKind]);

  if (message.contentKind === 'IMAGE') {
    if (failed) return <Text style={styles.text}>사진을 불러오지 못했어요.</Text>;
    if (!image) return <View style={styles.imageSkeleton} accessibilityLabel="사진 불러오는 중" />;
    return (
      <>
      <Pressable style={styles.imageFrame} accessibilityRole="button" accessibilityLabel="사진 확대" onPress={() => setPreview(true)}>
          <Image source={{uri: image}} style={styles.image} onError={() => setFailed(true)} />
        </Pressable>
        <Modal visible={preview} transparent onRequestClose={() => setPreview(false)}>
          <Pressable style={styles.preview} onPress={() => setPreview(false)} accessibilityLabel="사진 닫기">
            <Image source={{uri: image}} style={styles.fullImage} resizeMode="contain" />
          </Pressable>
        </Modal>
      </>
    );
  }
  if (message.contentKind === 'LOCATION' && Number.isFinite(payload?.latitude) && Number.isFinite(payload?.longitude)) {
    const {latitude, longitude} = payload;
    return (
      <Pressable accessibilityRole="link" style={styles.location}
        onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`).catch(() => {})}>
        <PinIcon width={20} height={20} />
        <View>
          <Text style={styles.text}>{payload.name || '공유 위치'}</Text>
          {!!payload.address && <Text style={styles.text}>{payload.address}</Text>}
          <Text style={styles.link}>지도에서 보기</Text>
        </View>
      </Pressable>
    );
  }
  const canCopy = (message.contentKind == null || message.contentKind === 'TEXT') &&
    typeof message.content === 'string' && message.content.trim().length > 0;
  const openCopyMenu = canCopy ? () => onCopyText(message.content) : undefined;
  return (
    <Text style={styles.text} onLongPress={openCopyMenu}
      accessibilityActions={canCopy ? [{name: 'copy', label: '메시지 복사'}] : undefined}
      onAccessibilityAction={openCopyMenu}>
      {message.content}
    </Text>
  );
}

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'center', padding: 20, backgroundColor: COLORS.modal_background},
  panel: {backgroundColor: COLORS.grayscale_0, borderRadius: 20, padding: 20, gap: 12},
  heading: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  title: {...FONTS.fs_20_semibold, color: COLORS.grayscale_900},
  text: {...FONTS.fs_14_regular, color: COLORS.grayscale_900},
  option: {alignItems: 'center', paddingVertical: 16, gap: 8,
    borderRadius: 12, backgroundColor: COLORS.grayscale_100},
  optionIcon: {width: 24, height: 24, alignItems: 'center', justifyContent: 'center'},
  imageFrame: {borderRadius: 14, overflow: 'hidden'},
  image: {width: 176, maxWidth: '100%', aspectRatio: 1},
  imageSkeleton: {width: 176, maxWidth: '100%', aspectRatio: 1, borderRadius: 14, backgroundColor: COLORS.grayscale_200},
  preview: {flex: 1, justifyContent: 'center', backgroundColor: COLORS.grayscale_900},
  fullImage: {width: '100%', height: '85%'},
  location: {flexDirection: 'row', gap: 8, paddingVertical: 4},
  link: {...FONTS.fs_12_medium, color: COLORS.primary_blue},
});
