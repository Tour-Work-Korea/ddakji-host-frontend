import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ActivityIndicator, Dimensions, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {BlockquoteBridge, BoldBridge, BulletListBridge, CoreBridge, HardBreakBridge, HeadingBridge, HistoryBridge, ListItemBridge, OrderedListBridge, RichText, UnderlineBridge, useBridgeState, useEditorBridge, useEditorContent} from '@10play/tentap-editor';
import {RichIntroImageBridge} from '@components/editor/RichIntroImageBridge';
import RichIntroContent from '@components/RichIntroContent';
import {FONTS} from '@constants/fonts';
import {COLORS} from '@constants/colors';
import {uploadMultiImage} from '@utils/imageUploadHandler';
import {editorDocumentToIntro, inspectIntroDocument, introDocumentToEditor, isSupportedIntroContent, legacyEventsToDocument, trimLeadingEmptyBlocks} from '@utils/introContent';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import XBtn from '@assets/images/x_gray.svg';
import CheckWhite from '@assets/images/check_white.svg';
import ImageAddIcon from '@assets/images/add_image_black.svg';
import PreviewIcon from '@assets/images/show_password.svg';
import BackIcon from '@assets/images/chevron_left_gray.svg';

const EXTENSIONS = [CoreBridge, BoldBridge, UnderlineBridge, HistoryBridge, OrderedListBridge, HeadingBridge, RichIntroImageBridge, BulletListBridge, BlockquoteBridge, ListItemBridge, HardBreakBridge];
const EDITOR_HORIZONTAL_PADDING = 32;
const RESIZE_TOUCH_CLEANUP_SCRIPT = `
  (() => {
    if (window.__ddakjiResizeTouchCleanupInstalled) return true;

    const finishImageResize = () => {
      const activeResize = document.querySelector('[data-resize-container][data-resize-state="true"]');
      if (!activeResize) return;

      document.dispatchEvent(new MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        view: window,
      }));
    };

    document.addEventListener('touchend', finishImageResize, true);
    document.addEventListener('touchcancel', finishImageResize, true);
    window.__ddakjiResizeTouchCleanupInstalled = true;
    return true;
  })();
`;

