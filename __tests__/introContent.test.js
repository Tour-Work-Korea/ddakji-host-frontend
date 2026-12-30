import {
  editorDocumentToIntro,
  inspectIntroDocument,
  introDocumentToEditor,
} from '../src/utils/introContent';

describe('소개글 이미지 너비 변환', () => {
  const editorWidth = 360;

  it('widthPercent를 편집기 픽셀 너비로 바꾸고 다시 복원한다', () => {
    const document = {
      type: 'doc',
      content: [{
        type: 'image',
        attrs: {
          src: 'https://cdn.example.com/intro.jpg',
          alt: '',
          title: '',
          widthPercent: 70,
        },
      }],
    };

    const editorDocument = introDocumentToEditor(document, editorWidth);
    expect(editorDocument.content[0].attrs.width).toBe(252);

    const restored = editorDocumentToIntro(editorDocument, editorWidth);
    expect(restored.content[0].attrs).toEqual({
      src: 'https://cdn.example.com/intro.jpg',
      alt: '',
      title: '',
      widthPercent: 70,
    });
  });

  it('번호 목록에서 서버가 허용하지 않는 에디터 속성을 제거한다', () => {
    const document = {
      type: 'doc',
      content: [{
        type: 'orderedList',
        attrs: {start: 1, type: null},
        content: [{type: 'listItem', content: [{type: 'paragraph', content: [{type: 'text', text: '첫 번째'}]}]}],
      }],
    };

    expect(editorDocumentToIntro(document, 300).content[0].attrs).toEqual({start: 1});
  });

  it('너비가 없으면 100%로 처리하고 서버에 width와 height를 보내지 않는다', () => {
    const document = {
      type: 'doc',
      content: [{
        type: 'image',
        attrs: {src: 'https://cdn.example.com/intro.jpg'},
      }],
    };

    const editorDocument = introDocumentToEditor(document, editorWidth);
    expect(editorDocument.content[0].attrs.width).toBe(editorWidth);

    const restored = editorDocumentToIntro(editorDocument, editorWidth);
    expect(restored.content[0].attrs).toEqual({
      src: 'https://cdn.example.com/intro.jpg',
      widthPercent: 100,
    });
  });

  it('서버 범위를 벗어난 편집기 너비를 30~100%로 제한한다', () => {
    const small = editorDocumentToIntro({
      type: 'doc',
      content: [{type: 'image', attrs: {src: 'https://cdn.example.com/a.jpg', width: 20, height: 20}}],
    }, editorWidth);
    const large = editorDocumentToIntro({
      type: 'doc',
      content: [{type: 'image', attrs: {src: 'https://cdn.example.com/b.jpg', width: 720, height: 480}}],
    }, editorWidth);

    expect(small.content[0].attrs.widthPercent).toBe(30);
    expect(large.content[0].attrs.widthPercent).toBe(100);
    expect(small.content[0].attrs.height).toBeUndefined();
    expect(large.content[0].attrs.width).toBeUndefined();
  });
});

describe('소개글 문서 검증', () => {
  it('굵게, 밑줄, 이미지 너비가 포함된 문서를 허용한다', () => {
    const document = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{
            type: 'text',
            text: '소개글',
            marks: [{type: 'bold'}, {type: 'underline'}],
          }],
        },
        {
          type: 'image',
          attrs: {
            src: 'https://cdn.example.com/intro.jpg',
            widthPercent: 50,
          },
        },
      ],
    };

    expect(inspectIntroDocument(document)).toMatchObject({
      textLength: 3,
      imageCount: 1,
      invalid: false,
      empty: false,
    });
  });

  it('허용 범위를 벗어난 이미지 너비를 거절한다', () => {
    const document = {
      type: 'doc',
      content: [{
        type: 'image',
        attrs: {
          src: 'https://cdn.example.com/intro.jpg',
          widthPercent: 20,
        },
      }],
    };

    expect(inspectIntroDocument(document).invalid).toBe(true);
  });

});
