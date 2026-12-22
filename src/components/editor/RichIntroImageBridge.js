import {ImageBridge} from '@10play/tentap-editor';

export const RichIntroImageBridge = ImageBridge.configureExtension({
  allowBase64: false,
  resize: {
    enabled: true,
    directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    minWidth: 108,
    minHeight: 60,
    alwaysPreserveAspectRatio: true,
  },
}).configureCSS(`
  [data-resize-container] {
    margin: 14px 0;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  [data-resize-wrapper] {
    width: fit-content;
    max-width: 100%;
    min-width: 0;
    flex: 0 1 auto;
    pointer-events: none;
  }

  [data-resize-container] img {
    display: block;
    max-width: 100% !important;
    height: auto !important;
    box-sizing: border-box;
    object-fit: contain;
    object-position: center;
    border-radius: 12px;
    pointer-events: auto;
  }

  [data-resize-handle] {
    width: 20px !important;
    height: 20px !important;
    border: 0 !important;
    border-radius: 0 !important;
    background: transparent !important;
    box-shadow: none !important;
    touch-action: none;
    pointer-events: auto;
  }

  [data-resize-handle]::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 10px;
    height: 10px;
    box-sizing: border-box;
    border: 2px solid #5570E8;
    border-radius: 50%;
    background: #FFFFFF;
    box-shadow: 0 1px 3px rgba(28, 29, 31, 0.18);
    transform: translate(-50%, -50%);
  }

  [data-resize-handle='top-left'] {
    transform: translate(-50%, -50%);
  }

  [data-resize-handle='top-right'] {
    transform: translate(50%, -50%);
  }

  [data-resize-handle='bottom-left'] {
    transform: translate(-50%, 50%);
  }

  [data-resize-handle='bottom-right'] {
    transform: translate(50%, 50%);
  }

  img.ProseMirror-selectednode {
    outline: 1px solid #5570E8;
    outline-offset: 1px;
  }
`);