const Editor = ({initialDocument, onClose, onSelect, keyboardHeight, editorRef}) => {
  const insets = useSafeAreaInsets();
  const editorWidth = Dimensions.get('window').width - EDITOR_HORIZONTAL_PADDING;
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const editor = useEditorBridge({
    initialContent: introDocumentToEditor(initialDocument, editorWidth),
    bridgeExtensions: EXTENSIONS,
    avoidIosKeyboard: false,
    theme: {
      webview: {backgroundColor: COLORS.grayscale_0},
      webviewContainer: {backgroundColor: COLORS.grayscale_0},
    },
  });
  useEffect(() => {
    editorRef.current = editor;
    return () => {editorRef.current = null;};
  }, [editor, editorRef]);
  useEffect(() => {
    editor.injectCSS(`
      .ProseMirror {
        box-sizing: border-box;
        min-height: 180px !important;
        height: auto !important;
        padding: 18px 16px 24px;
        color: #1C1D1F;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 16px;
        line-height: 1.65;
      }
      .ProseMirror p { margin: 0; min-height: 1.65em; }
      .ProseMirror h1, .ProseMirror h2, .ProseMirror h3,
      .ProseMirror h4, .ProseMirror h5, .ProseMirror h6 {
        margin: 20px 0 10px;
        line-height: 1.35;
      }
      .ProseMirror h2 { font-size: 22px; }
      .ProseMirror blockquote {
        margin: 12px 0;
        padding: 8px 0 8px 14px;
        border-left: 3px solid #CACDD2;
        color: #474C52;
      }
      .ProseMirror ul, .ProseMirror ol { padding-left: 24px; }
    `, 'ddakji-intro-editor');
    editor.injectJS(RESIZE_TOUCH_CLEANUP_SCRIPT);
  }, [editor]);
  const editorState = useBridgeState(editor);
  const editorDocument = useEditorContent(editor, {type: 'json', debounceInterval: 100});
  const document = useMemo(() => editorDocumentToIntro(editorDocument, editorWidth), [editorDocument, editorWidth]);
  const info = useMemo(() => inspectIntroDocument(document), [document]);
  const validation = info.empty ? '내용이나 사진을 하나 이상 입력해 주세요.' : info.textLength > 20000 ? '소개글은 20,000자까지 작성할 수 있어요.' : info.imageCount > 10 ? '사진은 10장까지 등록할 수 있어요.' : info.byteLength > 1024 * 1024 ? '소개글 용량이 너무 커요.' : info.maxDepth > 10 || info.invalid ? '지원하지 않는 소개글 형식이 포함되어 있어요.' : '';

  const addImages = async () => {
    if (uploading || info.imageCount >= 10) {return;}
    try {
      setUploading(true); setError('');
      const urls = await uploadMultiImage(10 - info.imageCount);
      for (const url of urls ?? []) {editor.setImage(url);}
    } catch (err) {
      const data = err?.response?.data;
      setError(data?.originalMessage ?? data?.message ?? data?.error ?? err?.message ?? '사진을 업로드하지 못했어요.');
    } finally { setUploading(false); }
  };

  const dismissKeyboard = () => {
    editor.blur();
    Keyboard.dismiss();
  };

  return <View style={[styles.screen, Platform.OS === 'ios' && {paddingBottom: keyboardHeight}]}>
    <View style={styles.header} onTouchEnd={dismissKeyboard}>
      <Pressable style={styles.headerActionsPlaceholder} onPress={dismissKeyboard} />
      <Text onPress={dismissKeyboard} style={[FONTS.fs_20_semibold, styles.title]}>소개글</Text>
      <View style={styles.headerActions}>
        <TouchableOpacity style={styles.headerIcon} disabled={info.empty} onPress={() => {
          dismissKeyboard();
          setPreview(value => !value);
        }}>
          {preview ? <BackIcon width={22} height={22} /> : <PreviewIcon width={22} height={22} />}
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} onPress={onClose}><XBtn width={24} height={24} /></TouchableOpacity>
      </View>
    </View>
    <ScrollView horizontal style={[styles.toolbarScroll, preview && styles.hidden]} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.toolbar, {flexGrow: 1}]} keyboardShouldPersistTaps="always">
      <Pressable style={StyleSheet.absoluteFill} onPress={dismissKeyboard} />
      <TouchableOpacity style={[styles.tool, editorState.isBoldActive && styles.toolActive]} onPress={() => {editor.toggleBold(); dismissKeyboard();}}><Text style={[styles.bold, editorState.isBoldActive && styles.toolTextActive]}>B</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.tool, editorState.isUnderlineActive && styles.toolActive]} onPress={() => {editor.toggleUnderline(); dismissKeyboard();}}><Text style={[styles.underline, editorState.isUnderlineActive && styles.toolTextActive]}>U</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.toolWide, editorState.headingLevel === 2 && styles.toolActive]} onPress={() => {editor.toggleHeading(2); dismissKeyboard();}}><Text style={[styles.toolText, editorState.headingLevel === 2 && styles.toolTextActive]}>제목</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.toolWide, editorState.isBlockquoteActive && styles.toolActive]} onPress={() => {editor.toggleBlockquote(); dismissKeyboard();}}><Text style={[styles.toolText, editorState.isBlockquoteActive && styles.toolTextActive]}>인용</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.tool, editorState.isBulletListActive && styles.toolActive]} onPress={() => {editor.toggleBulletList(); dismissKeyboard();}}><Text style={[styles.toolText, editorState.isBulletListActive && styles.toolTextActive]}>•</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.tool, editorState.isOrderedListActive && styles.toolActive]} onPress={() => {editor.toggleOrderedList(); dismissKeyboard();}}><Text style={[styles.toolText, editorState.isOrderedListActive && styles.toolTextActive]}>1.</Text></TouchableOpacity>
      <TouchableOpacity style={styles.tool} onPress={() => {dismissKeyboard(); addImages();}} disabled={uploading}>{uploading ? <ActivityIndicator size="small" /> : <ImageAddIcon width={20} height={19} />}</TouchableOpacity>
    </ScrollView>
    <View style={[styles.editorFrame, preview && styles.hidden]}>
      <RichText
        editor={editor}
        style={styles.editor}
        mergeStyles
        scrollEnabled
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        contentInset={{top: 0, left: 0, bottom: 0, right: 0}}
      />
    </View>
    {preview && <ScrollView style={styles.preview} contentContainerStyle={styles.previewContent}><RichIntroContent document={document} /></ScrollView>}
    {!preview && !!(error || validation) && <Text onPress={dismissKeyboard} style={styles.error}>{error || validation}</Text>}
    <View onTouchEnd={dismissKeyboard} style={[styles.footer, {paddingBottom: keyboardHeight > 0 ? 8 : Math.max(insets.bottom, 24)}]}>
      <TouchableOpacity style={[styles.submit, (!!validation || uploading || !document) && styles.disabled]} disabled={!!validation || uploading || !document} onPress={() => onSelect({introContent: {schemaVersion: 1, document}})}><Text style={[FONTS.fs_14_medium, styles.submitText]}>적용하기</Text><CheckWhite width={20} height={20} /></TouchableOpacity>
    </View>
  </View>;
};

