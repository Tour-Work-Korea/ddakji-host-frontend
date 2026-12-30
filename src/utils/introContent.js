const ALLOWED_NODES = new Set(['doc', 'paragraph', 'heading', 'text', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'image', 'hardBreak']);
const ALLOWED_MARKS = new Set(['bold', 'underline']);

export const EMPTY_INTRO_DOCUMENT = {type: 'doc', content: [{type: 'paragraph'}]};
export const isSupportedIntroContent = value => value?.schemaVersion === 1 && value?.document?.type === 'doc';

const mapDocumentNodes = (node, mapImage) => {
  if (!node) {return node;}
  const mapped = node.type === 'image' ? mapImage(node) : {...node};
  if (Array.isArray(node.content)) {
    mapped.content = node.content.map(child => mapDocumentNodes(child, mapImage));
  }
  return mapped;
};

export const introDocumentToEditor = (document, editorWidth) =>
  mapDocumentNodes(document, node => {
    const widthPercent = typeof node.attrs?.widthPercent === 'number'
      ? Math.min(100, Math.max(30, node.attrs.widthPercent))
      : 100;
    return {
      ...node,
      attrs: {
        ...node.attrs,
        width: Math.round(editorWidth * widthPercent / 100),
        height: null,
      },
    };
  });

export const editorDocumentToIntro = (document, editorWidth) => {
  const converted = mapDocumentNodes(document, node => {
    const pixelWidth = node.attrs?.width == null ? null : Number(node.attrs.width);
    const widthPercent = pixelWidth !== null && Number.isFinite(pixelWidth) && editorWidth > 0
      ? Math.min(100, Math.max(30, Math.round(pixelWidth / editorWidth * 1000) / 10))
      : 100;
    const {width, height, ...allowedAttrs} = node.attrs ?? {};
    return {
      ...node,
      attrs: {...allowedAttrs, widthPercent},
    };
  });
  const normalizeNode = node => {
    if (!node) {return node;}
    const normalized = {...node};
    if (node.type === 'orderedList') {
      const start = Number(node.attrs?.start);
      normalized.attrs = {start: Number.isInteger(start) && start > 0 ? start : 1};
    }
    if (Array.isArray(node.content)) {
      normalized.content = node.content.map(normalizeNode);
    }
    return normalized;
  };
  return normalizeNode(converted);
};

export const trimLeadingEmptyBlocks = document => {
  if (!document || !Array.isArray(document.content)) {return document;}
  const content = [...document.content];
  while (
    content.length > 1 &&
    content[0]?.type === 'paragraph' &&
    (!content[0]?.content || content[0].content.every(node => node?.type === 'hardBreak'))
  ) {
    content.shift();
  }
  return {...document, content};
};

export const legacyEventsToDocument = (events = []) => {
  const content = [];
  (Array.isArray(events) ? events : []).forEach(event => {
    const images = Array.isArray(event?.partyEventImageUrls) ? event.partyEventImageUrls : Array.isArray(event?.imageUrls) ? event.imageUrls : [];
    images.filter(Boolean).forEach(src => content.push({type: 'image', attrs: {src, alt: '', title: ''}}));
    const title = event?.eventName ?? event?.title ?? '';
    const body = event?.eventDescription ?? event?.description ?? '';
    if (title.trim()) {content.push({type: 'heading', attrs: {level: 2}, content: [{type: 'text', text: title}]});}
    if (body.trim()) {content.push({type: 'paragraph', content: [{type: 'text', text: body}]});}
  });
  return {type: 'doc', content: content.length ? content : [{type: 'paragraph'}]};
};

const utf8Length = value => unescape(encodeURIComponent(value)).length;
export const inspectIntroDocument = document => {
  let textLength = 0; let imageCount = 0; let maxDepth = 0; let invalid = false;
  const visit = (node, depth) => {
    if (!node || !ALLOWED_NODES.has(node.type)) { invalid = true; return; }
    maxDepth = Math.max(maxDepth, depth);
    if (node.type === 'text') {
      textLength += Array.from(node.text ?? '').length;
      if ((node.marks ?? []).some(mark => !ALLOWED_MARKS.has(mark?.type))) {invalid = true;}
    }
    if (node.type === 'image') {
      imageCount += 1;
      const width = node.attrs?.widthPercent;
      if (width != null && (typeof width !== 'number' || width < 30 || width > 100)) {
        invalid = true;
      }
    }
    (node.content ?? []).forEach(child => visit(child, depth + 1));
  };
  visit(document, 1);
  return {textLength, imageCount, maxDepth, byteLength: utf8Length(JSON.stringify(document ?? {})), invalid, empty: textLength === 0 && imageCount === 0};
};