const MeetEventModal = ({visible, onClose, onSelect, initialIntroContent, initialEvents = []}) => {
  const editorRef = useRef(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      return;
    }
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow', event => {
      const overlap = Dimensions.get('screen').height - event.endCoordinates.screenY;
      setKeyboardHeight(Math.max(0, overlap));
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);
  const handleBackdropPress = () => {
    if (keyboardHeight > 0 || Keyboard.isVisible()) {
      editorRef.current?.blur();
      Keyboard.dismiss();
      return;
    }
    onClose();
  };
  const supported = !initialIntroContent || isSupportedIntroContent(initialIntroContent);
  const initialDocument = trimLeadingEmptyBlocks(initialIntroContent?.document ?? legacyEventsToDocument(initialEvents));
  return <Modal visible={visible} transparent animationType="slide" presentationStyle="overFullScreen" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={handleBackdropPress} />
      <View style={styles.modalContainer}>
        {supported ? <View style={styles.screen}><Editor key={visible ? JSON.stringify(initialDocument).length : 'closed'} initialDocument={initialDocument} keyboardHeight={keyboardHeight} editorRef={editorRef} onClose={onClose} onSelect={value => {onSelect(value); onClose();}} /></View> : <View style={styles.unsupported}><Text style={styles.unsupportedText}>이 앱에서 지원하지 않는 소개글 버전이에요. 기존 내용을 보호하기 위해 수정할 수 없어요.</Text><TouchableOpacity onPress={onClose}><Text style={styles.closeText}>닫기</Text></TouchableOpacity></View>}
      </View>
    </View>
  </Modal>;
};

const styles = StyleSheet.create({overlay: {flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.modal_background}, modalContainer: {height: Math.round(Dimensions.get('window').height * 0.9), backgroundColor: COLORS.grayscale_0, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', paddingTop: 14}, screen: {flex: 1, backgroundColor: COLORS.grayscale_0}, header: {height: 28, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}, headerActionsPlaceholder: {width: 64, height: 28}, headerActions: {width: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}, headerIcon: {width: 28, height: 28, alignItems: 'center', justifyContent: 'center'}, title: {color: COLORS.grayscale_900}, toolbarScroll: {flexGrow: 0, flexShrink: 0, height: 60}, toolbar: {flexDirection: 'row', gap: 6, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10}, tool: {width: 36, height: 36, borderRadius: 9, backgroundColor: COLORS.grayscale_100, alignItems: 'center', justifyContent: 'center'}, toolWide: {height: 36, paddingHorizontal: 11, borderRadius: 9, backgroundColor: COLORS.grayscale_100, alignItems: 'center', justifyContent: 'center'}, toolActive: {backgroundColor: COLORS.primary_blue}, toolText: {...FONTS.fs_14_medium, color: COLORS.grayscale_800}, toolTextActive: {color: COLORS.grayscale_0}, bold: {fontSize: 18, fontWeight: '700'}, underline: {fontSize: 17, textDecorationLine: 'underline'}, editorFrame: {flex: 1, marginTop: 2, overflow: 'hidden'}, editor: {flex: 1, backgroundColor: COLORS.grayscale_0}, hidden: {display: 'none'}, preview: {flex: 1, marginTop: 14}, previewContent: {paddingHorizontal: 20, paddingBottom: 24}, error: {...FONTS.fs_12_regular, marginHorizontal: 20, color: COLORS.semantic_red, backgroundColor: COLORS.grayscale_0, paddingVertical: 6}, footer: {flexShrink: 0, paddingTop: 8, paddingHorizontal: 20}, submit: {alignSelf: 'flex-end', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, backgroundColor: COLORS.primary_blue, flexDirection: 'row', alignItems: 'center', gap: 10}, disabled: {backgroundColor: COLORS.grayscale_300}, submitText: {color: COLORS.grayscale_0}, unsupported: {flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 20}, unsupportedText: {...FONTS.fs_16_regular, textAlign: 'center', color: COLORS.grayscale_700}, closeText: {...FONTS.fs_16_semibold, color: COLORS.primary_blue}});
export default MeetEventModal;
